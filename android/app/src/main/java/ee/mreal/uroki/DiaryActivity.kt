package ee.mreal.uroki

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback

/**
 * Встроенное окно для eKool / Tahvel: открывает официальный сайт.
 * Вход (cookie) хранится только в WebView на телефоне, пароль приложение не видит и никуда не отправляет.
 */
class DiaryActivity : ComponentActivity() {
    private lateinit var web: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val url = intent.getStringExtra("url") ?: return finish()
        if (!isAllowedStart(url)) return finish()
        window.statusBarColor = Color.parseColor("#14100C")
        CookieManager.getInstance().setAcceptCookie(true)
        web = WebView(this).apply {
            fitsSystemWindows = true
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.builtInZoomControls = true
            settings.displayZoomControls = false
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                    handleLink(view, request.url)
                override fun onPageFinished(view: WebView, url: String) { CookieManager.getInstance().flush() }
            }
            webChromeClient = WebChromeClient()
        }
        setContentView(web)
        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl(url)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (web.canGoBack()) web.goBack() else finish() }
        })
    }

    /**
     * Smart-ID / Mobiil-ID / банки открываются по «универсальной» https-ссылке или intent://.
     * WebView сам приложения не запускает, поэтому такие ссылки отдаём системе:
     * если на телефоне есть приложение для ссылки, открывается оно, иначе страница грузится тут же.
     */
    private fun handleLink(view: WebView, u: Uri): Boolean {
        when (u.scheme) {
            "https", "http" -> {
                if (u.host in START_HOSTS) return false
                val i = Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)
                if (Build.VERSION.SDK_INT >= 30) {
                    i.addFlags(Intent.FLAG_ACTIVITY_REQUIRE_NON_BROWSER)
                    return try { startActivity(i); true } catch (_: ActivityNotFoundException) { false }
                }
                // Android 10 и старше: только если ссылку берёт не браузер
                val ri = packageManager.resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY)
                val pkg = ri?.activityInfo?.packageName ?: return false
                if (pkg == "android" || isBrowser(pkg)) return false
                return try { startActivity(i); true } catch (_: Exception) { false }
            }
            "intent" -> {
                return try {
                    val i = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME)
                    i.addCategory(Intent.CATEGORY_BROWSABLE); i.component = null; i.selector = null
                    try { startActivity(i) } catch (_: ActivityNotFoundException) {
                        i.getStringExtra("browser_fallback_url")?.let { view.loadUrl(it) }
                            ?: i.`package`?.let { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$it"))) }
                    }
                    true
                } catch (_: Exception) { true }
            }
            else -> {
                try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) {}
                return true
            }
        }
    }

    private fun isBrowser(pkg: String): Boolean {
        val probe = Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/")).addCategory(Intent.CATEGORY_BROWSABLE)
        return packageManager.queryIntentActivities(probe, PackageManager.MATCH_ALL).any { it.activityInfo.packageName == pkg }
    }

    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); web.saveState(out) }
    override fun onPause() { super.onPause(); CookieManager.getInstance().flush() }

    companion object {
        private val START_HOSTS = setOf("ekool.eu", "www.ekool.eu", "tahvel.edu.ee")
        fun isAllowedStart(url: String): Boolean {
            val u = Uri.parse(url)
            return u.scheme == "https" && u.host in START_HOSTS
        }
    }
}

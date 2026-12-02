package ee.mreal.uroki

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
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
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val u = request.url
                    if (u.scheme == "https") return false // вход через HarID / Smart-ID / ID-карту идёт по разным сайтам
                    try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) {}
                    return true
                }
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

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
    @Volatile private var host: String? = null
    private var sync = false
    private val syncJs by lazy { runCatching { assets.open("web/tahvel-sync.js").bufferedReader().readText() }.getOrDefault("") }

    /** Приём данных из окна Tahvel (только со страниц tahvel.edu.ee). */
    inner class TahvelPort {
        @android.webkit.JavascriptInterface
        fun save(json: String) {
            if (host != "tahvel.edu.ee") return
            val o = runCatching { org.json.JSONObject(json) }.getOrNull() ?: return
            val repo = Repo(this@DiaryActivity)
            if (o.optString("status") == "ok") {
                repo.file("tahvel.json").writeText(json)
                if (sync) runOnUiThread {
                    android.widget.Toast.makeText(this@DiaryActivity, "Tahvel: обновлено", android.widget.Toast.LENGTH_SHORT).show()
                    finish()
                }
            } else {
                repo.file("tahvel_status.json").writeText(json)
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val cb = intent.data?.toString()?.takeIf { isTaraCallback(it) }
        val url = intent.getStringExtra("url") ?: cb ?: return finish()
        sync = intent.getBooleanExtra("sync", false)
        if (!isAllowedStart(url) && cb == null) return finish()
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
                override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) { host = Uri.parse(url).host }
                override fun onPageFinished(view: WebView, url: String) {
                    CookieManager.getInstance().flush()
                    host = Uri.parse(url).host
                    if (host == "tahvel.edu.ee" && syncJs.isNotEmpty()) view.evaluateJavascript(syncJs, null)
                }
            }
            webChromeClient = WebChromeClient()
            if (Uri.parse(url).host == "tahvel.edu.ee") addJavascriptInterface(TahvelPort(), "UrokiTahvel")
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
                // свои страницы входа остаются в окне (иначе ссылка tara.ria.ee вернулась бы к нам же)
                if (u.host in START_HOSTS || u.host == "tara.ria.ee" || (u.host ?: "").endsWith("harid.ee")) return false
                val i = Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)
                if (Build.VERSION.SDK_INT >= 30) {
                    i.addFlags(Intent.FLAG_ACTIVITY_REQUIRE_NON_BROWSER)
                    val isSid = (u.host ?: "").contains("smart-id")
                    if (isSid && !taraLinkAllowed()) { askTaraLink { try { startActivity(i) } catch (_: Exception) {} }; return true }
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

    /** Возврат из приложения Smart-ID: продолжаем вход в этом же окне (та же сессия). */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val u = intent.data?.toString() ?: return
        if (isTaraCallback(u) && ::web.isInitialized) web.loadUrl(u)
    }

    /** Разрешена ли ссылка tara.ria.ee для «Уроков» (Android 12+ требует разрешения пользователя). */
    private fun taraLinkAllowed(): Boolean {
        if (Build.VERSION.SDK_INT < 31) return true
        return try {
            val m = getSystemService(android.content.pm.verify.domain.DomainVerificationManager::class.java)
            val st = m.getDomainVerificationUserState(packageName) ?: return true
            val s = st.hostToStateMap["tara.ria.ee"]
            s == android.content.pm.verify.domain.DomainVerificationUserState.DOMAIN_STATE_SELECTED ||
                s == android.content.pm.verify.domain.DomainVerificationUserState.DOMAIN_STATE_VERIFIED
        } catch (_: Exception) { true }
    }

    private fun askTaraLink(then: () -> Unit) {
        android.app.AlertDialog.Builder(this)
            .setTitle("Один раз: разреши вход через Smart-ID")
            .setMessage("После подтверждения в Smart-ID телефон должен вернуть тебя в «Уроки», а не в Chrome — иначе вход не пройдёт.\n\n" +
                "Нажми «Открыть настройки» → «Открывать по умолчанию» → «Добавить ссылку» → отметь tara.ria.ee. Потом вернись и войди снова.")
            .setPositiveButton("Открыть настройки") { _, _ ->
                try {
                    startActivity(Intent(android.provider.Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS, Uri.parse("package:$packageName")))
                } catch (_: Exception) {
                    startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
                }
            }
            .setNegativeButton("Всё равно открыть Smart-ID") { _, _ -> then() }
            .show()
    }

    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); web.saveState(out) }
    override fun onPause() { super.onPause(); CookieManager.getInstance().flush() }

    companion object {
        private val START_HOSTS = setOf("ekool.eu", "www.ekool.eu", "tahvel.edu.ee")
        fun isTaraCallback(url: String): Boolean {
            val u = Uri.parse(url)
            return u.scheme == "https" && u.host == "tara.ria.ee" && (u.path ?: "").startsWith("/auth/sid/web2app/callback")
        }
        fun isAllowedStart(url: String): Boolean {
            val u = Uri.parse(url)
            return u.scheme == "https" && u.host in START_HOSTS
        }
    }
}

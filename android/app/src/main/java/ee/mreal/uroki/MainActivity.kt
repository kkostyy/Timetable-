package ee.mreal.uroki

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.WindowCompat
import androidx.webkit.WebViewAssetLoader
import java.util.concurrent.Executors

class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var repo: Repo
    private val io = Executors.newFixedThreadPool(3)
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val pickImage = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCallback?.onReceiveValue(if (uri != null) arrayOf(uri) else null)
        fileCallback = null
    }
    private val askNotif = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    @SuppressLint("SetJavaScriptEnabled")
    @Volatile private var editWidget = -1

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val id = intent.getIntExtra("editWidget", -1)
        if (id >= 0 && ::web.isInitialized) web.evaluateJavascript("window.__editWidget&&window.__editWidget($id)", null)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        editWidget = intent.getIntExtra("editWidget", -1)
        repo = Repo(this)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web = WebView(this).apply {
            setBackgroundColor(Color.parseColor(if (systemLight()) "#F3F4F6" else "#101114"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            addJavascriptInterface(Bridge(), "AndroidBridge")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
                    loader.shouldInterceptRequest(request.url)

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (request.url.host == "appassets.androidplatform.net") return false
                    startActivity(Intent(Intent.ACTION_VIEW, request.url))
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                    fileCallback?.onReceiveValue(null)
                    fileCallback = cb
                    pickImage.launch("image/*")
                    return true
                }
            }
        }
        setContentView(web)
        web.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("(function(){var s=document.getElementById('sheet');if(s&&!s.hidden){s.hidden=true;return 1}return window.__back?window.__back():0})()") {
                    if (it != "1") finish()
                }
            }
        })

        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) askNotif.launch(Manifest.permission.POST_NOTIFICATIONS)

        UpdateWorker.schedule(this)
    }

    override fun onResume() {
        super.onResume()
        if (::web.isInitialized) web.evaluateJavascript("window.__tahvelUpdated&&window.__tahvelUpdated()", null)
    }

    override fun onPause() {
        super.onPause()
        LessonWidget.updateAll(this)
    }

    private fun systemLight(): Boolean {
        val mode = resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK
        return mode != android.content.res.Configuration.UI_MODE_NIGHT_YES
    }

    inner class Bridge {
        @JavascriptInterface
        fun isLightMode(): Boolean = systemLight()

        @JavascriptInterface
        fun setLightBars(light: Boolean) {
            runOnUiThread {
                val bars = WindowCompat.getInsetsController(window, web)
                bars.isAppearanceLightStatusBars = light
                bars.isAppearanceLightNavigationBars = light
            }
        }

        @JavascriptInterface
        fun post(id: String, url: String, body: String) {
            io.execute {
                val (ok, text) = try {
                    if (!Repo.isEduUrl(url)) throw IllegalArgumentException("Недопустимый адрес")
                    true to repo.post(url, body)
                } catch (e: Exception) {
                    false to (e.message ?: "Ошибка сети")
                }
                val b64 = Base64.encodeToString(text.toByteArray(), Base64.NO_WRAP)
                runOnUiThread { web.evaluateJavascript("window.__nativeResolve($id, $ok, '$b64')", null) }
            }
        }

        @JavascriptInterface
        fun saveSettings(json: String) {
            val changed = repo.settingsJson != json
            repo.settingsJson = json
            if (changed) {
                // новый класс или группа: сразу обновить виджет и подтянуть данные
                UpdateWorker.runNow(this@MainActivity)
                LessonWidget.updateAll(this@MainActivity)
            }
        }

        @JavascriptInterface
        fun shareImage(b64: String, name: String) {
            io.execute {
                try {
                    val dir = java.io.File(cacheDir, "share").apply { mkdirs() }
                    val safe = name.replace(Regex("[^A-Za-z0-9._-]"), "_").ifBlank { "uroki.png" }
                    val f = java.io.File(dir, safe)
                    f.writeBytes(Base64.decode(b64, Base64.DEFAULT))
                    val uri = androidx.core.content.FileProvider.getUriForFile(this@MainActivity, "$packageName.share", f)
                    val send = Intent(Intent.ACTION_SEND).setType("image/png")
                        .putExtra(Intent.EXTRA_STREAM, uri)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    runOnUiThread { startActivity(Intent.createChooser(send, null)) }
                } catch (_: Exception) {}
            }
        }

        /** Файл из сайта (календарь .ics): открыть в приложении календаря, иначе «Поделиться». */
        @JavascriptInterface
        fun shareFile(b64: String, name: String, mime: String) {
            io.execute {
                try {
                    val dir = java.io.File(cacheDir, "share").apply { mkdirs() }
                    val safe = name.replace(Regex("[^A-Za-z0-9._-]"), "_").ifBlank { "uroki.ics" }
                    val f = java.io.File(dir, safe)
                    f.writeBytes(Base64.decode(b64, Base64.DEFAULT))
                    val uri = androidx.core.content.FileProvider.getUriForFile(this@MainActivity, "$packageName.share", f)
                    val type = mime.takeIf { Regex("^[a-z]+/[a-z0-9.+-]+$").matches(it) } ?: "application/octet-stream"
                    val view = Intent(Intent.ACTION_VIEW).setDataAndType(uri, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    val send = Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    runOnUiThread {
                        try { startActivity(Intent.createChooser(view, null).putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf<android.os.Parcelable>(send))) }
                        catch (_: Exception) { startActivity(Intent.createChooser(send, null)) }
                    }
                } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun getTahvel(): String = repo.file("tahvel.json").takeIf { it.exists() }?.readText() ?: ""

        @JavascriptInterface
        fun getTahvelStatus(): String = repo.file("tahvel_status.json").takeIf { it.exists() }?.readText() ?: ""

        @JavascriptInterface
        fun syncTahvel() {
            runOnUiThread {
                startActivity(Intent(this@MainActivity, DiaryActivity::class.java)
                    .putExtra("url", "https://tahvel.edu.ee/").putExtra("sync", true))
            }
        }

        @JavascriptInterface
        fun copyText(text: String) {
            runOnUiThread {
                val cm = getSystemService(android.content.ClipboardManager::class.java)
                cm.setPrimaryClip(android.content.ClipData.newPlainText("Uroki", text))
            }
        }

        @JavascriptInterface
        fun openDiary(url: String) {
            if (!DiaryActivity.isAllowedStart(url)) return
            runOnUiThread { startActivity(Intent(this@MainActivity, DiaryActivity::class.java).putExtra("url", url)) }
        }

        /** Виджеты на экране для конструктора: [{id, kind}], kind — форма из WidgetArt.kindOf. */
        @JavascriptInterface
        fun getWidgets(): String = org.json.JSONArray(LessonWidget.placed(this@MainActivity).map { (id, kind) ->
            org.json.JSONObject().put("id", id).put("kind", kind)
        }).toString()

        /** Какой виджет открыть в конструкторе (пришли из «Настроить виджет» на экране), -1 — никакой. */
        @JavascriptInterface
        fun takeEditWidget(): Int { val v = editWidget; editWidget = -1; return v }

        /** Режим ожидания: экран не гаснет, телефон лёжа, без панелей системы. */
        @JavascriptInterface
        fun standby(on: Boolean) {
            runOnUiThread {
                val ctl = WindowCompat.getInsetsController(window, window.decorView)
                if (on) {
                    window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                    ctl.systemBarsBehavior = androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    ctl.hide(androidx.core.view.WindowInsetsCompat.Type.systemBars())
                } else {
                    window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                    ctl.show(androidx.core.view.WindowInsetsCompat.Type.systemBars())
                }
            }
        }

        @JavascriptInterface
        fun setBackground(json: String) {
            io.execute {
                repo.saveBackgrounds(json)
                LessonWidget.updateAll(this@MainActivity)
            }
        }
    }
}

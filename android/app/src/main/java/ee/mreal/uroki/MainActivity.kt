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
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        repo = Repo(this)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#2a1d0c"))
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
                web.evaluateJavascript("(function(){var s=document.getElementById('sheet');if(s&&!s.hidden){s.hidden=true;return 1}return 0})()") {
                    if (it != "1") finish()
                }
            }
        })

        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) askNotif.launch(Manifest.permission.POST_NOTIFICATIONS)

        UpdateWorker.schedule(this)
    }

    override fun onPause() {
        super.onPause()
        LessonWidget.updateAll(this)
    }

    inner class Bridge {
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
        fun openDiary(url: String) {
            if (!DiaryActivity.isAllowedStart(url)) return
            runOnUiThread { startActivity(Intent(this@MainActivity, DiaryActivity::class.java).putExtra("url", url)) }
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

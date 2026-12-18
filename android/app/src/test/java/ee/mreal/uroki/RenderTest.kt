package ee.mreal.uroki

import android.graphics.Bitmap
import androidx.test.core.app.ApplicationProvider
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class RenderTest {
    @Test fun localizedLabels() {
        val today = java.time.LocalDate.now()
        val en = WidgetLabels("en")
        val et = WidgetLabels("et")
        org.junit.Assert.assertEquals("Tomorrow", en.dayLabel(today.plusDays(1).toString()))
        org.junit.Assert.assertEquals("Täna", et.dayLabel(today.toString()))
        org.junit.Assert.assertEquals("lesson", en.lessons(1))
        org.junit.Assert.assertEquals("tundi", et.lessons(2))
        org.junit.Assert.assertEquals("уроков", WidgetLabels("ru").lessons(11))
        org.junit.Assert.assertEquals("ru", WidgetArt.Cfg.from(org.json.JSONObject()).lang)
    }

    @Test fun settingsPrecedence() {
        val settings = org.json.JSONObject("""{"widget":{"style":"clean","per":{"large":{"style":"graphite","radius":20},"tall":{"font":"mono"}},"inst":{"2":{"radius":12}}}}""")
        val cfg = WidgetArt.Cfg.from(settings, "tall", 2)
        org.junit.Assert.assertEquals("graphite", cfg.style)
        org.junit.Assert.assertEquals("mono", cfg.font)
        org.junit.Assert.assertEquals(12f, cfg.radius, 0f)
        org.junit.Assert.assertEquals(20f, WidgetArt.Cfg.from(settings, "tall").radius, 0f)
        org.junit.Assert.assertEquals("clean", WidgetArt.Cfg.from(settings, "medium").style)
    }

    @Test fun render() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val repo = Repo(ctx)
        val now = System.currentTimeMillis()
        val today = java.time.LocalDate.now().toString()
        val tom = java.time.LocalDate.now().plusDays(1).toString()
        fun L(p: String, s: Long, e: Long, sub: String, room: String, date: String = today, ch: Boolean = false, rm: Boolean = false): Lesson {
            fun hm(t: Long) = java.text.SimpleDateFormat("H:mm").format(java.util.Date(t))
            return Lesson(date, s, e, hm(s), hm(e), p, mutableListOf(sub), mutableListOf(room), changed = ch, removed = rm)
        }
        val m = 60_000L
        val prev = L("1", now - 162 * m, now - 72 * m, "Programmeerimine II", "A-214")
        val cur = L("2", now - 62 * m, now + 28 * m, "Andmebaasisüsteemid", "B-105")
        val n3 = L("3", now + 58 * m, now + 148 * m, "Geograafia", "C-302", ch = true)
        val n4 = L("4", now + 158 * m, now + 248 * m, "Kehakultuur", "Спортзал")
        val t1 = L("1", now + 20 * 60 * m, now + 21 * 60 * m, "Programmeerimine II", "A-214", tom)
        val t2 = L("2", now + 21 * 60 * m, now + 22 * 60 * m, "Andmebaasisüsteemid", "B-105", tom)
        val day = listOf(prev, cur, n3, n4)
        val st = State(true, cur, 1, day, listOf(n3, n4))
        val info = WidgetArt.Info(st, null, listOf(t1, t2), "Завтра", { if (it == today) "Сегодня" else "Завтра" }, emptyList(), day + listOf(t1, t2))
        val out = File(System.getProperty("renderOut") ?: "/tmp/render").apply { mkdirs() }
        val cases = listOf(
            Triple("agenda_m", """{"style":"forest","tl":"none","tr":"none","table":"agenda"}""", 340f to 160f),
            Triple("agenda_l", """{"style":"forest","tl":"lesson","tr":"ring","table":"agenda"}""", 340f to 360f),
            Triple("pribor_l", """{"style":"pribor","tl":"ring","tr":"day","table":"week"}""", 340f to 360f),
            Triple("route_m", """{"style":"clean","tl":"route","tr":"countdown","table":"none","count":"day"}""", 340f to 160f),
            Triple("l22", """{"style":"pribor","tl":"ring","tr":"day","table":"avg","t2":"week"}""", 340f to 360f),
            Triple("l13", """{"style":"light","tl":"lesson","tr":"none","table":"next","t2":"stats","t3":"avg"}""", 340f to 360f),
            Triple("small", """{"style":"pribor","tl":"ring","tr":"none","table":"none"}""", 160f to 160f),
        )
        val sizes = listOf(160f to 160f, 340f to 160f, 340f to 270f, 340f to 360f, 160f to 360f, 340f to 80f, 110f to 50f, 290f to 190f, 480f to 220f, 210f to 410f)
        val matrix = widgetPresets.flatMap { (name, config) ->
            sizes.map { size -> Triple("${name}_${size.first.toInt()}x${size.second.toInt()}", config, size) }
        }
        val localized = listOf("et", "en").flatMap { language ->
            widgetPresets.map { (name, config) -> Triple("${language}_$name", config, 340f to 360f) }
        }
        for ((name, w, sz) in cases + matrix + localized) {
            val language = name.substringBefore("_").takeIf { it == "et" || it == "en" } ?: "ru"
            repo.settingsJson = """{"lang":"$language","classId":"x","widget":$w,"widgetStats":{"avg":"3,76","miss":"2,4 %","missSub":"10 из 412"},"widgetAvg":[3.4,3.5,3.45,3.6,3.55,3.62,3.7,3.68,3.74,3.76]}"""
            val labels = WidgetLabels(language)
            val translated = if (language == "ru") info else WidgetArt.Info(
                st, null, info.nextDay, labels.dayLabel(tom), labels::dayLabel, emptyList(), day + listOf(t1, t2)
            )
            val bmp = WidgetArt.render(ctx, repo, translated, sz.first, sz.second, now)
            org.junit.Assert.assertTrue(name, bmp.width > 0 && bmp.height > 0)
            org.junit.Assert.assertTrue(name, android.graphics.Color.alpha(bmp.getPixel(bmp.width / 2, bmp.height / 2)) > 0)
            File(out, "$name.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }
}

internal val widgetPresets = listOf(
    "tiles" to """{"design":"tiles"}""",
    "calendar" to """{"design":"calendar"}""",
    "dots" to """{"design":"dots"}""",
    "graphite" to """{"style":"graphite","cards":"outline"}""",
    "tide" to """{"style":"ocean","background":"rings","tl":"day","progress":"thin","table":"bells"}""",
    "focus" to """{"style":"neon","background":"halo","tl":"countdown","tr":"none","table":"days","cards":"outline"}""",
    "atlas" to """{"style":"mint","tl":"route","tr":"none","table":"week"}""",
    "poster" to """{"style":"sunset","font":"serif","tr":"none","table":"none"}""",
    "balance" to """{"style":"light","tl":"day","tr":"none","table":"stats","t2":"avg"}""",
)

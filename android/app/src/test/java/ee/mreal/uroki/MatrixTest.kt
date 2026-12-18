package ee.mreal.uroki

import android.graphics.Bitmap
import androidx.test.core.app.ApplicationProvider
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Все наборы × размеры × ситуации — картинки в /tmp/matrix для просмотра. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [30])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MatrixTest {
    @Test fun matrix() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val repo = Repo(ctx)
        val m = 60_000L
        val day0 = java.time.LocalDate.now()
        fun at(h: Int, mi: Int, d: Long = 0) = day0.plusDays(d).atTime(h, mi).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
        fun L(p: String, s: Long, e: Long, sub: String, room: String, d: Long = 0, ch: Boolean = false): Lesson {
            fun hm(t: Long) = java.text.SimpleDateFormat("H:mm").format(java.util.Date(t))
            return Lesson(day0.plusDays(d).toString(), s, e, hm(s), hm(e), p, mutableListOf(sub), mutableListOf(room), changed = ch)
        }
        val day = listOf(
            L("1", at(9, 0), at(10, 0), "Классный час", "M-B123"),
            L("2", at(10, 15), at(11, 45), "Физика", "M-B131", ch = true),
            L("3", at(12, 0), at(15, 15), "Andmebaasisüsteemid", "M-E10"),
            L("4", at(15, 30), at(17, 0), "Programmeerimine", "M-E07"),
        )
        val tom = listOf(L("1", at(8, 30, 1), at(10, 0, 1), "Английский", "M-A201", 1), L("2", at(10, 15, 1), at(11, 45, 1), "Математика", "M-B110", 1))
        val week = day + tom + listOf(L("1", at(9, 0, 2), at(10, 30, 2), "Эстонский язык", "M-C1", 2))
        // ситуации: ночь перед уроками и середина 3-го урока
        val scen = listOf("night" to at(1, 55), "now" to at(13, 20))
        val configs = listOf(
            "classic" to """{"style":"clean","tl":"lesson","tr":"ring","table":"next"}""",
            "pribor" to """{"style":"pribor","tl":"ring","tr":"day","table":"week"}""",
            "doroga" to """{"style":"clean","tl":"route","tr":"countdown","table":"next"}""",
            "ucheba" to """{"style":"paper","tl":"lesson","tr":"ring","table":"avg","count":"day"}""",
            "agenda" to """{"style":"forest","tl":"none","tr":"none","table":"agenda"}""",
            "l22" to """{"style":"board","tl":"lesson","tr":"countdown","table":"bells","t2":"stats"}""",
            "l13" to """{"style":"light","tl":"day","tr":"none","table":"next","t2":"days","t3":"avg"}""",
        ) + widgetPresets
        val sizes = listOf(160f to 160f, 280f to 150f, 340f to 170f, 280f to 300f, 340f to 380f, 170f to 380f, 340f to 90f)
        val out = File("/tmp/matrix").apply { mkdirs() }
        for ((sn, now) in scen) {
            val idx = day.indexOfFirst { it.end > now }
            val l = day[idx]
            val st = State(l.start <= now, l, idx, day, day.drop(idx + 1))
            val info = WidgetArt.Info(st, null, tom, "Завтра", { if (it == day0.toString()) "Сегодня" else "Завтра" },
                listOf(Triple("1", "9:00", "10:00"), Triple("2", "10:15", "11:45"), Triple("3", "12:00", "13:30"), Triple("4", "13:45", "15:15"), Triple("5", "15:30", "17:00")), week)
            for ((cn, w) in configs) for ((wd, ht) in sizes) {
                repo.settingsJson = """{"classId":"x","widget":$w,"widgetStats":{"avg":"3,76","miss":"2,4 %","missSub":"10 из 412"},"widgetAvg":[3.4,3.5,3.45,3.6,3.55,3.62,3.7,3.68,3.74,3.76]}"""
                val bmp = WidgetArt.render(ctx, repo, info, wd, ht, now)
                org.junit.Assert.assertTrue("$sn $cn $wd × $ht", android.graphics.Color.alpha(bmp.getPixel(bmp.width / 2, bmp.height / 2)) > 0)
                File(out, "${sn}_${cn}_${wd.toInt()}x${ht.toInt()}.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
            }
        }
    }
}

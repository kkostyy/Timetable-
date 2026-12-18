package ee.mreal.uroki

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Typeface
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.StrikethroughSpan
import android.text.style.StyleSpan
import android.widget.RemoteViews
import java.time.DayOfWeek
import java.time.LocalDate

/** Виджет «Уроки на неделю»: пять колонок Пн–Пт, сегодня подсвечено, замены цветом. */
class WeekWidget : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        ids.forEach { update(ctx, mgr, it) }
    }

    companion object {
        private val COLS = intArrayOf(R.id.c0, R.id.c1, R.id.c2, R.id.c3, R.id.c4)
        private val DAYS = intArrayOf(R.id.d0, R.id.d1, R.id.d2, R.id.d3, R.id.d4)
        private val BODY = intArrayOf(R.id.b0, R.id.b1, R.id.b2, R.id.b3, R.id.b4)
        private val SHORT = mapOf("ru" to listOf("ПН", "ВТ", "СР", "ЧТ", "ПТ"), "et" to listOf("E", "T", "K", "N", "R"), "en" to listOf("MON", "TUE", "WED", "THU", "FRI"))

        fun updateAll(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx)
            mgr.getAppWidgetIds(ComponentName(ctx, WeekWidget::class.java)).forEach { update(ctx, mgr, it) }
        }

        fun update(ctx: Context, mgr: AppWidgetManager, id: Int) {
            val repo = Repo(ctx)
            val t = repo.theme
            val v = RemoteViews(ctx.packageName, R.layout.widget_week)
            val bg = repo.file("bg_large.jpg")
            if (bg.exists()) android.graphics.BitmapFactory.decodeFile(bg.path)?.let { v.setImageViewBitmap(R.id.bg, it) }
            v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(ctx, 1, Intent(ctx, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))

            val lang = repo.settings.optString("lang", "ru").ifBlank { "ru" }
            val cid = repo.classId
            val base = repo.cachedBase()
            val cur = cid?.let { repo.cachedCurrent(it) }
            val today = LocalDate.now()
            // в выходные показываем следующую неделю
            val monday = if (today.dayOfWeek >= DayOfWeek.SATURDAY) today.with(DayOfWeek.MONDAY).plusWeeks(1) else today.with(DayOfWeek.MONDAY)
            val title = when (lang) { "et" -> "Nädal"; "en" -> "Week"; else -> "Неделя" }
            val cls = repo.settings.optString("className")
            v.setTextViewText(R.id.title, if (cls.isBlank()) title else "$title · $cls")
            v.setTextColor(R.id.title, t.text)
            if (cid == null || base == null || cur == null) {
                if (cid != null) UpdateWorker.runNow(ctx)
                for (i in 0 until 5) { v.setTextViewText(DAYS[i], ""); v.setTextViewText(BODY[i], "") }
                v.setTextViewText(BODY[0], when (lang) { "et" -> "Ava rakendus"; "en" -> "Open the app"; else -> "Открой приложение" })
                v.setTextColor(BODY[0], t.muted)
                mgr.updateAppWidget(id, v); return
            }
            val lessons = repo.lessons(base, cid, cur.items).filter { !it.isBreak }.groupBy { it.date }
            val now = System.currentTimeMillis()
            for (i in 0 until 5) {
                val date = monday.plusDays(i.toLong())
                val ds = date.toString()
                val isToday = date == today
                v.setTextViewText(DAYS[i], "${SHORT[lang]?.get(i) ?: SHORT["ru"]!![i]} ${date.dayOfMonth}")
                v.setTextColor(DAYS[i], if (isToday) t.onAccent else t.muted)
                v.setInt(COLS[i], "setBackgroundResource", if (isToday) R.drawable.week_today else R.drawable.week_col)
                if (isToday && android.os.Build.VERSION.SDK_INT >= 31)
                    v.setColorStateList(COLS[i], "setBackgroundTintList", android.content.res.ColorStateList.valueOf(t.accent))
                val day = lessons[ds].orEmpty()
                val sb = SpannableStringBuilder()
                val ink = if (isToday) t.onAccent else t.text
                val dim = if (isToday) t.onAccent else t.muted
                for (l in day) {
                    if (sb.isNotEmpty()) sb.append("\n")
                    val s0 = sb.length
                    sb.append(l.startText)
                    sb.setSpan(ForegroundColorSpan(dim), s0, sb.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    sb.append(" ")
                    val n0 = sb.length
                    sb.append(if (l.subject.length > 14) l.subject.take(13) + "…" else l.subject)
                    if (l.room.isNotBlank()) sb.append(" ").append(l.room.substringAfterLast('-').take(5))
                    val color = if (l.changed && !isToday) t.accent else ink
                    sb.setSpan(ForegroundColorSpan(color), n0, sb.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    if (l.removed) sb.setSpan(StrikethroughSpan(), n0, sb.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    if (isToday && l.start <= now && now < l.end || (l.changed && !l.removed)) sb.setSpan(StyleSpan(Typeface.BOLD), n0, sb.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                }
                if (day.isEmpty()) sb.append("—")
                v.setTextViewText(BODY[i], sb)
                v.setTextColor(BODY[i], ink)
            }
            mgr.updateAppWidget(id, v)
        }
    }
}

package ee.mreal.uroki

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews

/**
 * Виджет «Следующий урок» из конструктора (Настройки → Виджет).
 * Подстраивается под размер: полоска, 2×2, 4×2, высокий 2×4, 4×4 — рисует WidgetArt.
 */
class LessonWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        updateBatch(ctx, mgr, ids)
        scheduleTick(ctx)
    }

    override fun onAppWidgetOptionsChanged(ctx: Context, mgr: AppWidgetManager, id: Int, newOptions: Bundle) {
        update(ctx, mgr, id)
        scheduleTick(ctx)
    }

    override fun onEnabled(ctx: Context) {
        UpdateWorker.schedule(ctx)
        UpdateWorker.runNow(ctx)
    }

    override fun onReceive(ctx: Context, intent: Intent) {
        super.onReceive(ctx, intent)
        if (intent.action == ACTION_TICK) updateAll(ctx)
    }

    companion object {
        const val ACTION_TICK = "ee.mreal.uroki.TICK"

        fun updateAll(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx)
            updateBatch(ctx, mgr, mgr.getAppWidgetIds(ComponentName(ctx, LessonWidget::class.java)))
            WeekWidget.updateAll(ctx)
            scheduleTick(ctx)
        }

        private fun dimensions(ctx: Context, options: Bundle): Pair<Int, Int> {
            val landscape = ctx.resources.configuration.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE
            val widthKey = if (landscape) AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH else AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH
            val heightKey = if (landscape) AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT
            val width = options.getInt(widthKey).takeIf { it > 0 } ?: 320
            val height = options.getInt(heightKey).takeIf { it > 0 } ?: 170
            return width to height
        }

        fun placed(ctx: Context): List<Pair<Int, String>> {
            val mgr = AppWidgetManager.getInstance(ctx)
            return mgr.getAppWidgetIds(ComponentName(ctx, LessonWidget::class.java)).map { id ->
                val (w, h) = dimensions(ctx, mgr.getAppWidgetOptions(id))
                id to WidgetArt.kindOf(w.toFloat(), h.toFloat())
            }
        }

        fun update(ctx: Context, mgr: AppWidgetManager, id: Int) = updateBatch(ctx, mgr, intArrayOf(id))

        private fun updateBatch(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
            if (ids.isEmpty()) return
            val repo = Repo(ctx)
            val snapshot = info(ctx, repo)
            val now = System.currentTimeMillis()
            ids.forEach { render(ctx, mgr, it, repo, snapshot, now) }
        }

        private fun render(ctx: Context, mgr: AppWidgetManager, id: Int, repo: Repo, snapshot: WidgetArt.Info, now: Long) {
            val (w, h) = dimensions(ctx, mgr.getAppWidgetOptions(id))
            val v = RemoteViews(ctx.packageName, R.layout.widget_canvas)
            val frame = WidgetArt.frame(ctx, repo, snapshot, w.toFloat(), h.toFloat(), now, id)
            v.setImageViewBitmap(R.id.img, frame.bitmap)
            val t = frame.timer
            if (t != null && Build.VERSION.SDK_INT >= 31) {
                val dip = android.util.TypedValue.COMPLEX_UNIT_DIP
                v.setViewVisibility(R.id.cd, View.VISIBLE)
                v.setViewLayoutMargin(R.id.cd, RemoteViews.MARGIN_LEFT, t.x, dip)
                v.setViewLayoutMargin(R.id.cd, RemoteViews.MARGIN_TOP, t.y, dip)
                v.setTextViewTextSize(R.id.cd, dip, t.size)
                v.setTextColor(R.id.cd, t.color)
                v.setChronometer(R.id.cd, SystemClock.elapsedRealtime() + (t.target - System.currentTimeMillis()), null, true)
                v.setChronometerCountDown(R.id.cd, true)
            } else {
                v.setViewVisibility(R.id.cd, View.GONE)
            }
            v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(
                ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            ))
            mgr.updateAppWidget(id, v)
        }

        /** Всё, что нужно для отрисовки. Это главный поток: в сеть отсюда нельзя, только кэш. */
        private fun info(ctx: Context, repo: Repo): WidgetArt.Info {
            val label = WidgetLabels(repo.settings.optString("lang", "ru"))
            fun msg(a: String, b: String) = WidgetArt.Info(null, a to b, emptyList(), "", label::dayLabel)
            val id = repo.classId ?: return msg(
                label("Выбери класс", "Vali klass", "Choose a class"),
                label("Открой приложение «Уроки» и выбери класс", "Vali rakenduses oma klass", "Choose your class in the app")
            )
            val base = repo.cachedBase()
            val cur = repo.cachedCurrent(id)
            if (base == null || cur == null) {
                UpdateWorker.runNow(ctx)
                return msg(
                    label("Загружаю расписание…", "Laadin tunniplaani…", "Loading timetable…"),
                    label("Нужен интернет, обновится само", "Ühenda seade internetiga", "Connect to the internet to refresh")
                )
            }
            val lessons = repo.lessons(base, id, cur.items)
            val st = repo.state(lessons) ?: return msg(
                label("Уроков пока нет", "Tunde veel pole", "No upcoming lessons"),
                label("На ближайшие две недели в расписании пусто", "Järgmisel kahel nädalal tunde pole", "Nothing in the next two weeks")
            )
            val later = lessons.filter { !it.removed && !it.isBreak && it.date > st.lesson.date }
            val nd = later.firstOrNull()?.date
            val nextDay = if (nd == null) emptyList() else later.filter { it.date == nd }
            val per = base.optJSONObject("periods") ?: org.json.JSONObject()
            val bells = per.keys().asSequence().mapNotNull { k ->
                val o = per.optJSONObject(k) ?: return@mapNotNull null
                val s = o.optString("start"); val e = o.optString("end")
                if (s.isBlank() || e.isBlank()) null else Triple(o.optString("name").ifBlank { k }, s, e)
            }.sortedBy { it.second.padStart(5, '0') }.take(10).toList().ifEmpty {
                val wb = repo.settings.optJSONArray("widgetBells") ?: org.json.JSONArray()
                (0 until wb.length()).mapNotNull { i -> wb.optJSONObject(i)?.let { Triple(it.optString("name"), it.optString("s"), it.optString("e")) } }
                    .filter { it.second.isNotBlank() && it.third.isNotBlank() }.take(10)
            }
            return WidgetArt.Info(st, null, nextDay, nd?.let { label.dayLabel(it) } ?: "", label::dayLabel, bells, lessons)
        }

        /** Обновить виджет точно в начале/конце урока (без интернета, из кэша). */
        private fun scheduleTick(ctx: Context) {
            val repo = Repo(ctx)
            val id = repo.classId ?: return
            val base = repo.cachedBase() ?: return
            val cur = repo.cachedCurrent(id) ?: return
            val lessons = repo.lessons(base, id, cur.items)
            val st = repo.state(lessons) ?: return
            val boundary = (if (st.now) st.lesson.end else st.lesson.start) + 1000
            // Кольцо и отсчёт показывают минуты — тогда обновляем раз в минуту, пока до урока меньше 100 минут
            // у каждого размера свои блоки: живой хотя бы один — тикаем раз в минуту
            val settings = repo.settings
            val near = st.now || st.lesson.start - System.currentTimeMillis() < 100 * 60_000L
            val live = placed(ctx).any { (wid, kind) ->
                val cfg = WidgetArt.Cfg.from(settings, kind, wid)
                cfg.design == "tiles" || cfg.design == "calendar" || (near && (cfg.live || cfg.design == "dots"))
            }
            val nextMin = (System.currentTimeMillis() / 60_000 + 1) * 60_000 + 500
            val at = if (live) minOf(boundary, nextMin) else boundary
            val pi = PendingIntent.getBroadcast(
                ctx, 7, Intent(ctx, LessonWidget::class.java).setAction(ACTION_TICK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val am = ctx.getSystemService(AlarmManager::class.java)
            am.setAndAllowWhileIdle(AlarmManager.RTC, at, pi)
            scheduleReminder(ctx, repo, lessons)
        }

        /** Напоминание за N минут до ближайшего урока (N из настроек, 0 — выкл). */
        private fun scheduleReminder(ctx: Context, repo: Repo, lessons: List<Lesson>) {
            val mins = repo.settings.optInt("remind", 5)
            val am = ctx.getSystemService(AlarmManager::class.java)
            val intent = Intent(ctx, ReminderReceiver::class.java)
            val now = System.currentTimeMillis()
            val next = if (mins > 0) lessons.firstOrNull { !it.removed && !it.isBreak && it.start - mins * 60_000L > now } else null
            if (next != null) {
                intent.putExtra("title", "$mins мин: ${next.subject}")
                intent.putExtra("text", listOf(if (next.room.isNotBlank()) "каб. ${next.room}" else "", "${next.startText}–${next.endText}", if (next.changed) "замена" else "")
                    .filter { it.isNotBlank() }.joinToString(" · "))
            }
            val pi = PendingIntent.getBroadcast(ctx, 8, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            if (next == null) { am.cancel(pi); return }
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.start - mins * 60_000L, pi)
        }
    }
}

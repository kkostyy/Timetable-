package ee.mreal.uroki

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews

/**
 * Виджет «Следующий урок». Подстраивается под размер:
 * маленький (2×2), полоска (4×1), средний (4×2), высокий (2×4), большой (4×4) и всё между ними.
 */
class LessonWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        ids.forEach { update(ctx, mgr, it) }
        scheduleTick(ctx)
    }

    override fun onAppWidgetOptionsChanged(ctx: Context, mgr: AppWidgetManager, id: Int, newOptions: Bundle) {
        update(ctx, mgr, id)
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

        private enum class Kind(val layout: Int, val bg: String, val rows: Int) {
            SMALL(R.layout.widget_small, "small", 0),
            WIDE(R.layout.widget_wide, "wide", 0),
            MEDIUM(R.layout.widget_medium, "medium", 3),
            TALL(R.layout.widget_tall, "tall", 4),
            LARGE(R.layout.widget_large, "large", 6),
        }

        private fun kindFor(wDp: Float, hDp: Float): Kind = when {
            hDp < 100 -> Kind.WIDE
            wDp < 220 && hDp >= 250 -> Kind.TALL
            wDp < 220 -> Kind.SMALL
            hDp >= 250 -> Kind.LARGE
            else -> Kind.MEDIUM
        }

        fun updateAll(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx)
            mgr.getAppWidgetIds(ComponentName(ctx, LessonWidget::class.java)).forEach { update(ctx, mgr, it) }
            WeekWidget.updateAll(ctx)
            scheduleTick(ctx)
        }

        fun update(ctx: Context, mgr: AppWidgetManager, id: Int) {
            val data = Data.load(ctx)
            val views: RemoteViews = if (Build.VERSION.SDK_INT >= 31) {
                // Android 12+: лаунчер сам выбирает раскладку при изменении размера
                val map = linkedMapOf(
                    SizeF(110f, 50f) to build(ctx, data, Kind.WIDE),
                    SizeF(110f, 110f) to build(ctx, data, Kind.SMALL),
                    SizeF(250f, 110f) to build(ctx, data, Kind.MEDIUM),
                    SizeF(110f, 250f) to build(ctx, data, Kind.TALL),
                    SizeF(250f, 250f) to build(ctx, data, Kind.LARGE),
                )
                RemoteViews(map)
            } else {
                val o = mgr.getAppWidgetOptions(id)
                val w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250).toFloat()
                val h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110).toFloat()
                build(ctx, data, kindFor(w, h))
            }
            mgr.updateAppWidget(id, views)
        }

        /** Всё, что нужно для отрисовки, читается один раз на обновление. */
        private class Data(val repo: Repo, val state: State?, val message: Pair<String, String>?, val className: String) {
            companion object {
                fun load(ctx: Context): Data {
                    val repo = Repo(ctx)
                    val id = repo.classId ?: return Data(repo, null, "Выбери класс" to "Открой приложение «Уроки» и выбери класс", "")
                    // Это главный поток: в сеть отсюда нельзя. Нет сохранённых данных — фоновая загрузка.
                    val base = repo.cachedBase()
                    val cur = repo.cachedCurrent(id)
                    if (base == null || cur == null) {
                        UpdateWorker.runNow(ctx)
                        return Data(repo, null, "Загружаю расписание…" to "Нужен интернет, обновится само", "")
                    }
                    val st = repo.state(repo.lessons(base, id, cur.items))
                    val name = repo.settings.optString("className")
                    return if (st == null) Data(repo, null, "Уроков пока нет" to "На ближайшие две недели в расписании пусто", name)
                    else Data(repo, st, null, name)
                }
            }
        }

        private fun build(ctx: Context, d: Data, kind: Kind): RemoteViews {
            val theme = d.repo.theme
            val open = PendingIntent.getActivity(
                ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            if (d.state == null) {
                val v = RemoteViews(ctx.packageName, R.layout.widget_message)
                applyBg(ctx, d.repo, v, kind.bg)
                v.setTextViewText(R.id.title, d.message?.first ?: "")
                v.setTextViewText(R.id.message, d.message?.second ?: "")
                v.setTextColor(R.id.title, theme.text); v.setTextColor(R.id.message, theme.muted)
                v.setOnClickPendingIntent(R.id.root, open)
                return v
            }
            val st = d.state
            val l = st.lesson
            val v = RemoteViews(ctx.packageName, kind.layout)
            applyBg(ctx, d.repo, v, kind.bg)
            v.setOnClickPendingIntent(R.id.root, open)

            val header = when {
                st.now -> "СЕЙЧАС · ДО ${l.endText}"
                l.isBreak -> "ДАЛЬШЕ ПО РАСПИСАНИЮ"
                else -> "СЛЕДУЮЩИЙ УРОК"
            }
            val per = if (l.isBreak) "" else " · ${l.period}-й урок"
            val sub = if (st.now) "до ${l.endText}$per" else "${d.repo.dayLabel(l.date)}$per"

            text(v, R.id.header, header, theme.muted)
            text(v, R.id.subject, l.subject, theme.text)
            text(v, R.id.time, "${l.startText} – ${l.endText}", theme.text)
            text(v, R.id.sub, sub, theme.muted)
            val nowTile = st.now
            icon(ctx, v, R.id.icon, l.icon, if (nowTile) theme.onAccent else theme.onBrown)
            chip(v, R.id.chipRoom, if (l.room.isNotBlank()) "каб. ${l.room}" else null)
            chip(v, R.id.chipChanged, if (l.changed) "замена" else null)
            v.setTextColor(R.id.chipRoom, theme.text)
            v.setTextColor(R.id.chipChanged, theme.onAccent)
            if (Build.VERSION.SDK_INT >= 31) {
                v.setColorStateList(R.id.iconBox, "setBackgroundTintList", ColorStateList.valueOf(if (nowTile) theme.accent else theme.brown))
                v.setColorStateList(R.id.chipRoom, "setBackgroundTintList", ColorStateList.valueOf(theme.card2))
                v.setColorStateList(R.id.chipChanged, "setBackgroundTintList", ColorStateList.valueOf(theme.accent))
                if (kind.rows > 0) v.setColorStateList(R.id.panel, "setBackgroundTintList", ColorStateList.valueOf(theme.card2))
            }

            if (kind != Kind.WIDE) {
                val dots = st.day.indices.joinToString("") { i -> if (i == st.index) "━" else if (i < st.index) "●" else "○" }
                text(v, R.id.dots, dots, theme.accent)
            }
            if (kind.rows > 0) {
                v.setTextColor(R.id.nextLabel, theme.muted)
                v.setTextColor(R.id.nextEmpty, theme.text)
                v.setViewVisibility(R.id.nextEmpty, if (st.rest.isEmpty()) View.VISIBLE else View.GONE)
                val rows = listOf(
                    Triple(R.id.n1, R.id.n1Icon, R.id.n1Name to R.id.n1Meta),
                    Triple(R.id.n2, R.id.n2Icon, R.id.n2Name to R.id.n2Meta),
                    Triple(R.id.n3, R.id.n3Icon, R.id.n3Name to R.id.n3Meta),
                    Triple(R.id.n4, R.id.n4Icon, R.id.n4Name to R.id.n4Meta),
                    Triple(R.id.n5, R.id.n5Icon, R.id.n5Name to R.id.n5Meta),
                    Triple(R.id.n6, R.id.n6Icon, R.id.n6Name to R.id.n6Meta),
                ).take(kind.rows)
                rows.forEachIndexed { i, (row, ic, tv) ->
                    val n = st.rest.getOrNull(i)
                    v.setViewVisibility(row, if (n == null) View.GONE else View.VISIBLE)
                    if (n != null) {
                        icon(ctx, v, ic, n.icon, theme.accent)
                        text(v, tv.first, n.subject + if (n.changed) "  · замена" else "", theme.text)
                        text(v, tv.second, n.startText + if (n.room.isNotBlank()) " · каб. ${n.room}" else "", theme.muted)
                    }
                }
            }
            return v
        }

        private fun text(v: RemoteViews, id: Int, s: String, color: Int) {
            v.setTextViewText(id, s)
            v.setTextColor(id, color)
        }

        private fun chip(v: RemoteViews, id: Int, s: String?) {
            v.setViewVisibility(id, if (s == null) View.GONE else View.VISIBLE)
            if (s != null) v.setTextViewText(id, s)
        }

        private fun icon(ctx: Context, v: RemoteViews, id: Int, name: String, color: Int) {
            var res = ctx.resources.getIdentifier("ic_s_$name", "drawable", ctx.packageName)
            if (res == 0) res = R.drawable.ic_s_book
            v.setImageViewResource(id, res)
            v.setInt(id, "setColorFilter", color)
        }

        private fun applyBg(ctx: Context, repo: Repo, v: RemoteViews, key: String) {
            val f = repo.file("bg_$key.jpg")
            if (!f.exists()) return
            val opts = BitmapFactory.Options().apply {
                inSampleSize = 1
                inPreferredConfig = Bitmap.Config.RGB_565
            }
            BitmapFactory.decodeFile(f.path, opts)?.let { v.setImageViewBitmap(R.id.bg, it) }
        }

        /** Обновить виджет точно в начале/конце урока (без интернета, из кэша). */
        private fun scheduleTick(ctx: Context) {
            val repo = Repo(ctx)
            val id = repo.classId ?: return
            val base = repo.cachedBase() ?: return
            val cur = repo.cachedCurrent(id) ?: return
            val st = repo.state(repo.lessons(base, id, cur.items)) ?: return
            val at = if (st.now) st.lesson.end else st.lesson.start
            val pi = PendingIntent.getBroadcast(
                ctx, 7, Intent(ctx, LessonWidget::class.java).setAction(ACTION_TICK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val am = ctx.getSystemService(AlarmManager::class.java)
            am.setAndAllowWhileIdle(AlarmManager.RTC, at + 1000, pi)
            scheduleReminder(ctx, repo, repo.lessons(base, id, cur.items))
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

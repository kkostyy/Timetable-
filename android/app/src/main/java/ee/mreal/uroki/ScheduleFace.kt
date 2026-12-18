package ee.mreal.uroki

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.text.TextPaint
import java.time.Instant
import java.time.DayOfWeek
import java.time.ZoneId
import java.time.format.TextStyle
import kotlin.math.*

/** Размеры в dp приходят от лаунчера. Палитры и пропорции совпадают с web/faces.js. */
internal class ScheduleFace(
    private val canvas: Canvas, private val cfg: WidgetArt.Cfg, private val state: State,
    private val now: Long, width: Float, height: Float, private val info: WidgetArt.Info
) {
    private val date = Instant.ofEpochMilli(now).atZone(ZoneId.systemDefault())
    private val label = WidgetLabels(cfg.lang)
    private val white = Color.rgb(250,250,250)
    private val black = Color.rgb(7,8,9)
    private val muted = Color.rgb(175,179,188)
    private val accent = cfg.accent ?: when (cfg.design) {
        "tiles" -> Color.rgb(103,189,255)
        "calendar" -> Color.rgb(197,175,255)
        else -> Color.WHITE
    }
    private val ink = if (Color.luminance(accent) > .179f) Color.BLACK else Color.WHITE
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val type = TextPaint(Paint.ANTI_ALIAS_FLAG)
    private val pad = minOf(10f, width*.045f, height*.055f)
    private val w = width - 2*pad
    private val h = height - 2*pad
    private val wide = w >= 220
    private val band = min(h, w * if (wide) .46f else 1.05f)
    private val lesson = state.lesson
    private val title = lesson.subject.ifBlank { label("Урок", "Tund", "Lesson") }
    private val time = "${lesson.startText}–${lesson.endText}"
    private val room = lesson.room.ifBlank { lesson.startText }
    private val minutes = ceil(((if (state.now) lesson.end else lesson.start) - now)/60000.0).toInt().coerceAtLeast(0)
    private val remaining = when {
        minutes < 100 -> minutes.toString()
        state.now -> lesson.endText
        else -> lesson.startText
    }
    private val caption = when {
        minutes >= 100 -> if (state.now) label("конец", "lõpp", "end") else label("начало", "algus", "start")
        state.now -> label("мин до звонка", "min kellani", "min to bell")
        else -> label("мин до урока", "min tunnini", "min to start")
    }

    private fun text(value: String, x: Float, y: Float, max: Float, size: Float,
                     color: Int = white, bold: Boolean = false, center: Boolean = false) {
        if (max < 4 || value.isEmpty()) return
        type.color = color
        type.textAlign = if (center) Paint.Align.CENTER else Paint.Align.LEFT
        type.typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
        type.textSize = size
        val length = type.measureText(value)
        if (length > max) type.textSize = maxOf(minOf(10f, size), size * (max - 1) / length)
        val fitted = if (type.measureText(value) <= max) value else {
            val available = (max - type.measureText("…")).coerceAtLeast(0f)
            value.take(type.breakText(value, true, available, null)) + "…"
        }
        canvas.drawText(fitted, x, y - (type.ascent()+type.descent())/2, type)
    }

    private fun tile(x: Float, y: Float, width: Float, height: Float, color: Int) {
        paint.color = color
        val r = minOf(cfg.radius*.72f, width*.28f, height*.28f)
        canvas.drawRoundRect(x, y, x+width, y+height, r, r, paint)
    }

    private fun dial(x: Float, y: Float, r: Float) {
        canvas.save()
        canvas.translate(x, y)
        paint.color = white
        for (i in 0 until 60) {
            val major = i % 5 == 0
            paint.alpha = if (major) 255 else 82
            paint.strokeWidth = if (major) 1.6f else .65f
            canvas.drawLine(0f, -r, 0f, -r * if (major) .84f else .94f, paint)
            canvas.rotate(6f)
        }
        paint.strokeCap = Paint.Cap.ROUND
        fun hand(angle: Double, length: Float, weight: Float, color: Int) {
            paint.color = color
            paint.strokeWidth = weight * r
            canvas.drawLine(0f, 0f, sin(angle).toFloat()*r*length, -cos(angle).toFloat()*r*length, paint)
        }
        hand((date.hour + date.minute/60.0)*PI/6, .48f, .15f, accent)
        hand(date.minute*PI/30, .74f, .1f, white)
        paint.strokeCap = Paint.Cap.BUTT
        canvas.restore()
    }

    fun draw() {
        canvas.drawColor(Color.rgb(5,5,5))
        val items = (state.rest + info.nextDay).filter { !it.isBreak && !it.removed }
        val rows = min(items.size, ((h-band)/42).toInt())
        val contentHeight = if (h < 94) h else band + min(rows*74f, h-band)
        canvas.translate(pad, pad + (h-contentHeight)/2)
        if (h < 94) {
            if (w < 148) {
                text(room, w/2, h*.32f, w-6, h*.46f, accent, true, true)
                text(time, w/2, h*.78f, w-6, h*.27f, white, center = true)
                return
            }
            val right = w*.37f
            tile(w-right, 0f, right, h, accent)
            text(room, w-right/2, h/2, right-8, h*.45f, ink, true, true)
            text(title, 6f, h*.32f, w-right-12, h*.32f, white, true)
            text(time, 6f, h*.72f, w-right-12, h*.22f, muted)
            return
        }
        when (cfg.design) {
            "tiles" -> tiles()
            "calendar" -> calendar()
            "dots" -> book()
        }
        for (i in 0 until rows) {
            val item = items[i]
            val step = (contentHeight-band)/rows
            val y = band+i*step
            paint.color = Color.rgb(50,50,54)
            canvas.drawRect(5f, y+5, w-5, y+6, paint)
            val baseline = y + step * if (wide) .55f else .32f
            text(item.startText, 6f, baseline, 48f, 13f, accent)
            val subject = if (item.date > lesson.date) "${info.nextDayLabel} · ${item.subject}" else item.subject
            text(subject, if (wide) 62f else 6f, if (wide) baseline else y+step*.75f,
                if (wide) w-148 else w-12, 14f, white, true)
            text(item.room, w-39, baseline, min(70f,w-58), 12f, if (item.changed) Color.rgb(255,136,119) else muted, center = true)
        }
    }

    private fun tiles() {
        val main = if (wide) w*.51f else w
        val mh = if (wide) band else band*.64f
        tile(0f, 0f, main, mh, accent)
        text(if (state.now) label("●  Сейчас", "●  Praegu", "●  Now") else label("↗  Дальше", "↗  Edasi", "↗  Next up"), 11f, mh*.17f, main-22, mh*.13f, ink, true)
        text(room, 10f, mh*.52f, main-20, mh*.39f, ink)
        text(title, 11f, mh*.84f, main-22, mh*.16f, ink, true)
        val x = if (wide) main+6 else 0f
        val y = if (wide) 0f else mh+5
        val side = if (wide) band*.49f else band-y
        val clock = min(side,(w-x)*.46f)
        dial(x+clock/2, y+side/2, clock*.45f)
        val left = x+clock+4
        val tw = w-left
        tile(left, y, tw, side, if (ink == Color.BLACK) Color.rgb(255,151,66) else Color.rgb(255,225,94))
        text(remaining, left+tw/2, y+side*.38f, tw-6, side*.5f, black, center = true)
        text(if (tw < 82 && minutes < 100) label("мин", "min", "min") else caption, left+tw/2, y+side*.78f, tw-6, side*.15f, black, true, true)
        if (wide) {
            tile(x, side+6, w-x, band-side-6, Color.rgb(32,33,36))
            text(time, (w+x)/2, (band+side+6)/2, w-x-12, band*.19f, center = true)
        }
    }

    private fun calendar() {
        val zone = band*.75f
        val cw = w*.52f
        val month = date.month.getDisplayName(TextStyle.FULL_STANDALONE, label.locale)
        text(if (wide) "$month / ${date.year}" else month, cw/2, zone*.1f, cw, zone*.13f, accent, true, true)
        if (wide) {
            val start = date.withDayOfMonth(1).dayOfWeek.value-1
            val total = date.toLocalDate().lengthOfMonth()
            val step = zone*.8f / ((start+total+6)/7+1)
            val row = zone*.2f+step/2
            DayOfWeek.values().forEachIndexed { i, weekday ->
                text(label.weekday(weekday),cw*(i+.5f)/7,row,cw/7,step*.57f,muted,center = true)
            }
            for (day in 1..total) {
                val i = start+day-1
                val x = cw*(i%7+.5f)/7
                val y = row+(1+i/7)*step
                val today = day == date.dayOfMonth
                if (today) {
                    paint.color = accent
                    canvas.drawCircle(x,y,step*.52f,paint)
                }
                text(day.toString(),x,y,cw/7,step*.64f,if (today) ink else white,true,true)
            }
        } else text(date.dayOfMonth.toString(),cw/2,zone*.57f,cw,zone*.54f,center = true)
        dial((w+cw)/2,zone/2,min(zone,w-cw)*.46f)
        if (wide) {
            text(title,4f,band*.89f,w*.64f,band*.12f,white,true)
            text(room,w*.83f,band*.89f,w*.32f,band*.13f,accent,true,true)
        } else {
            text(title,w/2,band*.79f,w-6,band*.09f,white,true,true)
            text(room,w/2,band*.94f,w-6,band*.125f,accent,true,true)
        }
    }

    private fun book() {
        text(remaining,4f,band*.16f,w*.35f,band*.28f,accent)
        text(caption,w*.39f,band*.105f,w*.6f,band*.1f,muted)
        text(title,w*.39f,band*.235f,w*.6f,band*.12f,white,true)
        val width = w*.79f
        val height = band*.41f
        val step = max(2.4f,width/62)
        paint.color = accent
        var i = 0f
        while (i < width) {
            val u = abs(i/width*2-1)
            val top = .23f*(1-sin(PI*u*.8).toFloat())
            var j = 0f
            while (j < height*.74f) {
                val r = step*(.49f-j/height*.38f)*(.8f+.2f*sin(u*7))
                canvas.drawCircle(w*.105f+i,band*.34f+top*height+j,r,paint)
                j += step
            }
            i += step
        }
        text(time,4f,band*.88f,w*.6f,band*.12f)
        text(room,w*.81f,band*.88f,w*.35f,band*.12f,accent,true,true)
    }
}

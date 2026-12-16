package ee.mreal.uroki

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import org.json.JSONObject
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * Виджет из конструктора: стиль, два верхних блока и таблица снизу (settings.widget).
 * Рисуется целиком на Canvas — так одинаково выглядит на любом лаунчере.
 */
object WidgetArt {

    /** Настройки конструктора. Их сохраняет веб-интерфейс (Настройки → Виджет). */
    data class Cfg(
        val style: String, val tl: String, val tr: String, val table: String,
        val photo: Boolean, val avg: String, val miss: String, val missSub: String,
    ) {
        companion object {
            val STYLES = setOf("clean", "glass", "gradient", "board", "light", "ocean", "mint", "neon", "sunset", "paper", "purr")
            val TOPS = setOf("lesson", "ring", "countdown", "none")
            val TABLES = setOf("next", "days", "stats", "bells", "none")
            fun from(s: JSONObject): Cfg {
                val w = s.optJSONObject("widget") ?: JSONObject()
                val st = s.optJSONObject("widgetStats") ?: JSONObject()
                fun pick(k: String, d: String, ok: Set<String>) = w.optString(k).takeIf { it in ok } ?: d
                return Cfg(
                    pick("style", "clean", STYLES), pick("tl", "lesson", TOPS), pick("tr", "ring", TOPS), pick("table", "next", TABLES),
                    s.optBoolean("widgetPhoto", false),
                    st.optString("avg").ifBlank { "—" }, st.optString("miss").ifBlank { "—" }, st.optString("missSub"),
                )
            }
        }
    }

    /** Где поверх картинки поставить живой отсчёт мм:сс (Chronometer), если он есть. */
    data class Timer(val x: Float, val y: Float, val size: Float, val color: Int, val target: Long, val mono: Boolean)
    var timer: Timer? = null
        private set

    /** Что показать: состояние урока или сообщение. */
    class Info(
        val st: State?, val msg: Pair<String, String>?,
        val nextDay: List<Lesson>, val nextDayLabel: String,
        val dayLabel: (String) -> String,
        /** Расписание звонков школы: номер, начало, конец (до 10 уроков). */
        val bells: List<Triple<String, String, String>> = emptyList(),
    )

    private class Pal(
        val bg1: Int, val bg2: Int, val text: Int, val muted: Int, val accent: Int, val accent2: Int,
        val track: Int, val cell: Int, val red: Int, val hi1: Int, val hi2: Int, val hiText: Int,
        val border: Int, val mono: Boolean = false, val ticks: Boolean = false, val serif: Boolean = false,
    )

    private fun a(c: Int, alpha: Float) = Color.argb((alpha * 255).toInt(), Color.red(c), Color.green(c), Color.blue(c))
    private fun darker(c: Int, k: Float) = Color.rgb((Color.red(c) * k).toInt(), (Color.green(c) * k).toInt(), (Color.blue(c) * k).toInt())

    private fun palette(style: String, t: Repo.Theme, photo: Boolean): Pal {
        fun c(h: String) = Color.parseColor(h)
        val ink = Color.parseColor("#1A1206")
        val p = when (style) {
            "glass" -> Pal(a(Color.parseColor("#1C1C20"), .55f), a(Color.parseColor("#1C1C20"), .55f), Color.WHITE, a(Color.WHITE, .62f),
                Color.WHITE, Color.WHITE, a(Color.WHITE, .16f), a(Color.WHITE, .08f), Color.parseColor("#FFB3AE"),
                a(Color.WHITE, .92f), a(Color.WHITE, .7f), Color.parseColor("#111111"), a(Color.WHITE, .16f))
            "gradient" -> Pal(t.accent, darker(t.accent, .82f), ink, a(ink, .62f), ink, ink, a(ink, .15f), a(ink, .1f),
                Color.parseColor("#9B1C12"), ink, ink, t.accent, 0)
            "board" -> Pal(Color.parseColor("#0A0A0A"), Color.parseColor("#0A0A0A"), Color.parseColor("#FFB000"), Color.parseColor("#8A6A1E"),
                Color.parseColor("#FFB000"), Color.parseColor("#FFB000"), Color.parseColor("#2E2A20"), Color.parseColor("#151208"),
                Color.parseColor("#FF6B5E"), Color.parseColor("#FFB000"), Color.parseColor("#E09A00"), Color.parseColor("#0A0A0A"),
                Color.parseColor("#2A2A2A"), mono = true, ticks = true)
            "light" -> Pal(Color.WHITE, Color.WHITE, Color.parseColor("#1C1C1E"), Color.parseColor("#8E8A84"),
                Color.parseColor("#E9842B"), Color.parseColor("#E9842B"), Color.parseColor("#F1ECE4"), Color.parseColor("#F6F3EE"),
                Color.parseColor("#C2410C"), Color.parseColor("#E9842B"), Color.parseColor("#F5A55B"), Color.WHITE, 0)
            "ocean" -> Pal(c("#0F2A4A"), c("#1E5A8A"), Color.WHITE, a(Color.WHITE, .65f), c("#5CE1E6"), c("#3BA7D9"), a(Color.WHITE, .15f),
                a(Color.WHITE, .08f), c("#FFB3AE"), c("#5CE1E6"), c("#3BA7D9"), c("#0B1E33"), a(Color.WHITE, .1f))
            "mint" -> Pal(c("#E8F6EE"), c("#E8F6EE"), c("#12372A"), c("#5C7F70"), c("#1E9E6A"), c("#1E9E6A"), c("#CDE9DA"), c("#F6FBF8"),
                c("#C2410C"), c("#1E9E6A"), c("#4CC38A"), Color.WHITE, 0)
            "neon" -> Pal(c("#07070A"), c("#07070A"), c("#F5F5F7"), c("#8A8AA0"), c("#FF3EA5"), c("#7B5CFF"), c("#24202E"), c("#14121C"),
                c("#FF6B8A"), c("#FF3EA5"), c("#7B5CFF"), Color.WHITE, a(c("#FF3EA5"), .35f))
            "sunset" -> Pal(c("#6B3FA0"), c("#E9842B"), Color.WHITE, a(Color.WHITE, .75f), Color.WHITE, Color.WHITE, a(Color.WHITE, .25f),
                a(Color.BLACK, .18f), c("#FFE1DC"), Color.WHITE, a(Color.WHITE, .75f), c("#3A1F55"), 0)
            "paper" -> Pal(c("#F4F1EA"), c("#F4F1EA"), c("#111111"), c("#6F6A60"), c("#D64545"), c("#D64545"), c("#E2DCCF"), c("#EAE5D9"),
                c("#D64545"), c("#111111"), c("#333333"), c("#F4F1EA"), 0, serif = true)
            "purr" -> Pal(a(c("#141417"), .86f), a(c("#141417"), .86f), c("#F2F2F4"), c("#A1A1A8"), c("#F4F4F6"), c("#A9A9B2"),
                a(Color.WHITE, .08f), a(Color.WHITE, .05f), c("#FF8B85"), c("#F4F4F6"), c("#A9A9B2"), c("#111113"), a(Color.WHITE, .08f))
            else -> Pal(t.card, t.card, t.text, t.muted, t.accent, darker(t.accent, .85f), a(Color.WHITE, .08f), a(Color.WHITE, .05f),
                Color.parseColor("#FF8B85"), Color.parseColor("#F2EEE8"), Color.parseColor("#A79E93"), Color.parseColor("#111111"),
                a(Color.WHITE, .08f))
        }
        if (!photo || style == "board") return p
        // На фото: светлый текст и полупрозрачные ячейки, акцент стиля остаётся
        val acc = if (style == "gradient" || style == "light") t.accent else p.accent
        return Pal(0, 0, Color.WHITE, a(Color.WHITE, .72f), acc, acc, a(Color.WHITE, .2f), a(Color.BLACK, .28f),
            Color.parseColor("#FFB3AE"), a(Color.WHITE, .95f), a(Color.WHITE, .72f), Color.parseColor("#111111"), a(Color.WHITE, .14f), serif = p.serif)
    }

    // ---------- текст ----------
    /** Шрифт с засечками для стиля «Бумага» (ставится на время отрисовки). */
    private var serif = false

    private fun paint(size: Float, color: Int, bold: Boolean = false, mono: Boolean = false) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = size
        this.color = color
        val face = if (mono) Typeface.MONOSPACE else if (serif && bold) Typeface.SERIF else Typeface.SANS_SERIF
        typeface = Typeface.create(face, if (bold) Typeface.BOLD else Typeface.NORMAL)
    }

    private fun lineH(p: TextPaint) = p.fontMetrics.let { it.descent - it.ascent }

    /** Одна строка с многоточием; возвращает высоту. align: 0 — слева, 1 — по центру, 2 — справа. */
    private fun line(c: Canvas, s: String, x: Float, y: Float, w: Float, p: TextPaint, align: Int = 0): Float {
        if (w <= 4) return lineH(p)
        val t = TextUtils.ellipsize(s, p, w, TextUtils.TruncateAt.END).toString()
        val tw = p.measureText(t)
        val dx = when (align) { 1 -> (w - tw) / 2; 2 -> w - tw; else -> 0f }
        c.drawText(t, x + dx, y - p.fontMetrics.ascent, p)
        return lineH(p)
    }

    private fun layout(s: String, w: Float, p: TextPaint, lines: Int): StaticLayout =
        StaticLayout.Builder.obtain(s, 0, s.length, p, w.toInt().coerceAtLeast(10))
            .setMaxLines(lines).setEllipsize(TextUtils.TruncateAt.END).setIncludePad(false)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL).setBreakStrategy(Layout.BREAK_STRATEGY_HIGH_QUALITY)
            .setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE).build()

    private fun draw(c: Canvas, l: StaticLayout, x: Float, y: Float) {
        c.save(); c.translate(x, y); l.draw(c); c.restore()
    }

    // ---------- главное ----------
    fun render(ctx: Context, repo: Repo, info: Info, wDp: Float, hDp: Float, now: Long = System.currentTimeMillis()): Bitmap {
        val k = min(ctx.resources.displayMetrics.density, 2.25f)
        val w = wDp.coerceIn(80f, 600f); val h = hDp.coerceIn(40f, 640f)
        val bmp = Bitmap.createBitmap((w * k).toInt(), (h * k).toInt(), Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.scale(k, k)
        timer = null
        val cfg = Cfg.from(repo.settings)
        val kind = when {
            h < 100 -> "wide"
            w < 220 && h >= 250 -> "tall"
            w < 220 -> "small"
            h >= 250 -> "large"
            else -> "medium"
        }
        val photo = if (cfg.photo) loadPhoto(repo, kind) else null
        val p = palette(cfg.style, repo.theme, photo != null)
        serif = p.serif

        // фон со скруглёнными углами
        val box = RectF(0f, 0f, w, h)
        val clip = Path().apply { addRoundRect(box, 22f, 22f, Path.Direction.CW) }
        c.save()
        c.clipPath(clip)
        if (photo != null) {
            val s = maxOf(w / photo.width, h / photo.height)
            val dw = photo.width * s; val dh = photo.height * s
            c.drawBitmap(photo, null, RectF((w - dw) / 2, (h - dh) / 2, (w + dw) / 2, (h + dh) / 2), Paint(Paint.FILTER_BITMAP_FLAG))
            if (cfg.style == "board") c.drawRect(box, Paint().apply { color = a(Color.BLACK, .55f) })
        } else {
            c.drawRect(box, Paint(Paint.ANTI_ALIAS_FLAG).apply {
                if (p.bg1 != p.bg2) shader = LinearGradient(0f, 0f, w, h, p.bg1, p.bg2, Shader.TileMode.CLAMP) else color = p.bg1
            })
        }
        c.restore()
        if (Color.alpha(p.border) > 0) c.drawRoundRect(RectF(.5f, .5f, w - .5f, h - .5f), 22f, 22f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1f; color = p.border })

        val pad = if (w < 200 || h < 100) 13f else 16f
        val r = RectF(pad, pad, w - pad, h - pad)
        val st = info.st
        if (st == null) {
            val m = info.msg ?: ("Уроков пока нет" to "")
            val y = r.top + line(c, m.first, r.left, r.top, r.width(), paint(15f, p.text, true, p.mono)) + 4
            draw(c, layout(m.second, r.width(), paint(12f, p.muted, mono = p.mono), 3), r.left, y)
            return bmp
        }
        val d = Draw(c, p, st, info, cfg, now)
        when (kind) {
            "wide" -> d.wide(r)
            "small" -> d.small(r)
            "medium" -> if (cfg.tl == "none" && cfg.tr == "none" && cfg.table != "none") d.table(r, 2) else d.top(r)
            else -> {
                val cols = if (kind == "tall") 1 else 2
                when {
                    cfg.tl == "none" && cfg.tr == "none" -> if (cfg.table == "none") d.top(r) else d.table(r, cols)
                    cfg.table == "none" -> d.top(r)
                    kind == "tall" -> {
                        val th = min(r.height() * 0.42f, 150f)
                        d.small(RectF(r.left, r.top, r.right, r.top + th))
                        d.table(RectF(r.left, r.top + th + 12, r.right, r.bottom), 1)
                    }
                    else -> {
                        val th = min(r.height() * 0.36f, 130f)
                        d.top(RectF(r.left, r.top, r.right, r.top + th))
                        d.table(RectF(r.left, r.top + th + 14, r.right, r.bottom), cols)
                    }
                }
            }
        }
        return bmp
    }

    private fun loadPhoto(repo: Repo, kind: String): Bitmap? {
        val f = repo.file("bg_$kind.jpg")
        if (!f.exists()) return null
        return BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.RGB_565 })
    }

    private class Draw(val c: Canvas, val p: Pal, val st: State, val info: Info, val cfg: Cfg, val now: Long) {
        val l = st.lesson
        val fill = Paint(Paint.ANTI_ALIAS_FLAG)

        fun minsTo(t: Long) = ceil((t - now) / 60_000.0).toInt().coerceAtLeast(0)
        fun subj(x: Lesson) = x.subject.ifBlank { "Урок" }
        fun timeRoom(x: Lesson) = "${x.startText}–${x.endText}" + if (x.room.isNotBlank()) " · ${x.room}" else ""

        // ----- верх -----
        fun top(r: RectF) {
            val blocks = listOf(cfg.tl, cfg.tr).filter { it != "none" }
            if (blocks.isEmpty()) return lesson(r)
            if (blocks.size == 1) return block(blocks[0], r)
            val compact = { b: String -> b == "ring" || b == "countdown" }
            val gap = 14f
            val side = min(r.height(), r.width() * 0.38f)
            val (lw, rw) = when {
                compact(blocks[0]) && !compact(blocks[1]) -> side to r.width() - side - gap
                !compact(blocks[0]) && compact(blocks[1]) -> r.width() - side - gap to side
                else -> (r.width() - gap) / 2 to (r.width() - gap) / 2
            }
            block(blocks[0], RectF(r.left, r.top, r.left + lw, r.bottom))
            block(blocks[1], RectF(r.right - rw, r.top, r.right, r.bottom))
        }

        fun block(b: String, r: RectF) = when (b) {
            "ring" -> ring(r)
            "countdown" -> countdown(r)
            else -> lesson(r)
        }

        fun lesson(r: RectF) {
            // текст растёт вместе с местом, чтобы слева не оставалось пусто
            val k = (r.height() / 110f).coerceIn(1f, 1.35f)
            val lab = paint(11f * k, p.accent, true, p.mono)
            val meta = paint(12f * k, p.muted, mono = true)
            val label = if (st.now) "СЕЙЧАС" else if (l.isBreak) "ДАЛЬШЕ" else "${info.dayLabel(l.date).uppercase()} · ${l.startText}"
            val extra = if (l.changed) "замена" else ""
            val lines = if (r.height() > 90) 2 else 1
            val rest = lineH(lab) + 12 + lineH(meta) + if (extra.isNotEmpty()) lineH(meta) + 2 else 0f
            val name = if (p.mono) subj(l).uppercase() else subj(l)
            var size = min(34f, maxOf(14f, (r.height() - rest) / lines * 0.82f))
            var sl: StaticLayout
            while (true) {
                sl = layout(name, r.width(), paint(size, p.text, true, p.mono), lines)
                val cut = sl.lineCount > 0 && sl.getEllipsisCount(sl.lineCount - 1) > 0 ||
                    (0 until sl.lineCount - 1).any { i -> sl.getLineEnd(i).let { e -> e in 1 until name.length && name[e - 1] !in " -/" && name[e] != ' ' } }
                if ((!cut && rest + sl.height <= r.height()) || size <= 14f) break
                size -= 1f
            }
            val hTot = rest + sl.height
            var y = r.top + maxOf(0f, (r.height() - hTot) / 2)
            y += line(c, label, r.left, y, r.width(), lab) + 6
            draw(c, sl, r.left, y); y += sl.height + 6
            y += line(c, timeRoom(l), r.left, y, r.width(), meta) + 2
            if (extra.isNotEmpty()) line(c, extra, r.left, y, r.width(), paint(12f * k, p.red, true))
        }

        fun ring(r: RectF) {
            val side = min(r.width(), r.height())
            val cx = r.centerX(); val cy = r.centerY()
            val sw = side * 0.09f
            val rad = side / 2 - sw / 2 - 1
            val frac = if (st.now) ((now - l.start).toFloat() / (l.end - l.start).coerceAtLeast(1)).coerceIn(0f, 1f) else 0f
            if (p.ticks) {
                val n = 30
                val tp = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeWidth = maxOf(2f, side * 0.025f); strokeCap = Paint.Cap.ROUND }
                for (i in 0 until n) {
                    val ang = i.toDouble() / n * 2 * Math.PI - Math.PI / 2
                    tp.color = if (i < n * frac) p.accent else p.track
                    c.drawLine(cx + ((rad - sw / 2) * cos(ang)).toFloat(), cy + ((rad - sw / 2) * sin(ang)).toFloat(),
                        cx + ((rad + sw / 2) * cos(ang)).toFloat(), cy + ((rad + sw / 2) * sin(ang)).toFloat(), tp)
                }
            } else {
                val o = RectF(cx - rad, cy - rad, cx + rad, cy + rad)
                val sp = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = sw; strokeCap = Paint.Cap.ROUND; color = p.track }
                c.drawArc(o, 0f, 360f, false, sp)
                if (frac > 0.005f) {
                    sp.color = p.accent
                    if (p.accent != p.accent2) sp.shader = LinearGradient(o.left, o.top, o.right, o.bottom, p.accent, p.accent2, Shader.TileMode.CLAMP)
                    c.drawArc(o, -90f, 360f * frac, false, sp)
                }
            }
            val target = if (st.now) l.end else l.start
            val m = minsTo(target)
            val (num, cap) = when {
                st.now -> "$m" to "мин"
                m < 100 -> "$m" to "до урока"
                else -> l.startText to "начало"
            }
            val np = paint(side * if (num.length > 3) 0.2f else 0.27f, p.text, true, true)
            val cp = paint(maxOf(9f, side * 0.09f), p.muted, mono = p.mono)
            val hh = lineH(np) + lineH(cp)
            var y = cy - hh / 2
            y += line(c, num, cx - side / 2, y, side, np, 1)
            line(c, cap, cx - side / 2, y - 2, side, cp, 1)
        }

        fun countdown(r: RectF) {
            val target = if (st.now) l.end else l.start
            // справа — кнопка с колокольчиком, как на макете «До звонка»
            val bell = if (r.width() > 200) min(r.height() * 0.62f, 58f) else 0f
            val tr = RectF(r.left, r.top, r.right - if (bell > 0) bell + 12 else 0f, r.bottom)
            if (bell > 0) {
                val br = RectF(r.right - bell, r.centerY() - bell / 2, r.right, r.centerY() + bell / 2)
                fill.color = p.cell; c.drawRoundRect(br, bell * 0.3f, bell * 0.3f, fill)
                c.drawRoundRect(br, bell * 0.3f, bell * 0.3f, Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1f; color = p.track })
                bellIcon(br.centerX(), br.centerY(), bell * 0.46f, p.muted)
            }
            val lab = paint(min(15f, maxOf(12f, r.height() * 0.11f)), p.muted, mono = p.mono)
            val size = min(r.height() * 0.5f, tr.width() * 0.3f).coerceAtLeast(18f)
            val big = paint(size, p.text, true, p.mono)
            big.fontFeatureSettings = "tnum"
            val hTot = lineH(lab) + lineH(big)
            var y = r.top + (r.height() - hTot) / 2
            y += line(c, if (st.now) "До звонка" else "До урока", tr.left, y, tr.width(), lab)
            if (android.os.Build.VERSION.SDK_INT >= 31 && target > now) {
                // мм:сс тикает сам — Chronometer поверх картинки
                timer = Timer(tr.left, y, size, p.text, target, p.mono)
            } else {
                val m = minsTo(target)
                val txt = if (m >= 60) "${m / 60}:${"%02d".format(m % 60)}" else "$m"
                val up = paint(maxOf(11f, size * 0.32f), p.muted, true, p.mono)
                val tw = big.measureText(txt)
                c.drawText(txt, tr.left, y - big.fontMetrics.ascent, big)
                c.drawText(if (m >= 60) " ч" else " мин", tr.left + tw, y - big.fontMetrics.ascent, up)
            }
        }

        fun bellIcon(cx: Float, cy: Float, size: Float, color: Int) {
            val u = size / 24f
            val sp = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1.8f * u; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND; this.color = color }
            val x = cx - 12 * u; val y = cy - 12 * u
            val path = Path().apply {
                moveTo(x + 6 * u, y + 16 * u); lineTo(x + 6 * u, y + 11 * u)
                arcTo(RectF(x + 6 * u, y + 5 * u, x + 18 * u, y + 17 * u), 180f, 180f)
                lineTo(x + 18 * u, y + 16 * u); lineTo(x + 19.5f * u, y + 18 * u); lineTo(x + 4.5f * u, y + 18 * u); close()
            }
            c.drawPath(path, sp)
            c.drawArc(RectF(x + 10 * u, y + 18 * u, x + 14 * u, y + 22 * u), 0f, 180f, false, sp)
            c.drawLine(x + 12 * u, y + 3 * u, x + 12 * u, y + 5 * u, sp)
        }

        fun small(r: RectF) {
            val b = listOf(cfg.tr, cfg.tl).firstOrNull { it == "ring" || it == "countdown" }
            if (b == null) return lesson(r)
            val name = paint(13f, p.text, true, p.mono)
            val meta = paint(11f, p.muted, mono = true)
            val bottomH = lineH(name) + lineH(meta) + 6
            val area = RectF(r.left, r.top, r.right, r.bottom - bottomH)
            if (b == "ring") ring(area) else countdown(area)
            var y = r.bottom - bottomH + 6
            val al = if (b == "ring") 1 else 0
            y += line(c, if (p.mono) subj(l).uppercase() else subj(l), r.left, y, r.width(), name, al)
            line(c, if (l.room.isNotBlank()) l.room else "${l.startText}–${l.endText}", r.left, y, r.width(), meta, al)
        }

        fun wide(r: RectF) {
            val m = minsTo(if (st.now) l.end else l.start)
            val big = paint(min(22f, r.height() * 0.5f), p.accent, true, true)
            val right = if (st.now || m < 100) "$m мин" else l.startText
            val rw = big.measureText(right) + 4
            line(c, right, r.right - rw, r.centerY() - lineH(big) / 2, rw, big, 2)
            val lw = r.width() - rw - 10
            val n = paint(15f, p.text, true, p.mono)
            val meta = paint(11f, p.muted, mono = true)
            var y = r.centerY() - (lineH(n) + lineH(meta)) / 2
            y += line(c, subj(l), r.left, y, lw, n)
            line(c, timeRoom(l), r.left, y, lw, meta)
        }

        // ----- таблица -----
        fun cellBg(r: RectF, hi: Boolean = false) {
            if (hi) {
                fill.shader = LinearGradient(r.left, 0f, r.right, 0f, p.hi1, p.hi2, Shader.TileMode.CLAMP)
                c.drawRoundRect(r, 10f, 10f, fill); fill.shader = null
            } else {
                fill.color = p.cell; c.drawRoundRect(r, 10f, 10f, fill)
            }
        }

        fun cell(r: RectF, title: String, sub: String, subColor: Int = p.muted, monoTitle: Boolean = false, dim: Boolean = false, label: String? = null) {
            cellBg(r)
            val px = 10f
            val tSize = min(14f, r.height() * 0.3f).coerceAtLeast(10f)
            val lab = label?.let { paint(9f, p.muted, true, p.mono) }
            val tp = paint(tSize, if (dim) p.muted else p.text, true, monoTitle || p.mono)
            val sp = paint(min(11f, tSize * 0.8f), subColor, mono = true)
            val hh = (lab?.let { lineH(it) } ?: 0f) + lineH(tp) + if (sub.isNotEmpty()) lineH(sp) else 0f
            var y = r.top + (r.height() - hh) / 2
            val w = r.width() - px * 2
            if (lab != null && label != null) y += line(c, label, r.left + px, y, w, lab)
            y += line(c, if (p.mono) title.uppercase() else title, r.left + px, y, w, tp)
            if (sub.isNotEmpty()) line(c, sub, r.left + px, y, w, sp)
        }

        fun grid(r: RectF, cols: Int, rows: Int, gap: Float = 6f, weights: List<Float> = List(cols) { 1f }, f: (RectF, Int, Int) -> Unit) {
            val ch = (r.height() - gap * (rows - 1)) / rows
            val tw = weights.sum(); val free = r.width() - gap * (cols - 1)
            for (row in 0 until rows) {
                var x = r.left
                for (col in 0 until cols) {
                    val cw = free * weights[col] / tw
                    f(RectF(x, r.top + row * (ch + gap), x + cw, r.top + row * (ch + gap) + ch), row, col)
                    x += cw + gap
                }
            }
        }

        fun rowsFor(r: RectF, min: Float = 36f) = (r.height() / min).toInt().coerceIn(1, 3)

        fun table(r: RectF, cols: Int) {
            when (cfg.table) {
                "days" -> days(r, cols)
                "stats" -> stats(r, cols)
                "bells" -> bells(r, cols)
                "none" -> {}
                else -> next(r, cols)
            }
        }

        fun upcoming(): List<Pair<Lesson, String>> =
            st.rest.filter { !it.isBreak }.map { it to (if (it.changed) "замена" else "") } +
                info.nextDay.map { it to info.nextDayLabel.lowercase() }

        fun next(r: RectF, cols: Int) {
            val items = upcoming()
            if (items.isEmpty()) return cell(r, "Сегодня больше уроков нет", info.nextDay.firstOrNull()?.let { "${info.nextDayLabel}: ${it.startText}" } ?: "")
            val rows = min(rowsFor(r), items.size)
            if (cols == 1) grid(r, 1, rows) { cr, row, _ ->
                val (x, note) = items[row]
                cell(cr, subj(x), timeRoom(x) + if (note.isNotEmpty()) " · $note" else "", if (x.changed) p.red else p.muted)
            } else grid(r, 2, rows, weights = listOf(1.3f, 1f)) { cr, row, col ->
                val (x, note) = items[row]
                val sc = if (x.changed) p.red else p.muted
                if (col == 0) cell(cr, subj(x), note, sc)
                else cell(cr, x.startText, x.room, sc, monoTitle = true)
            }
        }

        fun days(r: RectF, cols: Int) {
            val today = st.rest.filter { !it.isBreak }.map { subj(it) to "${it.startText}" + if (it.changed) " · замена" else "" }.toMutableList()
            st.day.lastOrNull()?.let { today.add("Конец дня" to it.endText) }
            val tom = info.nextDay.map { subj(it) to "${it.startText}" + if (it.room.isNotBlank()) " · ${it.room}" else "" }
            val head = paint(11f, p.muted, true, p.mono)
            val hh = lineH(head) + 6
            if (cols == 1) {
                line(c, "Сегодня", r.left, r.top, r.width(), head)
                val body = RectF(r.left, r.top + hh, r.right, r.bottom)
                val rows = min(rowsFor(body), today.size.coerceAtLeast(1))
                grid(body, 1, rows) { cr, row, _ -> today.getOrNull(row)?.let { cell(cr, it.first, it.second) } }
                return
            }
            val half = (r.width() - 8) / 2
            line(c, "Сегодня", r.left, r.top, half, head)
            line(c, info.nextDayLabel.ifBlank { "Дальше" }, r.left + half + 8, r.top, half, head)
            val body = RectF(r.left, r.top + hh, r.right, r.bottom)
            grid(body, 2, rowsFor(body), gap = 8f) { cr, row, col ->
                val src = if (col == 0) today else tom
                src.getOrNull(row)?.let { cell(cr, it.first, it.second, dim = col == 0 && it.first == "Конец дня") }
            }
        }

        fun stats(r: RectF, cols: Int) {
            val rest = st.rest.filter { !it.isBreak }
            val left = rest.size + if (st.now) 0 else 1
            val items = listOf(
                Triple("ДАЛЬШЕ", rest.getOrNull(0)?.let { subj(it) } ?: "—", rest.getOrNull(0)?.let { it.startText + if (it.changed) " · замена" else "" } ?: "последний"),
                Triple("ПОТОМ", rest.getOrNull(1)?.let { subj(it) } ?: "—", rest.getOrNull(1)?.startText ?: ""),
                Triple("СРЕДНИЙ БАЛЛ", cfg.avg, ""),
                Triple("ПРОПУСКИ", cfg.miss, cfg.missSub),
                Triple("ДО КОНЦА ДНЯ", "$left ${plural(left)}", st.day.lastOrNull()?.let { "до ${it.endText}" } ?: ""),
                Triple(info.nextDayLabel.uppercase().ifBlank { "ДАЛЬШЕ" }, info.nextDay.firstOrNull()?.startText ?: "—", info.nextDay.firstOrNull()?.let { subj(it) } ?: ""),
            )
            val rows = if (cols == 1) min(rowsFor(r, 40f), 3) else 3
            grid(r, cols, rows) { cr, row, col ->
                val it = items.getOrNull(row * cols + col) ?: return@grid
                cell(cr, it.second, it.third, label = it.first)
            }
        }

        fun plural(n: Int) = when {
            n % 10 == 1 && n % 100 != 11 -> "урок"
            n % 10 in 2..4 && n % 100 !in 12..14 -> "урока"
            else -> "уроков"
        }

        fun bells(r: RectF, cols: Int) {
            fun hm(t: String) = t.split(":").let { (it.getOrNull(0)?.toIntOrNull() ?: 0) * 60 + (it.getOrNull(1)?.toIntOrNull() ?: 0) }
            fun txt(t: String) = t.removePrefix("0").ifBlank { t }
            val list = info.bells.ifEmpty {
                st.day.filter { !it.isBreak }.map { Triple(it.period, it.startText, it.endText) }
            }.take(10)
            if (list.isEmpty()) return
            val cal = java.util.Calendar.getInstance().apply { timeInMillis = now }
            val nowMin = cal.get(java.util.Calendar.HOUR_OF_DAY) * 60 + cal.get(java.util.Calendar.MINUTE)
            val today = java.time.LocalDate.now().toString()
            val hasToday = st.day.any { !it.isBreak && it.date == today }
            val cur = if (!hasToday) -1 else list.indexOfFirst { hm(it.third) > nowMin }.let { if (it < 0) list.size else it }
            val rows = ceil(list.size / cols.toFloat()).toInt()
            val gap = if (rows > 5) 4f else 6f
            grid(r, cols, rows, gap) { cr, row, col ->
                val i = row * cols + col
                val x = list.getOrNull(i) ?: return@grid
                val hi = i == cur
                val past = cur >= 0 && i < cur
                cellBg(cr, hi)
                val fs = min(14f, cr.height() * 0.42f).coerceAtLeast(8f)
                val color = if (hi) p.hiText else if (past) a(p.text, .38f) else p.text
                val np = paint(fs, if (hi) a(p.hiText, .6f) else a(color, .65f), true, p.mono)
                val tp = paint(fs, color, false, true)
                val y = cr.centerY() - lineH(tp) / 2
                val px = 8f
                val numW = np.measureText("00") + 6
                line(c, x.first.ifBlank { "${i + 1}" }, cr.left + px, y, numW, np)
                val nxt = list.getOrNull(i + 1)
                val gapMin = if (nxt != null) hm(nxt.second) - hm(x.third) else 0
                val gp = paint(fs * 0.7f, if (hi) a(p.hiText, .6f) else a(color, .55f), true, p.mono)
                val gt = if (gapMin > 0) "$gapMin мин" else ""
                val gw = if (gt.isNotEmpty() && cr.width() > (if (p.mono) 175f else 165f)) gp.measureText(gt) + 4 else 0f
                line(c, "${txt(x.second)}–${txt(x.third)}", cr.left + px + numW, y, cr.width() - px * 2 - numW - gw, tp)
                if (gw > 0) line(c, gt, cr.right - px - gw, cr.centerY() - lineH(gp) / 2, gw, gp, 2)
            }
        }
    }
}

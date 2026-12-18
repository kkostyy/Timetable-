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
        /** bell — кольцо и таймер до звонка, day — до конца учебного дня. */
        val count: String = "bell",
        /** Как менялся средний балл (для графика). */
        val avgSeries: List<Float> = emptyList(),
        /** Ещё нижние блоки для раскладок 2+2 и 1+3. */
        val t2: String = "none", val t3: String = "none",
        val font: String = "auto", val radius: Float = 26f, val background: String = "auto",
        val progress: String = "auto", val cards: String = "fill", val accent: Int? = null,
        val design: String = "blocks", val lang: String = "ru",
    ) {
        /** Нижние блоки по порядку. */
        val bottoms get() = if (table == "none") emptyList() else listOf(table, t2, t3).filter { it != "none" }
        val live get() = listOf(tl, tr).any { it == "ring" || it == "countdown" || it == "day" }
        companion object {
            val STYLES = setOf("graphite", "clean", "glass", "gradient", "board", "light", "ocean", "mint", "neon", "sunset", "paper", "purr", "pribor", "forest")
            val TOPS = setOf("lesson", "ring", "countdown", "day", "route", "none")
            val TABLES = setOf("next", "days", "stats", "bells", "avg", "week", "agenda", "none")
            /** size: large | medium | small — у каждого размера свои настройки (widget.per), иначе общие. */
            /** Порядок: свои у виджета (inst[id]) → свои у размера (per[size]) → общие. */
            fun from(s: JSONObject, size: String? = null, id: Int? = null): Cfg {
                val w0 = s.optJSONObject("widget") ?: JSONObject()
                val perSize = w0.optJSONObject("per")
                val fallback = when (size) {
                    "tall", "portrait" -> "large"
                    "wide" -> "medium"
                    else -> size
                }
                val per = size?.let { perSize?.optJSONObject(it) }
                val legacy = fallback?.takeIf { it != size }?.let { perSize?.optJSONObject(it) }
                val inst = id?.let { w0.optJSONObject("inst")?.optJSONObject(it.toString()) }
                val st = s.optJSONObject("widgetStats") ?: JSONObject()
                val layers = listOfNotNull(inst, per, legacy, w0)
                fun pick(k: String, d: String, ok: Set<String>) = layers.firstNotNullOfOrNull { layer ->
                    layer.optString(k).takeIf { it in ok }
                } ?: d
                val ser = s.optJSONArray("widgetAvg")
                val source = layers.firstOrNull { it.has("accent") }
                val accent = source?.optString("accent")?.takeIf { it.matches(Regex("#[0-9a-fA-F]{6}")) }
                return Cfg(
                    pick("style", "clean", STYLES), pick("tl", "lesson", TOPS), pick("tr", "ring", TOPS), pick("table", "next", TABLES),
                    s.optBoolean("widgetPhoto", false),
                    st.optString("avg").ifBlank { "—" }, st.optString("miss").ifBlank { "—" }, st.optString("missSub"),
                    pick("count", "bell", setOf("bell", "day")),
                    if (ser == null) emptyList() else (0 until ser.length()).map { ser.optDouble(it, Double.NaN).toFloat() }.filter { !it.isNaN() },
                    pick("t2", "none", TABLES), pick("t3", "none", TABLES),
                    pick("font", "auto", setOf("auto", "sans", "serif", "mono", "condensed")),
                    layers.firstOrNull { it.has("radius") }?.optInt("radius", 26)?.coerceIn(0, 40)?.toFloat() ?: 26f,
                    pick("background", "auto", setOf("auto", "style", "halo", "rings")),
                    pick("progress", "auto", setOf("auto", "solid", "thin", "ticks", "bar")),
                    pick("cards", "fill", setOf("fill", "outline", "plain")),
                    accent?.let { Color.parseColor(it) },
                    pick("design", "blocks", setOf("blocks", "tiles", "calendar", "dots")),
                    s.optString("lang").takeIf { it == "et" || it == "en" } ?: "ru",
                )
            }
        }
    }

    /** Где поверх картинки поставить живой отсчёт мм:сс (Chronometer), если он есть. */
    data class Timer(val x: Float, val y: Float, val size: Float, val color: Int, val target: Long, val mono: Boolean)
    data class Frame(val bitmap: Bitmap, val timer: Timer?)

    /** Что показать: состояние урока или сообщение. */
    class Info(
        val st: State?, val msg: Pair<String, String>?,
        val nextDay: List<Lesson>, val nextDayLabel: String,
        val dayLabel: (String) -> String,
        /** Расписание звонков школы: номер, начало, конец (до 10 уроков). */
        val bells: List<Triple<String, String, String>> = emptyList(),
        /** Все уроки из кэша — для блока «Неделя». */
        val lessons: List<Lesson> = emptyList(),
    )

    private data class Pal(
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
            "graphite" -> Pal(c("#0E0F11"), c("#1A1C1F"), c("#FAFAFA"), c("#B6BBC3"),
                c("#FFC868"), c("#FFAD38"), c("#34373D"), a(Color.WHITE, .03f), c("#FF8B85"),
                c("#FFC868"), c("#FFAD38"), c("#111111"), a(Color.WHITE, .12f))
            "glass" -> Pal(a(Color.parseColor("#1C1C20"), .55f), a(Color.parseColor("#1C1C20"), .55f), Color.WHITE, a(Color.WHITE, .62f),
                Color.WHITE, Color.WHITE, a(Color.WHITE, .16f), a(Color.WHITE, .08f), Color.parseColor("#FFB3AE"),
                a(Color.WHITE, .92f), a(Color.WHITE, .7f), Color.parseColor("#111111"), a(Color.WHITE, .16f))
            "gradient" -> Pal(t.accent, darker(t.accent, .82f), ink, a(ink, .62f), ink, ink, a(ink, .15f), a(ink, .1f),
                Color.parseColor("#9B1C12"), ink, ink, t.accent, 0)
            "board" -> Pal(Color.parseColor("#0A0A0A"), Color.parseColor("#0A0A0A"), Color.parseColor("#FFB000"), Color.parseColor("#C7A958"),
                Color.parseColor("#FFB000"), Color.parseColor("#FFB000"), Color.parseColor("#2E2A20"), Color.parseColor("#151208"),
                Color.parseColor("#FF6B5E"), Color.parseColor("#FFB000"), Color.parseColor("#E09A00"), Color.parseColor("#0A0A0A"),
                Color.parseColor("#2A2A2A"), mono = true, ticks = true)
            "light" -> Pal(Color.WHITE, Color.WHITE, Color.parseColor("#1C1C1E"), Color.parseColor("#665F56"),
                Color.parseColor("#98470D"), Color.parseColor("#98470D"), Color.parseColor("#F1ECE4"), Color.parseColor("#F6F3EE"),
                Color.parseColor("#C2410C"), Color.parseColor("#98470D"), Color.parseColor("#A04D0C"), Color.WHITE, 0)
            "ocean" -> Pal(c("#0F2A4A"), c("#1E5A8A"), Color.WHITE, a(Color.WHITE, .9f), c("#5CE1E6"), c("#3BA7D9"), a(Color.WHITE, .15f),
                a(Color.WHITE, .08f), c("#FFB3AE"), c("#5CE1E6"), c("#3BA7D9"), c("#0B1E33"), a(Color.WHITE, .1f))
            "mint" -> Pal(c("#E8F6EE"), c("#E8F6EE"), c("#12372A"), c("#456B5B"), c("#116C47"), c("#116C47"), c("#CDE9DA"), c("#F6FBF8"),
                c("#C2410C"), c("#116C47"), c("#17754B"), Color.WHITE, 0)
            "neon" -> Pal(c("#07070A"), c("#07070A"), c("#F5F5F7"), c("#8A8AA0"), c("#FF3EA5"), c("#7B5CFF"), c("#24202E"), c("#14121C"),
                c("#FF6B8A"), c("#FF3EA5"), c("#7B5CFF"), Color.WHITE, a(c("#FF3EA5"), .35f))
            "sunset" -> Pal(c("#6B3FA0"), c("#98470D"), Color.WHITE, a(Color.WHITE, .95f), Color.WHITE, Color.WHITE, a(Color.WHITE, .25f),
                a(Color.BLACK, .18f), c("#FFE1DC"), Color.WHITE, a(Color.WHITE, .75f), c("#3A1F55"), 0)
            "paper" -> Pal(c("#F4F1EA"), c("#F4F1EA"), c("#111111"), c("#5C584E"), c("#AE3030"), c("#AE3030"), c("#E2DCCF"), c("#EAE5D9"),
                c("#AE3030"), c("#111111"), c("#333333"), c("#F4F1EA"), 0, serif = true)
            "pribor" -> Pal(Color.BLACK, Color.BLACK, Color.WHITE, c("#8E8E93"), c("#FF9F0A"), c("#FF9F0A"), c("#2C2C2E"), c("#1C1C1E"),
                c("#FF453A"), c("#FF9F0A"), c("#FFB340"), Color.BLACK, c("#1C1C1E"), ticks = true)
            "forest" -> Pal(a(c("#141E16"), .92f), a(c("#060A08"), .95f), Color.WHITE, a(Color.WHITE, .55f), c("#4ADE80"), c("#22C55E"),
                a(Color.WHITE, .14f), a(Color.WHITE, .1f), c("#FF8B85"), c("#2F8F5B"), c("#1E5A3A"), Color.WHITE, a(Color.WHITE, .08f))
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
    private fun paint(size: Float, color: Int, bold: Boolean = false, mono: Boolean = false, serif: Boolean = false) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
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
    fun render(ctx: Context, repo: Repo, info: Info, wDp: Float, hDp: Float, now: Long = System.currentTimeMillis(), id: Int? = null): Bitmap =
        frame(ctx, repo, info, wDp, hDp, now, id, liveTimer = false).bitmap

    fun frame(ctx: Context, repo: Repo, info: Info, wDp: Float, hDp: Float, now: Long, id: Int?, liveTimer: Boolean = true): Frame {
        val k = min(ctx.resources.displayMetrics.density, 2.25f)
        val w = wDp.coerceIn(80f, 600f); val h = hDp.coerceIn(40f, 640f)
        val bmp = Bitmap.createBitmap((w * k).toInt(), (h * k).toInt(), Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.scale(k, k)
        val kind = kindOf(w, h)
        val cfg = Cfg.from(repo.settings, kind, id)
        if (cfg.design != "blocks" && info.st != null) {
            c.clipPath(Path().apply {
                addRoundRect(0f, 0f, w, h, cfg.radius, cfg.radius, Path.Direction.CW)
            })
            ScheduleFace(c, cfg, info.st, now, w, h, info).draw()
            return Frame(bmp, null)
        }
        val photo = if (cfg.photo && cfg.background == "auto") loadPhoto(repo, if (kind == "portrait") "large" else kind) else null
        val base = palette(cfg.style, repo.theme, photo != null)
        val p = cfg.accent?.let { base.copy(accent = it, accent2 = it) } ?: base

        // фон со скруглёнными углами
        val box = RectF(0f, 0f, w, h)
        val clip = Path().apply { addRoundRect(box, cfg.radius, cfg.radius, Path.Direction.CW) }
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
        if (cfg.background == "halo" || cfg.background == "rings") {
            val cx = w * .85f
            val cy = h * .15f
            val effect = Paint(Paint.ANTI_ALIAS_FLAG)
            if (cfg.background == "halo") {
                effect.shader = android.graphics.RadialGradient(cx, cy, w * .7f, a(p.accent, .24f), a(p.accent, 0f), Shader.TileMode.CLAMP)
                c.drawRect(box, effect)
            } else {
                effect.color = a(p.accent, .14f)
                effect.style = Paint.Style.STROKE
                effect.strokeWidth = 1f
                for (i in 1..6) c.drawCircle(cx, cy, w * .12f * i, effect)
            }
        }
        c.restore()
        if (Color.alpha(p.border) > 0) c.drawRoundRect(RectF(.5f, .5f, w - .5f, h - .5f), cfg.radius, cfg.radius,
            Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1f; color = p.border })

        val pad = if (w < 200 || h < 100) 13f else 16f
        val r = RectF(pad, pad, w - pad, h - pad)
        val st = info.st
        if (st == null) {
            val m = info.msg ?: ("Уроков пока нет" to "")
            val y = r.top + line(c, m.first, r.left, r.top, r.width(), paint(15f, p.text, true, p.mono)) + 4
            draw(c, layout(m.second, r.width(), paint(12f, p.muted, mono = p.mono), 3), r.left, y)
            return Frame(bmp, null)
        }
        val d = Draw(c, p, st, info, cfg, now, liveTimer)
        when (kind) {
            "tall" -> {
                val th = min(r.height() * .42f, 150f)
                d.block(if (cfg.tl == "none") "lesson" else cfg.tl, RectF(r.left, r.top, r.right, r.top + th))
                d.table(RectF(r.left, r.top + th + 12, r.right, r.bottom), 1, if (cfg.table == "none") "next" else cfg.table)
            }
            "wide" -> d.wide(r)
            "small" -> d.small(r)
            "medium" -> if (cfg.tl == "none" && cfg.tr == "none" && cfg.table != "none") d.bottom(r, 2) else d.top(r)
            else -> {
                val cols = 2
                when {
                    cfg.tl == "none" && cfg.tr == "none" -> if (cfg.table == "none") d.top(r) else d.bottom(r, cols)
                    cfg.table == "none" -> d.top(r)
                    else -> {
                        val th = (r.height() * .36f).coerceIn(100f, 130f)
                        d.top(RectF(r.left, r.top, r.right, r.top + th))
                        d.bottom(RectF(r.left, r.top + th + 14, r.right, r.bottom), cols)
                    }
                }
            }
        }
        return Frame(bmp, d.timer)
    }

    /** Форма виджета по размеру в dp. */
    fun kindOf(w: Float, h: Float) = when {
        h < 100 -> "wide"
        w < 220 && h >= 250 -> "tall"
        w < 220 -> "small"
        h >= 310 -> "large"
        h >= 250 -> "portrait"
        else -> "medium"
    }

    private fun loadPhoto(repo: Repo, kind: String): Bitmap? {
        val f = repo.file("bg_$kind.jpg")
        if (!f.exists()) return null
        return BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.RGB_565 })
    }

    private class Draw(val c: Canvas, val p: Pal, val st: State, val info: Info, val cfg: Cfg, val now: Long, val liveTimer: Boolean) {
        private val labels = WidgetLabels(cfg.lang)
        var timer: Timer? = null
        private fun paint(size: Float, color: Int, bold: Boolean = false, mono: Boolean = false) =
            WidgetArt.paint(size, color, bold, mono, p.serif).apply {
                if (cfg.font != "auto") {
                    val family = when (cfg.font) {
                        "mono" -> "monospace"
                        "serif" -> "serif"
                        "condensed" -> "sans-serif-condensed"
                        else -> "sans-serif"
                    }
                    typeface = Typeface.create(family, if (bold) Typeface.BOLD else Typeface.NORMAL)
                }
            }

        val l = st.lesson
        val fill = Paint(Paint.ANTI_ALIAS_FLAG)

        fun minsTo(t: Long) = ceil((t - now) / 60_000.0).toInt().coerceAtLeast(0)
        fun subj(x: Lesson) = x.subject.ifBlank { labels("Урок", "Tund", "Lesson") }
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
            "day" -> dayLine(r)
            "route" -> route(r)
            else -> lesson(r)
        }

        /** Уроки сегодня (того же дня, что текущий). */
        private val today by lazy { st.day.filter { !it.isBreak && !it.removed } }

        /** До чего считать: до звонка или до конца дня. frac — сколько прошло. */
        data class Tg(val t: Long, val frac: Float, val day: Boolean)
        fun target(): Tg {
            val d = today
            if (cfg.count == "day" && d.isNotEmpty()) {
                val s = d.first().start; val e = d.last().end
                return if (now < s) Tg(s, 0f, false) else Tg(e, ((now - s).toFloat() / (e - s).coerceAtLeast(1)).coerceIn(0f, 1f), true)
            }
            return Tg(if (st.now) l.end else l.start,
                if (st.now) ((now - l.start).toFloat() / (l.end - l.start).coerceAtLeast(1)).coerceIn(0f, 1f) else 0f, false)
        }

        fun hm(m: Int) = "${m / 60}:${"%02d".format(m % 60)}"

        /** Линия дня: уроки отрезками, прошедшее закрашено. */
        fun dayLine(r: RectF) {
            val d = today
            if (d.isEmpty()) return lesson(r)
            val k = (r.height() / 110f).coerceIn(1f, 1.3f)
            val i = d.indexOf(l).coerceAtLeast(0)
            val before = now < d.first().start
            val num = when {
                st.now -> labels("урок ${i + 1} из ${d.size}", "tund ${i + 1}/${d.size}", "lesson ${i + 1} of ${d.size}")
                before -> "${d.size} ${labels.lessons(d.size)} ${labels.today.lowercase()}"
                else -> labels("дальше ${i + 1} из ${d.size}", "edasi ${i + 1}/${d.size}", "next ${i + 1} of ${d.size}")
            }
            val left = minsTo(d.last().end)
            val meta = if (before) "${d.first().startText}–${d.last().endText}" else "${labels.until} ${d.last().endText} · " + if (left >= 60) "${hm(left)} ${labels.hour}" else "$left ${labels.min}"
            val lab = paint(11f * k, p.accent, true, p.mono)
            val big = paint(min(26f, min(18f * k, r.width() / 7.5f)), p.text, true, p.mono)
            val mp = paint(min(12f * k, r.width() / 16f), p.muted, mono = true)
            val bh = maxOf(8f, r.height() * 0.09f)
            val hTot = lineH(lab) + 6 + lineH(big) + 6 + bh + 6 + lineH(mp)
            var y = r.top + maxOf(0f, (r.height() - hTot) / 2)
            y += line(c, labels("ДЕНЬ", "PÄEV", "DAY"), r.left, y, r.width(), lab) + 6
            y += line(c, num, r.left, y, r.width(), big) + 6
            val gap = 3f
            val total = d.sumOf { ((it.end - it.start) / 60_000).coerceAtLeast(1) }.toFloat()
            val free = r.width() - gap * (d.size - 1)
            var x = r.left
            for (s in d) {
                val sw = free * ((s.end - s.start) / 60_000).coerceAtLeast(1) / total
                val f = when { now >= s.end -> 1f; now <= s.start -> 0f; else -> (now - s.start).toFloat() / (s.end - s.start) }
                fill.color = p.track; c.drawRoundRect(RectF(x, y, x + sw, y + bh), 3f, 3f, fill)
                if (f > 0f) { fill.color = p.accent; c.drawRoundRect(RectF(x, y, x + sw * f, y + bh), 3f, 3f, fill) }
                x += sw + gap
            }
            y += bh + 6
            line(c, meta, r.left, y, r.width(), mp)
        }

        /** Маршрут: из кабинета в кабинет. */
        fun route(r: RectF) {
            val ls = st.day.filter { !it.isBreak && !it.removed }
            val i = ls.indexOf(l)
            val from = if (st.now) l else ls.getOrNull(i - 1)
            val to = if (st.now) st.rest.firstOrNull { !it.isBreak && !it.removed } else l
            if (to == null) return lesson(r)
            val k = (r.height() / 110f).coerceIn(1f, 1.3f)
            val a = from?.room?.ifBlank { null } ?: "—"; val b = to.room.ifBlank { "—" }
            val lab = paint(11f * k, p.accent, true, p.mono)
            val size = min(30f, min(20f * k, r.width() / (a.length + b.length + 3) / 0.62f))
            val big = paint(size, p.text, true, true)
            val sub = paint(12f * k, p.text, true, p.mono)
            val gap = if (from != null) ((to.start - from.end) / 60_000).toInt() else 0
            val mp = paint(min(12f * k, r.width() / 15f), p.muted, mono = true)
            val hTot = lineH(lab) + 6 + lineH(big) + 6 + lineH(sub) + lineH(mp)
            var y = r.top + maxOf(0f, (r.height() - hTot) / 2)
            y += line(c, if (st.now) labels("ПОТОМ ИДТИ", "JÄRGMINE", "NEXT ROOM") else if (from == null) labels("ПЕРВЫЙ УРОК · ИДТИ", "ESIMENE TUND", "FIRST LESSON") else labels("ИДТИ", "RUUM", "ROOM"), r.left, y, r.width(), lab) + 6
            val base = y - big.fontMetrics.ascent
            var x = r.left
            // откуда идти — только если до этого был урок
            if (from != null) {
                big.color = p.text
                c.drawText(a, x, base, big); x += big.measureText("$a ")
                big.color = p.accent; c.drawText("→", x, base, big); x += big.measureText("→ ")
            }
            big.color = p.text; c.drawText(b, x, base, big)
            y += lineH(big) + 6
            y += line(c, if (p.mono) subj(to).uppercase() else subj(to), r.left, y, r.width(), sub)
            line(c, to.startText + if (gap > 0 && from != null) " · ${labels("перемена", "vahetund", "break")} $gap ${labels.min}" else "", r.left, y, r.width(), mp)
        }

        fun lesson(r: RectF) {
            // текст растёт вместе с местом, чтобы слева не оставалось пусто
            val k = (r.height() / 110f).coerceIn(1f, 1.35f)
            val lab = paint(11f * k, p.accent, true, p.mono)
            val meta = paint(12f * k, p.muted, mono = true)
            val label = if (st.now) labels("СЕЙЧАС", "PRAEGU", "NOW") else if (l.isBreak) labels.next else "${info.dayLabel(l.date).uppercase()} · ${l.startText}"
            val extra = if (l.changed) labels.change else ""
            val lines = if (r.height() > 90) 2 else 1
            val rest = lineH(lab) + 12 + lineH(meta) + if (extra.isNotEmpty()) lineH(meta) + 2 else 0f
            val name = if (p.mono) subj(l).uppercase() else subj(l)
            var size = min(34f, maxOf(14f, (r.height() - rest) / lines * 0.82f))
            // самое длинное слово целиком в строку: «Andmebaasisüsteemid» не рвём посередине
            val words = name.split(' ', '/').filter { it.isNotBlank() }
            while (size > 11f && words.any { paint(size, p.text, true, p.mono).measureText(it) > r.width() }) size -= 1f
            var sl: StaticLayout
            while (true) {
                sl = layout(name, r.width(), paint(size, p.text, true, p.mono), lines)
                val cut = sl.lineCount > 0 && sl.getEllipsisCount(sl.lineCount - 1) > 0
                if ((!cut && rest + sl.height <= r.height()) || size <= 11f) break
                size -= 1f
            }
            val hTot = rest + sl.height
            var y = r.top + maxOf(0f, (r.height() - hTot) / 2)
            fill.color = p.accent
            c.drawCircle(r.left + 3, y + lineH(lab) / 2, 3f, fill)
            y += line(c, label, r.left + 12, y, r.width() - 12, lab) + 6
            draw(c, sl, r.left, y); y += sl.height + 6
            y += line(c, timeRoom(l), r.left, y, r.width(), meta) + 2
            if (extra.isNotEmpty()) line(c, extra, r.left, y, r.width(), paint(12f * k, p.red, true))
        }

        fun ring(r: RectF) {
            val side = min(r.width(), r.height())
            val cx = r.centerX(); val cy = r.centerY()
            val sw = side * if (cfg.progress == "thin") .032f else .065f
            val rad = side / 2 - sw / 2 - 1
            val tg = target()
            val frac = tg.frac
            if (cfg.progress == "bar") {
                val y = cy + side * .25f
                fill.color = p.track
                c.drawRoundRect(cx - side/2, y, cx + side/2, y + 5, 3f, 3f, fill)
                fill.color = p.accent
                c.drawRoundRect(cx - side/2, y, cx + side * (frac - .5f), y + 5, 3f, 3f, fill)
            } else if (cfg.progress == "ticks" || (cfg.progress == "auto" && p.ticks)) {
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
            val m = minsTo(tg.t)
            val (num, cap) = when {
                tg.day -> if (m >= 60) hm(m) to labels("ч до конца", "h lõpuni", "h left") else "$m" to labels("мин до конца", "min lõpuni", "min left")
                st.now -> if (m >= 60) hm(m) to labels.hour else "$m" to labels.min
                m < 100 -> "$m" to labels("до урока", "tunnini", "until lesson")
                else -> l.startText to labels("начало", "algus", "start")
            }
            val np = paint(side * if (num.length > 3) 0.2f else 0.27f, p.text, true, true)
            val cp = paint(maxOf(9f, side * 0.09f), p.muted, mono = p.mono)
            val hh = lineH(np) + lineH(cp)
            var y = cy - hh / 2
            y += line(c, num, cx - side / 2, y, side, np, 1)
            line(c, cap, cx - side / 2, y - 2, side, cp, 1)
        }

        fun countdown(r: RectF) {
            val tg = target()
            val target = tg.t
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
            // ширина цифр ~0.62 em: «10:04:44» должно влезть целиком
            val secs = ((target - now) / 1000).coerceAtLeast(0)
            val chars = if (secs >= 3600) 8 else 5
            val size = min(r.height() * 0.5f, tr.width() / (chars * 0.62f)).coerceAtLeast(14f)
            val big = paint(size, p.text, true, p.mono)
            big.fontFeatureSettings = "tnum"
            val hTot = lineH(lab) + lineH(big)
            var y = r.top + (r.height() - hTot) / 2
            y += line(c, if (tg.day) labels("До конца дня", "Päeva lõpuni", "Until end of day") else if (st.now) labels("До звонка", "Kellani", "Until the bell") else labels("До урока", "Tunnini", "Until lesson"), tr.left, y, tr.width(), lab)
            if (liveTimer && android.os.Build.VERSION.SDK_INT >= 31 && target > now && timer == null) {
                // мм:сс тикает сам — Chronometer поверх картинки
                timer = Timer(tr.left, y, size, p.text, target, p.mono)
            } else {
                val m = minsTo(target)
                val txt = if (m >= 60) "${m / 60}:${"%02d".format(m % 60)}" else "$m"
                val up = paint(maxOf(11f, size * 0.32f), p.muted, true, p.mono)
                val tw = big.measureText(txt)
                c.drawText(txt, tr.left, y - big.fontMetrics.ascent, big)
                c.drawText(if (m >= 60) " ${labels.hour}" else " ${labels.min}", tr.left + tw, y - big.fontMetrics.ascent, up)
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
            if (b == null && cfg.tl == "none" && cfg.tr == "none" && cfg.table == "agenda") return agenda(r)
            if (b == null) return block(listOf(cfg.tl, cfg.tr).firstOrNull { it != "none" } ?: "lesson", r)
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
            val right = if (m < 60) "$m ${labels.min}" else if (st.now || m < 180) "${hm(m)} ${labels.hour}" else l.startText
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
                if (cfg.cards == "plain") return
                if (cfg.cards == "fill") {
                    fill.color = p.cell
                    c.drawRoundRect(r, 13f, 13f, fill)
                }
                if (cfg.cards == "outline" || cfg.style == "graphite") {
                    fill.color = a(p.text, .19f)
                    fill.style = Paint.Style.STROKE
                    fill.strokeWidth = 1f
                    c.drawRoundRect(r, 13f, 13f, fill)
                    fill.style = Paint.Style.FILL
                }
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
            c.save(); c.clipRect(r.left + px, r.top, r.right - px, r.bottom)
            if (lab != null) y += line(c, label, r.left + px, y, w, lab)
            y += line(c, if (p.mono) title.uppercase() else title, r.left + px, y, w, tp)
            if (sub.isNotEmpty()) line(c, sub, r.left + px, y, w, sp)
            c.restore()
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

        /** Низ: один блок на всю ширину или 2–3 колонки. */
        fun bottom(r: RectF, cols: Int) {
            val list = cfg.bottoms
            if (list.size <= 1) return table(r, cols)
            val gap = 10f
            // колонка уже 120 dp нечитаема — тогда блоки встают друг под другом
            val nc0 = list.size.coerceAtMost(maxOf(1, ((r.width() + gap) / (120f + gap)).toInt()))
            // строка ниже 100 dp тоже нечитаема: что не влезло — не показываем
            val maxRows = maxOf(1, ((r.height() + gap) / (100f + gap)).toInt())
            val shown = list.take(nc0 * maxRows)
            if (shown.size == 1) return table(r, cols, shown[0])
            val nc = minOf(nc0, shown.size)
            val nr = (shown.size + nc - 1) / nc
            val rh = (r.height() - gap * (nr - 1)) / nr
            shown.forEachIndexed { i, b ->
                val row = i / nc
                val inRow = if (row == nr - 1) shown.size - row * nc else nc
                val gw = (r.width() - gap * (inRow - 1)) / inRow
                val col = i % nc
                val x = r.left + col * (gw + gap); val y = r.top + row * (rh + gap)
                table(RectF(x, y, x + gw, y + rh), if (gw > 220) 2 else 1, b)
            }
        }

        fun table(r: RectF, cols: Int, which: String = cfg.table) {
            when (which) {
                "days" -> days(r, cols)
                "stats" -> stats(r, cols)
                "bells" -> bells(r, cols)
                "avg" -> avgChart(r)
                "agenda" -> agenda(r)
                "week" -> week(r)
                "none" -> {}
                else -> next(r, cols)
            }
        }

        fun upcoming(): List<Pair<Lesson, String>> =
            st.rest.filter { !it.isBreak }.map { it to (if (it.changed) labels.change else "") } +
                info.nextDay.map { it to info.nextDayLabel.lowercase() }

        fun next(r: RectF, cols: Int) {
            val items = upcoming()
            if (items.isEmpty()) return cell(r, labels("Сегодня больше уроков нет", "Täna rohkem tunde pole", "No more lessons today"), info.nextDay.firstOrNull()?.let { "${info.nextDayLabel}: ${it.startText}" } ?: "")
            val rows = min(rowsFor(r), items.size)
            grid(r, 1, rows) { cr, row, _ ->
                val (x, note) = items[row]
                val color = if (x.changed) p.red else p.accent
                if (cols == 1 || cr.width() < 200f) {
                    val detail = if (x.room.isBlank()) x.startText else "${x.startText} · ${x.room}"
                    cell(cr, subj(x), detail, if (x.changed) p.red else p.muted)
                } else {
                    cellBg(cr)
                    val time = paint(13f, color, true, true)
                    val title = paint(13f, p.text, true, p.mono)
                    val sub = paint(10f, if (x.changed) p.red else p.muted)
                    val room = paint(11f, p.muted, mono = true)
                    val roomWidth = min(room.measureText(x.room) + 1, cr.width() * .24f)
                    val left = cr.left + 63
                    val width = cr.right - 20 - roomWidth - left
                    val showNote = note.isNotEmpty() && cr.height() >= 32
                    val y = cr.centerY() - (lineH(title) + if (showNote) lineH(sub) else 0f) / 2
                    line(c, x.startText, cr.left + 10, cr.centerY() - lineH(time)/2, 48f, time)
                    line(c, subj(x), left, y, width, title)
                    if (showNote) line(c, note, left, y + lineH(title), width, sub)
                    line(c, x.room, cr.right - 10 - roomWidth, cr.centerY() - lineH(room)/2, roomWidth, room, 2)
                }
            }
        }

        fun days(r: RectF, cols: Int) {
            val today = st.rest.filter { !it.isBreak }.map { subj(it) to "${it.startText}" + if (it.changed) " · ${labels.change}" else "" }.toMutableList()
            st.day.lastOrNull()?.let { today.add(labels.end to it.endText) }
            val tom = info.nextDay.map { subj(it) to "${it.startText}" + if (it.room.isNotBlank()) " · ${it.room}" else "" }
            val head = paint(11f, p.muted, true, p.mono)
            val hh = lineH(head) + 6
            if (cols == 1) {
                line(c, labels.today, r.left, r.top, r.width(), head)
                val body = RectF(r.left, r.top + hh, r.right, r.bottom)
                val rows = min(rowsFor(body), today.size.coerceAtLeast(1))
                grid(body, 1, rows) { cr, row, _ -> today.getOrNull(row)?.let { cell(cr, it.first, it.second) } }
                return
            }
            val half = (r.width() - 8) / 2
            line(c, labels.today, r.left, r.top, half, head)
            line(c, info.nextDayLabel.ifBlank { labels.next.lowercase() }, r.left + half + 8, r.top, half, head)
            val body = RectF(r.left, r.top + hh, r.right, r.bottom)
            grid(body, 2, rowsFor(body), gap = 8f) { cr, row, col ->
                val src = if (col == 0) today else tom
                src.getOrNull(row)?.let { cell(cr, it.first, it.second, dim = col == 0 && it.first == labels.end) }
            }
        }

        fun stats(r: RectF, cols: Int) {
            val rest = st.rest.filter { !it.isBreak }
            val left = rest.size + if (st.now) 0 else 1
            val later = rest.getOrNull(1) ?: info.nextDay.firstOrNull()
            val laterDay = if (rest.size < 2) info.nextDayLabel.lowercase() + " " else ""
            val items = listOf(
                Triple(labels.next, rest.getOrNull(0)?.let { subj(it) } ?: "—", rest.getOrNull(0)?.let { it.startText + if (it.changed) " · ${labels.change}" else "" } ?: labels("последний", "viimane", "last")),
                Triple(labels("ПОТОМ", "SIIS", "THEN"), later?.let { subj(it) } ?: "—", later?.let { laterDay + it.startText } ?: ""),
                Triple(labels.average, cfg.avg, ""),
                Triple(labels("ПРОПУСКИ", "PUUDUMISED", "ABSENCES"), cfg.miss, cfg.missSub),
                Triple(labels("ДО КОНЦА ДНЯ", "PÄEVA LÕPUNI", "UNTIL END OF DAY"), "$left ${labels.lessons(left)}", st.day.lastOrNull()?.let { "${labels.until} ${it.endText}" } ?: ""),
                Triple(info.nextDayLabel.uppercase().ifBlank { labels.next }, info.nextDay.firstOrNull()?.startText ?: "—", info.nextDay.firstOrNull()?.let { subj(it) } ?: ""),
            )
            val rows = if (cols == 1) min(rowsFor(r, 40f), 3) else 3
            grid(r, cols, rows) { cr, row, col ->
                val it = items.getOrNull(row * cols + col) ?: return@grid
                cell(cr, it.second, it.third, label = it.first)
            }
        }

        /** График среднего балла и линия цели 3,7. */
        fun avgChart(r: RectF) {
            val s = cfg.avgSeries
            if (s.size < 2) return cell(r, labels("Оценок пока мало", "Liiga vähe hindeid", "Too few grades"), labels("график появится позже", "graafik ilmub hiljem", "chart available later"))
            val goal = 3.7f
            val lo = minOf(goal, s.min()) - 0.1f; val hi = maxOf(goal, s.max()) + 0.1f
            val lab = paint(10f, p.muted, true, p.mono)
            val big = paint(20f, p.text, true, true)
            val last = s.last(); val d = last - s.first()
            fun f(x: Float) = "%.2f".format(java.util.Locale.US, x).trimEnd('0').trimEnd('.').replace('.', ',')
            val hh = lineH(big)
            val base = r.top - big.fontMetrics.ascent
            var x = r.left
            val wide = r.width() >= 230
            if (wide) { c.drawText(labels.average, x, base, lab); x += lab.measureText(labels.average) + 8 }
            c.drawText(f(last), x, base, big); x += big.measureText(f(last)) + 8
            val positive = if (Color.luminance(p.bg1) > .5f) "#176B45" else "#30D158"
            val dp = paint(11f, if (d >= 0) Color.parseColor(positive) else p.red, true, true)
            c.drawText((if (d >= 0) "▲ " else "▼ ") + f(kotlin.math.abs(d)), x, base, dp)
            val gl = labels("цель 3,7", "siht 3,7", "goal 3.7")
            if (wide) c.drawText(gl, r.right - lab.measureText(gl), base, lab)
            val g = RectF(r.left + 3, r.top + hh + 8, r.right - 3, r.bottom - 3)
            fun X(i: Int) = g.left + i * g.width() / (s.size - 1)
            fun Y(v: Float) = g.bottom - (v - lo) / (hi - lo) * g.height()
            val dash = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1f; color = a(p.muted, .6f)
                pathEffect = android.graphics.DashPathEffect(floatArrayOf(3f, 4f), 0f) }
            c.drawLine(r.left, Y(goal), r.right, Y(goal), dash)
            val path = Path().apply { s.forEachIndexed { i, v -> if (i == 0) moveTo(X(i), Y(v)) else lineTo(X(i), Y(v)) } }
            c.drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2.4f; color = p.accent
                strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND })
            fill.color = p.accent; c.drawCircle(X(s.size - 1), Y(last), 4f, fill)
        }

        /** Неделя: дни × уроки. Прошедшие бледнее, текущий ярко, замены красным, отменённые рамкой. */
        fun week(r: RectF) {
            val today = java.time.LocalDate.now()
            var mon = today.with(java.time.DayOfWeek.MONDAY)
            if (today.dayOfWeek.value >= 6) mon = mon.plusDays(7)
            val names = java.time.DayOfWeek.values().take(5).map { labels.weekday(it).uppercase() }
            val rows = (0 until 5).map { i ->
                val date = mon.plusDays(i.toLong()).toString()
                val cells = arrayOfNulls<String>(10)
                var n = 0
                // по порядку уроков в дне: сдвоенные уроки иначе дают дыры
                val dl = info.lessons.filter { it.date == date && !it.isBreak }
                dl.filter { x -> !x.removed || dl.none { y -> !y.removed && y.startText == x.startText } }.forEach { x ->
                    val k = n
                    if (k > 9) return@forEach
                    val v = when { x.removed -> "r"; x.start <= now && now < x.end -> "now"; x.end <= now -> "x"; x.changed -> "c"; else -> "n" }
                    if (cells[k] == null || cells[k] == "r") cells[k] = v
                    n = maxOf(n, k + 1)
                }
                Triple(names[i], date == today.toString(), cells.take(maxOf(n, 0)))
            }
            val cols = maxOf(1, rows.maxOf { it.third.size })
            if (rows.all { it.third.isEmpty() }) return cell(r, labels("Неделя ещё не загружена", "Nädal pole veel laaditud", "Week not loaded yet"), "")
            val gap = 4f
            val rh = (r.height() - gap * 4) / 5
            val lab = paint(10f, p.muted, true, p.mono)
            val lw = 26f
            val cw = (r.width() - lw - gap * (cols - 1)) / cols
            rows.forEachIndexed { ri, (name, isToday, cells) ->
                val y = r.top + ri * (rh + gap)
                lab.color = if (isToday) p.accent else p.muted
                line(c, name, r.left, y + (rh - lineH(lab)) / 2, lw, lab)
                val ch = min(rh, 22f); val cy = y + (rh - ch) / 2
                for (ci in 0 until cols) {
                    val v = cells.getOrNull(ci) ?: continue
                    val x = r.left + lw + ci * (cw + gap)
                    val box = RectF(x, cy, x + cw, cy + ch)
                    when (v) {
                        "x" -> { fill.color = a(p.accent, .35f); c.drawRoundRect(box, 4f, 4f, fill) }
                        "now" -> { fill.color = p.accent; c.drawRoundRect(box, 4f, 4f, fill) }
                        "c" -> { fill.color = p.red; c.drawRoundRect(box, 4f, 4f, fill) }
                        "r" -> c.drawRoundRect(RectF(box.left + .75f, box.top + .75f, box.right - .75f, box.bottom - .75f), 4f, 4f,
                            Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1.5f; color = p.red })
                        else -> { fill.color = p.track; c.drawRoundRect(box, 4f, 4f, fill) }
                    }
                }
            }
        }

        /** Повестка: слева день, отсчёт и кольцо со средним баллом, справа карточки уроков. */
        fun agenda(r: RectF) {
            val tg = target()
            val m = minsTo(tg.t)
            val start = java.util.Calendar.getInstance().apply { timeInMillis = l.start }
            val wdays = (0..6).map { labels.weekday(java.time.DayOfWeek.of(if (it == 0) 7 else it)) }
            val dl = info.dayLabel(l.date)
            val wd = if (dl != labels.today) dl else wdays[start.get(java.util.Calendar.DAY_OF_WEEK) - 1]
            val date = "${start.get(java.util.Calendar.DAY_OF_MONTH)}"
            val left = (if (st.now && !tg.day) "↘ " else "↗ ") + if (m >= 60) "${hm(m)} ${labels.hour}" else "$m ${labels.min}"
            val av = cfg.avg.replace(',', '.').toFloatOrNull()
            val frac = if (av != null) ((av - 1) / 4).coerceIn(0f, 1f) else tg.frac
            val num = if (av != null) "%.1f".format(java.util.Locale.US, av).replace('.', ',') else "${(frac * 100).toInt()}"
            fun ringAt(o: RectF) {
                val rs = o.width(); val sw = rs * 0.13f
                val oo = RectF(o.left + sw / 2, o.top + sw / 2, o.right - sw / 2, o.bottom - sw / 2)
                val sp = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = sw; strokeCap = Paint.Cap.ROUND; color = p.track }
                c.drawArc(oo, 0f, 360f, false, sp)
                sp.color = p.accent
                if (frac > 0.005f) c.drawArc(oo, -90f, 360f * frac, false, sp)
                val np = paint(rs * 0.3f, p.text, true, true)
                line(c, num, o.left, o.centerY() - lineH(np) / 2, rs, np, 1)
            }
            val narrow = r.width() < 240
            val list: RectF
            if (narrow) {
                // узкий: день и отсчёт строкой сверху, карточки на всю ширину
                val big = paint(26f, p.text, true, p.mono)
                val hh = lineH(big)
                line(c, date, r.left, r.top, 60f, big)
                val dw = big.measureText(date) + 8
                val sm = paint(13f, p.muted, mono = p.mono)
                val acc = paint(12f, p.accent, mono = true)
                line(c, wd, r.left + dw, r.top + 2, r.width() - dw - hh, sm)
                line(c, left, r.left + dw, r.top + 2 + lineH(sm), r.width() - dw - hh, acc)
                ringAt(RectF(r.right - hh, r.top, r.right, r.top + hh))
                list = RectF(r.left, r.top + hh + 10, r.right, r.bottom)
            } else {
                val lw = min(96f, r.width() * 0.3f)
                val k = (r.height() / 150f).coerceIn(0.75f, 1f)
                var y = r.top
                y += line(c, wd, r.left, y, lw, paint(17f * k, p.muted, mono = p.mono))
                y += line(c, date, r.left, y - 2, lw, paint(36f * k, p.text, true, p.mono)) - 2
                y += line(c, left, r.left, y + 2, lw + 4, paint(12f, p.accent, mono = true)) + 8
                // кольцо снизу, если под ним есть место
                val rs = minOf(54f, lw, r.bottom - y)
                if (rs >= 28f) ringAt(RectF(r.left, r.bottom - rs, r.left + rs, r.bottom))
                list = RectF(r.left + lw + 12, r.top, r.right, r.bottom)
            }
            val items = (listOf(l) + st.rest.filter { !it.isBreak && !it.removed }).sortedBy { it.start }.map { it to false } +
                info.nextDay.map { it to true }
            val ch = (list.height() / 2.6f).coerceIn(40f, 58f)
            if (items.isEmpty()) return cell(RectF(list.left, list.top, list.right, list.top + ch), labels("Уроков больше нет", "Rohkem tunde pole", "No more lessons"), "")
            val tp = paint(15f, p.text, true, p.mono)
            val mp = paint(12f, p.muted, mono = true)
            var cy = list.top
            c.save(); c.clipRect(list)
            for ((x, tom) in items) {
                if (cy >= list.bottom) break
                val box = RectF(list.left, cy, list.right, cy + ch)
                // нижняя карточка, которая не влезла, тает
                val alpha = if (box.bottom > list.bottom + 1) 0.45f else 1f
                if (x === l && st.now) {
                    fill.shader = LinearGradient(box.left, box.top, box.right, box.bottom, a(p.accent, .34f), a(p.accent, .12f), Shader.TileMode.CLAMP)
                    c.drawRoundRect(box, 14f, 14f, fill); fill.shader = null
                } else { fill.color = a(p.cell, Color.alpha(p.cell) / 255f * alpha); c.drawRoundRect(box, 14f, 14f, fill) }
                tp.color = a(p.text, alpha); mp.color = a(p.muted, Color.alpha(p.muted) / 255f * alpha)
                val hh = lineH(tp) + 2 + lineH(mp)
                var ty = box.top + (ch - hh) / 2
                c.save(); c.clipRect(box.left + 12, box.top, box.right - 12, box.bottom)
                ty += line(c, if (p.mono) subj(x).uppercase() else subj(x), box.left + 12, ty, box.width() - 24, tp) + 2
                line(c, (if (tom) "${info.nextDayLabel} · " else "") + if (box.width() < 170) "${x.startText}–${x.endText}" else timeRoom(x), box.left + 12, ty, box.width() - 24, mp)
                c.restore()
                cy += ch + 6
            }
            c.restore()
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
                val gt = if (gapMin > 0) "$gapMin ${labels.min}" else ""
                val gw = if (gt.isNotEmpty() && cr.width() > (if (p.mono) 175f else 165f)) gp.measureText(gt) + 4 else 0f
                line(c, "${txt(x.second)}–${txt(x.third)}", cr.left + px + numW, y, cr.width() - px * 2 - numW - gw, tp)
                if (gw > 0) line(c, gt, cr.right - px - gw, cr.centerY() - lineH(gp) / 2, gw, gp, 2)
            }
        }
    }
}

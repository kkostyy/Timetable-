package ee.mreal.uroki

import android.content.Context
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.text.Normalizer
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Урок (или несколько уроков групп в одно время), уже с учётом замен. */
data class Lesson(
    val date: String,
    val start: Long,
    var end: Long,
    val startText: String,
    var endText: String,
    val period: String,
    val subjects: MutableList<String> = mutableListOf(),
    val rooms: MutableList<String> = mutableListOf(),
    val groups: MutableList<String> = mutableListOf(),
    var changed: Boolean = false,
    val removed: Boolean = false,
    var isBreak: Boolean = false,
) {
    val subject get() = subjects.joinToString(" / ")
    val room get() = rooms.joinToString(", ")
    var icon: String = "book"
}

data class State(val now: Boolean, val lesson: Lesson, val index: Int, val day: List<Lesson>, val rest: List<Lesson>)

/** Работа с EduPage: справочник, текущее расписание с заменами, кэш, логика уроков. Повторяет web/core.js. */
class Repo(private val ctx: Context) {
    companion object {
        const val DEFAULT_SCHOOL = "mreal.edupage.org"
        private val HOST_RE = Regex("^[a-z0-9-]+\\.edupage\\.org$")
        fun isEduUrl(url: String): Boolean {
            val u = runCatching { java.net.URI(url) }.getOrNull() ?: return false
            return u.scheme == "https" && HOST_RE.matches(u.host ?: "")
        }
        const val CHECK_MIN = 30L
        private val ZONE: ZoneId get() = ZoneId.systemDefault()

        fun plain(s: String): String =
            Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "")

        fun hmText(hm: String) = hm.replace(Regex("^0(\\d)"), "$1")
        fun schoolYear(d: LocalDate) = if (d.monthValue >= 8) d.year else d.year - 1
        fun epoch(date: String, hm: String): Long =
            LocalDateTime.of(LocalDate.parse(date), LocalTime.parse(if (hm.length == 4) "0$hm" else hm))
                .atZone(ZONE).toInstant().toEpochMilli()
    }

    private val dir = File(ctx.filesDir, "uroki").apply { mkdirs() }
    private val prefs = ctx.getSharedPreferences("uroki", Context.MODE_PRIVATE)

    // ---------- настройки (сохраняет веб-интерфейс) ----------
    var settingsJson: String
        get() = prefs.getString("settings", "{}") ?: "{}"
        set(v) { prefs.edit().putString("settings", v).apply() }
    val settings: JSONObject get() = runCatching { JSONObject(settingsJson) }.getOrDefault(JSONObject())
    val classId: String? get() = settings.optString("classId").takeIf { it.isNotBlank() && it != "null" }
    val school: String get() = settings.optString("school").takeIf { HOST_RE.matches(it) } ?: DEFAULT_SCHOOL
    private val schoolUrl get() = "https://$school"
    private val key get() = school.substringBefore(".edupage.org").replace(Regex("\\W"), "_")

    /** Цвета темы (сайт присылает готовую тему, как в web/theme.js). */
    data class Theme(
        val text: Int, val muted: Int, val accent: Int, val onAccent: Int,
        val brown: Int, val onBrown: Int, val card: Int, val card2: Int,
    )
    val theme: Theme get() {
        val t = settings.optJSONObject("resolvedTheme")
        fun c(k: String, d: String): Int {
            val v = t?.optString(k).orEmpty().ifBlank { d }
            return runCatching { android.graphics.Color.parseColor(v) }.getOrDefault(android.graphics.Color.parseColor(d))
        }
        return Theme(
            c("text", "#EDEDED"), c("muted", "#A1A1A6"), c("accent", "#E9A23B"), c("onAccent", "#1A1206"),
            c("brown", "#2A2A2F"), c("onBrown", "#EDEDED"), c("card", "#18181B"), c("card2", "#222226"),
        )
    }

    // ---------- файлы ----------
    fun file(name: String) = File(dir, name)
    private fun read(name: String): JSONObject? = runCatching { JSONObject(file(name).readText()) }.getOrNull()
    private fun write(name: String, o: Any) = file(name).writeText(o.toString())

    // ---------- сеть ----------
    fun post(url: String, body: String): String {
        val c = URL(url).openConnection() as HttpURLConnection
        c.requestMethod = "POST"
        c.connectTimeout = 15000
        c.readTimeout = 30000
        c.doOutput = true
        c.setRequestProperty("Content-Type", "application/json; charset=utf-8")
        c.outputStream.use { it.write(body.toByteArray()) }
        if (c.responseCode !in 200..299) throw RuntimeException("HTTP ${c.responseCode}")
        return c.inputStream.bufferedReader().use { it.readText() }
    }

    private fun edu(path: String, args: JSONArray): JSONObject {
        val body = JSONObject().put("__args", args).put("__gsh", "00000000").toString()
        return JSONObject(post(schoolUrl + path, body)).getJSONObject("r")
    }

    // ---------- справочник ----------
    /** Только сохранённый справочник, без сети (для виджета в главном потоке). */
    fun cachedBase(): JSONObject? = read("base_$key.json")

    fun base(force: Boolean = false): JSONObject? {
        val cached = read("base_$key.json")
        val fresh = cached != null && System.currentTimeMillis() - cached.optLong("fetched") < 24 * 3600_000L
        if (fresh && !force) return cached
        return runCatching { fetchBase().also { write("base_$key.json", it) } }.getOrElse { cached }
    }

    private fun fetchBase(): JSONObject {
        val today = LocalDate.now()
        val viewer = edu("/timetable/server/ttviewer.js?__func=getTTViewerData", JSONArray().put(JSONObject.NULL).put(schoolYear(today)))
        val reg = viewer.getJSONObject("regular")
        val list = reg.optJSONArray("timetables") ?: JSONArray()
        var ttNum = reg.optString("default_num")
        var best = ""
        for (i in 0 until list.length()) {
            val t = list.getJSONObject(i)
            val from = t.optString("datefrom")
            if (from <= today.toString() && from > best) { best = from; ttNum = t.optString("tt_num") }
        }
        val r = edu("/timetable/server/regulartt.js?__func=regularttGetData", JSONArray().put(JSONObject.NULL).put(ttNum))
        val tables = r.getJSONObject("dbiAccessorRes").getJSONArray("tables")
        val T = mutableMapOf<String, JSONArray>()
        for (i in 0 until tables.length()) {
            val t = tables.getJSONObject(i)
            T[t.getString("id")] = t.optJSONArray("data_rows") ?: JSONArray()
        }
        fun rows(n: String) = T[n]?.let { a -> (0 until a.length()).map { a.getJSONObject(it) } } ?: emptyList()

        val subjects = JSONObject(); rows("subjects").forEach { subjects.put(it.getString("id"), it.optString("name")) }
        val rooms = JSONObject(); rows("classrooms").forEach { rooms.put(it.getString("id"), it.optString("short").ifBlank { it.optString("name") }) }
        val periods = JSONObject(); rows("periods").forEach {
            periods.put(it.getString("period"), JSONObject().put("name", it.optString("name").ifBlank { it.getString("period") })
                .put("start", it.optString("starttime")).put("end", it.optString("endtime")))
        }
        val classes = JSONArray(); rows("classes").forEach { classes.put(JSONObject().put("id", it.getString("id")).put("name", it.optString("name").split(Regex(",\\s+")).first().trim())) }

        val groupById = rows("groups").associateBy { it.getString("id") }
        val used = mutableMapOf<String, MutableSet<String>>()
        rows("lessons").forEach { l ->
            val gids = l.optJSONArray("groupids") ?: JSONArray()
            for (i in 0 until gids.length()) {
                val g = groupById[gids.getString(i)] ?: continue
                if (g.optBoolean("entireclass")) continue
                used.getOrPut(g.getString("classid") + ":" + g.optString("ascttdivision")) { mutableSetOf() }
                    .add(subjects.optString(l.optString("subjectid")))
            }
        }
        val groups = JSONObject()
        rows("groups").forEach { g ->
            if (g.optBoolean("entireclass")) return@forEach
            val key = g.getString("classid") + ":" + g.optString("ascttdivision")
            if (key !in used) return@forEach
            val cls = groups.optJSONObject(g.getString("classid")) ?: JSONObject().also { groups.put(g.getString("classid"), it) }
            val div = cls.optJSONObject(g.optString("ascttdivision")) ?: JSONObject()
                .put("names", JSONArray()).put("subjects", JSONArray(used[key]!!.toList()))
                .also { cls.put(g.optString("ascttdivision"), it) }
            div.getJSONArray("names").put(g.optString("name").trim())
        }
        return JSONObject().put("fetched", System.currentTimeMillis()).put("ttNum", ttNum)
            .put("subjects", subjects).put("rooms", rooms).put("periods", periods)
            .put("classes", classes).put("groups", groups)
    }

    // ---------- текущее расписание с заменами ----------
    data class Current(val fetched: Long, val items: JSONArray, val offline: Boolean)

    private fun curName(id: String) = "cur_${key}_" + id.replace(Regex("\\W"), "_") + ".json"

    fun cachedCurrent(id: String): Current? =
        read(curName(id))?.let { Current(it.optLong("fetched"), it.optJSONArray("items") ?: JSONArray(), false) }

    fun current(id: String, force: Boolean = false): Current? {
        val cached = cachedCurrent(id)
        if (cached != null && !force && System.currentTimeMillis() - cached.fetched < (CHECK_MIN - 2) * 60_000) return cached
        return runCatching {
            val today = LocalDate.now()
            val monday = today.minusDays(((today.dayOfWeek.value + 6) % 7).toLong())
            val args = JSONObject()
                .put("year", schoolYear(today)).put("datefrom", monday.toString()).put("dateto", monday.plusDays(13).toString())
                .put("table", "classes").put("id", id).put("showColors", true).put("showIgroupsInClasses", false)
                .put("showOrig", true).put("log_module", "CurrentTTView")
            val r = edu("/timetable/server/currenttt.js?__func=curentttGetData", JSONArray().put(JSONObject.NULL).put(args))
            val src = r.optJSONArray("ttitems") ?: JSONArray()
            val items = JSONArray()
            for (i in 0 until src.length()) {
                val it = src.getJSONObject(i)
                val o = JSONObject().put("date", it.optString("date")).put("p", it.optString("uniperiod"))
                    .put("s", it.optString("starttime")).put("e", it.optString("endtime"))
                    .put("subj", it.optString("subjectid")).put("cls", it.optJSONArray("classids") ?: JSONArray())
                    .put("g", it.optJSONArray("groupnames") ?: JSONArray()).put("rooms", it.optJSONArray("classroomids") ?: JSONArray())
                if (it.has("name")) o.put("name", it.optString("name"))
                if (it.optBoolean("changed")) o.put("ch", 1)
                if (it.optBoolean("removed")) o.put("rm", 1)
                items.put(o)
            }
            val obj = JSONObject().put("fetched", System.currentTimeMillis()).put("items", items)
            write(curName(id), obj)
            Current(obj.getLong("fetched"), items, false)
        }.getOrElse { cached?.copy(offline = true) }
    }

    // ---------- словарь ----------
    private val dict: JSONObject by lazy {
        JSONObject(ctx.assets.open("web/dict.json").bufferedReader().use { it.readText() })
    }

    private fun pairs(key: String): List<Pair<String, String>> {
        val a = dict.getJSONArray(key)
        return (0 until a.length()).map { a.getJSONArray(it).let { p -> p.getString(0) to p.getString(1) } }
    }
    private val ruPairs by lazy { pairs("ru") }
    private val iconPairs by lazy {
        val m = JSONObject(ctx.assets.open("web/icons.json").bufferedReader().use { it.readText() }).getJSONArray("map")
        (0 until m.length()).map { m.getJSONArray(it).let { p -> plain(p.getString(0)) to p.getString(1) } }
    }

    private val enPairs by lazy { runCatching { pairs("en") }.getOrDefault(emptyList()) }

    fun subjectName(raw: String, lang: String): String {
        val table = when (lang) { "ru" -> ruPairs; "en" -> enPairs; else -> return raw }
        val p = plain(raw)
        return table.firstOrNull { p.contains(it.first) }?.second ?: raw
    }

    fun iconFor(name: String): String {
        val p = plain(name)
        return iconPairs.firstOrNull { p.contains(it.first) }?.second ?: "book"
    }

    fun groupName(raw: String, lang: String): String {
        if (lang != "ru") return raw
        return raw.replace(Regex("t[üu]drukud", RegexOption.IGNORE_CASE), "девочки")
            .replace(Regex("poisid", RegexOption.IGNORE_CASE), "мальчики")
            .replace(Regex("r[üu]hm", RegexOption.IGNORE_CASE), "группа")
            .replace(Regex("\\bgr\\b\\.?", RegexOption.IGNORE_CASE), "гр.")
    }

    // ---------- уроки ----------
    fun lessons(base: JSONObject, id: String, items: JSONArray): List<Lesson> {
        val s = settings
        val lang = s.optString("lang", "ru").ifBlank { "ru" }
        val showBreaks = s.optBoolean("showBreaks", true)
        val hide = s.optJSONArray("hide")?.let { a -> (0 until a.length()).map { plain(a.getString(it)) } } ?: listOf(plain("uussisserändaja"))
        val mine = s.optJSONObject("groups")?.optJSONObject(id) ?: JSONObject()
        val subjGroups = s.optJSONObject("subjGroups")?.optJSONObject(id) ?: JSONObject()
        val pick = s.optJSONObject("subjPick")?.optJSONObject(id) ?: JSONObject()
        val hiddenSlots = s.optJSONObject("hidden")?.optJSONArray(id)?.let { a -> (0 until a.length()).map { a.getString(it) }.toSet() } ?: emptySet()
        val divs = base.optJSONObject("groups")?.optJSONObject(id) ?: JSONObject()
        fun divisionOf(g: String): String? {
            for (d in divs.keys()) {
                val names = divs.getJSONObject(d).getJSONArray("names")
                for (i in 0 until names.length()) if (names.getString(i) == g) return d
            }
            return null
        }

        val subjects = base.getJSONObject("subjects")
        val rooms = base.getJSONObject("rooms")
        val periods = base.optJSONObject("periods") ?: JSONObject()
        val slots = linkedMapOf<String, Lesson>()
        for (i in 0 until items.length()) {
            val it = items.getJSONObject(i)
            val cls = it.optJSONArray("cls")
            if (cls != null && cls.length() > 0 && (0 until cls.length()).none { k -> cls.getString(k) == id }) continue
            val raw = it.optString("name").ifBlank { subjects.optString(it.optString("subj")).ifBlank { "Урок" } }
            if (hide.any { h -> h.isNotBlank() && plain(raw).contains(h) }) continue
            val gRaw = it.optJSONArray("g")
            val gCount = if (gRaw == null) 0 else (0 until gRaw.length()).count { k -> gRaw.optString(k).isNotBlank() }
            if (hide.isNotEmpty() && plain(raw).startsWith("eesti k") && gCount == 0 && (cls?.length() ?: 0) >= 3) continue
            if (hiddenSlots.isNotEmpty() && slotKey(it.optString("date"), it.optString("p"), raw) in hiddenSlots) continue
            val name = subjectName(raw, lang)
            val isBreak = Regex("vahetund|soogi").containsMatchIn(plain(raw))
            if (isBreak && !showBreaks) continue

            val ga = it.optJSONArray("g") ?: JSONArray()
            val gnames = (0 until ga.length()).map { k -> ga.optString(k).trim() }.filter { g -> g.isNotBlank() }
            val pk = if (pick.length() > 0) pick.optString(subjKey(raw)) else ""
            if (pk.isNotBlank()) {
                if (pk == "*") { /* все группы */ }
                else if (pk.startsWith("raw:")) { if (raw != pk.removePrefix("raw:")) continue }
                else if (gnames.isNotEmpty() && pk !in gnames) continue
            } else if (gnames.isNotEmpty()) {
                val ok = gnames.any { g ->
                    val d = divisionOf(g) ?: return@any true
                    val my = subjGroups.optString(raw).ifBlank { mine.optString(d) }
                    my.isBlank() || my == g
                }
                if (!ok) continue
            }
            val date = it.optString("date"); val st = it.optString("s"); val en = it.optString("e")
            if (date.isBlank() || st.isBlank() || en.isBlank()) continue
            val removed = it.optInt("rm") == 1
            val key = "$date $st" + if (removed) " x" else ""
            val per = periods.optJSONObject(it.optString("p"))?.optString("name") ?: it.optString("p")
            val slot = slots.getOrPut(key) {
                Lesson(date, epoch(date, st), epoch(date, en), hmText(st), hmText(en), per, removed = removed, isBreak = isBreak)
            }
            if (epoch(date, en) > slot.end) { slot.end = epoch(date, en); slot.endText = hmText(en) }
            if (name !in slot.subjects) slot.subjects.add(name)
            val ra = it.optJSONArray("rooms") ?: JSONArray()
            for (k in 0 until ra.length()) rooms.optString(ra.getString(k)).takeIf { r -> r.isNotBlank() && r !in slot.rooms }?.let { r -> slot.rooms.add(r) }
            gnames.map { g -> groupName(g, lang) }.forEach { g -> if (g !in slot.groups) slot.groups.add(g) }
            if (it.optInt("ch") == 1) slot.changed = true
            slot.isBreak = slot.isBreak && isBreak
        }
        val active = slots.values.filter { !it.removed }
        return slots.values
            .filter { s2 -> !s2.removed || active.none { a -> a.date == s2.date && a.start < s2.end && a.end > s2.start } }
            .onEach { it.icon = iconFor(it.subjects.firstOrNull() ?: "") }
            .sortedWith(compareBy({ it.start }, { it.removed }))
    }

    /** Предмет без номера группы в названии, как subjKey в web/core.js. */
    private fun subjKey(raw: String): String {
        val a = raw.replace(Regex("(^|[\\s,.:-]+)(grupp|rühm|ruhm|group|gr\\.?|гр\\.?|группа)\\s*\\d+\\s*$", RegexOption.IGNORE_CASE), "")
            .replace(Regex("\\s+\\d+\\s*$"), "").trim()
        return a.ifBlank { raw }
    }

    fun state(lessons: List<Lesson>, now: Long = System.currentTimeMillis()): State? {
        val act = lessons.filter { !it.removed }
        for (l in act) {
            if (l.end <= now) continue
            val day = act.filter { it.date == l.date }
            val idx = day.indexOf(l)
            return State(l.start <= now, l, idx, day, day.drop(idx + 1))
        }
        return null
    }

    fun dayLabel(date: String): String {
        val d = LocalDate.parse(date)
        val diff = java.time.temporal.ChronoUnit.DAYS.between(LocalDate.now(), d)
        return when (diff) {
            0L -> "Сегодня"
            1L -> "Завтра"
            else -> listOf("Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье")[d.dayOfWeek.value - 1]
        }
    }

    // ---------- новые замены ----------
    fun newChanges(base: JSONObject, id: String, items: JSONArray): List<String> {
        val today = LocalDate.now().toString()
        val horizon = LocalDate.now().plusDays(2).toString()
        val keys = mutableListOf<String>()
        val fresh = mutableListOf<JSONObject>()
        val seenFile = "seen_${key}_" + id.replace(Regex("\\W"), "_") + ".json"
        val seen = runCatching { JSONArray(file(seenFile).readText()) }.getOrNull()
        val seenSet = seen?.let { a -> (0 until a.length()).map { a.getString(it) }.toSet() }
        for (i in 0 until items.length()) {
            val it = items.getJSONObject(i)
            if (it.optInt("ch") != 1 && it.optInt("rm") != 1) continue
            if (it.optString("date") < today) continue
            val key = listOf(it.optString("date"), it.optString("p"), it.optString("subj"),
                it.optJSONArray("g")?.join("+") ?: "", if (it.optInt("rm") == 1) "x" else "c",
                it.optJSONArray("rooms")?.join("+") ?: "").joinToString("|")
            keys.add(key)
            if (seenSet != null && key !in seenSet && it.optString("date") <= horizon) fresh.add(it)
        }
        file(seenFile).writeText(JSONArray(keys).toString())
        val lang = settings.optString("lang", "ru")
        return fresh.take(6).map {
            val n = subjectName(base.getJSONObject("subjects").optString(it.optString("subj")).ifBlank { "Урок" }, lang)
            val t = hmText(it.optString("s"))
            if (it.optInt("rm") == 1) "✕ ${dayLabel(it.optString("date"))}, $t: $n — отменён"
            else "↻ ${dayLabel(it.optString("date"))}, $t: $n"
        }
    }

    // ---------- фон ----------
    fun saveBackgrounds(json: String) {
        listOf("small", "medium", "large", "wide", "tall").forEach { file("bg_$it.jpg").delete() }
        if (json.isBlank()) return
        val o = JSONObject(json)
        for (k in o.keys()) file("bg_$k.jpg").writeBytes(Base64.decode(o.getString(k), Base64.DEFAULT))
    }
}

val HM: DateTimeFormatter = DateTimeFormatter.ofPattern("H:mm")

/** Тот же ключ, что slotKey в web/core.js: день недели (0 = вс) | номер урока | предмет. */
fun slotKey(date: String, p: String, raw: String): String {
    val dow = try { java.time.LocalDate.parse(date).dayOfWeek.value % 7 } catch (_: Exception) { -1 }
    return "$dow|$p|$raw"
}

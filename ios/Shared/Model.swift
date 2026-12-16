import Foundation
import SwiftUI

/// Общие данные приложения и виджета (App Group). Повторяет web/core.js.
enum Shared {
    static let group = "group.ee.mreal.uroki"
    static let checkMinutes: Double = 30

    static var defaults: UserDefaults { UserDefaults(suiteName: group) ?? .standard }

    static var container: URL {
        let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
            ?? FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let dir = url.appendingPathComponent("uroki", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    static func file(_ name: String) -> URL { container.appendingPathComponent(name) }

    static func readJSON(_ name: String) -> [String: Any]? {
        guard let d = try? Data(contentsOf: file(name)) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    static func writeJSON(_ name: String, _ obj: Any) {
        if let d = try? JSONSerialization.data(withJSONObject: obj) { try? d.write(to: file(name), options: .atomic) }
    }
}

// MARK: - Настройки (их сохраняет веб-интерфейс)

struct Settings {
    var raw: [String: Any]

    static func load() -> Settings {
        if let s = Shared.defaults.string(forKey: "settings"),
           let d = s.data(using: .utf8),
           let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] {
            return Settings(raw: o)
        }
        return Settings(raw: [:])
    }

    var school: String {
        let s = raw["school"] as? String ?? ""
        return s.range(of: #"^[a-z0-9-]+\.edupage\.org$"#, options: .regularExpression) != nil ? s : "mreal.edupage.org"
    }
    var classId: String? { (raw["classId"] as? String).flatMap { $0.isEmpty ? nil : $0 } }
    var className: String { raw["className"] as? String ?? "" }
    var lang: String { raw["lang"] as? String ?? "ru" }
    var showBreaks: Bool { raw["showBreaks"] as? Bool ?? true }
    var hide: [String] { (raw["hide"] as? [String]) ?? ["uussisserändaja"] }
    var myGroups: [String: String] {
        guard let id = classId, let g = raw["groups"] as? [String: Any] else { return [:] }
        return (g[id] as? [String: String]) ?? [:]
    }
    var hiddenSlots: Set<String> {
        guard let id = classId, let h = raw["hidden"] as? [String: Any], let a = h[id] as? [String] else { return [] }
        return Set(a)
    }
    var subjGroups: [String: String] {
        guard let id = classId, let g = raw["subjGroups"] as? [String: Any] else { return [:] }
        return (g[id] as? [String: String]) ?? [:]
    }
    var theme: Theme { Theme(raw["resolvedTheme"] as? [String: Any] ?? [:]) }
    var key: String { school.replacingOccurrences(of: ".edupage.org", with: "").replacingOccurrences(of: #"\W"#, with: "_", options: .regularExpression) }
}

struct Theme {
    let text, muted, accent, onAccent, brown, onBrown, card, card2, bg: Color

    init(_ t: [String: Any]) {
        func c(_ k: String, _ d: String) -> Color { Color(hex: (t[k] as? String) ?? d) ?? Color(hex: d)! }
        text = c("text", "#EDEDED"); muted = c("muted", "#A1A1A6")
        accent = c("accent", "#E9A23B"); onAccent = c("onAccent", "#1A1206")
        brown = c("brown", "#2A2A2F"); onBrown = c("onBrown", "#EDEDED")
        card = c("card", "#18181B"); card2 = c("card2", "#222226"); bg = c("bg", "#0B0B0C")
    }
}

extension Color {
    init?(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
        self.init(red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
    }
}

// MARK: - Урок

struct Lesson: Identifiable {
    let id = UUID()
    let date: String
    let start: Date
    var end: Date
    let startText: String
    var endText: String
    let period: String
    var subjects: [String] = []
    var rooms: [String] = []
    var groups: [String] = []
    var changed = false
    let removed: Bool
    var isBreak: Bool
    var icon = "book"

    var subject: String { subjects.joined(separator: " / ") }
    var room: String { rooms.joined(separator: ", ") }
}

struct LessonState {
    let now: Bool
    let lesson: Lesson
    let index: Int
    let day: [Lesson]
    let rest: [Lesson]
}

// MARK: - EduPage

enum EduPage {
    static func plain(_ s: String) -> String {
        s.lowercased().folding(options: .diacriticInsensitive, locale: Locale(identifier: "en"))
    }
    static func hm(_ s: String) -> String { s.hasPrefix("0") && s.count == 5 ? String(s.dropFirst()) : s }

    static func schoolYear(_ d: Date) -> Int {
        let c = Calendar.current.dateComponents([.year, .month], from: d)
        return (c.month ?? 9) >= 8 ? (c.year ?? 2026) : (c.year ?? 2026) - 1
    }

    static let ymdFmt: DateFormatter = {
        let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"; return f
    }()
    static let dtFmt: DateFormatter = {
        let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd HH:mm"; return f
    }()
    static func at(_ date: String, _ t: String) -> Date {
        let tt = t.count == 4 ? "0" + t : t
        return dtFmt.date(from: "\(date) \(tt)") ?? Date.distantPast
    }

    static func post(_ host: String, _ path: String, _ args: [Any]) async throws -> [String: Any] {
        var req = URLRequest(url: URL(string: "https://\(host)\(path)")!)
        req.httpMethod = "POST"
        req.timeoutInterval = 25
        req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["__args": args, "__gsh": "00000000"])
        let (data, _) = try await URLSession.shared.data(for: req)
        guard let o = (try JSONSerialization.jsonObject(with: data)) as? [String: Any], let r = o["r"] as? [String: Any] else {
            throw URLError(.badServerResponse)
        }
        return r
    }

    // Справочник раз в сутки
    static func base(_ s: Settings, force: Bool = false) async -> [String: Any]? {
        let name = "base_\(s.key).json"
        let cached = Shared.readJSON(name)
        if let c = cached, !force, Date().timeIntervalSince1970 * 1000 - ((c["fetched"] as? Double) ?? 0) < 86_400_000 { return c }
        do {
            let today = ymdFmt.string(from: Date())
            let viewer = try await post(s.school, "/timetable/server/ttviewer.js?__func=getTTViewerData", [NSNull(), schoolYear(Date())])
            let reg = viewer["regular"] as? [String: Any] ?? [:]
            var ttNum = reg["default_num"] as? String ?? ""
            var best = ""
            for t in (reg["timetables"] as? [[String: Any]] ?? []) {
                let from = t["datefrom"] as? String ?? ""
                if from <= today && from > best { best = from; ttNum = t["tt_num"] as? String ?? ttNum }
            }
            let r = try await post(s.school, "/timetable/server/regulartt.js?__func=regularttGetData", [NSNull(), ttNum])
            var T: [String: [[String: Any]]] = [:]
            for t in ((r["dbiAccessorRes"] as? [String: Any])?["tables"] as? [[String: Any]] ?? []) {
                T[t["id"] as? String ?? ""] = t["data_rows"] as? [[String: Any]] ?? []
            }
            var subjects: [String: String] = [:], rooms: [String: String] = [:], periods: [String: Any] = [:]
            T["subjects"]?.forEach { subjects[$0["id"] as? String ?? ""] = $0["name"] as? String ?? "" }
            T["classrooms"]?.forEach {
                let sh = $0["short"] as? String ?? ""
                rooms[$0["id"] as? String ?? ""] = sh.isEmpty ? ($0["name"] as? String ?? "") : sh
            }
            T["periods"]?.forEach { p in
                let k = p["period"] as? String ?? ""
                periods[k] = ["name": (p["name"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? k,
                              "start": p["starttime"] as? String ?? "", "end": p["endtime"] as? String ?? ""]
            }
            let classes: [[String: String]] = (T["classes"] ?? []).map {
                let n = ($0["name"] as? String ?? "").components(separatedBy: ", ").first ?? ""
                return ["id": $0["id"] as? String ?? "", "name": n.trimmingCharacters(in: .whitespaces)]
            }
            var groupById: [String: [String: Any]] = [:]
            T["groups"]?.forEach { groupById[$0["id"] as? String ?? ""] = $0 }
            var used: [String: Set<String>] = [:]
            T["lessons"]?.forEach { l in
                for gid in (l["groupids"] as? [String] ?? []) {
                    guard let g = groupById[gid], (g["entireclass"] as? Bool) != true else { continue }
                    let key = "\(g["classid"] as? String ?? ""):\(g["ascttdivision"] as? String ?? "")"
                    used[key, default: []].insert(subjects[l["subjectid"] as? String ?? ""] ?? "")
                }
            }
            var groups: [String: [String: [String: Any]]] = [:]
            T["groups"]?.forEach { g in
                guard (g["entireclass"] as? Bool) != true else { return }
                let cid = g["classid"] as? String ?? "", div = g["ascttdivision"] as? String ?? ""
                guard let subj = used["\(cid):\(div)"] else { return }
                var d = groups[cid]?[div] ?? ["names": [String](), "subjects": Array(subj)]
                d["names"] = (d["names"] as? [String] ?? []) + [(g["name"] as? String ?? "").trimmingCharacters(in: .whitespaces)]
                groups[cid, default: [:]][div] = d
            }
            let base: [String: Any] = [
                "fetched": Date().timeIntervalSince1970 * 1000, "ttNum": ttNum, "subjects": subjects, "rooms": rooms,
                "periods": periods, "classes": classes, "groups": groups,
            ]
            Shared.writeJSON(name, base)
            return base
        } catch {
            return cached
        }
    }

    // Текущее расписание с заменами (раз в 30 минут)
    static func current(_ s: Settings, force: Bool = false) async -> (items: [[String: Any]], fetched: Double, offline: Bool)? {
        guard let id = s.classId else { return nil }
        let name = "cur_\(s.key)_\(id.replacingOccurrences(of: #"\W"#, with: "_", options: .regularExpression)).json"
        let cached = Shared.readJSON(name)
        let now = Date().timeIntervalSince1970 * 1000
        if let c = cached, !force, now - ((c["fetched"] as? Double) ?? 0) < (Shared.checkMinutes - 2) * 60_000 {
            return (c["items"] as? [[String: Any]] ?? [], c["fetched"] as? Double ?? 0, false)
        }
        do {
            var cal = Calendar(identifier: .iso8601); cal.firstWeekday = 2
            let monday = cal.date(from: cal.dateComponents([.yearForWeekOfYear, .weekOfYear], from: Date())) ?? Date()
            let args: [String: Any] = [
                "year": schoolYear(Date()), "datefrom": ymdFmt.string(from: monday),
                "dateto": ymdFmt.string(from: monday.addingTimeInterval(13 * 86400)),
                "table": "classes", "id": id, "showColors": true, "showIgroupsInClasses": false,
                "showOrig": true, "log_module": "CurrentTTView",
            ]
            let r = try await post(s.school, "/timetable/server/currenttt.js?__func=curentttGetData", [NSNull(), args])
            let items: [[String: Any]] = (r["ttitems"] as? [[String: Any]] ?? []).map { it in
                var o: [String: Any] = [
                    "date": it["date"] ?? "", "p": it["uniperiod"] ?? "", "s": it["starttime"] ?? "", "e": it["endtime"] ?? "",
                    "subj": it["subjectid"] ?? "", "cls": it["classids"] ?? [], "g": it["groupnames"] ?? [], "rooms": it["classroomids"] ?? [],
                ]
                if let n = it["name"] { o["name"] = n }
                if (it["changed"] as? Bool) == true { o["ch"] = 1 }
                if (it["removed"] as? Bool) == true { o["rm"] = 1 }
                return o
            }
            Shared.writeJSON(name, ["fetched": now, "items": items])
            return (items, now, false)
        } catch {
            if let c = cached { return (c["items"] as? [[String: Any]] ?? [], c["fetched"] as? Double ?? 0, true) }
            return nil
        }
    }

    // Словарь и иконки из веб-версии
    static let dicts: [String: [[String]]] = {
        guard let u = Bundle.main.url(forResource: "dict", withExtension: "json"), let d = try? Data(contentsOf: u),
              let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { return [:] }
        return ["ru": o["ru"] as? [[String]] ?? [], "en": o["en"] as? [[String]] ?? []]
    }()
    static let icons: (paths: [String: String], map: [[String]]) = {
        guard let u = Bundle.main.url(forResource: "icons", withExtension: "json"), let d = try? Data(contentsOf: u),
              let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { return ([:], []) }
        return (o["icons"] as? [String: String] ?? [:], o["map"] as? [[String]] ?? [])
    }()

    static func subjectName(_ raw: String, _ lang: String) -> String {
        guard let table = dicts[lang] else { return raw }
        let p = plain(raw)
        return table.first { $0.count == 2 && p.contains($0[0]) }?[1] ?? raw
    }
    static func iconFor(_ name: String) -> String {
        let p = plain(name)
        return icons.map.first { $0.count == 2 && p.contains(plain($0[0])) }?[1] ?? "book"
    }

    static func lessons(base: [String: Any], s: Settings, items: [[String: Any]]) -> [Lesson] {
        guard let id = s.classId else { return [] }
        let subjects = base["subjects"] as? [String: String] ?? [:]
        let rooms = base["rooms"] as? [String: String] ?? [:]
        let periods = base["periods"] as? [String: [String: Any]] ?? [:]
        let divs = (base["groups"] as? [String: Any])?[id] as? [String: [String: Any]] ?? [:]
        let mine = s.myGroups
        let subjMine = s.subjGroups
        let hide = s.hide.map(plain)
        let hidden = s.hiddenSlots
        func slotKey(_ date: String, _ p: String, _ raw: String) -> String {
            let dow = ymdFmt.date(from: date).map { Calendar(identifier: .gregorian).component(.weekday, from: $0) - 1 } ?? -1
            return "\(dow)|\(p)|\(raw)"
        }
        func divisionOf(_ g: String) -> String? { divs.first { ($0.value["names"] as? [String] ?? []).contains(g) }?.key }

        var slots: [String: Lesson] = [:]
        for it in items {
            if let cls = it["cls"] as? [String], !cls.isEmpty, !cls.contains(id) { continue }
            let raw = (it["name"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? subjects[it["subj"] as? String ?? ""] ?? "Урок"
            if hide.contains(where: { !$0.isEmpty && plain(raw).contains($0) }) { continue }
            let gAll = (it["g"] as? [String] ?? []).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
            if !hide.isEmpty && plain(raw).hasPrefix("eesti k") && gAll.isEmpty && ((it["cls"] as? [String])?.count ?? 0) >= 3 { continue }
            if !hidden.isEmpty && hidden.contains(slotKey(it["date"] as? String ?? "", "\(it["p"] ?? "")", raw)) { continue }
            let name = subjectName(raw, s.lang)
            let isBreak = plain(raw).range(of: "vahetund|soogi", options: .regularExpression) != nil
            if isBreak && !s.showBreaks { continue }
            let gnames = (it["g"] as? [String] ?? []).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
            if !gnames.isEmpty {
                let ok = gnames.contains { g in
                    guard let d = divisionOf(g) else { return true }
                    let my = subjMine[raw] ?? mine[d] ?? ""
                    return my.isEmpty || my == g
                }
                if !ok { continue }
            }
            let date = it["date"] as? String ?? "", st = it["s"] as? String ?? "", en = it["e"] as? String ?? ""
            if date.isEmpty || st.isEmpty || en.isEmpty { continue }
            let removed = (it["rm"] as? Int) == 1
            let key = "\(date) \(st)\(removed ? " x" : "")"
            let p = it["p"] as? String ?? ""
            var slot = slots[key] ?? Lesson(date: date, start: at(date, st), end: at(date, en), startText: hm(st), endText: hm(en),
                                            period: periods[p]?["name"] as? String ?? p, removed: removed, isBreak: isBreak)
            if at(date, en) > slot.end { slot.end = at(date, en); slot.endText = hm(en) }
            if !slot.subjects.contains(name) { slot.subjects.append(name) }
            for r in (it["rooms"] as? [String] ?? []) { if let n = rooms[r], !n.isEmpty, !slot.rooms.contains(n) { slot.rooms.append(n) } }
            for g in gnames where !slot.groups.contains(g) { slot.groups.append(g) }
            if (it["ch"] as? Int) == 1 { slot.changed = true }
            slot.isBreak = slot.isBreak && isBreak
            slots[key] = slot
        }
        let active = slots.values.filter { !$0.removed }
        return slots.values
            .filter { l in !l.removed || !active.contains { $0.date == l.date && $0.start < l.end && $0.end > l.start } }
            .map { var l = $0; l.icon = iconFor(l.subjects.first ?? ""); return l }
            .sorted { $0.start == $1.start ? (!$0.removed && $1.removed) : $0.start < $1.start }
    }

    static func state(_ lessons: [Lesson], now: Date = Date()) -> LessonState? {
        let act = lessons.filter { !$0.removed }
        for l in act where l.end > now {
            let day = act.filter { $0.date == l.date }
            let idx = day.firstIndex { $0.id == l.id } ?? 0
            return LessonState(now: l.start <= now, lesson: l, index: idx, day: day, rest: Array(day.dropFirst(idx + 1)))
        }
        return nil
    }

    static func dayLabel(_ date: String, now: Date = Date()) -> String {
        guard let d = ymdFmt.date(from: date) else { return "" }
        let cal = Calendar.current
        let diff = cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: d)).day ?? 0
        if diff == 0 { return "Сегодня" }
        if diff == 1 { return "Завтра" }
        let names = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"]
        return names[cal.component(.weekday, from: d) - 1]
    }
}

// MARK: - Иконка из пути (только M/L/C/Z, как в web/icons.json)

struct IconShape: Shape {
    let d: String

    func path(in rect: CGRect) -> Path {
        var p = Path()
        let s = min(rect.width, rect.height) / 24
        let ox = rect.minX + (rect.width - 24 * s) / 2, oy = rect.minY + (rect.height - 24 * s) / 2
        func pt(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: ox + x * s, y: oy + y * s) }
        let tokens = d.replacingOccurrences(of: "M", with: " M ").replacingOccurrences(of: "L", with: " L ")
            .replacingOccurrences(of: "C", with: " C ").replacingOccurrences(of: "Z", with: " Z ")
            .split(separator: " ").map(String.init)
        var i = 0, cmd = ""
        func num() -> Double { defer { i += 1 }; return i < tokens.count ? Double(tokens[i]) ?? 0 : 0 }
        while i < tokens.count {
            let t = tokens[i]
            if ["M", "L", "C", "Z"].contains(t) {
                cmd = t; i += 1
                if t == "Z" { p.closeSubpath() }
                continue
            }
            switch cmd {
            case "M": let x = num(), y = num(); p.move(to: pt(x, y)); cmd = "L"
            case "L": let x = num(), y = num(); p.addLine(to: pt(x, y))
            case "C":
                let x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num()
                p.addCurve(to: pt(x, y), control1: pt(x1, y1), control2: pt(x2, y2))
            default: i += 1
            }
        }
        return p
    }
}

struct SubjectIcon: View {
    let name: String
    var body: some View {
        IconShape(d: EduPage.icons.paths[name] ?? EduPage.icons.paths["book"] ?? "")
            .stroke(style: StrokeStyle(lineWidth: 1.8, lineCap: .round, lineJoin: .round))
    }
}

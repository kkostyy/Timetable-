import WidgetKit
import SwiftUI

// Виджет из конструктора (Настройки → Виджет в приложении): стиль, два верхних блока и таблица снизу.
// Повторяет android WidgetArt.kt и web/widget.js.

struct WCfg {
    let style, tl, tr, table: String
    let photo: Bool
    let avg, miss, missSub: String

    init(_ raw: [String: Any]) {
        let w = raw["widget"] as? [String: Any] ?? [:]
        func pick(_ k: String, _ d: String, _ ok: [String]) -> String {
            let v = w[k] as? String ?? ""
            return ok.contains(v) ? v : d
        }
        let tops = ["lesson", "ring", "countdown", "none"]
        style = pick("style", "clean", ["clean", "glass", "gradient", "board", "light", "ocean", "mint", "neon", "sunset", "paper", "purr"])
        tl = pick("tl", "lesson", tops)
        tr = pick("tr", "ring", tops)
        table = pick("table", "next", ["next", "days", "stats", "bells", "none"])
        photo = raw["widgetPhoto"] as? Bool ?? false
        let st = raw["widgetStats"] as? [String: Any] ?? [:]
        func s(_ k: String, _ d: String) -> String {
            let v = st[k] as? String ?? ""
            return v.isEmpty ? d : v
        }
        avg = s("avg", "—"); miss = s("miss", "—"); missSub = s("missSub", "")
    }

    /// Кольцо и отсчёт показывают минуты — тогда нужны записи раз в минуту
    var live: Bool { [tl, tr].contains("ring") || [tl, tr].contains("countdown") }
}

struct Entry: TimelineEntry {
    let date: Date
    let state: LessonState?
    let message: String?
    let theme: Theme
    let bg: UIImage?
    let cfg: WCfg
    let nextDay: [Lesson]
    let nextDayLabel: String
    var bells: [[String]] = []
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry {
        Entry(date: Date(), state: nil, message: "Следующий урок", theme: Theme([:]), bg: nil, cfg: WCfg([:]), nextDay: [], nextDayLabel: "")
    }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        Task { completion(await make(at: Date(), family: context.family, network: false).first ?? placeholder(in: context)) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        Task {
            let entries = await make(at: Date(), family: context.family, network: true)
            // Перезапрос не реже, чем раз в 30 минут — так подтягиваются замены
            completion(Timeline(entries: entries, policy: .after(Date().addingTimeInterval(Shared.checkMinutes * 60))))
        }
    }

    /// Записи на начало и конец уроков, а для кольца и отсчёта — ещё и каждую минуту.
    func make(at now: Date, family: WidgetFamily, network: Bool) async -> [Entry] {
        let s = Settings.load()
        let cfg = WCfg(s.raw)
        let key: String = {
            switch family {
            case .systemSmall: return "small"
            case .systemLarge: return "large"
            default: return "medium"
            }
        }()
        let bg = cfg.photo ? UIImage(contentsOfFile: Shared.file("bg_\(key).jpg").path) : nil
        func msg(_ m: String) -> [Entry] {
            [Entry(date: now, state: nil, message: m, theme: s.theme, bg: bg, cfg: cfg, nextDay: [], nextDayLabel: "")]
        }
        guard s.classId != nil else { return msg("Открой «Уроки» и выбери класс") }
        guard let base = await EduPage.base(s) else { return msg("Нет связи с EduPage") }
        guard let cur = await EduPage.current(s, force: false) else { return msg("Загружаю расписание…") }
        let lessons = EduPage.lessons(base: base, s: s, items: cur.items)
        let perDict = base["periods"] as? [String: Any] ?? [:]
        let bellList: [[String]] = perDict.compactMap { (k, v) -> [String]? in
            guard let o = v as? [String: Any], let a = o["start"] as? String, let b = o["end"] as? String, !a.isEmpty, !b.isEmpty else { return nil }
            let n = o["name"] as? String ?? k
            return [n.isEmpty ? k : n, a, b]
        }.sorted { $0[1].count == $1[1].count ? $0[1] < $1[1] : $0[1].count < $1[1].count }
        let sent: [[String]] = (s.raw["widgetBells"] as? [[String: Any]] ?? []).compactMap { o in
            guard let a = o["s"] as? String, let b = o["e"] as? String, !a.isEmpty, !b.isEmpty else { return nil }
            return [o["name"] as? String ?? "", a, b]
        }
        let bells = Array((bellList.isEmpty ? sent : bellList).prefix(10))
        var points = Set([now])
        for l in lessons where !l.removed && l.end > now && l.start < now.addingTimeInterval(8 * 3600) {
            if l.start > now { points.insert(l.start) }
            points.insert(l.end)
        }
        if cfg.live {
            let m0 = Date(timeIntervalSince1970: (now.timeIntervalSince1970 / 60).rounded(.down) * 60)
            for i in 1...90 { points.insert(m0.addingTimeInterval(Double(i) * 60)) }
        }
        return points.sorted().prefix(130).map { t in
            let st = EduPage.state(lessons, now: t)
            var nd: [Lesson] = []
            var ndLabel = ""
            if let st = st {
                let later = lessons.filter { !$0.removed && !$0.isBreak && $0.date > st.lesson.date }
                if let d = later.first?.date {
                    nd = later.filter { $0.date == d }
                    ndLabel = EduPage.dayLabel(d, now: t)
                }
            }
            return Entry(date: t, state: st, message: st == nil ? "Уроков пока нет" : nil, theme: s.theme, bg: bg, cfg: cfg, nextDay: nd, nextDayLabel: ndLabel, bells: bells)
        }
    }
}

// MARK: - Палитры стилей

struct Pal {
    var bg1, bg2, text, muted, accent, track, cell, red, hi1, hi2, hiText, border: Color
    var mono = false
    var ticks = false
    var serif = false

    static func of(_ style: String, _ t: Theme, photo: Bool) -> Pal {
        func h(_ s: String) -> Color { Color(hex: s) ?? .gray }
        let ink = h("#1A1206")
        var p: Pal
        switch style {
        case "glass":
            p = Pal(bg1: h("#1C1C20").opacity(0.55), bg2: h("#1C1C20").opacity(0.55), text: .white, muted: .white.opacity(0.62),
                    accent: .white, track: .white.opacity(0.16), cell: .white.opacity(0.08), red: h("#FFB3AE"),
                    hi1: .white.opacity(0.92), hi2: .white.opacity(0.7), hiText: h("#111111"), border: .white.opacity(0.16))
        case "gradient":
            p = Pal(bg1: t.accent, bg2: t.accent, text: ink, muted: ink.opacity(0.62), accent: ink, track: ink.opacity(0.15),
                    cell: ink.opacity(0.1), red: h("#9B1C12"), hi1: ink, hi2: ink, hiText: t.accent, border: .clear)
        case "board":
            p = Pal(bg1: h("#0A0A0A"), bg2: h("#0A0A0A"), text: h("#FFB000"), muted: h("#8A6A1E"), accent: h("#FFB000"),
                    track: h("#2E2A20"), cell: h("#151208"), red: h("#FF6B5E"), hi1: h("#FFB000"), hi2: h("#E09A00"),
                    hiText: h("#0A0A0A"), border: h("#2A2A2A"), mono: true, ticks: true)
        case "light":
            p = Pal(bg1: .white, bg2: .white, text: h("#1C1C1E"), muted: h("#8E8A84"), accent: h("#E9842B"), track: h("#F1ECE4"),
                    cell: h("#F6F3EE"), red: h("#C2410C"), hi1: h("#E9842B"), hi2: h("#F5A55B"), hiText: .white, border: .clear)
        case "ocean":
            p = Pal(bg1: h("#0F2A4A"), bg2: h("#1E5A8A"), text: .white, muted: .white.opacity(0.65), accent: h("#5CE1E6"), track: .white.opacity(0.15),
                    cell: .white.opacity(0.08), red: h("#FFB3AE"), hi1: h("#5CE1E6"), hi2: h("#3BA7D9"), hiText: h("#0B1E33"), border: .white.opacity(0.1))
        case "mint":
            p = Pal(bg1: h("#E8F6EE"), bg2: h("#E8F6EE"), text: h("#12372A"), muted: h("#5C7F70"), accent: h("#1E9E6A"), track: h("#CDE9DA"),
                    cell: h("#F6FBF8"), red: h("#C2410C"), hi1: h("#1E9E6A"), hi2: h("#4CC38A"), hiText: .white, border: .clear)
        case "neon":
            p = Pal(bg1: h("#07070A"), bg2: h("#07070A"), text: h("#F5F5F7"), muted: h("#8A8AA0"), accent: h("#FF3EA5"), track: h("#24202E"),
                    cell: h("#14121C"), red: h("#FF6B8A"), hi1: h("#FF3EA5"), hi2: h("#7B5CFF"), hiText: .white, border: h("#FF3EA5").opacity(0.35))
        case "sunset":
            p = Pal(bg1: h("#6B3FA0"), bg2: h("#E9842B"), text: .white, muted: .white.opacity(0.75), accent: .white, track: .white.opacity(0.25),
                    cell: .black.opacity(0.18), red: h("#FFE1DC"), hi1: .white, hi2: .white.opacity(0.75), hiText: h("#3A1F55"), border: .clear)
        case "paper":
            p = Pal(bg1: h("#F4F1EA"), bg2: h("#F4F1EA"), text: h("#111111"), muted: h("#6F6A60"), accent: h("#D64545"), track: h("#E2DCCF"),
                    cell: h("#EAE5D9"), red: h("#D64545"), hi1: h("#111111"), hi2: h("#333333"), hiText: h("#F4F1EA"), border: .clear, serif: true)
        case "purr":
            p = Pal(bg1: h("#141417").opacity(0.86), bg2: h("#141417").opacity(0.86), text: h("#F2F2F4"), muted: h("#A1A1A8"), accent: h("#F4F4F6"),
                    track: .white.opacity(0.08), cell: .white.opacity(0.05), red: h("#FF8B85"), hi1: h("#F4F4F6"), hi2: h("#A9A9B2"),
                    hiText: h("#111113"), border: .white.opacity(0.08))
        default:
            p = Pal(bg1: t.card, bg2: t.card, text: t.text, muted: t.muted, accent: t.accent, track: .white.opacity(0.08),
                    cell: .white.opacity(0.05), red: h("#FF8B85"), hi1: h("#F2EEE8"), hi2: h("#A79E93"), hiText: h("#111111"),
                    border: .white.opacity(0.08))
        }
        if photo && style != "board" {
            // На фото: светлый текст и полупрозрачные ячейки
            let acc = (style == "gradient" || style == "light") ? t.accent : p.accent
            p = Pal(bg1: .clear, bg2: .clear, text: .white, muted: .white.opacity(0.72), accent: acc, track: .white.opacity(0.2),
                    cell: .black.opacity(0.28), red: h("#FFB3AE"), hi1: .white.opacity(0.95), hi2: .white.opacity(0.72),
                    hiText: h("#111111"), border: .clear, serif: p.serif)
        }
        return p
    }
}

// MARK: - Вид

struct WidgetBody: View {
    let e: Entry
    @Environment(\.widgetFamily) var family
    var p: Pal { Pal.of(e.cfg.style, e.theme, photo: e.bg != nil) }
    var cfg: WCfg { e.cfg }
    var now: Date { e.date }

    func f(_ size: CGFloat, _ w: Font.Weight = .regular, mono: Bool = false) -> Font {
        .system(size: size, weight: w, design: (mono || p.mono) ? .monospaced : (p.serif && w == .bold) ? .serif : .default)
    }
    func up(_ s: String) -> String { p.mono ? s.uppercased() : s }
    func subj(_ l: Lesson) -> String { l.subject.isEmpty ? "Урок" : l.subject }
    func timeRoom(_ l: Lesson) -> String { "\(l.startText)–\(l.endText)" + (l.room.isEmpty ? "" : " · \(l.room)") }
    func mins(_ t: Date) -> Int { max(0, Int((t.timeIntervalSince(now) / 60).rounded(.up))) }

    var body: some View {
        Group {
            if let st = e.state {
                GeometryReader { g in content(st, g.size) }
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    Text(e.message ?? "").font(f(15, .bold)).foregroundColor(p.text)
                    Spacer()
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(family == .systemSmall ? 14 : 16)
        .modifier(WidgetBackground(e: e, p: p))
    }

    @ViewBuilder func content(_ st: LessonState, _ s: CGSize) -> some View {
        let noTop = cfg.tl == "none" && cfg.tr == "none"
        switch family {
        case .systemSmall:
            small(st, s)
        case .systemLarge:
            if noTop && cfg.table != "none" {
                table(st, s, cols: 2)
            } else if cfg.table == "none" {
                top(st, s)
            } else {
                let th = min(s.height * 0.36, 130)
                VStack(spacing: 14) {
                    top(st, CGSize(width: s.width, height: th)).frame(height: th)
                    table(st, CGSize(width: s.width, height: s.height - th - 14), cols: 2)
                }
            }
        default:
            if noTop && cfg.table != "none" { table(st, s, cols: 2) } else { top(st, s) }
        }
    }

    // MARK: верх

    func isCompact(_ b: String) -> Bool { b == "ring" || b == "countdown" }

    @ViewBuilder func top(_ st: LessonState, _ s: CGSize) -> some View {
        let bs = [cfg.tl, cfg.tr].filter { $0 != "none" }
        let side = min(s.height, s.width * 0.38)
        if bs.isEmpty {
            lesson(st, s.height)
        } else if bs.count == 1 {
            block(bs[0], st, s.height, side: side, wide: s.width > 200).frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if isCompact(bs[0]) && isCompact(bs[1]) {
            let half = min(s.height, (s.width - 14) / 2)
            HStack(spacing: 14) {
                block(bs[0], st, s.height, side: half).frame(maxWidth: .infinity)
                block(bs[1], st, s.height, side: half).frame(maxWidth: .infinity)
            }
        } else {
            HStack(spacing: 14) {
                ForEach(Array(bs.enumerated()), id: \.offset) { pair in
                    let b = pair.element
                    if isCompact(b) {
                        block(b, st, s.height, side: side).frame(width: side)
                    } else {
                        block(b, st, s.height, side: side).frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
            }
        }
    }

    @ViewBuilder func block(_ b: String, _ st: LessonState, _ h: CGFloat, side: CGFloat, wide: Bool = false) -> some View {
        switch b {
        case "ring": ring(st, side)
        case "countdown": countdown(st, h, wide: wide)
        default: lesson(st, h)
        }
    }

    func lesson(_ st: LessonState, _ h: CGFloat) -> some View {
        let l = st.lesson
        let label = st.now ? "СЕЙЧАС" : l.isBreak ? "ДАЛЬШЕ" : "\(EduPage.dayLabel(l.date, now: now).uppercased()) · \(l.startText)"
        // текст растёт вместе с местом, чтобы слева не оставалось пусто
        let k = min(1.35, max(1, h / 110))
        let lines = h > 90 ? 2 : 1
        let rest = 11 * k * 1.3 + 12 + 12 * k * 1.3 + (l.changed ? 12 * k * 1.3 : 0)
        let big = min(34, max(14, (h - rest) / CGFloat(lines) * 0.82))
        return VStack(alignment: .leading, spacing: 6) {
            Text(label).font(f(11 * k, .bold)).foregroundColor(p.accent).lineLimit(1)
            Text(up(subj(l))).font(f(big, .bold)).foregroundColor(p.text).lineLimit(lines).minimumScaleFactor(0.45)
            Text(timeRoom(l)).font(f(12 * k, mono: true)).foregroundColor(p.muted).lineLimit(1)
            if l.changed { Text("замена").font(f(12 * k, .bold)).foregroundColor(p.red) }
        }.frame(maxWidth: .infinity, alignment: .leading)
    }

    func ring(_ st: LessonState, _ side: CGFloat) -> some View {
        let l = st.lesson
        let sw = side * 0.09
        let total = max(1, l.end.timeIntervalSince(l.start))
        let frac = st.now ? min(1, max(0, now.timeIntervalSince(l.start) / total)) : 0
        let m = mins(st.now ? l.end : l.start)
        let num = st.now || m < 100 ? "\(m)" : l.startText
        let cap = st.now ? "мин" : m < 100 ? "до урока" : "начало"
        return ZStack {
            if p.ticks {
                ForEach(0..<30, id: \.self) { i in
                    Capsule().fill(Double(i) < 30 * frac ? p.accent : p.track)
                        .frame(width: max(2, side * 0.025), height: sw)
                        .offset(y: -(side / 2 - sw / 2 - 1))
                        .rotationEffect(.degrees(Double(i) / 30 * 360))
                }
            } else {
                Circle().inset(by: sw / 2 + 1).stroke(p.track, lineWidth: sw)
                Circle().inset(by: sw / 2 + 1).trim(from: 0, to: frac)
                    .stroke(p.accent, style: StrokeStyle(lineWidth: sw, lineCap: .round))
                    .rotationEffect(.degrees(-90))
            }
            VStack(spacing: 0) {
                Text(num).font(.system(size: side * (num.count > 3 ? 0.2 : 0.27), weight: .bold, design: .monospaced)).foregroundColor(p.text)
                Text(cap).font(f(max(9, side * 0.09))).foregroundColor(p.muted)
            }
        }.frame(width: side, height: side)
    }

    @ViewBuilder func countdown(_ st: LessonState, _ h: CGFloat, wide: Bool = false) -> some View {
        let target = st.now ? st.lesson.end : st.lesson.start
        let size = max(18, min(h * 0.5, 58))
        let bell = wide ? min(h * 0.62, 58) : 0
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(st.now ? "До звонка" : "До урока").font(f(min(15, max(12, h * 0.11)))).foregroundColor(p.muted)
                if target > now {
                    // Живой отсчёт мм:сс — тикает сам, без обновления виджета
                    Text(timerInterval: now...target, countsDown: true)
                        .font(.system(size: size, weight: .bold, design: p.mono ? .monospaced : .default).monospacedDigit())
                        .foregroundColor(p.text).lineLimit(1).minimumScaleFactor(0.5)
                } else {
                    Text("0:00").font(.system(size: size, weight: .bold, design: p.mono ? .monospaced : .default)).foregroundColor(p.text)
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
            if bell > 0 {
                ZStack {
                    RoundedRectangle(cornerRadius: bell * 0.3).fill(p.cell)
                    RoundedRectangle(cornerRadius: bell * 0.3).stroke(p.track, lineWidth: 1)
                    Image(systemName: "bell").font(.system(size: bell * 0.4, weight: .regular)).foregroundColor(p.muted)
                }.frame(width: bell, height: bell)
            }
        }
    }

    @ViewBuilder func small(_ st: LessonState, _ s: CGSize) -> some View {
        let b = [cfg.tr, cfg.tl].first(where: isCompact)
        let l = st.lesson
        if let b = b {
            VStack(alignment: b == "ring" ? .center : .leading, spacing: 4) {
                if b == "ring" { ring(st, s.height - 40) } else { countdown(st, s.height - 40).frame(maxHeight: .infinity) }
                Spacer(minLength: 0)
                Text(up(subj(l))).font(f(13, .bold)).foregroundColor(p.text).lineLimit(1)
                Text(l.room.isEmpty ? "\(l.startText)–\(l.endText)" : l.room).font(f(11, mono: true)).foregroundColor(p.muted).lineLimit(1)
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
        } else {
            lesson(st, s.height)
        }
    }

    // MARK: таблица

    func cell(_ title: String, _ sub: String = "", label: String? = nil, subColor: Color? = nil, mono: Bool = false, dim: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            if let label = label { Text(label).font(f(9, .bold)).foregroundColor(p.muted).lineLimit(1) }
            Text(up(title)).font(f(13, .bold, mono: mono)).foregroundColor(dim ? p.muted : p.text).lineLimit(1)
            if !sub.isEmpty { Text(sub).font(f(10.5, mono: true)).foregroundColor(subColor ?? p.muted).lineLimit(1) }
        }
        .padding(.horizontal, 10)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 10).fill(p.cell))
    }

    func rowsFor(_ h: CGFloat, _ minH: CGFloat = 36) -> Int { max(1, min(3, Int(h / minH))) }

    @ViewBuilder func table(_ st: LessonState, _ s: CGSize, cols: Int) -> some View {
        switch cfg.table {
        case "days": days(st, s)
        case "stats": stats(st)
        case "bells": bells(st, s, cols: cols)
        case "none": EmptyView()
        default: next(st, s)
        }
    }

    @ViewBuilder func next(_ st: LessonState, _ s: CGSize) -> some View {
        let items: [(Lesson, String)] = st.rest.filter { !$0.isBreak }.map { ($0, $0.changed ? "замена" : "") } +
            e.nextDay.map { ($0, e.nextDayLabel.lowercased()) }
        if items.isEmpty {
            cell("Сегодня больше уроков нет", e.nextDay.first.map { "\(e.nextDayLabel): \($0.startText)" } ?? "")
        } else {
            let rows = min(rowsFor(s.height), items.count)
            VStack(spacing: 6) {
                ForEach(0..<rows, id: \.self) { i in
                    let it = items[i]
                    let x = it.0
                    let sc = x.changed ? p.red : p.muted
                    HStack(spacing: 6) {
                        cell(subj(x), it.1, subColor: sc).frame(width: (s.width - 6) * 1.3 / 2.3)
                        cell(x.startText, x.room, subColor: sc, mono: true)
                    }
                }
            }
        }
    }

    func days(_ st: LessonState, _ s: CGSize) -> some View {
        var today: [(String, String, Bool)] = st.rest.filter { !$0.isBreak }.map { (subj($0), $0.startText + ($0.changed ? " · замена" : ""), false) }
        if let last = st.day.last { today.append(("Конец дня", last.endText, true)) }
        let tom: [(String, String, Bool)] = e.nextDay.map { (subj($0), $0.startText + ($0.room.isEmpty ? "" : " · \($0.room)"), false) }
        let rows = rowsFor(s.height - 20)
        return VStack(spacing: 6) {
            HStack(spacing: 8) {
                Text("Сегодня").font(f(10, .bold)).foregroundColor(p.muted).frame(maxWidth: .infinity, alignment: .leading)
                Text(e.nextDayLabel.isEmpty ? "Дальше" : e.nextDayLabel).font(f(10, .bold)).foregroundColor(p.muted).frame(maxWidth: .infinity, alignment: .leading)
            }
            ForEach(0..<rows, id: \.self) { i in
                HStack(spacing: 8) {
                    if i < today.count { cell(today[i].0, today[i].1, dim: today[i].2) } else { Color.clear }
                    if i < tom.count { cell(tom[i].0, tom[i].1) } else { Color.clear }
                }
            }
        }
    }

    func stats(_ st: LessonState) -> some View {
        let rest = st.rest.filter { !$0.isBreak }
        let left = rest.count + (st.now ? 0 : 1)
        let pl: String = {
            if left % 10 == 1 && left % 100 != 11 { return "урок" }
            if (2...4).contains(left % 10) && !(12...14).contains(left % 100) { return "урока" }
            return "уроков"
        }()
        let items: [(String, String, String)] = [
            ("ДАЛЬШЕ", rest.first.map(subj) ?? "—", rest.first.map { $0.startText + ($0.changed ? " · замена" : "") } ?? "последний"),
            ("ПОТОМ", rest.count > 1 ? subj(rest[1]) : "—", rest.count > 1 ? rest[1].startText : ""),
            ("СРЕДНИЙ БАЛЛ", cfg.avg, ""),
            ("ПРОПУСКИ", cfg.miss, cfg.missSub),
            ("ДО КОНЦА ДНЯ", "\(left) \(pl)", st.day.last.map { "до \($0.endText)" } ?? ""),
            ((e.nextDayLabel.isEmpty ? "Дальше" : e.nextDayLabel).uppercased(), e.nextDay.first?.startText ?? "—", e.nextDay.first.map(subj) ?? ""),
        ]
        return VStack(spacing: 6) {
            ForEach(0..<3, id: \.self) { r in
                HStack(spacing: 6) {
                    cell(items[r * 2].1, items[r * 2].2, label: items[r * 2].0)
                    cell(items[r * 2 + 1].1, items[r * 2 + 1].2, label: items[r * 2 + 1].0)
                }
            }
        }
    }

    struct BellRow { let name: String; let s: String; let e: String }

    func hm(_ t: String) -> Int {
        let p = t.split(separator: ":").map { Int($0) ?? 0 }
        return (p.first ?? 0) * 60 + (p.count > 1 ? p[1] : 0)
    }

    func bellRows(_ st: LessonState) -> [BellRow] {
        let src: [BellRow] = e.bells.isEmpty
            ? st.day.filter { !$0.isBreak }.map { BellRow(name: $0.period, s: $0.startText, e: $0.endText) }
            : e.bells.map { BellRow(name: $0[0], s: $0[1], e: $0[2]) }
        return Array(src.prefix(10))
    }

    @ViewBuilder func bells(_ st: LessonState, _ s: CGSize, cols: Int) -> some View {
        let day = bellRows(st)
        let cal = Calendar.current
        let nowMin = cal.component(.hour, from: now) * 60 + cal.component(.minute, from: now)
        let today = EduPage.ymdFmt.string(from: now)
        let hasToday = st.day.contains { !$0.isBreak && $0.date == today }
        let cur = hasToday ? (day.firstIndex(where: { hm($0.e) > nowMin }) ?? day.count) : -1
        let rows = max(1, Int((Double(day.count) / Double(cols)).rounded(.up)))
        let gap: CGFloat = rows > 5 ? 4 : 6
        let ch = (s.height - gap * CGFloat(rows - 1)) / CGFloat(rows)
        let fs = max(8, min(14, ch * 0.42))
        let cw = (s.width - gap * CGFloat(cols - 1)) / CGFloat(cols)
        VStack(spacing: gap) {
            ForEach(0..<rows, id: \.self) { r in
                HStack(spacing: gap) {
                    ForEach(0..<cols, id: \.self) { c in
                        let i = r * cols + c
                        if i < day.count {
                            bell(day, i, cur: cur, fs: fs, showGap: cw > (p.mono ? 175 : 165))
                        } else {
                            Color.clear
                        }
                    }
                }
            }
        }
    }

    func bell(_ day: [BellRow], _ i: Int, cur: Int, fs: CGFloat, showGap: Bool) -> some View {
        let x = day[i]
        let hi = i == cur
        let past = cur >= 0 && i < cur
        let color = hi ? p.hiText : past ? p.text.opacity(0.38) : p.text
        let gapMin: Int = i + 1 < day.count ? hm(day[i + 1].s) - hm(x.e) : 0
        let tx: (String) -> String = { $0.hasPrefix("0") ? String($0.dropFirst()) : $0 }
        return HStack(spacing: 6) {
            Text(x.name.isEmpty ? "\(i + 1)" : x.name).font(f(fs, .bold)).foregroundColor(color.opacity(0.65)).frame(minWidth: fs * 1.3, alignment: .leading)
            Text("\(tx(x.s))–\(tx(x.e))").font(.system(size: fs, design: .monospaced)).foregroundColor(color).lineLimit(1).minimumScaleFactor(0.7)
            Spacer(minLength: 0)
            if showGap && gapMin > 0 { Text("\(gapMin) мин").font(f(fs * 0.7, .bold)).foregroundColor(color.opacity(0.55)).lineLimit(1) }
        }
        .padding(.horizontal, 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(
            RoundedRectangle(cornerRadius: 8).fill(hi
                ? AnyShapeStyle(LinearGradient(colors: [p.hi1, p.hi2], startPoint: .leading, endPoint: .trailing))
                : AnyShapeStyle(p.cell))
        )
    }
}

struct WidgetBackground: ViewModifier {
    let e: Entry
    let p: Pal
    func body(content: Content) -> some View {
        let bg = ZStack {
            if let img = e.bg {
                Color.black
                Image(uiImage: img).resizable().scaledToFill()
                if e.cfg.style == "board" { Color.black.opacity(0.55) }
            } else {
                LinearGradient(colors: [p.bg1, p.bg2], startPoint: .topLeading, endPoint: .bottomTrailing)
                if e.cfg.style == "gradient" {
                    LinearGradient(colors: [.clear, .black.opacity(0.18)], startPoint: .topLeading, endPoint: .bottomTrailing)
                }
            }
        }
        if #available(iOS 17.0, *) {
            content.containerBackground(for: .widget) { bg }
        } else {
            content.background(bg)
        }
    }
}

@main
struct UrokiWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "UrokiWidget", provider: Provider()) { e in
            WidgetBody(e: e)
        }
        .configurationDisplayName("Следующий урок")
        .description("Собери свой виджет в приложении: Настройки → Виджет.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
        .contentMarginsDisabledIfAvailable()
    }
}

extension WidgetConfiguration {
    func contentMarginsDisabledIfAvailable() -> some WidgetConfiguration {
        if #available(iOSApplicationExtension 17.0, *) { return self.contentMarginsDisabled() }
        return self
    }
}

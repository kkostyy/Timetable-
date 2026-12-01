import WidgetKit
import SwiftUI

struct Entry: TimelineEntry {
    let date: Date
    let state: LessonState?
    let message: String?
    let theme: Theme
    let bg: UIImage?
    let className: String
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry {
        Entry(date: Date(), state: nil, message: "Следующий урок", theme: Theme([:]), bg: nil, className: "")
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

    /// Записи на моменты начала и конца уроков ближайших часов — виджет сам переключается без сети.
    func make(at now: Date, family: WidgetFamily, network: Bool) async -> [Entry] {
        let s = Settings.load()
        let key: String = {
            switch family {
            case .systemSmall: return "small"
            case .systemLarge: return "large"
            default: return "medium"
            }
        }()
        let bg = UIImage(contentsOfFile: Shared.file("bg_\(key).jpg").path)
        func msg(_ m: String) -> [Entry] { [Entry(date: now, state: nil, message: m, theme: s.theme, bg: bg, className: s.className)] }
        guard s.classId != nil else { return msg("Открой «Уроки» и выбери класс") }
        guard let base = await EduPage.base(s) else { return msg("Нет связи с EduPage") }
        guard let cur = await EduPage.current(s, force: false) else { return msg("Загружаю расписание…") }
        let lessons = EduPage.lessons(base: base, s: s, items: cur.items)
        var points = [now]
        for l in lessons where !l.removed && l.end > now && l.start < now.addingTimeInterval(8 * 3600) {
            if l.start > now { points.append(l.start) }
            points.append(l.end)
        }
        return points.sorted().prefix(20).map { t in
            let st = EduPage.state(lessons, now: t)
            return Entry(date: t, state: st, message: st == nil ? "Уроков пока нет" : nil, theme: s.theme, bg: bg, className: s.className)
        }
    }
}

// MARK: - Вид

struct WidgetBody: View {
    let e: Entry
    @Environment(\.widgetFamily) var family

    var body: some View {
        Group {
            if let st = e.state { content(st) } else {
                VStack(alignment: .leading, spacing: 6) {
                    Text(e.message ?? "").font(.system(size: 15, weight: .heavy, design: .rounded)).foregroundColor(e.theme.text)
                    Spacer()
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(family == .systemSmall ? 14 : 16)
        .modifier(WidgetBackground(e: e))
    }

    func header(_ st: LessonState) -> String {
        st.now ? "СЕЙЧАС · ДО \(st.lesson.endText)" : st.lesson.isBreak ? "ДАЛЬШЕ" : "СЛЕДУЮЩИЙ УРОК"
    }
    func sub(_ st: LessonState) -> String {
        let l = st.lesson
        let p = l.isBreak ? "" : " · \(l.period)-й урок"
        return st.now ? "до \(l.endText)\(p)" : "\(EduPage.dayLabel(l.date))\(p)"
    }

    func tile(_ st: LessonState, size: CGFloat) -> some View {
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.32).fill(st.now ? e.theme.accent : e.theme.brown)
            SubjectIcon(name: st.lesson.icon).foregroundColor(st.now ? e.theme.onAccent : e.theme.onBrown).frame(width: size * 0.55, height: size * 0.55)
        }.frame(width: size, height: size)
    }

    func chips(_ l: Lesson) -> some View {
        HStack(spacing: 4) {
            if !l.room.isEmpty {
                Text("каб. \(l.room)").font(.system(size: 9, weight: .heavy)).padding(.horizontal, 6).padding(.vertical, 2)
                    .background(RoundedRectangle(cornerRadius: 6).fill(e.theme.card2)).foregroundColor(e.theme.text)
            }
            if l.changed {
                Text("замена").font(.system(size: 9, weight: .heavy)).padding(.horizontal, 6).padding(.vertical, 2)
                    .background(RoundedRectangle(cornerRadius: 6).fill(e.theme.accent)).foregroundColor(e.theme.onAccent)
            }
        }
    }

    func main(_ st: LessonState, big: Bool) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(header(st)).font(.system(size: 9, weight: .heavy)).tracking(0.6).foregroundColor(e.theme.muted)
            HStack(spacing: 8) {
                tile(st, size: big ? 44 : 38)
                VStack(alignment: .leading, spacing: 3) {
                    Text(st.lesson.subject).font(.system(size: big ? 16 : 14, weight: .heavy)).lineLimit(2).minimumScaleFactor(0.7)
                    chips(st.lesson)
                }
            }
            Spacer(minLength: 2)
            Text("\(st.lesson.startText) – \(st.lesson.endText)").font(.system(size: big ? 30 : 24, weight: .heavy)).lineLimit(1).minimumScaleFactor(0.6)
            Text(sub(st)).font(.system(size: 10, weight: .semibold)).foregroundColor(e.theme.muted)
        }.foregroundColor(e.theme.text)
    }

    func nextList(_ st: LessonState, count: Int) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            Text("ДАЛЬШЕ").font(.system(size: 9, weight: .heavy)).tracking(0.6).foregroundColor(e.theme.muted)
            if st.rest.isEmpty { Text("Это последний урок").font(.system(size: 11, weight: .bold)) }
            ForEach(Array(st.rest.prefix(count))) { n in
                HStack(alignment: .top, spacing: 6) {
                    SubjectIcon(name: n.icon).foregroundColor(e.theme.accent).frame(width: 14, height: 14)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(n.subject + (n.changed ? " · замена" : "")).font(.system(size: 11, weight: .heavy)).lineLimit(1)
                        Text(n.startText + (n.room.isEmpty ? "" : " · \(n.room)")).font(.system(size: 9, weight: .semibold)).foregroundColor(e.theme.muted)
                    }
                }
            }
            Spacer(minLength: 0)
        }
        .foregroundColor(e.theme.text)
        .padding(10)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 16).fill(e.theme.card2.opacity(e.bg == nil ? 1 : 0.85)))
    }

    @ViewBuilder func content(_ st: LessonState) -> some View {
        switch family {
        case .systemSmall:
            main(st, big: false)
        case .systemLarge:
            VStack(spacing: 12) { main(st, big: true).frame(height: 150); nextList(st, count: 6) }
        default:
            HStack(spacing: 12) { main(st, big: false); nextList(st, count: 3).frame(width: 128) }
        }
    }
}

struct WidgetBackground: ViewModifier {
    let e: Entry
    func body(content: Content) -> some View {
        let bg = ZStack {
            e.theme.card
            if let img = e.bg { Image(uiImage: img).resizable().scaledToFill() }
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
        .description("Урок, кабинет и замены. Цвета и фото — из приложения.")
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

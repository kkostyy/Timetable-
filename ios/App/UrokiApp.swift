import SwiftUI
import WebKit
import WidgetKit
import UserNotifications
import BackgroundTasks
import UniformTypeIdentifiers
import SafariServices

@main
struct UrokiApp: App {
    @Environment(\.scenePhase) private var phase

    init() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: "ee.mreal.uroki.refresh", using: nil) { task in
            Refresher.handle(task as! BGAppRefreshTask)
        }
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
    }

    var body: some Scene {
        WindowGroup {
            WebScreen()
                .ignoresSafeArea()
                .background(Color(hex: "#0B0B0C"))
                .preferredColorScheme(.dark)
        }
        .onChange(of: phase) { p in
            if p == .background { Refresher.schedule(); WidgetCenter.shared.reloadAllTimelines() }
        }
    }
}

// MARK: - Фоновая проверка замен (iOS сам решает, когда запускать)

enum Refresher {
    static func schedule() {
        let r = BGAppRefreshTaskRequest(identifier: "ee.mreal.uroki.refresh")
        r.earliestBeginDate = Date(timeIntervalSinceNow: Shared.checkMinutes * 60)
        try? BGTaskScheduler.shared.submit(r)
    }

    static func handle(_ task: BGAppRefreshTask) {
        schedule()
        let work = Task {
            await checkChanges()
            WidgetCenter.shared.reloadAllTimelines()
            task.setTaskCompleted(success: true)
        }
        task.expirationHandler = { work.cancel() }
    }

    static func checkChanges() async {
        defer { Task { await Reminders.schedule() } }
        let s = Settings.load()
        guard let id = s.classId, let base = await EduPage.base(s), let cur = await EduPage.current(s, force: true), !cur.offline else { return }
        let today = EduPage.ymdFmt.string(from: Date())
        let horizon = EduPage.ymdFmt.string(from: Date().addingTimeInterval(2 * 86400))
        let changes = cur.items.filter { (($0["ch"] as? Int) == 1 || ($0["rm"] as? Int) == 1) && ($0["date"] as? String ?? "") >= today }
        func key(_ it: [String: Any]) -> String {
            [it["date"], it["p"], it["subj"], (it["g"] as? [String])?.joined(separator: "+"), (it["rm"] as? Int) == 1 ? "x" : "c",
             (it["rooms"] as? [String])?.joined(separator: "+")].map { "\($0 ?? "")" }.joined(separator: "|")
        }
        let seenName = "seen_\(s.key)_\(id).json"
        let seen = (Shared.readJSON(seenName)?["keys"] as? [String]).map(Set.init)
        Shared.writeJSON(seenName, ["keys": changes.map(key)])
        guard let seen else { return }
        let fresh = changes.filter { !seen.contains(key($0)) && ($0["date"] as? String ?? "") <= horizon }
        guard !fresh.isEmpty else { return }
        let subjects = base["subjects"] as? [String: String] ?? [:]
        let lines = fresh.prefix(5).map { it -> String in
            let n = EduPage.subjectName(subjects[it["subj"] as? String ?? ""] ?? "Урок", s.lang)
            let t = EduPage.hm(it["s"] as? String ?? "")
            let d = EduPage.dayLabel(it["date"] as? String ?? "")
            return (it["rm"] as? Int) == 1 ? "\(d), \(t): \(n) — отменён" : "\(d), \(t): \(n) — замена"
        }
        let c = UNMutableNotificationContent()
        c.title = "Замены в расписании" + (s.className.isEmpty ? "" : " · \(s.className)")
        c.body = lines.joined(separator: "\n")
        c.sound = .default
        try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: UUID().uuidString, content: c, trigger: nil))
    }
}

// MARK: - Веб-версия внутри приложения

struct WebScreen: UIViewRepresentable {
    func makeCoordinator() -> Bridge { Bridge() }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(BundleScheme(), forURLScheme: "app")
        cfg.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "bridge")
        let web = WKWebView(frame: .zero, configuration: cfg)
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.08, green: 0.06, blue: 0.05, alpha: 1)
        web.scrollView.backgroundColor = web.backgroundColor
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = context.coordinator
        context.coordinator.web = web
        web.load(URLRequest(url: URL(string: "app://local/index.html")!))
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

/// Отдаёт файлы папки web из приложения по адресу app://local/…
final class BundleScheme: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let root = Bundle.main.resourceURL!.appendingPathComponent("web")
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                   headerFields: ["Content-Type": mime, "Cache-Control": "no-cache"])!
        task.didReceive(resp)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

final class Bridge: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    weak var web: WKWebView?

    private func presentTahvel(sync: Bool) {
        let vc = TahvelController(sync: sync)
        vc.modalPresentationStyle = .pageSheet
        vc.onSaved = { [weak self] in self?.web?.evaluateJavaScript("window.__tahvelUpdated&&window.__tahvelUpdated()") }
        vc.presentationController?.delegate = nil
        Self.topController()?.present(vc, animated: true)
    }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else {
            replyHandler(nil, "bad message"); return
        }
        switch type {
        case "post":
            guard let s = body["url"] as? String, let url = URL(string: s), url.scheme == "https",
                  let host = url.host, host.range(of: #"^[a-z0-9-]+\.edupage\.org$"#, options: .regularExpression) != nil else {
                replyHandler(nil, "Недопустимый адрес"); return
            }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 25
            req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
            req.httpBody = (body["body"] as? String ?? "").data(using: .utf8)
            URLSession.shared.dataTask(with: req) { data, _, err in
                DispatchQueue.main.async {
                    if let data, let text = String(data: data, encoding: .utf8) { replyHandler(text, nil) }
                    else { replyHandler(nil, err?.localizedDescription ?? "Ошибка сети") }
                }
            }.resume()
        case "settings":
            let json = body["json"] as? String ?? "{}"
            let old = Shared.defaults.string(forKey: "settings")
            Shared.defaults.set(json, forKey: "settings")
            if old != json { WidgetCenter.shared.reloadAllTimelines() }
            Task { await Reminders.schedule() }
            replyHandler(true, nil)
        case "background":
            for k in ["small", "medium", "large", "wide", "tall"] { try? FileManager.default.removeItem(at: Shared.file("bg_\(k).jpg")) }
            if let json = body["json"] as? String, let d = json.data(using: .utf8),
               let imgs = (try? JSONSerialization.jsonObject(with: d)) as? [String: String] {
                for (k, b64) in imgs { if let data = Data(base64Encoded: b64) { try? data.write(to: Shared.file("bg_\(k).jpg")) } }
            }
            WidgetCenter.shared.reloadAllTimelines()
            replyHandler(true, nil)
        case "shareImage":
            guard let b64 = body["b64"] as? String, let data = Data(base64Encoded: b64), let img = UIImage(data: data) else {
                replyHandler(nil, "bad image"); return
            }
            let vc = UIActivityViewController(activityItems: [img], applicationActivities: nil)
            if let top = Self.topController() {
                vc.popoverPresentationController?.sourceView = top.view
                vc.popoverPresentationController?.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 1, height: 1)
                top.present(vc, animated: true)
            }
            replyHandler(true, nil)
        case "shareFile":
            guard let b64 = body["b64"] as? String, let data = Data(base64Encoded: b64) else { replyHandler(nil, "bad file"); return }
            let raw = (body["name"] as? String) ?? "uroki.ics"
            let safe = String(raw.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) || ".-_".unicodeScalars.contains($0) ? Character($0) : "_" })
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(safe.isEmpty ? "uroki.ics" : safe)
            do { try data.write(to: url, options: .atomic) } catch { replyHandler(nil, "write failed"); return }
            let vc = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            if let top = Self.topController() {
                vc.popoverPresentationController?.sourceView = top.view
                vc.popoverPresentationController?.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 1, height: 1)
                top.present(vc, animated: true)
            }
            replyHandler(true, nil)
        case "getTahvel":
            replyHandler((try? String(contentsOf: Shared.file("tahvel.json"))) ?? "", nil)
        case "syncTahvel":
            presentTahvel(sync: true)
            replyHandler(true, nil)
        case "copy":
            UIPasteboard.general.string = body["text"] as? String ?? ""
            replyHandler(true, nil)
        case "openDiary" where (body["url"] as? String)?.hasPrefix("https://tahvel.edu.ee") == true:
            presentTahvel(sync: false)
            replyHandler(true, nil)
        case "openDiary":
            // eKool / Tahvel: официальный сайт во встроенном окне Safari, вход хранится в Safari, пароль приложению не виден
            guard let s = body["url"] as? String, let url = URL(string: s), url.scheme == "https",
                  ["ekool.eu", "www.ekool.eu", "tahvel.edu.ee"].contains(url.host ?? "") else {
                replyHandler(nil, "Недопустимый адрес"); return
            }
            let vc = SFSafariViewController(url: url)
            vc.preferredBarTintColor = UIColor(red: 0.08, green: 0.06, blue: 0.05, alpha: 1)
            vc.preferredControlTintColor = UIColor(red: 0.96, green: 0.90, blue: 0.62, alpha: 1)
            Self.topController()?.present(vc, animated: true)
            replyHandler(true, nil)
        default:
            replyHandler(nil, "unknown")
        }
    }

    static func topController() -> UIViewController? {
        var top = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow?.rootViewController }.first
        while let p = top?.presentedViewController { top = p }
        return top
    }

    // Внешние ссылки (EduPage и т. п.) открываем в Safari
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url, url.scheme == "https", action.navigationType == .linkActivated {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }
}

// MARK: - Напоминания перед уроком (на ближайшие 36 часов)

enum Reminders {
    static func schedule() async {
        let s = Settings.load()
        let mins = (s.raw["remind"] as? Int) ?? 5
        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix("remind-") }
        center.removePendingNotificationRequests(withIdentifiers: pending)
        guard mins > 0, let base = await EduPage.base(s), let cur = await EduPage.current(s) else { return }
        let now = Date(), horizon = now.addingTimeInterval(36 * 3600)
        for l in EduPage.lessons(base: base, s: s, items: cur.items) where !l.removed && !l.isBreak {
            let at = l.start.addingTimeInterval(TimeInterval(-mins * 60))
            guard at > now, l.start < horizon else { continue }
            let c = UNMutableNotificationContent()
            c.title = "\(mins) мин: \(l.subject)"
            c.body = [l.room.isEmpty ? nil : "каб. \(l.room)", "\(l.startText)–\(l.endText)", l.changed ? "замена" : nil].compactMap { $0 }.joined(separator: " · ")
            c.sound = .default
            let trig = UNTimeIntervalNotificationTrigger(timeInterval: at.timeIntervalSinceNow, repeats: false)
            try? await center.add(UNNotificationRequest(identifier: "remind-\(l.date)-\(l.startText)", content: c, trigger: trig))
        }
    }
}

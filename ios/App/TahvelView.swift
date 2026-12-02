import UIKit
import WebKit

/// Окно tahvel.edu.ee внутри приложения. Вход (Smart-ID / ID-карта / HarID) идёт на сайте Tahvel,
/// приложение пароль не видит. После входа скрипт web/tahvel-sync.js читает оценки, пропуски и задания
/// и передаёт их сюда — данные хранятся только на телефоне.
final class TahvelController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler, WKUIDelegate {
    private let sync: Bool
    private var web: WKWebView!
    var onSaved: (() -> Void)?
    private var bypass: Set<URL> = []

    init(sync: Bool) { self.sync = sync; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.08, green: 0.06, blue: 0.05, alpha: 1)
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default() // вход сохраняется между запусками
        let ucc = WKUserContentController()
        if let url = Bundle.main.url(forResource: "tahvel-sync", withExtension: "js", subdirectory: "web"),
           let js = try? String(contentsOf: url) {
            ucc.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        }
        ucc.add(self, name: "tahvel")
        cfg.userContentController = ucc
        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)

        let bar = UIStackView()
        bar.axis = .horizontal
        bar.translatesAutoresizingMaskIntoConstraints = false
        let close = UIButton(type: .system)
        close.setTitle("Готово", for: .normal)
        close.titleLabel?.font = .boldSystemFont(ofSize: 17)
        close.tintColor = UIColor(red: 0.99, green: 0.9, blue: 0.54, alpha: 1)
        close.addTarget(self, action: #selector(done), for: .touchUpInside)
        let title = UILabel()
        title.text = "Tahvel"
        title.textColor = .white
        title.font = .boldSystemFont(ofSize: 17)
        bar.addArrangedSubview(title)
        bar.addArrangedSubview(UIView())
        bar.addArrangedSubview(close)
        view.addSubview(bar)
        NSLayoutConstraint.activate([
            bar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 6),
            bar.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 18),
            bar.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -18),
            bar.heightAnchor.constraint(equalToConstant: 40),
            web.topAnchor.constraint(equalTo: bar.bottomAnchor, constant: 6),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        web.load(URLRequest(url: URL(string: "https://tahvel.edu.ee/")!))
    }

    @objc private func done() { dismiss(animated: true) }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.host == "tahvel.edu.ee",
              let json = message.body as? String, let data = json.data(using: .utf8),
              let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
        if obj["status"] as? String == "ok" {
            try? data.write(to: Shared.file("tahvel.json"))
            onSaved?()
            if sync { dismiss(animated: true) }
        } else {
            try? data.write(to: Shared.file("tahvel_status.json"))
        }
    }

    // Smart-ID и другие приложения открываются по «универсальным» ссылкам — отдаём их системе
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.allow) }
        if url.scheme != "https" && url.scheme != "http" && url.scheme != "about" {
            UIApplication.shared.open(url)
            return decisionHandler(.cancel)
        }
        let own = ["tahvel.edu.ee", "harid.ee", "www.harid.ee", "tara.ria.ee"]
        if action.targetFrame?.isMainFrame != false, let host = url.host, !own.contains(host), !bypass.contains(url) {
            decisionHandler(.cancel)
            UIApplication.shared.open(url, options: [.universalLinksOnly: true]) { [weak self] opened in
                if !opened { self?.bypass.insert(url); self?.web.load(action.request) }
            }
            return
        }
        decisionHandler(.allow)
    }

    // окна target=_blank открываем тут же
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if action.targetFrame == nil { webView.load(action.request) }
        return nil
    }
}

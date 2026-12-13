import UIKit
import WebKit

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var delegate: WKScriptMessageHandler?

    init(_ delegate: WKScriptMessageHandler) {
        self.delegate = delegate
        super.init()
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

final class WebViewController: UIViewController {
    private static let lightSurface = UIColor(
        red: 0.9568627451,
        green: 0.9764705882,
        blue: 0.9882352941,
        alpha: 1.0
    ) // #F4F9FC
    private static let darkSurface = UIColor(
        red: 0.0627450980,
        green: 0.0784313725,
        blue: 0.0901960784,
        alpha: 1.0
    ) // #101417

    private let schemeHandler = LocalBundleSchemeHandler()
    private var webView: WKWebView!
    private var isDarkTheme = false

    override var preferredStatusBarStyle: UIStatusBarStyle {
        isDarkTheme ? .lightContent : .darkContent
    }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        .portrait
    }

    override func viewDidLoad() {
        super.viewDidLoad()

        applyTheme(isDark: UserDefaults.standard.bool(forKey: "esp32lab_is_dark"))
        setupWebView()
        loadAppBundle()
    }

    private func setupWebView() {
        let config = WKWebViewConfiguration()
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.allowsInlineMediaPlayback = true
        config.setURLSchemeHandler(schemeHandler, forURLScheme: "app")

        let contentController = config.userContentController
        let weakHandler = WeakScriptMessageHandler(self)
        contentController.add(weakHandler, name: "theme")
        contentController.add(weakHandler, name: "iosApi")
        contentController.add(weakHandler, name: "haptics")

        let wv = WKWebView(frame: .zero, configuration: config)
        wv.translatesAutoresizingMaskIntoConstraints = false
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.isOpaque = false
        wv.backgroundColor = isDarkTheme ? Self.darkSurface : Self.lightSurface
        wv.scrollView.backgroundColor = isDarkTheme ? Self.darkSurface : Self.lightSurface
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.scrollView.bounces = false
        wv.allowsBackForwardNavigationGestures = false

        view.addSubview(wv)
        NSLayoutConstraint.activate([
            wv.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            wv.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            wv.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            wv.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor)
        ])

        self.webView = wv
    }

    private func loadAppBundle() {
        guard let url = URL(string: "app://localhost/index.html") else { return }
        webView.load(URLRequest(url: url))
    }

    private func applyTheme(isDark: Bool) {
        isDarkTheme = isDark
        UserDefaults.standard.set(isDark, forKey: "esp32lab_is_dark")
        let bg = isDark ? Self.darkSurface : Self.lightSurface
        view.backgroundColor = bg
        view.window?.backgroundColor = bg
        webView?.backgroundColor = bg
        webView?.scrollView.backgroundColor = bg
        setNeedsStatusBarAppearanceUpdate()
    }

    private func triggerHaptic(_ raw: Any) {
        let token: String
        if let str = raw as? String {
            token = str.lowercased()
        } else if let dict = raw as? [String: Any] {
            token = ((dict["style"] as? String)
                ?? (dict["type"] as? String)
                ?? (dict["kind"] as? String)
                ?? "light").lowercased()
        } else {
            token = "light"
        }

        DispatchQueue.main.async {
            switch token {
            case "success":
                let gen = UINotificationFeedbackGenerator()
                gen.prepare()
                gen.notificationOccurred(.success)
            case "warning":
                let gen = UINotificationFeedbackGenerator()
                gen.prepare()
                gen.notificationOccurred(.warning)
            case "error":
                let gen = UINotificationFeedbackGenerator()
                gen.prepare()
                gen.notificationOccurred(.error)
            case "selection":
                let gen = UISelectionFeedbackGenerator()
                gen.prepare()
                gen.selectionChanged()
            case "medium":
                let gen = UIImpactFeedbackGenerator(style: .medium)
                gen.prepare()
                gen.impactOccurred()
            case "heavy":
                let gen = UIImpactFeedbackGenerator(style: .heavy)
                gen.prepare()
                gen.impactOccurred()
            case "soft":
                let gen = UIImpactFeedbackGenerator(style: .soft)
                gen.prepare()
                gen.impactOccurred()
            case "rigid":
                let gen = UIImpactFeedbackGenerator(style: .rigid)
                gen.prepare()
                gen.impactOccurred()
            default:
                let gen = UIImpactFeedbackGenerator(style: .light)
                gen.prepare()
                gen.impactOccurred()
            }
        }
    }

    private func handleIosApiBridge(_ body: Any) {
        guard let payload = body as? [String: Any] else { return }

        let requestId: String
        if let idStr = payload["id"] as? String {
            requestId = idStr
        } else if let idStr = payload["requestId"] as? String {
            requestId = idStr
        } else if let idNum = payload["id"] as? NSNumber {
            requestId = idNum.stringValue
        } else if let idNum = payload["requestId"] as? NSNumber {
            requestId = idNum.stringValue
        } else {
            return
        }

        let method = ((payload["method"] as? String) ?? "GET").uppercased()
        let rawPath = (payload["path"] as? String)
            ?? (payload["url"] as? String)
            ?? (payload["endpoint"] as? String)
            ?? "/api/health"
        let normalizedPath = rawPath.hasPrefix("/") ? rawPath : "/\(rawPath)"

        var headers: [String: String] = [:]
        if let rawHeaders = payload["headers"] as? [String: Any] {
            for (k, v) in rawHeaders {
                if let str = v as? String {
                    headers[k] = str
                }
            }
        }
        if let sessionId = payload["sessionId"] as? String, !sessionId.isEmpty {
            headers["X-Session-Token"] = sessionId
        }

        let bodyObj = payload["body"] ?? payload["payload"] ?? payload["data"]
        var bodyData: Data?
        if let str = bodyObj as? String {
            bodyData = str.data(using: .utf8)
        } else if let obj = bodyObj, !(obj is NSNull), JSONSerialization.isValidJSONObject(obj) {
            bodyData = try? JSONSerialization.data(withJSONObject: obj)
        }

        SQLiteDatabase.shared.handleRequest(
            method: method,
            path: normalizedPath,
            headers: headers,
            body: bodyData
        ) { [weak self] response in
            self?.resolveIosApi(requestId: requestId, response: response)
        }
    }

    private func resolveIosApi(requestId: String, response: APIResponse) {
        let payloadLiteral: String
        if !response.body.isEmpty,
           let json = try? JSONSerialization.jsonObject(with: response.body),
           JSONSerialization.isValidJSONObject(json),
           let data = try? JSONSerialization.data(withJSONObject: json),
           let str = String(data: data, encoding: .utf8) {
            payloadLiteral = str
        } else if let text = String(data: response.body, encoding: .utf8),
                  !text.isEmpty,
                  let arrData = try? JSONSerialization.data(withJSONObject: [text]),
                  let arrStr = String(data: arrData, encoding: .utf8) {
            payloadLiteral = String(arrStr.dropFirst().dropLast())
        } else {
            payloadLiteral = "null"
        }

        guard let idJSON = try? JSONSerialization.data(withJSONObject: [requestId]),
              let idArrStr = String(data: idJSON, encoding: .utf8) else {
            return
        }

        let idLiteral = String(idArrStr.dropFirst().dropLast())
        let safePayload = payloadLiteral
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
        let js = "if (window.__esp32LabIosResolve) { window.__esp32LabIosResolve(\(idLiteral), \(response.statusCode), \(safePayload)); }"

        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(js, completionHandler: nil)
        }
    }
}

extension WebViewController: WKScriptMessageHandler {
    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        switch message.name {
        case "theme":
            if let str = message.body as? String {
                applyTheme(isDark: str.lowercased() == "dark")
            } else if let dict = message.body as? [String: Any] {
                if let isDark = dict["isDark"] as? Bool {
                    applyTheme(isDark: isDark)
                } else if let theme = dict["theme"] as? String {
                    applyTheme(isDark: theme.lowercased() == "dark")
                }
            }
        case "haptics":
            triggerHaptic(message.body)
        case "iosApi":
            handleIosApiBridge(message.body)
        default:
            break
        }
    }
}

extension WebViewController: WKNavigationDelegate {
    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }

        if url.scheme == "app" {
            decisionHandler(.allow)
            return
        }

        if navigationAction.navigationType == .linkActivated,
           let scheme = url.scheme?.lowercased(),
           scheme == "http" || scheme == "https" || scheme == "mailto" {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }

        decisionHandler(.allow)
    }
}

extension WebViewController: WKUIDelegate {
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            UIApplication.shared.open(url)
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = UIAlertController(title: "ESP32 Lab", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Đóng", style: .default) { _ in
            completionHandler()
        })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = UIAlertController(title: "ESP32 Lab", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Hủy", style: .cancel) { _ in
            completionHandler(false)
        })
        alert.addAction(UIAlertAction(title: "Xác nhận", style: .default) { _ in
            completionHandler(true)
        })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (String?) -> Void
    ) {
        let alert = UIAlertController(title: "ESP32 Lab", message: prompt, preferredStyle: .alert)
        alert.addTextField { textField in
            textField.text = defaultText
        }
        alert.addAction(UIAlertAction(title: "Hủy", style: .cancel) { _ in
            completionHandler(nil)
        })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in
            completionHandler(alert.textFields?.first?.text)
        })
        present(alert, animated: true)
    }
}

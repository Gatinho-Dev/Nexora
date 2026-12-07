import UIKit
import PushKit
import CallKit
import UserNotifications
import WebKit
import AVFAudio

final class Phone: NSObject, UIApplicationDelegate, ObservableObject, PKPushRegistryDelegate, CXProviderDelegate, WKNavigationDelegate, WKScriptMessageHandlerWithReply, UNUserNotificationCenterDelegate {
    let home = "/channels/@me"
    let origin = URL(string: "https://nexorachat.cloud")!
    @Published var error: String?
    private var registry: PKPushRegistry?
    private let calls = CXProvider(configuration: CXProviderConfiguration())
    private var incoming = [UUID: String]()
    private var pendingAnswer: UUID?
    private var tokens = [String: String]()
    private var ready = false
    lazy var web: WKWebView = {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "nexora")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.allowsBackForwardNavigationGestures = true
        return view
    }()
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        calls.setDelegate(self, queue: .main)
        UNUserNotificationCenter.current().delegate = self
        #if !PERSONAL_INSTALL
        registry = PKPushRegistry(queue: .main)
        registry?.delegate = self
        registry?.desiredPushTypes = [.voIP]
        application.registerForRemoteNotifications()
        #endif
        return true
    }
    func startBrowser() { if web.url == nil { open(home) } }
    func open(_ path: String) {
        guard path.hasPrefix("/"), let url = URL(string: path, relativeTo: origin)?.absoluteURL,
              url.host == origin.host, url.scheme == "https" else { return }
        error = nil
        web.load(URLRequest(url: url))
    }
    func enableAlerts() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert,.badge,.sound]) { _,_ in
            DispatchQueue.main.async { UIApplication.shared.registerForRemoteNotifications() }
        }
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.targetFrame?.isMainFrame != false && (url.scheme != "https" || url.host != origin.host) {
            decisionHandler(.cancel)
            if action.navigationType == .linkActivated && url.scheme == "https" { UIApplication.shared.open(url) }
        } else { decisionHandler(.allow) }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError failure: Error) {
        if (failure as NSError).code != NSURLErrorCancelled { error = "Falha ao abrir o Nexora" }
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == origin.host,
              message.frameInfo.securityOrigin.protocol == "https", let event = message.body as? String else { replyHandler(nil,"Invalid origin"); return }
        replyHandler(pendingAnswer.map { "answer:" + $0.uuidString.lowercased() == event } ?? false,nil)
        if event == "ready" {
            ready = true
            registerTokens()
            #if !PERSONAL_INSTALL
            UNUserNotificationCenter.current().getNotificationSettings { settings in
                if settings.authorizationStatus == .notDetermined { DispatchQueue.main.async { self.enableAlerts() } }
            }
            #endif
        }
        if event.hasPrefix("ended:"), let id = UUID(uuidString:String(event.dropFirst(6))), incoming[id] != nil { end(id) }
    }
    func registerTokens() {
        guard ready, !tokens.isEmpty, web.url?.host == origin.host else { return }
        let js = "return await fetch('/api/trpc/ios.register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({json:{tokens}})}).then(r=>r.ok)"
        web.callAsyncJavaScript(js, arguments: ["tokens":tokens], in: nil, in: .defaultClient) { _ in }
    }
    private func token(_ data: Data, kind: String) {
        tokens[kind] = data.map { String(format:"%02x",$0) }.joined()
        registerTokens()
    }
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken data: Data) { token(data, kind:"alert") }
    func pushRegistry(_ registry: PKPushRegistry, didUpdate credentials: PKPushCredentials, for type: PKPushType) { token(credentials.token, kind:"voip") }
    func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) { tokens.removeValue(forKey:"voip") }
    func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload, for type: PKPushType, completion: @escaping () -> Void) {
        let data = payload.dictionaryPayload
        let id = UUID(uuidString:data["callId"] as? String ?? "") ?? UUID()
        let update = CXCallUpdate()
        update.remoteHandle = CXHandle(type:.generic, value:"Nexora")
        update.hasVideo = data["video"] as? Bool ?? false
        update.localizedCallerName = "Chamada no Nexora"
        let path = data["path"] as? String ?? home
        incoming[id] = path
        let delay = max(0,min(120,(data["deadline"] as? Double ?? 0)/1000-Date().timeIntervalSince1970))
        calls.reportNewIncomingCall(with:id,update:update) { failure in
            DispatchQueue.main.async {
                if failure != nil { self.incoming.removeValue(forKey:id) }
                completion()
            }
        }
        DispatchQueue.main.asyncAfter(deadline:.now()+delay) {
            if self.incoming[id] != nil && self.pendingAnswer != id { self.end(id) }
        }
    }
    func end(_ id: UUID) {
        incoming.removeValue(forKey:id)
        if pendingAnswer == id { pendingAnswer = nil }
        calls.reportCall(with:id,endedAt:Date(),reason:.remoteEnded)
    }
    func providerDidReset(_ provider: CXProvider) { incoming.removeAll(); pendingAnswer = nil; open(home) }
    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        guard let path = incoming[action.callUUID] else { action.fail(); return }
        do {
            try AVAudioSession.sharedInstance().setCategory(.playAndRecord, mode: .voiceChat, options: [.allowBluetoothHFP,.defaultToSpeaker])
        } catch { action.fail(); end(action.callUUID); return }
        pendingAnswer = action.callUUID
        let id = action.callUUID.uuidString.lowercased()
        open(path + "?incoming=" + id + "#iosAnswer")
        action.fulfill()
    }
    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        let id = action.callUUID
        if pendingAnswer == id {
            pendingAnswer = nil
            open(home)
        } else if let path = incoming[id], let conversation = Int(path.split(separator:"/").last ?? "") {
            decline(conversation, id: id)
        }
        incoming.removeValue(forKey:id)
        action.fulfill()
    }
    private func decline(_ conversation: Int, id: UUID) {
        let url = origin.appendingPathComponent("api/trpc/notification.decline")
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
            let sessionCookies = cookies.filter {
                let domain = $0.domain.trimmingCharacters(in: CharacterSet(charactersIn: "."))
                return domain == self.origin.host && url.path.hasPrefix($0.path)
            }
            var request = URLRequest(url: url)
            request.httpMethod = "POST"
            request.allHTTPHeaderFields = HTTPCookie.requestHeaderFields(with: sessionCookies)
            request.setValue("application/json", forHTTPHeaderField:"Content-Type")
            request.setValue(self.origin.absoluteString, forHTTPHeaderField:"Origin")
            request.httpBody = try? JSONSerialization.data(withJSONObject:["json":["conversationId":conversation,"callId":id.uuidString.lowercased()]])
            URLSession.shared.dataTask(with:request).resume()
        }
    }
    func application(_ application: UIApplication, didReceiveRemoteNotification info: [AnyHashable: Any], fetchCompletionHandler completion: @escaping (UIBackgroundFetchResult) -> Void) {
        if let value = info["tag"] as? String, value.hasPrefix("call-"), let id = UUID(uuidString:String(value.dropFirst(5))), (pendingAnswer != id || info["callEnded"] as? Bool == true) { end(id) }
        completion(.noData)
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completion: @escaping () -> Void) {
        if let path = response.notification.request.content.userInfo["path"] as? String { open(path) }
        completion()
    }
}

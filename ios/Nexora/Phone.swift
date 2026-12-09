import UIKit
import Combine
import PushKit
import CallKit
import UserNotifications
import AVFAudio

@MainActor final class Phone: NSObject, UIApplicationDelegate, ObservableObject, PKPushRegistryDelegate, CXProviderDelegate, UNUserNotificationCenterDelegate {
    @Published var me: Object?
    @Published var loading = true
    @Published var error: String?
    @Published var revision = 0
    @Published var room: Room?
    @Published var ringing: Object?
    @Published var active: Room?
    @Published var muted = false
    @Published var audience = false
    @Published var handRaised = false
    @Published var video = false
    @Published var selectedTab = 0
    var media = Media()
    private var socket: URLSessionWebSocketTask?
    private var listener: Task<Void,Never>?
    private var heartbeat: Task<Void,Never>?
    private var registry: PKPushRegistry?
    private var tokens = [String:String]()
    private let provider = CXProvider(configuration:CXProviderConfiguration())
    private var voiceID: String?
    private var systemCall: UUID?
    private var notifyCaller = false
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey:Any]? = nil) -> Bool {
        provider.setDelegate(self,queue:.main)
        UNUserNotificationCenter.current().delegate = self
        #if !PERSONAL_INSTALL
        registry = PKPushRegistry(queue:.main); registry?.delegate = self; registry?.desiredPushTypes = [.voIP]
        application.registerForRemoteNotifications()
        #endif
        return true
    }
    func restore() async {
        defer { loading = false }
        guard HTTPCookieStorage.shared.cookies(for:API.origin)?.contains(where:{ $0.name == "nexora_sid" }) == true else { me = nil; return }
        do { me = try await API.rpc("auth.me") as? Object; connect(); registerTokens() }
        catch let failure as ServiceError where failure.status == 401 { me = nil }
        catch { self.error = error.localizedDescription }
    }
    func logout() async throws {
        try await API.rpc("auth.logout",post:true)
        reset()
    }
    func reset() {
        listener?.cancel(); heartbeat?.cancel(); socket?.cancel(with:.goingAway,reason:nil); socket = nil
        finishCall(); me = nil; room = nil; selectedTab = 0; ringing = nil
    }
    func send(_ event: Object) {
        guard let data = try? JSONSerialization.data(withJSONObject:event) else { return }
        socket?.send(.string(String(decoding:data,as:UTF8.self))) { _ in }
    }
    func connect() {
        guard me != nil else { return }
        listener?.cancel(); heartbeat?.cancel(); socket?.cancel(with:.goingAway,reason:nil)
        var req = URLRequest(url:URL(string:"wss://nexorachat.cloud/ws")!)
        req.allHTTPHeaderFields = HTTPCookie.requestHeaderFields(with:HTTPCookieStorage.shared.cookies(for:API.origin) ?? [])
        let ws = URLSession.shared.webSocketTask(with:req); socket = ws; ws.resume()
        heartbeat = Task { while !Task.isCancelled { try? await Task.sleep(for:.seconds(20)); if !Task.isCancelled { send(["t":"ping"]) } } }
        listener = Task {
            do {
                while !Task.isCancelled {
                    let msg = try await ws.receive()
                    let data: Data
                    switch msg { case .string(let s): data = Data(s.utf8); case .data(let d): data = d; @unknown default: continue }
                    if let event = try JSONSerialization.jsonObject(with:data) as? Object { handle(event) }
                }
            } catch {
                guard !Task.isCancelled, socket === ws else { return }
                finishCall()
                try? await Task.sleep(for:.seconds(3))
                if !Task.isCancelled { connect() }
            }
        }
    }
    func handle(_ e: Object) {
        switch e.text("t") {
        case "ready": revision += 1
        case "voice:ready":
            guard let r = active, e.number(r.key) == r.id else { return }
            voiceID = e.text("voiceSessionId")
            if notifyCaller && !r.channel {
                Task { do { try await API.rpc(r.group ? "group.startCall" : "dm.notifyCallStart",["conversationId":r.id,"video":video],post:true) } catch { self.error = error.localizedDescription } }
            }
            notifyCaller = false
        case "voice:participants":
            if let r = active, e.number(r.key) == r.id {
                let participants = e["participants"] as? [Object] ?? []
                let myID = me?.number("id") ?? 0
                let own = participants.first { $0.number("userId") == myID }
                audience = r.stage && own?["speaker"] as? Bool != true
                if audience { muted = true; media.mute(true) }
                else { handRaised = false }
                media.participants(participants.map { $0.number("userId") },me:myID)
            }
        case "signal":
            if let r = active, e.number(r.key) == r.id { media.signal(from:e.number("from"),data:e.object("data")) }
        case "voice:denied": error = e.text("reason"); finishCall()
        case "session:revoked": reset()
        case "call:state":
            if e.text("state") == "ringing", active == nil, e.number("initiatorId") != me?.number("id") { ringing = e }
            if e.text("state") != "ringing", ringing?.text("callId") == e.text("callId") {
                ringing = nil
                if active == nil, systemCall != nil { finishCall() }
            }
            if e.text("state") == "ended", active?.id == e.number("conversationId"), active?.channel == false { finishCall() }
        case "forum:refresh","message:new","message:update","message:delete","reaction","notification","friends:refresh","dm:refresh": revision += 1
        default: break
        }
    }
    func join(_ target: Room, camera: Bool, expected: String? = nil) async throws {
        guard await AVAudioApplication.requestRecordPermission() else { throw ServiceError("Permita o microfone nos ajustes do iPhone.") }
        if active != nil { leave() }
        active = target; audience = target.stage; muted = target.stage; handRaised = false; video = camera && !target.stage; ringing = nil
        notifyCaller = expected == nil
        do {
            try await media.start(camera:video) { [weak self] to,data in
                guard let self, let r = self.active, let sid = self.voiceID else { return }
                self.send(["t":"signal",r.key:r.id,"voiceSessionId":sid,"to":to,"data":data])
            }
        } catch { finishCall(); throw error }
        guard active == target else { return }
        media.mute(muted)
        var event: Object = ["t":"voice:join",target.key:target.id,"initiated":expected == nil,"video":video]
        if let expected { event["expectedCallId"] = expected }
        send(event)
    }
    func setMuted(_ value:Bool) {
        guard !audience else { return }
        muted = value; media.mute(value)
        if let voiceID { send(["t":"voice:state","voiceSessionId":voiceID,"muted":value]) }
    }
    func raiseHand() {
        guard let active, audience else { return }
        handRaised.toggle()
        send(["t":"stage:hand","channelId":active.id,"raised":handRaised])
    }
    func leave() {
        if let voiceID { send(["t":"voice:leave","voiceSessionId":voiceID]) }
        finishCall()
    }
    func finishCall() {
        media.stop(); active = nil; voiceID = nil; video = false
        if let systemCall { provider.reportCall(with:systemCall,endedAt:Date(),reason:.remoteEnded) }
        systemCall = nil
    }
    func decline() {
        if let ringing { send(["t":"call:decline","conversationId":ringing.number("conversationId")]) }
        ringing = nil
        if systemCall != nil { finishCall() }
    }
    func accept(_ event: Object) async throws {
        try await join(Room(id:event.number("conversationId"),name:"Chamada",channel:false),camera:false,expected:event.text("callId"))
    }
    func registerTokens() {
        guard me != nil,!tokens.isEmpty else { return }
        Task { do { try await API.rpc("ios.register",["tokens":tokens],post:true) } catch { self.error = error.localizedDescription } }
    }
    func application(_ application: UIApplication,didRegisterForRemoteNotificationsWithDeviceToken data: Data) { tokens["alert"] = data.map { String(format:"%02x",$0) }.joined(); registerTokens() }
    func pushRegistry(_ registry: PKPushRegistry,didUpdate credentials: PKPushCredentials,for type: PKPushType) { tokens["voip"] = credentials.token.map { String(format:"%02x",$0) }.joined(); registerTokens() }
    func pushRegistry(_ registry: PKPushRegistry,didReceiveIncomingPushWith payload: PKPushPayload,for type: PKPushType,completion: @escaping ()->Void) {
        let event = payload.dictionaryPayload as? Object ?? [:]
        let id = UUID(uuidString:event.text("callId")) ?? UUID()
        let update = CXCallUpdate(); update.remoteHandle = CXHandle(type:.generic,value:"Nexora"); update.hasVideo = event["video"] as? Bool ?? false
        systemCall = id; ringing = event
        provider.reportNewIncomingCall(with:id,update:update) { _ in completion() }
        let remaining = min(120,max(0,(event["deadline"] as? Double ?? 0)/1000-Date().timeIntervalSince1970))
        Task { try? await Task.sleep(for:.seconds(remaining)); if systemCall == id && active == nil { ringing = nil; finishCall() } }
    }
    func providerDidReset(_ provider: CXProvider) { leave(); ringing = nil }
    func provider(_ provider: CXProvider,perform action: CXAnswerCallAction) {
        guard let ringing else { action.fail(); return }
        Task { if me == nil { await restore() }; do { try await accept(ringing); action.fulfill() } catch { action.fail(); finishCall() } }
    }
    func provider(_ provider: CXProvider,perform action: CXEndCallAction) {
        if let ringing {
            Task { try? await API.rpc("notification.decline",["conversationId":ringing.number("conversationId"),"callId":ringing.text("callId")],post:true) }
        }
        systemCall = nil; self.ringing = nil; leave(); action.fulfill()
    }
    func application(_ application: UIApplication,didReceiveRemoteNotification info:[AnyHashable:Any],fetchCompletionHandler completion:@escaping(UIBackgroundFetchResult)->Void) {
        if let systemCall,info["tag"] as? String == "call-"+systemCall.uuidString.lowercased(), active == nil || info["callEnded"] as? Bool == true { ringing = nil; finishCall() }
        completion(.noData)
    }
    func userNotificationCenter(_ center:UNUserNotificationCenter,willPresent notification:UNNotification,withCompletionHandler completion:@escaping(UNNotificationPresentationOptions)->Void) {
        completion([.banner,.list,.sound])
    }
    func userNotificationCenter(_ center:UNUserNotificationCenter,didReceive response:UNNotificationResponse,withCompletionHandler completion:@escaping()->Void) {
        if let path = response.notification.request.content.userInfo["path"] as? String, let parts = URLComponents(string:path)?.path.split(separator:"/"),parts.count == 3,let id = Int(parts[2]) {
            selectedTab = 0; room = Room(id:id,name:"Conversa",channel:parts[1] != "@me")
        }
        completion()
    }
}

import SwiftUI
import AVFAudio

@MainActor final class LiveSession: ObservableObject {
    @Published var code = ""
    @Published var nickname = ""
    @Published var busy = false
    @Published var joined = false
    @Published var participants:[Object] = []
    @Published var chat:[Object] = []
    @Published var host = false
    @Published var muted = false
    @Published var camera = false
    @Published var error:String?
    let media = Media()
    private let id = UUID().uuidString.lowercased()
    private var socket:URLSessionWebSocketTask?
    private var listening:Task<Void,Never>?
    private var pulse:Task<Void,Never>?
    private var peerKeys:[String:Int] = [:]
    private var hostToken:String?
    private var hostCode:String?
    private func peer(_ key:String) -> Int {
        if let known = peerKeys[key] { return known }
        let value = peerKeys.count + 1; peerKeys[key] = value; return value
    }
    func send(_ event:Object) async throws {
        guard let socket else { throw ServiceError("A conexão com a sala foi encerrada.") }
        let data = try JSONSerialization.data(withJSONObject:event)
        try await socket.send(.string(String(decoding:data,as:UTF8.self)))
    }
    func command(_ event:Object) {
        Task { do { try await send(event) } catch { self.error = error.localizedDescription } }
    }
    func open(create:Bool) async {
        guard !busy, socket == nil else { return }
        busy = true; error = nil
        do {
            guard await AVAudioApplication.requestRecordPermission() else { throw ServiceError("Permita o acesso ao microfone nos ajustes do iPhone.") }
            try Task.checkCancellation()
            if create {
                var request = URLRequest(url:API.origin.appendingPathComponent("api/live/rooms"))
                request.httpMethod = "POST"
                let (data,response) = try await URLSession.shared.data(for:request)
                let room = try JSONSerialization.jsonObject(with:data) as? Object ?? [:]
                guard (response as? HTTPURLResponse)?.statusCode == 201 else { throw ServiceError(room.text("error")) }
                code = room.text("code"); hostCode = code; hostToken = room.text("hostToken")
            } else { code = code.trimmingCharacters(in:.whitespacesAndNewlines).uppercased() }
            try await media.start(camera:camera) { [weak self] to, data in
                guard let self, let recipient = self.peerKeys.first(where:{$0.value == to})?.key else { return }
                self.command(["t":"live:signal","to":recipient,"data":data])
            }
            try Task.checkCancellation()
            let ws = URLSession.shared.webSocketTask(with:URL(string:"wss://nexorachat.cloud/ws/live")!)
            socket = ws; ws.resume()
            var join:Object = ["t":"live:join","sessionId":id,"code":code,"nickname":nickname]
            if code == hostCode { join["hostToken"] = hostToken }
            try await send(join)
            listening = Task {
                do {
                    while !Task.isCancelled {
                        let frame = try await ws.receive()
                        let data:Data
                        switch frame { case .string(let s): data = Data(s.utf8); case .data(let d): data = d; @unknown default: continue }
                        if let event = try JSONSerialization.jsonObject(with:data) as? Object { receive(event) }
                    }
                } catch { if socket === ws { close(); self.error = error.localizedDescription } }
            }
            pulse = Task {
                while !Task.isCancelled {
                    do { try await Task.sleep(for:.seconds(20)); try await send(["t":"ping"]) } catch { return }
                }
            }
        } catch { close(); if !Task.isCancelled { self.error = error.localizedDescription } }
    }
    private func members(_ rows:[Object],hostID:String) {
        participants = rows; host = hostID == id
        let keys = rows.map{$0.text("sessionId")}
        let initiators = Set(keys.filter{id > $0}.map{peer($0)})
        media.participants(keys.map{peer($0)},me:peer(id),offerTo:{initiators.contains($0)})
    }
    private func receive(_ event:Object) {
        switch event.text("t") {
        case "live:joined":
            let payload = event.object("payload")
            busy = false; joined = true; chat = payload["chat"] as? [Object] ?? []
            members(payload["participants"] as? [Object] ?? [],hostID:payload.text("hostSessionId"))
            command(["t":"live:state","muted":muted,"camera":camera])
        case "live:participants": members(event["participants"] as? [Object] ?? [],hostID:event.text("hostSessionId"))
        case "live:host": host = event.text("hostSessionId") == id
        case "live:signal": media.signal(from:peer(event.text("from")),data:event.object("data"))
        case "live:chat": chat.append(event.object("message"))
        case "live:ended","live:kicked": close(); error = "Sua participação na sala terminou."
        case "live:denied": if !joined { close() }; error = event.text("message")
        default: break
        }
    }
    func close() {
        listening?.cancel(); pulse?.cancel(); socket?.cancel(with:.goingAway,reason:nil); socket = nil
        media.stop(); peerKeys.removeAll(); participants = []; chat = []; busy = false; joined = false; muted = false; host = false
    }
}

struct LiveRoom: View {
    @StateObject private var live = LiveSession()
    @State private var draft = ""
    @State private var opening:Task<Void,Never>?
    @State private var confirmEnd = false
    @EnvironmentObject var phone:Phone
    var body: some View {
        Form {
            if live.joined {
                Section(live.code) {
                    ShareLink(item:API.origin.appendingPathComponent("live/"+live.code))
                    Button(live.muted ? "Ativar microfone" : "Silenciar") { live.muted.toggle(); live.media.mute(live.muted); live.command(["t":"live:state","muted":live.muted]) }
                    CallVideos(media:live.media)
                }
                Section("Participantes") {
                    ForEach(live.participants,id:\.[liveKey:"sessionId"]) { person in Text(person.text("nickname")) }
                }
                Section("Conversa") {
                    ForEach(live.chat,id:\.[liveKey:"id"]) { msg in
                        VStack(alignment:.leading) { Text(msg.text("nickname")).font(.caption); Text(msg.text("content")) }
                    }
                    TextField("Mensagem",text:$draft)
                    Button("Enviar") { let message = draft; Task { do { try await live.send(["t":"live:chat","content":message]); if draft == message { draft = "" } } catch { live.error = error.localizedDescription } } }.disabled(draft.isEmpty)
                }
                Button("Sair da sala") { Task { try? await live.send(["t":"live:leave"]); live.close() } }
                if live.host { Button("Encerrar para todos",role:.destructive) { confirmEnd = true } }
            } else {
                Section {
                    TextField("Apelido",text:$live.nickname)
                    Toggle("Usar câmera",isOn:$live.camera)
                    Button("Criar sala") { open(true) }
                    TextField("Código da sala",text:$live.code).textInputAutocapitalization(.characters).autocorrectionDisabled()
                    Button("Entrar na sala") { open(false) }.disabled(live.code.isEmpty)
                }.disabled(live.busy || phone.active != nil)
                if live.busy { ProgressView("Conectando") }
                if phone.active != nil { Text("Encerre a chamada para entrar no Live.") }
            }
            if let error = live.error { Text(error).foregroundStyle(.red) }
        }.navigationTitle("Nexora Live").onAppear { if live.nickname.isEmpty { live.nickname = phone.me?.displayName ?? "" } }
        .onDisappear { opening?.cancel(); live.close() }
        .confirmationDialog("Encerrar a sala para todos?",isPresented:$confirmEnd) { Button("Encerrar",role:.destructive) { live.command(["t":"live:end"]) } }
    }
    func open(_ create:Bool) {
        guard !live.nickname.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty else { live.error = "Informe um apelido."; return }
        opening = Task { await live.open(create:create) }
    }
}
extension Dictionary where Key == String, Value == Any {
    subscript(liveKey name:String) -> String { text(name) }
}

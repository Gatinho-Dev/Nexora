import SwiftUI
import UniformTypeIdentifiers

struct Chat: View {
    @EnvironmentObject var phone:Phone
    let room: Room
    @State private var messages:[Object] = []
    @State private var draft = ""
    @State private var edit: Int?
    @State private var reply: Int?
    @State private var more = false
    @State private var busy = false
    @State private var picking = false
    @State private var fileID: Int?
    @State private var filename = ""
    @State private var failure: String?
    @State private var nonce = UUID()
    @State private var lastRead = 0
    @State private var report:ReportTarget?
    var body: some View {
        VStack(spacing:0) {
            CallBar()
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment:.leading,spacing:14) {
                        if more { Button("Mensagens anteriores") { Task { await load(older:true) } } }
                        ForEach(messages,id:\.[key: "id"]) { m in
                            VStack(alignment:.leading,spacing:4) {
                                Text(m.object("author").displayName).font(.caption.bold()).foregroundStyle(.secondary)
                                if m.number("replyToId") > 0 { Text(m.object("replyTo").text("content")).font(.caption).lineLimit(1) }
                                if !m.text("content").isEmpty { Text(m.text("content")).textSelection(.enabled) }
                                ForEach(m["attachments"] as? [Object] ?? [],id:\.[key: "id"]) { a in
                                    let status = a.text("moderationStatus")
                                    if let url = URL(string:a.text("url"),relativeTo:API.origin)?.absoluteURL, url.scheme == "https", ["approved","sensitive"].contains(status) {
                                        if status == "approved" && a["sensitive"] as? Bool != true && a["adultOnly"] as? Bool != true {
                                            Link(a.text("filename"),destination:url)
                                        } else if a["allowReveal"] as? Bool == true {
                                            DisclosureGroup("Conteúdo sensível") { Link(a.text("filename"),destination:url) }
                                        } else { Text("Anexo protegido").font(.caption) }
                                    } else { Text(status == "processing" ? "Verificando anexo…" : "Anexo indisponível").font(.caption) }
                                }
                                let reactions = m["reactions"] as? [Object] ?? []
                                if !reactions.isEmpty { Text(reactions.map { $0.text("emoji") + " " + String($0.number("count")) }.joined(separator:"  ")).font(.caption) }
                                if let poll = m["poll"] as? Object { PollCard(poll:poll) }
                            }.id(m.number("id")).contextMenu {
                                Button("Denunciar mensagem") { report = ReportTarget(id:m.number("id")) }
                                Button("Salvar mensagem") { mutate("advanced.messages.save",["messageId":m.number("id")]) }
                                if room.postID == nil { Button("Responder") { reply = m.number("id"); edit = nil } }
                                Button("Curtir") { mutate("message.addReaction",["messageId":m.number("id"),"emoji":"👍"]) }
                                if m.number("authorId") == phone.me?.number("id") {
                                    Button("Editar") { edit = m.number("id"); draft = m.text("content"); reply = nil }
                                    Button("Excluir",role:.destructive) { mutate("message.delete",["messageId":m.number("id")]) }
                                }
                            }
                        }
                    }.padding()
                }.onChange(of:messages.last?.number("id")) { _,id in if let id { proxy.scrollTo(id,anchor:.bottom) } }
            }
            if edit != nil || reply != nil || fileID != nil {
                HStack { Text(edit != nil ? "Editando mensagem" : reply != nil ? "Respondendo à mensagem" : filename); Spacer(); Button("Cancelar") { edit = nil; reply = nil; fileID = nil; draft = "" } }.padding(.horizontal)
            }
            HStack {
                Button { picking = true } label:{Image(systemName:"paperclip")}.accessibilityLabel("Anexar arquivo")
                TextField("Mensagem",text:$draft,axis:.vertical).lineLimit(1...5)
                Button { Task { await submit() } } label:{Image(systemName:"arrow.up.circle.fill").font(.title2)}.disabled(busy || (draft.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty && fileID == nil)).accessibilityLabel("Enviar mensagem")
            }.padding(12).glassEffect().padding(8)
        }.navigationTitle(room.name).navigationBarTitleDisplayMode(.inline)
        .toolbar {
            Menu {
                NavigationLink("Agendar mensagem") { ScheduleMessage(room:room,content:draft) }
                NavigationLink("Criar enquete") { NewPoll(room:room) }
                if room.channel && room.threadID == nil { NavigationLink("Tópicos") { Threads(room:room) } }
            } label:{Label("Opções",systemImage:"ellipsis")}
            Button("Fechar") { phone.room = nil }
            if !room.channel || room.voice {
                Button("Ligar",systemImage:"phone") { start(false) }
                if !room.stage { Button("Vídeo",systemImage:"video") { start(true) } }
            }
        }.task(id:phone.revision) { await load() }
        .onChange(of:draft) { _,_ in nonce = UUID() }
        .sheet(item:$report) { target in NavigationStack { ReportMessage(target:target) } }
        .fileImporter(isPresented:$picking,allowedContentTypes:[.data]) { result in
            Task { do { busy = true; defer { busy = false }; let url = try result.get(); fileID = try await upload(url); filename = url.lastPathComponent; nonce = UUID() } catch { failure = error.localizedDescription } }
        }.alert("Conversa",isPresented:Binding(get:{failure != nil},set:{if !$0 { failure = nil }})) { Button("OK") {} } message:{Text(failure ?? "")}
    }
    func start(_ camera:Bool) { Task { do { try await phone.join(room,camera:camera) } catch { failure = error.localizedDescription } } }
    func mutate(_ method:String,_ input:Object) { Task { do { try await API.rpc(method,input,post:true); await load() } catch { failure = error.localizedDescription } } }
    func load(older:Bool = false) async {
        if let postID = room.postID {
            do {
                let result = try await API.rpc("forum.thread",["channelId":room.id,"postId":postID]) as? Object
                guard !Task.isCancelled, let post = result?["post"] as? Object else { return }
                messages = [post] + (result?["replies"] as? [Object] ?? [])
            } catch { if !Task.isCancelled { failure = error.localizedDescription } }
            return
        }
        var input = room.input; input["limit"] = 50; if let id = room.threadID { input["threadId"] = id } else if room.channel { input["threadId"] = 0 }
        if older { input["before"] = messages.first?.number("id") }
        do {
            let result = try await API.rpc("message.list",input) as? Object ?? [:]
            guard !Task.isCancelled else { return }
            let rows = result["messages"] as? [Object] ?? []
            if older { let seen = Set(messages.map{$0.number("id")}); messages.insert(contentsOf:rows.filter{!seen.contains($0.number("id"))},at:0) }
            else if let first = rows.first, result["hasMore"] as? Bool == true {
                let history = messages.filter { $0.number("id") < first.number("id") }
                messages = history + rows
                if history.isEmpty { more = true }
            } else { messages = rows; more = false }
            if older { more = result["hasMore"] as? Bool ?? false }
            if let id = messages.last?.number("id"),id > lastRead {
                var mark = room.input; mark["lastMessageId"] = id
                try await API.rpc("message.markRead",mark,post:true); lastRead = id
            }
        } catch { if !Task.isCancelled { failure = error.localizedDescription } }
    }
    func submit() async {
        busy = true; defer { busy = false }
        do {
            if let edit { try await API.rpc("message.edit",["messageId":edit,"content":draft],post:true) }
            else {
                var input = room.input; input["content"] = draft; input["clientNonce"] = nonce.uuidString
                input["threadId"] = room.threadID; input["replyToId"] = room.postID ?? reply; if let fileID { input["attachmentIds"] = [fileID] }
                try await API.rpc("message.send",input,post:true)
            }
            draft = ""; reply = nil; edit = nil; fileID = nil; nonce = UUID(); await load()
        } catch { failure = error.localizedDescription }
    }
    func upload(_ url:URL) async throws -> Int {
        let scoped = url.startAccessingSecurityScopedResource(); defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let boundary = UUID().uuidString
        let safeName = url.lastPathComponent.components(separatedBy:CharacterSet(charactersIn:"\"\r\n")).joined()
        let mime = UTType(filenameExtension:url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        var body = Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(safeName)\"\r\nContent-Type: \(mime)\r\n\r\n".utf8)
        body.append(try Data(contentsOf:url,options:.mappedIfSafe)); body.append(Data("\r\n--\(boundary)--\r\n".utf8))
        var req = URLRequest(url:API.origin.appendingPathComponent("api/upload")); req.httpMethod = "POST"; req.setValue("multipart/form-data; boundary="+boundary,forHTTPHeaderField:"Content-Type")
        let (data,_) = try await URLSession.shared.upload(for:req,from:body)
        let result = try JSONSerialization.jsonObject(with:data) as? Object
        guard let id = result?["id"] as? Int else { throw ServiceError(result?.text("error") ?? "Falha ao enviar o arquivo.") }
        return id
    }
}
extension Dictionary where Key == String,Value == Any {
    subscript(key key:String) -> Int { number(key) }
}

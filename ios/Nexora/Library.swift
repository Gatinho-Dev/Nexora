import SwiftUI

struct MessageLibrary: View {
    @EnvironmentObject var phone:Phone
    @State private var query = ""
    @State private var submitted = ""
    var body: some View {
        VStack {
            if submitted.isEmpty {
                Records(method:"advanced.messages.saved") { item in result(item,saved:true) }
            } else {
                Records(method:"advanced.messages.search",input:["query":submitted,"limit":50],field:"items") { item in result(item,saved:false) }.id(submitted)
            }
        }.navigationTitle(submitted.isEmpty ? "Mensagens salvas" : "Resultados").searchable(text:$query,prompt:"Buscar no Nexora")
        .onSubmit(of:.search) { submitted = query.trimmingCharacters(in:.whitespacesAndNewlines) }
        .onChange(of:query) { _,value in if value.isEmpty { submitted = "" } }
    }
    func result(_ item:Object,saved:Bool) -> some View {
        let msg = item.object("message"), context = item.object("context")
        return Button {
            let channel = msg.number("channelId") > 0
            phone.room = Room(id:msg.number(channel ? "channelId":"conversationId"),name:context.text("channelName").isEmpty ? "Conversa" : context.text("channelName"),channel:channel,threadID:msg["threadId"] as? Int)
        } label: { VStack(alignment:.leading) { Text(msg.object("author").displayName).font(.headline); Text(msg.text("content")).lineLimit(3) } }
        .contextMenu {
            if saved { Button("Remover dos salvos") { Task { do { try await API.rpc("advanced.messages.unsave",["messageId":msg.number("id")],post:true); phone.revision += 1 } catch { phone.error = error.localizedDescription } } } }
        }
    }
}
struct ScheduleMessage: View {
    let room:Room
    @State var content:String
    @State private var date = Date().addingTimeInterval(3600)
    @State private var error:String?
    @Environment(\.dismiss) var dismiss
    var body: some View {
        Form {
            TextField("Mensagem",text:$content,axis:.vertical)
            DatePicker("Enviar em",selection:$date,in:Date()...)
            Button("Agendar") {
                Task {
                    var input = room.input; input["content"] = content; input["scheduledFor"] = date.ISO8601Format(); input["timezone"] = TimeZone.current.identifier
                    do { try await API.rpc("advanced.messages.schedule",input,post:true); dismiss() } catch { self.error = error.localizedDescription }
                }
            }.disabled(content.isEmpty)
            if let error { Text(error).foregroundStyle(.red) }
        }.navigationTitle("Agendar mensagem")
    }
}
struct Invite: View {
    @State private var code = ""
    @State private var found:Object?
    @State private var failure:String?
    @EnvironmentObject var phone:Phone
    @Environment(\.dismiss) var dismiss
    var body: some View {
        Form {
            TextField("Código do convite",text:$code).textInputAutocapitalization(.never).autocorrectionDisabled()
            Button("Ver convite") { Task { do { found = try await API.rpc("server.getInviteInfo",["code":code]) as? Object; failure = nil } catch { failure = error.localizedDescription } } }
            if let found {
                let server = found.object("server")
                Text(server.text("name")).font(.headline)
                ForEach(server["rules"] as? [String] ?? [],id:\.self) { Text($0) }
                Button("Aceitar regras e entrar") { Task { do { try await API.rpc("server.joinByCode",["code":code,"acceptedRules":true],post:true); phone.revision += 1; dismiss() } catch { failure = error.localizedDescription } } }
            }
            if let failure { Text(failure).foregroundStyle(.red) }
        }.navigationTitle("Entrar por convite").onChange(of:code) { _,_ in found = nil }
    }
}

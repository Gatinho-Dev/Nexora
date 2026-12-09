import SwiftUI

struct ReportTarget: Identifiable { let id:Int }

struct ReportMessage: View {
    let target:ReportTarget
    @Environment(\.dismiss) var dismiss
    @State private var categories = [String]()
    @State private var category = ""
    @State private var note = ""
    @State private var error:String?
    @State private var receipt:String?
    @State private var busy = false
    var body: some View {
        Form {
            if let receipt {
                Text(receipt)
                Button("Concluir") { dismiss() }
            } else {
                Picker("Motivo",selection:$category) { ForEach(categories,id:\.self) { Text($0).tag($0) } }
                TextField("Detalhes opcionais",text:$note,axis:.vertical)
                Button("Enviar denúncia") {
                    busy = true
                    Task {
                        defer { busy = false }
                        do {
                            let result = try await API.rpc("safety.createReport",["targetType":"message","targetId":target.id,"category":category,"description":note],post:true) as? Object
                            receipt = result?.text("message") ?? "Denúncia enviada."
                        } catch { self.error = error.localizedDescription }
                    }
                }.disabled(category.isEmpty || busy || note.count > 1000)
            }
            if let error { Text(error).foregroundStyle(.red) }
        }.navigationTitle("Denunciar mensagem").task {
            do { let value = try await API.rpc("safety.reportCategories") as? Object; categories = value?["categories"] as? [String] ?? []; category = categories.first ?? "" }
            catch { self.error = error.localizedDescription }
        }
    }
}

struct MemberControls: View {
    let serverID:Int
    let member:Object
    let permissions:[String]
    @EnvironmentObject var phone:Phone
    @State private var action:String?
    @State private var confirm = false
    private var user:Object { member.object("user") }
    var body: some View {
        HStack {
            Text(user.displayName)
            Spacer()
            if member["isOwner"] as? Bool != true, user.number("id") != phone.me?.number("id"), !Set(permissions).isDisjoint(with:["KICK_MEMBERS","BAN_MEMBERS","ADMINISTRATOR"]) {
                Menu("Moderar") {
                    if permissions.contains("KICK_MEMBERS") || permissions.contains("ADMINISTRATOR") {
                        Button("Silenciar por uma hora") { select("timeoutMember") }
                        Button("Expulsar",role:.destructive) { select("kick") }
                    }
                    if permissions.contains("BAN_MEMBERS") || permissions.contains("ADMINISTRATOR") {
                        Button("Banir",role:.destructive) { select("ban") }
                    }
                }
            }
        }.confirmationDialog(title,isPresented:$confirm,titleVisibility:.visible) {
            Button("Confirmar",role:.destructive) {
                guard let action else { return }
                var input:Object = ["serverId":serverID,"userId":user.number("id")]
                if action == "timeoutMember" { input["until"] = Date().addingTimeInterval(3600).ISO8601Format() }
                Task { do { try await API.rpc("server."+action,input,post:true); phone.revision += 1 } catch { phone.error = error.localizedDescription } }
            }
        }
    }
    private var title:String {
        let verb = action == "timeoutMember" ? "Silenciar por uma hora" : (action == "kick" ? "Expulsar" : "Banir")
        return verb + " · " + user.displayName
    }
    private func select(_ operation:String) { action = operation; confirm = true }
}

struct CreateEvent: View {
    let serverID:Int
    @EnvironmentObject var phone:Phone
    @Environment(\.dismiss) var dismiss
    @State private var name = ""
    @State private var description = ""
    @State private var start = Date().addingTimeInterval(3600)
    @State private var busy = false
    var body: some View {
        Form {
            TextField("Nome do evento",text:$name)
            TextField("Descrição",text:$description,axis:.vertical)
            DatePicker("Início",selection:$start,in:Date()...)
            Button("Criar evento") {
                busy = true
                Task {
                    defer { busy = false }
                    do { try await API.rpc("server.createEvent",["serverId":serverID,"name":name,"description":description,"startsAt":start.ISO8601Format()],post:true); phone.revision += 1; dismiss() }
                    catch { phone.error = error.localizedDescription }
                }
            }.disabled(name.isEmpty || busy)
        }.navigationTitle("Novo evento")
    }
}

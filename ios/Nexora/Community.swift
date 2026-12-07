import SwiftUI

struct NewGroup: View {
    @EnvironmentObject var phone:Phone
    @Environment(\.dismiss) var dismiss
    @State private var name = ""
    @State private var chosen = Set<Int>()
    var body: some View {
        VStack {
            TextField("Nome do grupo",text:$name).textFieldStyle(.roundedBorder).padding()
            Records(method:"friend.list") { f in
                if f.text("status") == "ACCEPTED" {
                    let user = f.object("user"), id = user.number("id")
                    Button { if !chosen.insert(id).inserted { chosen.remove(id) } } label:{
                        Label(user.displayName,systemImage:chosen.contains(id) ? "checkmark.circle.fill":"circle")
                    }
                }
            }
        }.navigationTitle("Novo grupo").toolbar {
            Button("Criar") { Task { do { let r = try await API.rpc("group.create",["name":name,"memberIds":Array(chosen)],post:true) as? Object; phone.revision += 1; dismiss(); if let id = r?["conversationId"] as? Int { phone.room = Room(id:id,name:name,channel:false,group:true) } } catch { phone.error = error.localizedDescription } } }.disabled(chosen.count < 2)
        }
    }
}
struct ServerTools: View {
    let server:Object
    @EnvironmentObject var phone:Phone
    @State private var channel = ""
    @State private var type = "TEXT"
    @State private var permissions = [String]()
    var body: some View {
        Form {
            NavigationLink("Membros") { Records(method:"server.get",input:["serverId":server.number("id")],field:"members") { m in Text(m.object("user").displayName) } }
            NavigationLink("Eventos") { Records(method:"server.listEvents",input:["serverId":server.number("id")]) { e in VStack(alignment:.leading) { Text(e.text("name")); Text(e.text("startsAt")).font(.caption) } } }
            if permissions.contains("MANAGE_CHANNELS") || permissions.contains("ADMINISTRATOR") {
                Section("Novo canal") {
                    TextField("Nome",text:$channel)
                    Picker("Tipo",selection:$type) { Text("Texto").tag("TEXT"); Text("Voz").tag("VOICE"); Text("Fórum").tag("FORUM"); Text("Palco").tag("STAGE") }
                    Button("Criar canal") { Task { do { try await API.rpc("server.createChannel",["serverId":server.number("id"),"name":channel,"type":type],post:true); channel = ""; phone.revision += 1 } catch { phone.error = error.localizedDescription } } }.disabled(channel.isEmpty)
                }
            }
        }.navigationTitle(server.text("name")).task {
            do { let details = try await API.rpc("server.get",["serverId":server.number("id")]) as? Object; permissions = details?["myPermissions"] as? [String] ?? [] } catch { phone.error = error.localizedDescription }
        }
    }
}
struct Threads: View {
    let room:Room
    @EnvironmentObject var phone:Phone
    @State private var name = ""
    var body: some View {
        VStack {
            HStack { TextField("Nome do tópico",text:$name); Button("Criar") { Task { do { try await API.rpc("threads.create",["channelId":room.id,"name":name],post:true); name = ""; phone.revision += 1 } catch { phone.error = error.localizedDescription } } }.disabled(name.isEmpty) }.padding()
            Records(method:"threads.list",input:["channelId":room.id]) { t in NavigationLink(t.text("name")) { Chat(room:Room(id:room.id,name:t.text("name"),channel:true,threadID:t.number("id"))) } }
        }.navigationTitle("Tópicos")
    }
}
struct NewPoll: View {
    let room:Room
    @Environment(\.dismiss) var dismiss
    @State private var question = ""
    @State private var options = ["",""]
    @State private var error: String?
    var body: some View {
        Form {
            TextField("Pergunta",text:$question)
            ForEach(options.indices,id:\.self) { i in TextField("Opção " + String(i+1),text:$options[i]) }
            if options.count < 10 { Button("Adicionar opção") { options.append("") } }
            Button("Publicar enquete") { Task { do { var input = room.input; input["question"] = question; input["options"] = options; try await API.rpc("poll.create",input,post:true); dismiss() } catch { self.error = error.localizedDescription } } }.disabled(question.count < 3 || options.contains(""))
            if let error { Text(error).foregroundStyle(.red) }
        }.navigationTitle("Enquete")
    }
}
struct PollCard: View {
    let poll:Object
    @EnvironmentObject var phone:Phone
    @State private var selected = Set<Int>()
    @State private var error: String?
    var body: some View {
        VStack(alignment:.leading) {
            Text(poll.text("question")).font(.headline)
            ForEach(poll["answers"] as? [Object] ?? [],id:\.[key:"id"]) { a in
                Button {
                    let id = a.number("id")
                    if poll["allowMultiple"] as? Bool != true { selected = [id] } else if !selected.insert(id).inserted { selected.remove(id) }
                } label: { Label(a.text("text")+" · "+String(a.number("votes")),systemImage:selected.contains(a.number("id")) ? "checkmark.circle.fill":"circle") }
            }
            Button("Votar") { Task { do { try await API.rpc("poll.vote",["messageId":poll.number("messageId"),"answerIds":Array(selected)],post:true); phone.revision += 1 } catch { self.error = error.localizedDescription } } }.disabled(selected.isEmpty || !poll.text("closedAt").isEmpty)
            if let error { Text(error).font(.caption) }
        }.onAppear { selected = Set(poll["myAnswerIds"] as? [Int] ?? []) }
    }
}

import SwiftUI
import UserNotifications

@main struct NexoraApp: App {
    @UIApplicationDelegateAdaptor(Phone.self) var phone
    var body: some Scene {
        WindowGroup { SessionRoot().environmentObject(phone) }
    }
}

struct SessionRoot: View {
    @EnvironmentObject var phone: Phone
    var body: some View {
            Group {
                if phone.loading { ProgressView("Abrindo Nexora") }
                else if phone.me == nil { Login() }
                else { Workspace() }
            }.task { if phone.loading { await phone.restore() } }
            .alert("Nexora",isPresented:Binding(get:{phone.error != nil},set:{ if !$0 { phone.error = nil } })) { Button("OK") {} } message:{Text(phone.error ?? "")}
    }
}

struct Login: View {
    @EnvironmentObject var phone: Phone
    @State private var identifier = ""
    @State private var name = ""
    @State private var password = ""
    @State private var code = ""
    @State private var registering = false
    @State private var mfa = false
    @State private var busy = false
    var body: some View {
        NavigationStack {
            Form {
                Picker("Conta",selection:$registering) { Text("Entrar").tag(false); Text("Criar conta").tag(true) }.pickerStyle(.segmented)
                TextField(registering ? "Nome de usuário" : "Usuário ou e-mail",text:$identifier).accessibilityIdentifier("account.identifier").textInputAutocapitalization(.never).autocorrectionDisabled()
                if registering { TextField("Nome de exibição",text:$name).accessibilityIdentifier("account.displayName") }
                SecureField("Senha",text:$password).textContentType(registering ? .newPassword : .password)
                if mfa { TextField("Código de autenticação",text:$code).textContentType(.oneTimeCode) }
                Button(registering ? "Criar conta" : "Entrar") {
                    busy = true
                    Task {
                        defer { busy = false }
                        do {
                            let input: Object = registering ? ["username":identifier,"password":password,"displayName":name] : ["identifier":identifier,"password":password,"code":code]
                            let result = try await API.rpc(registering ? "account.register" : "account.login",input,post:true) as? Object
                            if result?["requiresTwoFactor"] as? Bool == true { mfa = true } else { await phone.restore() }
                        } catch { phone.error = error.localizedDescription }
                    }
                }.buttonStyle(.glassProminent).disabled(busy || identifier.isEmpty || password.isEmpty)
                NavigationLink("Nexora Live") { LiveRoom() }
                if !registering { NavigationLink("Esqueci minha senha") { PasswordRecovery() } }
            }.navigationTitle("Nexora")
        }
    }
}

struct Workspace: View {
    @EnvironmentObject var phone: Phone
    @Environment(\.horizontalSizeClass) private var size
    var body: some View {
        if #available(iOS 27.1,*), size == .regular {
            ArrangementView {
                tabs.splitArrangementLayoutRatio(0.38)
            } secondary: {
                NavigationStack {
                    if let room = phone.room { Chat(room:room).id(room) }
                    else { ContentUnavailableView("Selecione uma conversa",systemImage:"bubble.left.and.bubble.right") }
                }
            }.arrangementViewStyle(.split.axes(.horizontal))
        } else { tabs.sheet(item:$phone.room) { room in NavigationStack { Chat(room:room) } } }
    }
    var tabs: some View {
        TabView(selection:$phone.selectedTab) {
            Tab("Conversas",systemImage:"bubble.left.and.bubble.right",value:0) {
                NavigationStack {
                    Records(method:"dm.list") { row in
                        let name = row.text("name").isEmpty ? row.object("otherUser").displayName : row.text("name")
                        Button { phone.room = Room(id:row.number("id"),name:name,channel:false,group:row["isGroup"] as? Bool == true) } label: {
                            VStack(alignment:.leading) { Text(name.isEmpty ? "Grupo" : name).font(.headline); Text(row.object("lastMessage").text("content")).lineLimit(1).foregroundStyle(.secondary) }
                        }
                    }.navigationTitle("Conversas").toolbar { NavigationLink { NewGroup() } label:{ Label("Criar grupo",systemImage:"person.3.fill") } }
                }
            }
            Tab("Comunidades",systemImage:"person.3",value:1) { Communities() }
            Tab("Amigos",systemImage:"person.2",value:2) { Friends() }
            Tab("Conta",systemImage:"person.crop.circle",value:3) { Account() }
        }.tabViewStyle(.sidebarAdaptable)
        .safeAreaInset(edge:.top) { CallBar() }
    }
}

struct Records<Row:View>: View {
    @EnvironmentObject var phone: Phone
    let method: String
    var input: Object = [:]
    var field: String?
    @ViewBuilder var row: (Object)->Row
    @State private var values: [Object] = []
    @State private var loaded = false
    var body: some View {
        List {
            ForEach(Array(values.enumerated()),id:\.offset) { _, value in row(value) }
        }.overlay { if !loaded { ProgressView() } else if values.isEmpty { ContentUnavailableView("Nenhum item",systemImage:"tray") } }
        .task(id:phone.revision) { await load() }.refreshable { await load() }
    }
    func load() async {
        do {
            let result = try await API.rpc(method,input)
            guard !Task.isCancelled else { return }
            values = (field.flatMap { (result as? Object)?[$0] } ?? result) as? [Object] ?? []
            loaded = true
        } catch { if !Task.isCancelled { loaded = true; phone.error = error.localizedDescription } }
    }
}
struct Communities: View {
    @EnvironmentObject var phone: Phone
    @State private var name = ""
    @State private var creating = false
    var body: some View {
        NavigationStack {
            Records(method:"server.list") { s in
                NavigationLink(s.text("name")) {
                    Records(method:"server.get",input:["serverId":s.number("id")],field:"channels") { c in
                        if c.text("type") == "FORUM" {
                            NavigationLink { Forum(channel:c) } label:{ Label(c.text("name"),systemImage:"text.bubble") }
                        } else { Button { phone.room = Room(id:c.number("id"),name:c.text("name"),channel:true,voice:["VOICE","STAGE"].contains(c.text("type")),stage:c.text("type") == "STAGE") } label:{
                            Label(c.text("name"),systemImage:c.text("type") == "TEXT" ? "number" : "speaker.wave.2")
                        }
                        }
                    }.navigationTitle(s.text("name")).toolbar { NavigationLink { ServerTools(server:s) } label:{Label("Comunidade",systemImage:"slider.horizontal.3")} }
                }
            }.navigationTitle("Comunidades").toolbar {
                NavigationLink { LiveRoom() } label:{Label("Nexora Live",systemImage:"dot.radiowaves.left.and.right")}
                NavigationLink { Invite() } label:{Label("Convite",systemImage:"envelope")}
                NavigationLink { Discover() } label:{Label("Explorar",systemImage:"safari")}
                Button { creating = true } label:{Label("Criar comunidade",systemImage:"plus")}
            }.alert("Criar comunidade",isPresented:$creating) {
                TextField("Nome",text:$name)
                Button("Criar") { Task { do { try await API.rpc("server.create",["name":name],post:true); name = ""; phone.revision += 1 } catch { phone.error = error.localizedDescription } } }
                Button("Cancelar",role:.cancel) {}
            }
        }
    }
}
struct Discover: View {
    @EnvironmentObject var phone: Phone
    var body: some View {
        Records(method:"server.discover",field:"items") { s in
            NavigationLink(s.text("name")) {
                List {
                    Text(s.text("description"))
                    ForEach((s["rules"] as? [String] ?? []),id:\.self) { Text($0) }
                    Button("Aceitar regras e entrar") { Task { do { try await API.rpc("server.joinDiscoverable",["serverId":s.number("id"),"acceptedRules":true],post:true); phone.revision += 1 } catch { phone.error = error.localizedDescription } } }
                        .disabled(s["canJoin"] as? Bool != true)
                }.navigationTitle(s.text("name"))
            }
        }.navigationTitle("Explorar")
    }
}
struct Friends: View {
    @EnvironmentObject var phone: Phone
    @State private var username = ""
    @State private var adding = false
    var body: some View {
        NavigationStack {
            Records(method:"friend.list") { f in
                let user = f.object("user")
                HStack {
                    Text(user.displayName); Spacer()
                    if f.text("status") == "ACCEPTED" {
                        Button("Mensagem") { Task { do { let r = try await API.rpc("dm.open",["userId":user.number("id")],post:true) as? Object; if let id = r?["conversationId"] as? Int { phone.room = Room(id:id,name:user.displayName,channel:false) } } catch { phone.error = error.localizedDescription } } }
                    } else if f.text("direction") == "incoming" { Button("Aceitar") { Task { do { try await API.rpc("friend.accept",["friendshipId":f.number("friendshipId")],post:true); phone.revision += 1 } catch { phone.error = error.localizedDescription } } } }
                }
            }.navigationTitle("Amigos").toolbar { Button("Adicionar",systemImage:"person.badge.plus") { adding = true } }
            .alert("Adicionar amigo",isPresented:$adding) {
                TextField("Nome de usuário",text:$username)
                Button("Enviar pedido") { Task { do { try await API.rpc("friend.sendRequest",["username":username],post:true); phone.revision += 1 } catch { phone.error = error.localizedDescription } } }
                Button("Cancelar",role:.cancel) {}
            }
        }
    }
}
struct Account: View {
    @EnvironmentObject var phone: Phone
    @State private var name = ""
    @State private var bio = ""
    var body: some View {
        NavigationStack {
            Form {
                Section("Perfil") {
                    TextField("Nome",text:$name); TextField("Bio",text:$bio,axis:.vertical)
                    Button("Salvar perfil") { Task { do { try await API.rpc("account.updateProfile",["displayName":name,"bio":bio],post:true); phone.me = try await API.rpc("auth.me") as? Object } catch { phone.error = error.localizedDescription } } }
                }
                NavigationLink("Privacidade e sessões") { PrivacySettings() }
                NavigationLink("Salvos e busca") { MessageLibrary() }
                NavigationLink("Agendamentos") { Records(method:"advanced.messages.scheduled") { m in
                    VStack(alignment:.leading) {
                        Text(m.text("content")); Text(m.text("scheduledFor")).font(.caption)
                        if ["PENDING","FAILED"].contains(m.text("state")) {
                            Button("Cancelar envio",role:.destructive) { Task { do { try await API.rpc("advanced.messages.cancelScheduled",["id":m.number("id")],post:true); phone.revision += 1 } catch { phone.error = error.localizedDescription } } }
                        }
                    }
                }.navigationTitle("Agendamentos") }
                NavigationLink("Comunicados") { Records(method:"official.list",input:["limit":50],field:"items") { m in VStack(alignment:.leading) { Text(m.text("title")).font(.headline); Text(m.text("content")) } }.navigationTitle("Comunicados") }
                NavigationLink("Notificações") { Records(method:"notification.list") { n in Text(n.text("content").isEmpty ? n.text("type") : n.text("content")) }.navigationTitle("Notificações") }
                #if !PERSONAL_INSTALL
                Button("Permitir notificações no iPhone") { Task { _ = try? await UNUserNotificationCenter.current().requestAuthorization(options:[.alert,.sound,.badge]) } }
                #endif
                Button("Sair",role:.destructive) { Task { do { try await phone.logout() } catch { phone.error = error.localizedDescription } } }
            }.navigationTitle("Conta").onAppear { name = phone.me?.displayName ?? ""; bio = phone.me?.text("bio") ?? "" }
        }
    }
}
struct CallBar: View {
    @EnvironmentObject var phone:Phone
    var body: some View {
        if let e = phone.ringing, phone.active == nil {
            HStack { Text("Chamada recebida"); Button("Atender") { Task { do { try await phone.accept(e) } catch { phone.error = error.localizedDescription } } }; Button("Recusar",role:.destructive) { phone.decline() } }.padding(8).glassEffect()
        } else if let active = phone.active {
            VStack {
                CallVideos(media:phone.media)
                HStack { Text(active.name); if phone.audience { Button(phone.handRaised ? "Abaixar mão" : "Levantar mão") { phone.raiseHand() } }
                    else { Button(phone.muted ? "Ativar mic." : "Silenciar") { phone.setMuted(!phone.muted) } }; Button("Desligar",role:.destructive) { phone.leave() } }
            }.padding(8).glassEffect()
        }
    }
}
struct CallVideos: View {
    @ObservedObject var media:Media
    var body: some View { ForEach(media.remote.keys.sorted(),id:\.self) { id in if let track = media.remote[id] { VideoSurface(track:track).frame(height:140) } } }
}

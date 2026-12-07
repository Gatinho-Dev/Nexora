import SwiftUI

struct PasswordRecovery: View {
    @State private var email = ""
    @State private var result = ""
    @State private var busy = false
    var body: some View {
        Form {
            TextField("E-mail da conta",text:$email).keyboardType(.emailAddress).textContentType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            Button("Enviar link de recuperação") {
                busy = true
                Task {
                    defer { busy = false }
                    do {
                        let reply = try await API.rpc("account.requestPasswordReset",["email":email],post:true) as? Object
                        result = reply?.text("message") ?? ""
                    } catch { result = error.localizedDescription }
                }
            }.disabled(email.isEmpty || busy)
            if !result.isEmpty { Text(result) }
        }.navigationTitle("Recuperar senha")
    }
}

struct PrivacySettings: View {
    @EnvironmentObject var phone:Phone
    @State private var receipts = true
    @State private var loaded = false
    @State private var saving = false
    var body: some View {
        Form {
            Toggle("Confirmações de leitura",isOn:Binding(get:{ receipts },set:{ value in
                saving = true
                Task {
                    defer { saving = false }
                    do { try await API.rpc("account.setPrivacy",["readReceipts":value],post:true); receipts = value }
                    catch { phone.error = error.localizedDescription }
                }
            })).disabled(!loaded || saving)
            NavigationLink("Sessões ativas") {
                Records(method:"account.sessionsList") { session in
                    VStack(alignment:.leading) {
                        Text(session.text("friendlyName")).font(.headline)
                        Text(session.text("lastSeenAt")).font(.caption)
                        if session["isCurrent"] as? Bool == true { Text("Este dispositivo") }
                        else { Button("Encerrar sessão",role:.destructive) { Task { do { try await API.rpc("account.sessionRevoke",["sessionId":session.text("id")],post:true); phone.revision += 1 } catch { phone.error = error.localizedDescription } } } }
                    }
                }.navigationTitle("Sessões ativas")
            }
        }.navigationTitle("Privacidade").task {
            do { let result = try await API.rpc("account.privacy") as? Object; receipts = result?["readReceipts"] as? Bool ?? true; loaded = true }
            catch { phone.error = error.localizedDescription }
        }
    }
}

import SwiftUI
import WebKit
import UIKit

@main
struct NexoraApp: App {
    @UIApplicationDelegateAdaptor(Phone.self) var phone
    var body: some Scene {
        WindowGroup { Home(phone: phone) }
    }
}

struct Home: View {
    @ObservedObject var phone: Phone
    @State private var history = false
    var body: some View {
        VStack(spacing: 0) {
            Browser(phone: phone)
            if let error = phone.error {
                Button(error + " · Tentar novamente") { phone.open(phone.home) }
                    .padding()
            }
            GlassEffectContainer {
                HStack {
                    Button("Conversas", systemImage: "bubble.left.and.bubble.right") { phone.open(phone.home) }
                    Button("Explorar", systemImage: "safari") { phone.open("/explore") }
                    Menu {
                        Button("Voltar") { if phone.web.canGoBack { phone.web.goBack() } }
                        Button("Recarregar") { phone.web.reload() }
                        Button("Permitir notificações") { phone.enableAlerts() }
                    } label: { Image(systemName: "ellipsis").padding(.horizontal, 5) }
                    .accessibilityLabel("Mais opções")
                }.buttonStyle(.glass).padding(8)
            }
        }.onAppear { phone.startBrowser() }
    }
}

struct Browser: UIViewRepresentable {
    let phone: Phone
    func makeUIView(context: Context) -> WKWebView { phone.web }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

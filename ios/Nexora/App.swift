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
    @Environment(\.horizontalSizeClass) private var sizeClass
    var body: some View {
        VStack(spacing: 0) {
            content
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
    @ViewBuilder private var content: some View {
        #if compiler(>=6.4)
        if #available(iOS 27.0, *), sizeClass == .regular {
            ArrangementView {
                Browser(phone: phone)
            } secondary: {
                NavigationStack {
                    List {
                        Button("Conversas", systemImage: "bubble.left.and.bubble.right") { phone.open(phone.home) }
                        Button("Descobrir comunidades", systemImage: "safari") { phone.open("/explore") }
                        Button("Notificações do iPhone", systemImage: "bell") { phone.enableAlerts() }
                    }.navigationTitle("Nexora")
                }.splitArrangementLayoutRatio(0.28)
            }.arrangementViewStyle(.split.axes(.horizontal))
        } else { Browser(phone: phone) }
        #else
        Browser(phone: phone)
        #endif
    }

}

struct Browser: UIViewRepresentable {
    let phone: Phone
    func makeUIView(context: Context) -> WKWebView { phone.web }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

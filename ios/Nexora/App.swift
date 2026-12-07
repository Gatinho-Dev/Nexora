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
        Group {
            #if compiler(>=6.4)
            if #available(iOS 27.0, *) {
                NavigationStack {
                    surface.toolbar {
                        ToolbarItem(placement: .bottomBar) { conversations }.axisBehavior(.verticalPreferred)
                        ToolbarItem(placement: .bottomBar) { discover }.axisBehavior(.verticalPreferred)
                        ToolbarItem(placement: .bottomBar) { options }
                    }
                    .toolbarVerticalCompressionBehavior(.prefersToolbarItems)
                }
            } else { standardLayout }
            #else
            standardLayout
            #endif
        }.onAppear { phone.startBrowser() }
    }
    private var conversations: some View {
        Button("Conversas", systemImage: "bubble.left.and.bubble.right") { phone.open(phone.home) }
    }
    private var discover: some View {
        Button("Explorar", systemImage: "safari") { phone.open("/explore") }
    }
    private var options: some View {
        Menu {
            Button("Voltar") { phone.web.goBack() }.disabled(!phone.web.canGoBack)
            Button("Recarregar") { phone.web.reload() }
            #if !PERSONAL_INSTALL
            Button("Permitir notificações") { phone.enableAlerts() }
            #endif
        } label: { Label("Mais opções", systemImage: "ellipsis") }
    }
    private var surface: some View {
        VStack(spacing: 0) {
            content
            if let error = phone.error {
                Button(error + " · Tentar novamente") { phone.open(phone.home) }.padding()
            }
        }
    }
    private var standardLayout: some View {
        VStack(spacing: 0) {
            surface
            GlassEffectContainer {
                HStack { conversations; discover; options }.buttonStyle(.glass).padding(8)
            }
        }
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
            #if !PERSONAL_INSTALL
                        Button("Notificações do iPhone", systemImage: "bell") { phone.enableAlerts() }
            #endif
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

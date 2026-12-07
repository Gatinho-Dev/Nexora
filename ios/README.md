# Nexora para iPhone e iPad

O aplicativo renderiza as conversas, comunidades, amigos e conta em SwiftUI. O cliente usa URLSession para tRPC, WebSocket para eventos e WebRTC nativo para áudio e vídeo. No iOS 27.1, ArrangementView apresenta a navegação ao lado da conversa em telas largas.

## Compilação e distribuição

Em macOS com Xcode 27 e XcodeGen, execute `ios/build.sh`. O fluxo Build iOS do GitHub Actions também produz `Nexora-unsigned.ipa` para inspeção. Para instalar no iPhone, configure uma equipe Apple Developer para `cloud.nexorachat.ios`, habilite Push Notifications, registre o dispositivo quando a distribuição exigir e disponibilize a identidade de assinatura no chaveiro do Mac. Execute o mesmo script com `APPLE_TEAM_ID` e `EXPORT_OPTIONS_PLIST` apontando para as opções de distribuição da equipe. O IPA assinado será exportado em `ios/build/export`.

## Servidor

Publique o frontend, o backend e a migração 0032 juntos. Configure `APNS_TEAM_ID`, `APNS_KEY_ID` e `APNS_KEY_FILE` na hospedagem, com o caminho do arquivo secreto .p8 autorizado para o tópico do app e VoIP. Use `APNS_SANDBOX=true` somente com um perfil de desenvolvimento. TestFlight e distribuição usam APNs de produção. Instalações de ambientes diferentes exigem backends APNs correspondentes.

No iPhone, entre no Nexora e abra **Conta → Permitir notificações no iPhone**. Com duas contas em dispositivos diferentes, valide mensagem, chamada de voz e vídeo, atendimento e recusa com o aparelho bloqueado, encerramento remoto e áudio após retornar do segundo plano.

## Uso pessoal

O IPA sem assinatura produzido pelo CI ativa PERSONAL_INSTALL. É possível assiná-lo com uma Conta Apple gratuita usando um computador e instalá-lo no próprio iPhone. A assinatura gratuita normalmente precisa ser renovada a cada sete dias. Este modo mantém mensagens e chamadas dentro do Nexora e omite o registro APNs nativo. Para avisos Web Push independentes da assinatura pessoal, depois da publicação do servidor, adicione o Nexora à Tela de Início pelo Safari, entre na conta e ative as notificações nas configurações do Nexora. Os avisos da instalação web usam o service worker e dependem das permissões do iOS.

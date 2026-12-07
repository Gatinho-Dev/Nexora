# Nexora para iPhone e iPad

O cliente SwiftUI abre a sessão do Nexora em WebKit. A barra Liquid Glass dá acesso às conversas, à descoberta de comunidades e às notificações. Com SDK 27 e iOS 27, telas largas usam ArrangementView e um painel de navegação adaptativo.

## Compilação e distribuição

Em macOS com Xcode 27 e XcodeGen, execute `ios/build.sh`. O fluxo Build iOS do GitHub Actions também produz `Nexora-unsigned.ipa` para inspeção. Para instalar no iPhone, configure uma equipe Apple Developer para `cloud.nexorachat.ios`, habilite Push Notifications, registre o dispositivo quando a distribuição exigir e disponibilize a identidade de assinatura no chaveiro do Mac. Execute o mesmo script com `APPLE_TEAM_ID` e `EXPORT_OPTIONS_PLIST` apontando para as opções de distribuição da equipe. O IPA assinado será exportado em `ios/build/export`.

## Servidor

Publique o frontend, o backend e a migração 0032 juntos. Configure `APNS_TEAM_ID`, `APNS_KEY_ID` e `APNS_KEY_FILE` na hospedagem, com o caminho do arquivo secreto .p8 autorizado para o tópico do app e VoIP. Use `APNS_SANDBOX=true` somente com um perfil de desenvolvimento. TestFlight e distribuição usam APNs de produção. Instalações de ambientes diferentes exigem backends APNs correspondentes.

No iPhone, entre no Nexora e abra **Mais opções → Permitir notificações**. Com duas contas em dispositivos diferentes, valide mensagem, chamada de voz e vídeo, atendimento e recusa com o aparelho bloqueado, encerramento remoto e áudio após retornar do segundo plano.

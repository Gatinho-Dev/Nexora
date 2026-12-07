# Nexora para Android

O aplicativo abre o Nexora em uma Trusted Web Activity no domínio nexorachat.cloud. O navegador compatível cuida da sessão, das permissões de mídia e das chamadas WebRTC. O código Android recebe avisos em segundo plano, apresenta as chamadas na tela bloqueada e encaminha as ações ao servidor.

## Compilar

Use JDK 17 e Android SDK 36. Coloque o arquivo de cliente do Firebase em `android/app/google-services.json`. Ele precisa pertencer ao pacote `cloud.nexorachat.android`. Na pasta `android`, execute `./gradlew :app:assembleRelease :app:bundleRelease`. Assine o APK com apksigner e o AAB com a chave de upload para distribuição. Preserve a chave de assinatura para as atualizações.

Publique o frontend e o backend desta revisão juntos e aplique as migrações 0030 e 0031. O arquivo `app/public/.well-known/assetlinks.json` contém a impressão SHA-256 do certificado usado no APK desta entrega. Para a distribuição pelo Google Play, acrescente a impressão do certificado de assinatura do aplicativo fornecido pelo Play Console. O domínio precisa servir o JSON por HTTPS.

## Entrega de notificações

O Web Push usa uma chave VAPID persistida no MySQL e associa a inscrição a uma sessão ativa. Para usar o Firebase Cloud Messaging nativo, habilite a API FCM v1 no projeto do google-services.json. Configure `FIREBASE_PROJECT_ID` no backend e dê à identidade do processo a permissão `cloudmessaging.messages.create`. O Firebase Admin usa Application Default Credentials. Em hospedagens externas ao Google, configure a identidade por federação ou por um arquivo de credencial montado no servidor via `GOOGLE_APPLICATION_CREDENTIALS`.

No aparelho, entre na conta, abra **Configurações → Notificações → Chamadas no Android**, escolha **Vincular este aparelho** e confirme no aplicativo. Permita as notificações. No Android 14 ou superior, permita também alertas em tela cheia para ver os controles com a tela bloqueada. Sem essa permissão, o Android apresenta a notificação conforme os ajustes do canal. A permissão de microfone é solicitada pelo navegador ao participar da chamada. A coleta do Analytics começa desabilitada.

## Validação em aparelho

Use duas contas. Envie uma DM e inicie uma chamada de outra conta com o aparelho bloqueado. Confira Atender, Recusar, áudio nos dois sentidos e o desaparecimento do aviso quando o remetente desliga. Repita com o app em segundo plano, após reiniciar o aparelho e após encerrar a sessão. Uma parada forçada pelo usuário nas configurações do Android exige reabrir o aplicativo. Verifique também câmera, anexos e troca de Wi-Fi para rede móvel nos aparelhos suportados.

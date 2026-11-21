# Command Center — 21/11/2026

## Reativação consentida — initial-011

O mecanismo já existe em origin/main 47ecfe0: convite para contas conectadas no Meu Universo, formulário separado, checkbox inicialmente desmarcado, consentimento específico versionado, inscrição pendente, confirmação e cancelamento explícitos. Não foram importados usuários nem enviados convites.

Verificação atual em produção: formulário PT/EN; POST de teste sem consentimento recusado com 400 CONSENT_REQUIRED; endpoint diário recusou chamada não autenticada com 401 UNAUTHORIZED. O endereço sintético de teste usa example.invalid; a API recusou o pedido antes de salvar ou enviar qualquer mensagem. Os 14 testes existentes de boletim e privacidade passaram. A entrega real registrada em 3/11 é evidência histórica descrita em daily-sky-email-release.md, não um novo teste de caixa de entrada. O boletim continua anunciado como em preparação. A tarefa de criar o mecanismo foi marcada done; disparo de campanha não faz parte desta conclusão.

## PWA — initial-012

Produção: manifesto 200, application/manifest+json, standalone, start_url e scope corretos; os PNGs respondem 200 e têm dimensões reais de 192x192 e 512x512. O navegador analisou o manifesto sem erros. /sw.js respondeu 200 e sem cache duradouro; a chave pública VAPID está configurada. Não foi possível obter diagnóstico completo de instalabilidade no navegador embutido. Não houve instalação real nem ativação de notificações. O service worker atende push; não oferece cache de navegação offline.

Bug encontrado e corrigido localmente: o hook ignorava respostas HTTP de erro ao salvar ou cancelar a inscrição. O sucesso agora depende da resposta HTTP; uma nova inscrição local é desfeita se não puder ser salva, preservando inscrições preexistentes. Falha ao cancelar mantém o estado ativo e permite tentar novamente. Há estados de carregamento/erro PT/EN e bloqueio de solicitações simultâneas.

Arquivos alterados: src/lib/push/usePushNotifications.ts; src/components/home/ReadingExperience.tsx; src/lib/i18n/translations.ts; tests/push-notifications.test.mjs.

Validações: cinco testes focados passaram; 14 testes de boletim/privacidade passaram; ESLint dos arquivos alterados, TypeScript sem emissão, git diff --check e build Vinext passaram. O build isolado usou somente as duas configurações públicas de autenticação existentes; não copiou segredos de servidor.

Correção PWA ainda local, sem commit/push/deploy. A tarefa permanece doing até publicar a correção e concluir testes em dispositivo. A inscrição real de push exige a escolha do usuário no navegador; não foi solicitada permissão nem enviada notificação durante esta revisão.

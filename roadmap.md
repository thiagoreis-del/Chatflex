# Roadmap

## Agendamento no atendimento — 05/12/2026

- [x] Integrar listar, criar, editar e excluir agendamentos no cabeçalho usando `/schedules`, contrato individual comprovado no backend; `/schedules-message` é outro módulo legado.
- [x] Validar datas, isolamento por sessão, 48 testes relacionados e fluxo isolado no computador/celular (criar, editar, excluir e reler); lint sem avisos, prévia sem erros e sem publicação em produção.
- [ ] Confirmar envio programado com sessão real — depende de acesso autorizado ao backend externo.

## Status ativos nas últimas 24 horas — 04/12/2026

- [x] Exibir abaixo do formulário as fotos ativas da conexão selecionada, com legenda, data e tempo restante.
- [x] Carregar fotos autenticadas e paginação; permitir remoção confirmada pelo contrato real do servidor.
- [x] Validar contratos no backend, oito testes relacionados, tipos, lint e fluxo isolado de galeria/remoção no celular; prévia sem erros de execução.
- [ ] Confirmar listagem, fotos e remoção com uma sessão real do backend — não executado nesta etapa; publicação não solicitada.

## Validação da conexão Baileys — 01/12/2026

- [x] Conferir no backend o commit `11aa062fd3d409a957cb70f5b49db164a02406dd`, já apontado por `main`, a versão fixa `[2, 3000, 1056670190]` em `socketOptions` e a origem exclusiva desta prévia, sem CORS genérico; origem externa não recebeu autorização no teste de preflight.
- [x] Executar build automático, lint do novo teste e 244 testes do frontend; validar clicando em Reconectar que a API faz `POST /whatsappsession/:id`, sem DELETE, exclusão de sessão, alteração de banco ou mudança em WuzAPI/API Oficial.
- [x] Deixar a versão preparada para publicação; nenhuma publicação foi feita.
- [ ] Confirmar o emparelhamento e a reconexão em uma conta WhatsApp real — requer sessão autorizada e ação no aplicativo; não executado para não interferir nas conexões ativas.

## Busca unificada de atendimentos — 23/11/2026

- [x] Pesquisar Atendendo, Aguardando e Grupos em conjunto quando houver ao menos 2 caracteres, mantendo Finalizados separado e os filtros atuais.
- [x] Manter os contadores por situação durante a busca e restaurar a aba selecionada ao limpar o campo.
- [x] Validar 28 testes de busca e atualização dos atendimentos.
- [x] Publicar na `main` do GitHub no commit `1145f28f59dd405dd0e9b2de9b1fd9b4c5fd30a6`, preservando GIF, figurinhas e o campo de mensagem ampliado.
- [x] Confirmar deploy na VPS: workflow `Deploy VPS` concluído com sucesso; o bundle público de `/app/atendimento` consulta `open`, `pending` e grupos com ao menos 2 caracteres, exclui `closed` da busca conjunta e mantém o campo ampliado.
- [ ] Confirmar a busca em uma sessão real do backend externo.

## Campo de mensagem do atendimento — 22/11/2026

- [x] Restaurar a largura do campo de texto: barra de ferramentas agrupada à esquerda, campo ocupando o espaço restante e enviar à direita, sem depender de contagem fixa de colunas.
- [x] Validar em navegação isolada: campo com 1075 px em 1371 px e 319 px em 375 px (quebra para a própria linha no celular), enviar na mesma linha do campo.
- [x] Publicar na `main` do GitHub no commit `ec8756e3a2ccccd14c6975e851743ddb9873e400`, preservando os recursos remotos de GIF e Status.
- [x] Confirmar deploy na VPS: workflow `Deploy VPS` concluído com sucesso e o bundle público de `/app/atendimento` contém o layout flex, o campo `min-w-[10rem] flex-1` e os recursos de GIF/figurinhas.
- [ ] Confirmar na tela de atendimento real — requer sessão autorizada do backend externo.

## Identificação visual de leads de anúncios — 21/11/2026

- [x] Adicionar selo na lista e origem com título no cabeçalho usando mensagens disponíveis, sem backend ou novas consultas.
- [x] Validar 12 testes de identificação, atualização do cache e isolamento por empresa/usuário; compilação automática sem erros. Prévia redirecionou para indisponibilidade do serviço externo.
- [ ] Confirmar em conversa real e publicar — requer sessão autorizada do backend externo e merge solicitado pelo usuário.

## Conversa aberta sem novas mensagens — 16/11/2026

- [x] Corrigir invalidação por appMessage (criação/atualização/exclusão), chave da lista por sessão e leitura canônica sem inserir eventos parciais; consulta a cada 3 segundos e atualização imediata ao reabrir.
- [x] Reproduzir seis regressões antes da correção; preservar histórico carregado durante consultas simultâneas; 227 testes passaram e prévia compilou sem erros.
- [ ] Confirmar em conversa real da Bruna e publicar na VPS — requer sessão autorizada do backend externo e deploy.

## Busca de contatos e identificação de grupos — 04/11/2026

- [x] Corrigir sugestões que ignoram atendimentos antigos encontrados pela busca; regressões para abertos/aguardando reproduzidas em consultas locais.
- [x] Excluir grupos das sugestões e deduplicar contatos por ID/telefone dos atendimentos autorizados abertos/aguardando encontrados pelo mesmo termo da lista; reutilizar cache da lista e contadores.
- [x] Mostrar somente o nome na identificação de grupos, sem o número interno.
- [x] Validar 26 testes relacionados e compilação da prévia sem erros.
- [ ] Confirmar busca em sessão real — requer sessão do backend externo; exclusão cobre os resultados autorizados retornados pela busca, sem garantir unicidade no servidor ou registros fora dessas páginas.

## Largura ajustável dos atendimentos — 04/11/2026

- [x] Permitir arrastar a divisória no desktop, salvar somente a preferência de tamanho e preservar a navegação no celular.
- [x] Validar 13 testes e divisória isolada no navegador: arrastar, restaurar após recarregar, teclado e modo celular; prévia compilou sem erros.
- [ ] Confirmar ajuste em conversa real — depende de sessão autenticada do backend externo; publicação não solicitada nesta etapa.

## Disponibilidade de conversas e contatos — 04/11/2026

- [x] Verificar interface: contatos são criados/consultados via /contacts; conversas vêm de /tickets, com histórico finalizado paginado e filtros de filas/perfil; não há remoção automática identificada na interface.
- [x] Aplicar padrões seguros na interface: recusados permanecem nos Finalizados; histórico deduplicado por ticket; caches de contatos/atendimentos separados por empresa/usuário e descartados ao perder/trocar sessão ou permissões; novo login relê o servidor.
- [x] Validar 166 testes locais, incluindo oito regras de conservação/isolamento; documentar requisitos externos em docs/conservation-and-isolation.md.
- [ ] Confirmar persistência/retenção e autorização no backend externo após finalizar, recusar e sair — requer acesso autorizado à VPS e sessão real.

## Falha ao criar grupo interno — 03/11/2026

- [x] Corrigir áudio exibido apenas como nome: resolver mediaPath na pasta da empresa autenticada e reutilizar o player de atendimentos.
- [ ] Confirmar reprodução do áudio em conversa real — requer sessão do backend externo; arquivos estáticos públicos não comprovam autorização de leitura no servidor.

- [x] Identificar incompatibilidade: servidor usa /chats, users/title, message e arquivo no campo file; aplicativo usava contrato não instalado.
- [x] Adaptar criação, listagem, mensagens e participantes ao contrato recebido; grupos por fila desabilitados até existir contrato.
- [ ] Validar criação e mensagens com sessão real; corrigir verificações de empresa/participação no servidor externo e confirmar URL dos anexos — exige acesso à VPS e sessão autenticada.

## Fotos dos contatos — 29/10/2026

- [x] Mostrar fotos já recebidas nos contatos da lista e cabeçalho de conversa, com iniciais quando ausentes ou indisponíveis.
- [x] Validar cinco testes e compilação da prévia; sem erro de execução, acesso às conversas redireciona para indisponibilidade do backend externo.
- [x] Confirmar versão publicada em chatbotflex.com.br: arquivo de atendimentos HTTP 200 contém fotos e iniciais na lista e cabeçalho; cinco testes passaram. Acesso às conversas redireciona ao login, sem erro de execução.
- [ ] Confirmar fotos em conversa real — requer sessão autenticada do backend externo e campo profilePicUrl nas respostas de tickets.

## Selo verde de arquivo baixado — 28/10/2026

- [x] Registrar arquivos salvos no dispositivo (localStorage) e exibir selo verde "Baixado para ouvir offline" em áudios e documentos; botão de salvar no player de voz; 8 testes passaram.
- [ ] Confirmar selo em conversa real e persistência após recarregar — requer sessão autenticada do backend externo.

## Contatos compartilhados — 28/10/2026

- [x] Adicionar Conversar em cada contato compartilhado, reutilizando atendimento existente ou iniciando pela conexão escolhida.
- [x] Validar regras de número, reutilização e criação; 11 testes passaram e prévia compilou.
- [ ] Confirmar abertura em conversa real — bloqueado por ausência de sessão autenticada do backend externo.

## Atualização dos atendimentos — 19/10/2026

- [x] Corrigir atualização automática: consulta a cada 3 segundos, recuperação ao voltar à janela e invalidação por eventos; 13 testes passaram e preview compilou.
- [ ] Confirmar atualização em sessão real — bloqueado por ausência de sessão autenticada do backend externo; publicação desta correção na VPS não confirmada.

## Atualizações da VPS — opção 1

- [x] Configurar compilação e testes no GitHub; envio do pacote pronto para a VPS.
- [x] Implementar troca de versão com backup, verificação local e recuperação automática.
- [x] Documentar requisitos e validar o script isoladamente (70 testes passaram; sem deploy remoto).
- [x] Confirmar execução real: deploy automático confirmado em 22/10/2026 — commit `8293b43` chegou à VPS via workflow `deploy.yml` (CSS publicado já contém as classes exclusivas do commit) sem ação manual.

## Documentação solicitada em 18/10/2026

- [ ] Auditar o código em somente leitura e apresentar inventário.
- [ ] Gerar documentação técnica e manuais em `docs/` com evidências e limitações.
- [ ] Propor Central de Ajuda sem implementar ou publicar.
- [ ] Validar links e pacote de documentação; entregar relatório de cobertura.

## Concluído

- Saída da empresa: restauração administrativa em memória retorna com sucesso, sem logout por estado antigo da tela.
- Cadastro de empresa: senha inicial e confirmação validadas; senha enviada no campo exigido por POST /companies.
- Etapa 1 — Abas de atendimento com cores/ícones/contadores, cabeçalho da conversa com Empresa/Conexão/Fila/Atendente e botão Finalizar em destaque.
- Etapa 2 — PWA: manifesto, ícones, service worker (produção, NetworkFirst), aviso offline, rascunho e fila de envio offline de mensagens de texto.
- Etapa 3 — Chat interno da empresa: página `/app/chat-interno` (direto/grupo/fila, menções, anexos, áudio), link no menu, namespace i18n.

## Concluído pelo usuário na VPS

- Rota de Status `POST /whatsapp/:id/status/test-batch` instalada e protegida (401 sem login).
- Backend do chat interno: usuário confirmou criação de conversas e troca de mensagens após instalar as rotas.

## Em andamento

- Ajustar filtro de atendentes e assinatura automática sem ocultar aguardando sem responsável.
- Publicação de Status — tela `/app/status` pronta; aguarda teste real com fotos (nome do campo de legendas `captions` a confirmar no controller).

## Chat interno com recursos do atendimento — 05/11/2026

- [x] Separadores de dia (Hoje/Ontem/data) reutilizando as regras do atendimento.
- [x] Menu por mensagem: responder (citação codificada no corpo), copiar, encaminhar para outra conversa interna (texto e mídia) e excluir para mim (local, por empresa/usuário).
- [x] Compositor: múltiplos arquivos com miniaturas e prévia (imagem/vídeo/áudio), editor de imagem, emojis, arrastar-e-soltar; áudio gravado não apaga texto digitado.
- [x] Cartões de contato (vCard) e localização (Google Maps) nas mensagens internas; prévia da lista sem marcador de citação.
- [x] Validar 208 testes e build sem erros.
- [ ] Confirmar em conversa real (foto, vídeo, áudio, responder, excluir, encaminhar) — requer sessão autenticada do backend externo.
- [ ] Excluir mensagem para todos — requer endpoint de exclusão de mensagem no backend (contrato atual só exclui a conversa inteira).

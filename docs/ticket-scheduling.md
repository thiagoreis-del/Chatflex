# Agendamento individual no atendimento

## Evidência do contrato

Consultado no GitHub autorizado `thiagoreis-del/Chatflex-backend`, revisão `cb27a8ff9fd51f903bae5bfdbe9692bffa35958a`, em 05/12/2026:

- `src/routes/scheduleRoutes.ts`: GET/POST `/schedules`, GET/PUT/DELETE `/schedules/:scheduleId`, todas com `isAuth`.
- `src/controllers/ScheduleController.ts`: listagem por `contactId` e `pageNumber`; criação com `body`, `sendAt`, `contactId`, `whatsappId`; empresa extraída da sessão. Edição exige `profile === "admin"` no servidor.
- `src/services/ScheduleServices/{Create,List,Show,Update,Delete}Service.ts`: criação valida contato da empresa; listagem filtrada por empresa, paginação de 20; Show/Update/Delete recebem empresa autenticada.
- `src/models/Schedule.ts`: estados textuais e campos `sentAt`, `whatsappId`, recorrência e anexos.
- `src/queues.ts`: processamento de `Schedule` pendente pela fila `sendScheduledMessages`; criação com `openTicket: "enabled"` procura atendimento existente da mesma conexão/empresa antes de criar outro.

`/schedules-message` NÃO é equivalente: seu controlador usa `data_mensagem_programada`, `mensagem`, `contatos`, `id_conexao` e outras opções do módulo legado. O prompt anterior com `{body, sendAt}` nesse caminho não corresponde ao servidor consultado.

## Implementado no frontend

- Ícone de calendário no cabeçalho de atendimento aberto/aguardando, inclusive no celular.
- Consulta sob demanda por contato; todas as páginas, cache por empresa/usuário; atualização enquanto o diálogo está aberto.
- Criação de uma única mensagem de texto futura, conexão do atendimento, fila e responsável preservados. Data local enviada em ISO UTC; sem armazenamento local.
- Edição e exclusão expostas aos administradores para registros pendentes não enviados, com leitura atualizada antes de alterar e confirmação de exclusão.
- Estados de carregamento, vazio, erro, indisponibilidade e ausência de conexão; nenhum fallback fictício nem mudança no backend.

## Limitações / verificação externa pendente

Verificação local concluída: 48 testes passaram, incluindo 17 do novo fluxo (regras e diálogo), lint dos arquivos novos sem avisos; navegação isolada em 1280×1800 e 375×812 criou, editou, excluiu e releu agendamentos, sem erro de execução ou transbordamento horizontal. O servidor externo respondeu HTTP 401 a GET `/schedules` sem autenticação; isso não comprova envio real nem permissões de uma sessão autorizada.

- Não há sessão real do backend externo disponível no sandbox; envio real e permissões de uma conta de produção não foram exercitados.
- Leitura antes de editar/excluir não torna a operação atômica com a fila; uma condição de corrida entre leitura e envio deve ser bloqueada no backend. A interface não altera autorização ou processamento do servidor.
- Autorização por fila/atendente e validação da conexão devem permanecer no backend; o filtro e a chave do cliente não substituem autorização.
- Não são implementados anexos novos ou repetição neste diálogo; anexos já existentes são preservados durante a edição de texto/data.
- Compilar e sincronizar o código não publica na VPS; publicação de produção permanece sob controle do proprietário.
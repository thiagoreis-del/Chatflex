import { withSearchParams } from "./search-order";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { apiRequest, apiUpload, type UploadOptions } from "@/shared/api/client";
import { messageHistoryKeys, ticketKeys, sessionCacheScope } from "@/shared/api/query-keys";
import { gifEndpoints, ticketEndpoints as ep, withQuery } from "@/shared/config/endpoints";
import { sessionStore } from "@/shared/auth/session-store";
import { normalizeUploadFile } from "@/shared/upload/pdf-file";
import type {
  Message,
  Ticket,
  TicketFilters,
  TicketStatus,
  TicketTag,
  TransferInput,
} from "./types";

export const ticketsContract = "GET /tickets";

/** Backend responde `{ tickets, count, hasMore }`. */
interface TicketsResponse {
  tickets: Ticket[];
  count: number;
  hasMore: boolean;
}
/** Backend responde `{ messages, ticket, count, hasMore }`. */
interface MessagesResponse {
  messages: Message[];
  count: number;
  hasMore: boolean;
}

/**
 * Une páginas que chegam da mais recente para a mais antiga e devolve a
 * conversa na ordem em que deve ser lida. A API pode repetir a mensagem da
 * borda entre duas páginas, por isso a chave é o id e a versão mais recente
 * recebida prevalece.
 */
function whatsappMessageId(message: Message): string | null {
  const direct = String(message.wid || message.messageId || "").trim();
  if (direct) return direct;
  try {
    const parsed = message.dataJson ? JSON.parse(message.dataJson) : null;
    return String(parsed?.key?.id || "").trim() || null;
  } catch {
    return null;
  }
}

function hasAttendant(message: Message): boolean {
  if (message.ticket?.user?.id) return true;
  try {
    const parsed = message.dataJson ? JSON.parse(message.dataJson) : null;
    return Boolean(parsed?.__sentByUserId || parsed?.__sentByUserName);
  } catch {
    return false;
  }
}

function mergeDuplicateMessage(current: Message, incoming: Message): Message {
  const currentScore = Number(current.ack ?? 0) * 10 + (hasAttendant(current) ? 1 : 0);
  const incomingScore = Number(incoming.ack ?? 0) * 10 + (hasAttendant(incoming) ? 1 : 0);
  const primary = incomingScore >= currentScore ? incoming : current;
  const secondary = primary === incoming ? current : incoming;
  const merged: Message = {
    ...secondary,
    ...primary,
    ack: Math.max(Number(current.ack ?? 0), Number(incoming.ack ?? 0)),
  };
  const ticket = primary.ticket?.user ? primary.ticket : (secondary.ticket ?? primary.ticket);
  const dataJson = hasAttendant(primary)
    ? primary.dataJson
    : (secondary.dataJson ?? primary.dataJson);
  if (ticket !== undefined) merged.ticket = ticket;
  if (dataJson !== undefined) merged.dataJson = dataJson;
  return merged;
}

export function mergeMessagePages(pages: Message[][]): Message[] {
  const deduplicated = new Map<string, Message>();
  for (const page of pages) {
    for (const message of page) {
      if (message?.id === undefined || message?.id === null) continue;
      const providerId = whatsappMessageId(message);
      const key = providerId ? `wid:${providerId}` : `id:${message.id}`;
      const current = deduplicated.get(key);
      deduplicated.set(key, current ? mergeDuplicateMessage(current, message) : message);
    }
  }
  return [...deduplicated.values()].sort((a, b) => {
    const byDate = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return byDate || String(a.id).localeCompare(String(b.id));
  });
}

async function fetchMessagePages(
  ticketId: number,
  firstPage: number,
  signal?: AbortSignal,
): Promise<Message[]> {
  const pages: Message[][] = [];
  const seen = new Set<string>();
  let pageNumber = firstPage;

  while (true) {
    const result = await apiRequest<MessagesResponse>(
      withQuery(ep.messages(ticketId), { pageNumber }),
      { signal },
    );
    const page = result?.messages ?? [];
    const newMessages = page.filter((message) => !seen.has(message.id));
    pages.push(page);
    for (const message of newMessages) seen.add(message.id);

    // A segunda condição também protege contra um backend que devolva
    // hasMore=true repetindo indefinidamente a última página.
    if (!result?.hasMore || page.length === 0 || newMessages.length === 0) break;
    pageNumber += 1;
  }

  return mergeMessagePages(pages);
}

/**
 * A primeira abertura devolve a página recente imediatamente. O restante do
 * histórico é carregado em segundo plano por `olderMessagesQuery`, evitando
 * manter a conversa em branco enquanto todas as páginas antigas são baixadas.
 */
async function refreshMessages(
  ticketId: number,
  getCached: () => Message[] | undefined,
  signal?: AbortSignal,
): Promise<Message[]> {
  const result = await apiRequest<MessagesResponse>(
    withQuery(ep.messages(ticketId), { pageNumber: 1 }),
    { signal },
  );
  return mergeMessagePages([getCached() ?? [], result?.messages ?? []]);
}

export interface AttendantMetric {
  id: number;
  name: string;
  closedToday: number;
  open: number;
  avgHandleMinutes: number | null;
}

export interface QueueMetric {
  id: number;
  name: string;
  color: string;
  closedToday: number;
  waiting: number;
  waitMinutes: number | null;
}

export interface OperationalDashboard {
  pending: number;
  open: number;
  closedToday: number;
  attendants: AttendantMetric[];
  queues: QueueMetric[];
  hourly: { hour: number; created: number; closed: number }[];
  firstResponseMinutes: number | null;
  /** TME: espera atual dos tickets aguardando (ou 1ª resposta dos encerrados). */
  waitMinutes: number | null;
  /** TMA: do início do atendimento ao encerramento, nos encerrados de hoje. */
  handleMinutes: number | null;
  attendantsPartial: boolean;
}

/**
 * O backend (ListTicketsService) filtra por `queueIds`; sem esse parâmetro,
 * conversas com fila não aparecem em Aguardando. Admins usam `showAll=true`.
 */
function scope(): Record<string, string> {
  const user = sessionStore.get().user;
  const out: Record<string, string> = { queueIds: JSON.stringify(user?.queueIds ?? []) };
  if (user && user.role !== "agent") out["showAll"] = "true";
  return out;
}

export const ticketsQuery = (filters: TicketFilters) =>
  queryOptions({
    queryKey: ticketKeys.list(filters),
    queryFn: async ({ signal }) =>
      (
        await apiRequest<TicketsResponse>(
          withQuery(ep.list, { ...scope(), ...withSearchParams(filters) }),
          {
            signal,
          },
        )
      )?.tickets ?? [],
  });

/** Páginas antigas de Finalizados (a partir da 2ª), carregadas sob demanda e sem polling. */
export const closedOlderTicketsQuery = (search: string) =>
  infiniteQueryOptions({
    queryKey: [...ticketKeys.all, ...sessionCacheScope(), "closed-older", search],
    initialPageParam: 2,
    queryFn: async ({ pageParam, signal }) =>
      apiRequest<TicketsResponse>(
        withQuery(ep.list, {
          ...scope(),
          status: "closed",
          ...withSearchParams({ search }),
          pageNumber: pageParam,
        }),
        { signal },
      ),
    getNextPageParam: (last, _all, page) =>
      last?.hasMore && last.tickets?.length ? page + 1 : undefined,
  });

/**
 * Fallback global de notificações.
 *
 * Mensagens e conversas novas aparecem na primeira página de cada estado. Não
 * percorremos o histórico inteiro aqui: este query fica montado durante toda a
 * sessão e uma varredura completa a cada poucos segundos cresce linearmente
 * com a quantidade de tickets da empresa.
 */
export const incomingTicketsQuery = (companyId: string) =>
  queryOptions({
    queryKey: [...ticketKeys.all, ...sessionCacheScope(), "incoming", companyId],
    queryFn: async ({ signal }): Promise<Ticket[]> => {
      const lists = await Promise.all(
        ["pending", "open", "group"].map(
          async (status) =>
            (
              await apiRequest<TicketsResponse>(
                withQuery(ep.list, { ...scope(), status, pageNumber: 1 }),
                { signal },
              )
            )?.tickets ?? [],
        ),
      );
      return [...new Map(lists.flat().map((ticket) => [ticket.id, ticket])).values()];
    },
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

/**
 * Tickets ativos completos usados exclusivamente pelo monitor de SLA.
 * O componente consumidor só habilita esta consulta quando o SLA está ativo.
 */
export const activeTicketsForSlaQuery = (companyId: string) =>
  queryOptions({
    queryKey: [...ticketKeys.all, ...sessionCacheScope(), "sla-active", companyId],
    queryFn: async ({ signal }): Promise<Ticket[]> => {
      const lists = await Promise.all([
        fetchAllTickets("pending", {}, signal),
        fetchAllTickets("open", {}, signal),
      ]);
      return [
        ...new Map(
          lists.flatMap(({ tickets }) => tickets).map((ticket) => [ticket.id, ticket]),
        ).values(),
      ];
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

/** Busca TODAS as páginas de um status, para métricas e gráficos completos. */
async function fetchAllTickets(
  status: TicketStatus,
  extra: Record<string, unknown>,
  signal: AbortSignal | undefined,
): Promise<{ tickets: Ticket[]; count: number }> {
  const tickets: Ticket[] = [];
  let count = 0;
  let pageNumber = 1;
  while (true) {
    const result = await apiRequest<TicketsResponse>(
      withQuery(ep.list, { ...scope(), status, pageNumber, ...extra }),
      { signal },
    );
    tickets.push(...(result.tickets ?? []));
    count = result.count ?? tickets.length;
    if (!result.hasMore || !result.tickets?.length) break;
    pageNumber += 1;
  }
  return { tickets, count };
}

/**
 * Resumo operacional usando contratos já disponíveis no backend.
 * Todas as páginas são percorridas, então gráficos e métricas contam
 * todos os atendimentos. O tempo de primeira resposta permanece nulo
 * até o servidor expor a métrica.
 */
export const operationalDashboardQuery = () =>
  queryOptions({
    queryKey: ticketKeys.operationalDashboard(),
    queryFn: async ({ signal }): Promise<OperationalDashboard> => {
      const date = new Date().toLocaleDateString("en-CA");
      const [pending, open, closed] = await Promise.all([
        fetchAllTickets("pending", {}, signal),
        fetchAllTickets("open", {}, signal),
        fetchAllTickets("closed", { date }, signal),
      ]);
      const now = Date.now();
      const minutes = (from?: string | null, to?: string | number | null) => {
        if (!from || to == null) return null;
        const v = (new Date(to).getTime() - new Date(from).getTime()) / 60_000;
        return Number.isFinite(v) && v >= 0 && v < 60 * 24 * 7 ? v : null;
      };
      const avg = (list: number[]) =>
        list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null;
      const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, created: 0, closed: 0 }));
      const today = new Date().toDateString();
      for (const tk of [
        ...(pending.tickets ?? []),
        ...(open.tickets ?? []),
        ...(closed.tickets ?? []),
      ]) {
        const d = tk.createdAt ? new Date(tk.createdAt) : null;
        if (d && d.toDateString() === today) hourly[d.getHours()]!.created += 1;
      }
      const byAttendant = new Map<number, AttendantMetric & { handle: number[] }>();
      const byQueue = new Map<number, QueueMetric & { wait: number[] }>();
      const firstResponseTimes: number[] = [];
      const handleTimes: number[] = [];
      for (const ticket of closed.tickets ?? []) {
        const closedAt = new Date(ticket.updatedAt);
        if (closedAt.toDateString() === today) hourly[closedAt.getHours()]!.closed += 1;
        const fr = minutes(ticket.createdAt, ticket.firstResponseAt);
        if (fr != null) firstResponseTimes.push(fr);
        const handle = minutes(ticket.firstResponseAt ?? ticket.createdAt, ticket.updatedAt);
        if (handle != null) handleTimes.push(handle);
        if (ticket.queue) {
          const q = byQueue.get(ticket.queue.id) ?? {
            id: ticket.queue.id,
            name: ticket.queue.name,
            color: ticket.queue.color,
            closedToday: 0,
            waiting: 0,
            waitMinutes: null,
            wait: [],
          };
          q.closedToday += 1;
          byQueue.set(q.id, q);
        }
        if (!ticket.user) continue;
        const a = byAttendant.get(ticket.user.id) ?? {
          id: ticket.user.id,
          name: ticket.user.name,
          closedToday: 0,
          open: 0,
          avgHandleMinutes: null,
          handle: [],
        };
        a.closedToday += 1;
        if (handle != null) a.handle.push(handle);
        byAttendant.set(a.id, a);
      }
      for (const ticket of open.tickets ?? []) {
        if (!ticket.user) continue;
        const a = byAttendant.get(ticket.user.id) ?? {
          id: ticket.user.id,
          name: ticket.user.name,
          closedToday: 0,
          open: 0,
          avgHandleMinutes: null,
          handle: [],
        };
        a.open += 1;
        byAttendant.set(a.id, a);
      }
      // TME: quem está aguardando agora, desde a abertura do ticket.
      const waitNow: number[] = [];
      for (const ticket of pending.tickets ?? []) {
        const w = minutes(ticket.createdAt ?? ticket.updatedAt, now);
        if (w != null) waitNow.push(w);
        if (!ticket.queue) continue;
        const q = byQueue.get(ticket.queue.id) ?? {
          id: ticket.queue.id,
          name: ticket.queue.name,
          color: ticket.queue.color,
          closedToday: 0,
          waiting: 0,
          waitMinutes: null,
          wait: [],
        };
        q.waiting += 1;
        if (w != null) q.wait.push(w);
        byQueue.set(q.id, q);
      }
      return {
        pending: pending.count,
        open: open.count,
        closedToday: closed.count,
        attendants: [...byAttendant.values()]
          .map(({ handle, ...a }) => ({ ...a, avgHandleMinutes: avg(handle) }))
          .sort((a, b) => b.closedToday - a.closedToday || b.open - a.open),
        queues: [...byQueue.values()]
          .map(({ wait, ...q }) => ({ ...q, waitMinutes: avg(wait) }))
          .sort((a, b) => b.closedToday + b.waiting - (a.closedToday + a.waiting)),
        hourly,
        firstResponseMinutes: avg(firstResponseTimes),
        waitMinutes: avg(waitNow.length ? waitNow : firstResponseTimes),
        handleMinutes: avg(handleTimes),
        attendantsPartial: false,
      };
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

/** Grupos: tickets ativos (aberto + aguardando) cujo contato é grupo. */
export const groupTicketsQuery = (search?: string) =>
  queryOptions({
    queryKey: [...ticketKeys.list({ status: "open", search }), "groups"],
    queryFn: async ({ signal }) => {
      const get = (status: string) =>
        apiRequest<TicketsResponse>(
          withQuery(ep.list, { ...scope(), status, ...withSearchParams({ search }) }),
          {
            signal,
          },
        ).catch(() => ({ tickets: [] as Ticket[] }));
      // O backend guarda grupos com status "group"; também aceitamos aberto/aguardando marcados.
      const [g, o, p] = await Promise.all([get("group"), get("open"), get("pending")]);
      const seen = new Set<number>();
      return [...(g?.tickets ?? []), ...(o?.tickets ?? []), ...(p?.tickets ?? [])]
        .filter((t) => (t.status as string) === "group" || t.contact?.isGroup || t.isGroup)
        .filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
  });

/** Encerra vários tickets em lotes de 5 para não sobrecarregar o servidor. */
export async function closeTicketsBulk(ids: number[]) {
  let failed = 0;
  for (let i = 0; i < ids.length; i += 5) {
    const r = await Promise.allSettled(
      ids.slice(i, i + 5).map((id) => updateTicketStatus(id, "closed")),
    );
    failed += r.filter((x) => x.status === "rejected").length;
  }
  return { closed: ids.length - failed, failed };
}

export const messagesQuery = (ticketId: number) =>
  queryOptions({
    queryKey: ticketKeys.messages(ticketId),
    queryFn: ({ signal, client }) =>
      refreshMessages(
        ticketId,
        () => client.getQueryData<Message[]>(ticketKeys.messages(ticketId)),
        signal,
      ),
    // Reopening must re-read immediately; interval polling is independent of staleTime.
    staleTime: 0,
    refetchInterval: 3000,
    refetchIntervalInBackground: false,
  });

/** Páginas antigas carregadas depois que a página recente já está visível. */
export const olderMessagesQuery = (ticketId: number) =>
  queryOptions({
    queryKey: messageHistoryKeys.detail(ticketId),
    queryFn: ({ signal }) => fetchMessagePages(ticketId, 2, signal),
    staleTime: Number.POSITIVE_INFINITY,
  });

/** Notificações precisam somente das mensagens recentes, nunca do histórico inteiro. */
export const latestMessagesQuery = (ticketId: number) =>
  queryOptions({
    queryKey: [...ticketKeys.messages(ticketId), "latest"],
    queryFn: async ({ signal }) =>
      (
        await apiRequest<MessagesResponse>(withQuery(ep.messages(ticketId), { pageNumber: 1 }), {
          signal,
        })
      )?.messages ?? [],
  });

export const tagOptionsQuery = () =>
  queryOptions({
    queryKey: ticketKeys.tagOptions,
    queryFn: ({ signal }) => apiRequest<TicketTag[]>(ep.tagOptions, { signal }),
    staleTime: 60_000,
  });

/** Ao aceitar/reabrir, o backend só define o atendente se `userId` for enviado. */
export const updateTicketStatus = (id: number, status: TicketStatus, userId?: number | null) =>
  apiRequest<Ticket>(ep.detail(id), {
    method: "PUT",
    body: status === "open" && userId ? { status, userId } : { status },
  });

/** Assume a conversa para o atendente logado (ticket aberto sem responsável). */
export const assignTicket = (id: number, userId: number) =>
  apiRequest<Ticket>(ep.detail(id), { method: "PUT", body: { status: "open", userId } });

/** Nota interna: o backend compara `isPrivate === "true"` (string). */
export const sendMessage = (
  ticketId: number,
  body: string,
  isPrivate = false,
  quoted: Message | null = null,
) =>
  apiRequest<Message>(ep.messages(ticketId), {
    method: "POST",
    body: isPrivate
      ? { body, isPrivate: "true" }
      : quoted
        ? { body, quotedMsg: { id: quoted.id, body: quoted.body, fromMe: quoted.fromMe } }
        : { body },
  });

/** Transferência = update do ticket com `msgTransfer` e `isTransfered: true`. */
export const transferTicket = (ticketId: number, input: TransferInput) =>
  apiRequest<Ticket>(ep.detail(ticketId), {
    method: "PUT",
    body: {
      // Recusa não envia fila: o backend mantém a fila atual do ticket.
      ...(input.queueId ? { queueId: input.queueId } : {}),
      userId: input.userId ?? null,
      status: input.userId ? "open" : "pending",
      isTransfered: true,
      ...(input.note ? { msgTransfer: input.note } : {}),
    },
  });

/** Vincula etiqueta e devolve o ticket com a lista local atualizada. */
export async function addTicketTag(ticket: Ticket, tag: TicketTag): Promise<Ticket> {
  await apiRequest(ep.ticketTag(ticket.id, tag.id), { method: "PUT" });
  const others = (ticket.tags ?? []).filter((x) => x.id !== tag.id);
  return { ...ticket, tags: [...others, tag] };
}

/** O backend só remove TODAS; re-vinculamos as que devem ficar. */
export async function removeTicketTag(ticket: Ticket, tagId: number): Promise<Ticket> {
  const keep = (ticket.tags ?? []).filter((x) => x.id !== tagId);
  await apiRequest(ep.ticketTags(ticket.id), { method: "DELETE" });
  for (const tag of keep) await apiRequest(ep.ticketTag(ticket.id, tag.id), { method: "PUT" });
  return { ...ticket, tags: keep };
}

/** Contrato confirmado: multipart com campo `medias` (multer array) e `body` como legenda. */
export const sendMediaMessage = async (
  ticketId: number,
  file: File,
  caption = "",
  opts: UploadOptions = {},
) => {
  const form = new FormData();
  form.append("medias", await normalizeUploadFile(file));
  form.append("body", caption);
  return apiUpload<Message | undefined>(ep.messages(ticketId), form, opts);
};

export interface GifCatalogItem {
  id: string;
  title: string;
  previewUrl: string;
  width: number;
  height: number;
}

export interface GifCatalogPage {
  results: GifCatalogItem[];
  next: string;
  attribution: string;
}

export const searchGifs = (query = "", position = "", signal?: AbortSignal) =>
  apiRequest<GifCatalogPage>(withQuery(gifEndpoints.search, { q: query.trim(), pos: position }), {
    signal,
  });

export const sendGifMessage = (ticketId: number, gifId: string, requestId: string) =>
  apiRequest<{ message: string; messageId: string | null }>(ep.gif(ticketId), {
    method: "POST",
    body: { gifId, requestId },
  });

export const MAX_MEDIA_BYTES = 16 * 1024 * 1024;
export const ACCEPTED_MEDIA =
  "image/*,audio/*,video/*,application/pdf,.jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.txt,.rtf,.odt,.xls,.xlsx,.csv,.ods,.ppt,.pptx,.zip,.rar,.7z,.mp3,.wav,.ogg,.m4a,.mp4,.mov,.webm,.xml,.json";

export interface CreateTicketInput {
  contactId: number;
  userId?: number | undefined;
  whatsappId?: number | undefined;
}

/** Inicia um atendimento para um contato que não está em atendimento. */
/**
 * O backend pode responder ao POST sem as associações (contato, conexão, fila).
 * Buscamos o ticket completo pela rota de mensagens; se falhar, completamos com o mínimo seguro.
 */
export async function createTicket(
  input: CreateTicketInput,
  fallbackContact?: Ticket["contact"],
): Promise<Ticket> {
  const raw = (await apiRequest<Partial<Ticket> & { ticket?: Partial<Ticket> }>(ep.list, {
    method: "POST",
    body: { status: "open", ...input },
  })) as Partial<Ticket> & { ticket?: Partial<Ticket> };
  const created = (raw?.ticket ?? raw) as Partial<Ticket>;
  let full: Partial<Ticket> | undefined;
  if (created?.id) {
    try {
      full = (await apiRequest<{ ticket?: Partial<Ticket> }>(ep.messages(created.id)))?.ticket as
        Partial<Ticket> | undefined;
    } catch {
      full = undefined;
    }
  }
  const t = { ...created, ...(full ?? {}) } as Partial<Ticket>;
  return {
    ...t,
    id: Number(t.id),
    status: t.status ?? "open",
    lastMessage: t.lastMessage ?? "",
    updatedAt: t.updatedAt ?? new Date().toISOString(),
    unreadMessages: t.unreadMessages ?? 0,
    contact: t.contact ?? fallbackContact ?? { id: input.contactId, name: "", number: "" },
    queue: t.queue ?? null,
    user: t.user ?? null,
    whatsapp: t.whatsapp ?? null,
  } as Ticket;
}

/**
 * Encaminha uma mensagem para outro atendimento reenviando o conteúdo
 * (sem endpoint de encaminhamento confirmado no backend).
 */
export async function forwardMessage(message: Message, targetTicketId: number) {
  const body = message.body?.trim() ?? "";
  if (message.mediaUrl) {
    const res = await fetch(message.mediaUrl);
    if (!res.ok) throw new Error(`media ${res.status}`);
    const blob = await res.blob();
    const name = decodeURIComponent(message.mediaUrl.split("/").pop()?.split("?")[0] || "arquivo");
    const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
    const caption = body && body !== name ? body : "";
    return sendMediaMessage(targetTicketId, file, caption);
  }
  return sendMessage(targetTicketId, body);
}

/** Apaga para todos uma mensagem enviada (backend: DELETE /messages/:messageId). */
export const deleteTicketMessage = (messageId: string) =>
  apiRequest<void>(ep.message(messageId), { method: "DELETE" });

export type TicketStatus = "pending" | "open" | "closed";

export interface TicketContact {
  id: number;
  name: string;
  number: string;
  /** Foto do contato disponibilizada pelo WhatsApp através do backend. */
  profilePicUrl?: string | null;
  /** Backend marca contatos de grupo do WhatsApp. */
  isGroup?: boolean;
}

export interface Ticket {
  id: number;
  companyId?: number | string | null;
  company?: { id: number | string; name: string } | null;
  status: TicketStatus;
  lastMessage: string;
  createdAt?: string;
  /** Preenchido pelo backend quando a primeira resposta humana é registrada. */
  firstResponseAt?: string | null;
  updatedAt: string;
  unreadMessages: number;
  contact: TicketContact;
  queue: { id: number; name: string; color: string } | null;
  user: { id: number; name: string } | null;
  /** Conexão que recebeu a conversa. O backend pode expor como `whatsapp`. */
  whatsapp?: { id: number; name: string; number?: string | null } | null;
  tags?: TicketTag[];
  /** O backend marca grupo no próprio ticket. */
  isGroup?: boolean;
}

export interface TicketTag {
  id: number;
  name: string;
  color: string;
}

export interface Message {
  id: string;
  /** Identificador do WhatsApp usado para idempotência. */
  wid?: string | null;
  messageId?: string | null;
  ticketId: number;
  body: string;
  fromMe: boolean;
  createdAt: string;
  /** Estado de entrega do WhatsApp: 1 enviado, 2 entregue, 3 visualizado. */
  ack?: number;
  /** Atualizado pelo backend quando o recibo de leitura chega. */
  readAt?: string | null;
  updatedAt?: string;
  /** URL absoluta do arquivo (backend monta `/public/company{id}/arquivo`). */
  mediaUrl?: string | null;
  /** Ex.: "image", "video", "audio", "application", "document". */
  mediaType?: string | null;
  /** Payload técnico preservado pelo backend; usado apenas para metadados como gifPlayback. */
  dataJson?: string | null;
  /** Nota interna: visível só para a equipe, não é enviada ao cliente. */
  isPrivate?: boolean;
  /** Backend inclui o ticket com o atendente responsável (`ticket.user`). */
  ticket?: { user?: { id: number; name: string; color?: string | null } | null } | null;
  /** Mensagem citada (resposta), devolvida pelo backend quando suportado. */
  quotedMsg?: Partial<Message> | null;
}

export type TicketTab = "open" | "pending" | "groups" | "closed";

export interface TicketFilters {
  status: TicketStatus;
  search?: string;
}

export interface TransferInput {
  /** Recusa encerra o ticket (status closed), preservando o histórico autorizado. */
  queueId?: number;
  userId?: number | null;
  note?: string;
}

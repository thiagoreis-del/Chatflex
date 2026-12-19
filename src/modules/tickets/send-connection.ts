import type { WhatsAppConnection } from "../whatsapp/types";
import type { Ticket } from "./types";

export function connectedSenders(connections: readonly WhatsAppConnection[]) {
  return connections.filter(
    (c) =>
      Number.isSafeInteger(c.id) &&
      c.id > 0 &&
      c.status === "CONNECTED" &&
      (!c.channel || c.channel === "whatsapp" || c.channel === "whatsapp_oficial"),
  );
}

export function selectedSender(connections: readonly WhatsAppConnection[], selection: string) {
  const eligible = connectedSenders(connections);
  return selection
    ? eligible.find((c) => String(c.id) === selection)
    : connections.length === 1
      ? eligible[0]
      : undefined;
}

export function isSameSendCompany(ticket: Pick<Ticket, "companyId">, companyId: string) {
  return /^[1-9]\d*$/.test(companyId) && String(ticket.companyId) === companyId;
}

export function matchesSenderTicket(
  candidate: Ticket,
  contactId: number,
  companyId: string,
  senderId: number,
): boolean {
  return (
    Number.isSafeInteger(candidate.id) &&
    candidate.id > 0 &&
    isSameSendCompany(candidate, companyId) &&
    candidate.contact?.id === contactId &&
    !candidate.isGroup &&
    !candidate.contact?.isGroup &&
    candidate.whatsapp?.id === senderId &&
    (candidate.status === "open" || candidate.status === "pending")
  );
}

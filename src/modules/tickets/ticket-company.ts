type Identifier = number | string | null | undefined;
type TicketCompany = {
  companyId?: Identifier;
  company?: { id: Identifier; name?: string | null } | null;
};
type ViewerCompany = {
  companyId?: Identifier;
  companyName?: string | null;
} | null;

function normalizeId(value: Identifier) {
  const id = String(value ?? "").trim();
  return /^[1-9]\d*$/.test(id) ? id : null;
}

/** A conexão do WhatsApp não identifica a empresa proprietária do atendimento. */
export function ticketCompanyIdentity(ticket: TicketCompany, viewer?: ViewerCompany) {
  const id = normalizeId(ticket.companyId);
  if (!id) return { id: null, name: null };
  const provided = ticket.company;
  if (provided && normalizeId(provided.id) === id && provided.name?.trim()) {
    return { id, name: provided.name.trim() };
  }
  if (normalizeId(viewer?.companyId) === id && viewer?.companyName?.trim()) {
    return { id, name: viewer.companyName.trim() };
  }
  return { id, name: null };
}

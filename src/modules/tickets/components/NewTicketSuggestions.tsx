import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { MessageSquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { contactsQuery } from "@/modules/contacts/api";
import { contactInitials, contactPhotoUrl } from "@/modules/contacts/contact-photo";
import { connectionsQuery } from "@/modules/whatsapp/api";
import { sessionCacheScope, ticketKeys } from "@/shared/api/query-keys";
import { createTicket } from "../api";
import { connectedSenders, matchesSenderTicket, selectedSender } from "../send-connection";
import type { Ticket } from "../types";
import { availableContactSuggestions, normalizeContactSearch } from "../contact-search";
export { normalizeContactSearch } from "../contact-search";

export interface NewTicketSuggestionsProps {
  search: string;
  /** Atendimentos autorizados abertos/aguardando, usados para comparar ID e telefone. */
  activeTickets: Ticket[];
  userId?: number | undefined;
  onStarted: (ticket: Ticket) => void;
}

/** Lista contatos encontrados na busca que não estão em atendimento, com ação de iniciar. */
export function NewTicketSuggestions({
  search,
  activeTickets,
  userId,
  onStarted,
}: NewTicketSuggestionsProps) {
  const { t } = useTranslation("tickets");
  const qc = useQueryClient();
  const term = normalizeContactSearch(search);
  const enabled = term.length >= 2;
  const contacts = useQuery({
    ...contactsQuery({ search: term, page: 1 }),
    enabled,
  });
  const [companyId, actorId] = sessionCacheScope();
  const options = connectionsQuery();
  const connections = useQuery({
    ...options,
    queryKey: [...options.queryKey, companyId, actorId],
    enabled,
  });
  const all = connections.data ?? [];
  const list = connectedSenders(all);
  const [whatsappId, setWhatsappId] = useState<string>("");
  const chosen = connections.isSuccess ? selectedSender(all, whatsappId) : undefined;

  const start = useMutation({
    mutationFn: async (contactId: number) => {
      if (!chosen) throw new Error("sender");
      const sameSession = () => {
        const [company, actor] = sessionCacheScope();
        return !!actor && company === companyId && actor === actorId;
      };
      const fresh = await connections.refetch();
      if (
        !sameSession() ||
        !fresh.isSuccess ||
        selectedSender(fresh.data, whatsappId)?.id !== chosen.id
      ) {
        throw new Error("sender");
      }
      const c = contacts.data?.data.find((x) => x.id === contactId);
      const ticket = await createTicket(
        { contactId, userId, whatsappId: chosen.id },
        c ? { id: c.id, name: c.name, number: c.number } : undefined,
      );
      if (
        !sameSession() ||
        !matchesSenderTicket(ticket, contactId, String(companyId), chosen.id) ||
        String(ticket.user?.id) !== String(actorId)
      ) {
        throw new Error("sender");
      }
      return ticket;
    },
    onSuccess: (ticket) => {
      toast.success(t("newTicket.started"));
      void qc.invalidateQueries({ queryKey: ticketKeys.all });
      onStarted(ticket);
    },
    onError: () => toast.error(t("newTicket.error")),
  });

  if (!enabled) return null;
  const free = availableContactSuggestions(contacts.data?.data ?? [], activeTickets);
  if (contacts.isPending) {
    return <p className="px-3 py-2 text-xs text-muted-foreground">{t("newTicket.searching")}</p>;
  }
  if (free.length === 0) return null;

  return (
    <section className="border-b bg-muted/30" aria-label={t("newTicket.title")}>
      <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("newTicket.title")}
        </h3>
        {all.length > 1 && (
          <select
            value={chosen ? String(chosen.id) : ""}
            onChange={(e) => setWhatsappId(e.target.value)}
            aria-label={t("newTicket.connection")}
            className="h-7 max-w-[50%] rounded-md border bg-background px-1.5 text-xs"
          >
            <option value="">
              {t("sendConnection.placeholder", {
                defaultValue: "Selecione uma conexão",
              })}
            </option>
            {list.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
                {c.number ? ` · ${c.number}` : ""}
              </option>
            ))}
          </select>
        )}
      </div>
      {connections.isSuccess && list.length === 0 && (
        <p className="px-3 pb-2 text-xs text-muted-foreground">
          {t("sendConnection.none", {
            defaultValue: "Nenhum WhatsApp conectado.",
          })}
        </p>
      )}
      <ul className="divide-y divide-border/60">
        {free.slice(0, 5).map((c) => {
          const name = c.name || `+${c.number}`;
          return (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2">
              <Avatar className="size-9 shrink-0">
                <AvatarImage
                  src={contactPhotoUrl(c.profilePicUrl)}
                  alt=""
                  className="object-cover"
                  referrerPolicy="no-referrer"
                />
                <AvatarFallback className="bg-muted font-display text-sm font-semibold text-muted-foreground">
                  {contactInitials(name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{name}</p>
                <p className="truncate text-xs text-muted-foreground">+{c.number}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="h-8 shrink-0 gap-1"
                disabled={start.isPending || !chosen}
                onClick={() => start.mutate(c.id)}
              >
                <MessageSquarePlus className="size-3.5" aria-hidden />
                {start.isPending && start.variables === c.id
                  ? t("newTicket.starting")
                  : t("newTicket.start")}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

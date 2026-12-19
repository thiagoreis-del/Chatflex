import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { connectionsQuery } from "@/modules/whatsapp/api";
import { sessionCacheScope, ticketKeys } from "@/shared/api/query-keys";
import { createTicket, ticketsQuery } from "../api";
import { connectedSenders, isSameSendCompany, matchesSenderTicket } from "../send-connection";
import type { Ticket } from "../types";

export function TicketSendConnection({
  ticket,
  companyId,
  disabled,
  hasDraft,
  onOpening,
  onOpened,
}: {
  ticket: Ticket;
  companyId: string;
  disabled: boolean;
  hasDraft: boolean;
  onOpening: () => void;
  onOpened: (ticket: Ticket) => void;
}) {
  const { t } = useTranslation("tickets");
  const qc = useQueryClient();
  const [scopeCompany, userId] = sessionCacheScope();
  const currentId = ticket.whatsapp?.id;
  const inScope =
    String(scopeCompany) === companyId && isSameSendCompany(ticket, companyId) && !!currentId;
  const connectionOptions = connectionsQuery();
  const connections = useQuery({
    ...connectionOptions,
    queryKey: [...connectionOptions.queryKey, companyId, userId],
    enabled: inScope,
    staleTime: 0,
  });
  const alternatives = connectedSenders(connections.data ?? []).filter((c) => c.id !== currentId);
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState("");
  const choice = alternatives.find((c) => String(c.id) === selection);
  const go = useMutation({
    mutationFn: async (senderId: number) => {
      const sameSession = () => {
        const [c, u] = sessionCacheScope();
        return (
          String(c) === companyId && u === userId && !!u && isSameSendCompany(ticket, String(c))
        );
      };
      if (!sameSession() || !inScope || senderId === currentId) throw new Error("sender");
      const fresh = await connections.refetch();
      if (
        !sameSession() ||
        !fresh.isSuccess ||
        !connectedSenders(fresh.data).some((c) => c.id === senderId)
      )
        throw new Error("sender");
      const search = ticket.contact.number.replace(/\D/g, "");
      const find = (candidate: Ticket) =>
        matchesSenderTicket(candidate, ticket.contact.id, companyId, senderId);
      const prior = search
        ? (
            await Promise.all(
              (["open", "pending"] as const).map(async (status) => {
                const options = ticketsQuery({ status, search });
                return qc.fetchQuery({ ...options, staleTime: 0 });
              }),
            )
          )
            .flat()
            .find(find)
        : undefined;
      if (!sameSession()) throw new Error("sender");
      const next =
        prior ??
        (await createTicket(
          { contactId: ticket.contact.id, whatsappId: senderId },
          ticket.contact,
        ));
      if (!sameSession() || !find(next) || (!prior && String(next.user?.id) !== String(userId))) {
        throw new Error("sender");
      }
      return next;
    },
    onSuccess: (next) => {
      onOpening();
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ticketKeys.all });
      onOpened(next);
    },
  });
  const label = t("sendConnection.label", {
    defaultValue: "Enviar pelo WhatsApp",
  });
  if (ticket.isGroup || ticket.contact.isGroup) return null;
  return (
    <>
      <div className="mb-2 flex min-w-0 flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex max-w-full items-center gap-1 rounded-md bg-muted px-2 py-1 font-medium">
          <Smartphone className="size-3.5 shrink-0" aria-hidden />
          <span className="break-words">
            {label}: {ticket.whatsapp?.name ?? t("unknownOrigin")}
          </span>
        </span>
        {inScope && alternatives.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7"
            disabled={disabled || go.isPending}
            onClick={() => {
              go.reset();
              setSelection("");
              setOpen(true);
            }}
          >
            {t("sendConnection.change", {
              defaultValue: "Escolher outro WhatsApp",
            })}
          </Button>
        )}
        {!inScope && currentId && (
          <span className="text-muted-foreground">
            {t("sendConnection.company", {
              defaultValue: "Para trocar o número, entre na empresa deste atendimento.",
            })}
          </span>
        )}
      </div>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!go.isPending) setOpen(next);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>
              {t("sendConnection.description", {
                defaultValue:
                  "Abra o atendimento do mesmo contato no número escolhido. Nenhuma mensagem é enviada ao trocar.",
              })}
            </DialogDescription>
          </DialogHeader>
          {hasDraft && (
            <p className="text-sm text-muted-foreground">
              {t("sendConnection.draft", {
                defaultValue: "Seu rascunho fica na conversa original.",
              })}
            </p>
          )}
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            aria-label={label}
            value={choice ? selection : ""}
            disabled={go.isPending}
            onChange={(event) => setSelection(event.target.value)}
          >
            <option value="">
              {t("sendConnection.placeholder", {
                defaultValue: "Selecione uma conexão",
              })}
            </option>
            {alternatives.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.number ? ` · ${c.number}` : ""}
              </option>
            ))}
          </select>
          {go.isError && (
            <p role="alert" className="text-sm text-destructive">
              {t("sendConnection.error", {
                defaultValue:
                  "Não foi possível abrir essa conexão. Confirme se ela está conectada e se você tem acesso ao atendimento.",
              })}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={go.isPending}
              onClick={() => setOpen(false)}
            >
              {t("sendConnection.cancel", { defaultValue: "Cancelar" })}
            </Button>
            <Button
              type="button"
              disabled={!choice || go.isPending}
              onClick={() => choice && go.mutate(choice.id)}
            >
              {go.isPending
                ? t("sendConnection.opening", { defaultValue: "Abrindo…" })
                : t("sendConnection.open", {
                    defaultValue: "Abrir atendimento",
                  })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

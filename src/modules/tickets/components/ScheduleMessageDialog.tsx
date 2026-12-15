import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { useSession } from "@/shared/auth/session-store";
import { ConfirmDialog } from "@/shared/components/ConfirmDialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { apiRequest } from "@/shared/api/client";
import { withQuery } from "@/shared/config/endpoints";
import { scheduleSignature } from "../schedule-signature";
import { scheduleAuthorName } from "../schedule-author";
import type { Ticket } from "../types";

type Schedule = {
  id: number;
  body: string;
  sendAt: string;
  sentAt?: string | null;
  status: string;
  contactId: number;
  user?: { id: number; name?: string | null } | null;
};

type ScheduleList = { schedules: Schedule[]; hasMore?: boolean };

function localDateTime(value?: string) {
  const date = value ? new Date(value) : new Date(Date.now() + 120_000);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function ScheduleMessageDialog({ ticket }: { ticket: Ticket }) {
  const session = useSession();
  const companyId = session.user?.companyId;
  const canEdit = session.user?.role === "company_admin" || session.user?.role === "superadmin";
  const contactId = ticket.contact.id;
  const queryClient = useQueryClient();
  const queryKey = ["schedules", companyId, contactId] as const;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Schedule | null>(null);
  const [body, setBody] = useState("");
  const [sendAt, setSendAt] = useState(localDateTime);

  const schedules = useQuery({
    queryKey,
    queryFn: async () => {
      const all: Schedule[] = [];
      for (let pageNumber = 1; pageNumber <= 50; pageNumber += 1) {
        const result = await apiRequest<ScheduleList>(
          withQuery("/schedules", { contactId, pageNumber }),
        );
        all.push(...(result.schedules ?? []));
        if (!result.hasMore || !result.schedules?.length) break;
      }
      return all;
    },
    enabled: open && Boolean(companyId),
  });

  useEffect(() => {
    if (!editing) return;
    setBody(editing.body);
    setSendAt(localDateTime(editing.sendAt));
  }, [editing]);

  const resetForm = () => {
    setEditing(null);
    setBody("");
    setSendAt(localDateTime());
  };

  const save = useMutation({
    mutationFn: async () => {
      const date = new Date(sendAt);
      if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
        throw new Error("Escolha uma data e hora futuras.");
      }
      if (!body.trim()) throw new Error("Informe a mensagem.");
      const payload = {
        body: body.trim(),
        sendAt: date.toISOString(),
        contactId,
        ticketId: ticket.id,
        ...scheduleSignature(session.user?.id, ticket.user?.id, Boolean(editing)),
        queueId: ticket.queue?.id ?? null,
        openTicket: "open",
        statusTicket: ticket.status,
        whatsappId: ticket.whatsapp?.id ?? null,
        intervalo: 1,
        valorIntervalo: 0,
        enviarQuantasVezes: 1,
        tipoDias: 4,
        contadorEnvio: 0,
      };
      if (editing && !canEdit)
        throw new Error("Somente administradores podem editar agendamentos.");
      return apiRequest<Schedule>(editing ? `/schedules/${editing.id}` : "/schedules", {
        method: editing ? "PUT" : "POST",
        body: payload,
      });
    },
    onSuccess: () => {
      toast.success(editing ? "Agendamento atualizado." : "Agendamento criado.");
      resetForm();
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar."),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiRequest(`/schedules/${id}`, { method: "DELETE" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Schedule[]>(queryKey);
      queryClient.setQueryData<Schedule[]>(queryKey, (current = []) =>
        current.filter((schedule) => schedule.id !== id),
      );
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast.error("Não foi possível excluir o agendamento.");
    },
    onSuccess: () => toast.success("Agendamento excluído."),
    onSettled: () => void queryClient.invalidateQueries({ queryKey }),
  });

  const confirmRemove = (schedule: Schedule) => setRemoveTarget(schedule);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) resetForm();
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="secondary" className="gap-1.5">
          <CalendarClock className="size-4" />
          <span className="hidden sm:inline">Agendamentos</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Agendamentos de {ticket.contact.name}</DialogTitle>
          <DialogDescription>
            Consulte, crie, edite ou exclua mensagens programadas para este contato.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Agendamentos existentes</h3>
            {editing && (
              <Button type="button" size="sm" variant="ghost" onClick={resetForm}>
                <Plus className="size-4" /> Novo agendamento
              </Button>
            )}
          </div>
          {schedules.isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : schedules.isError ? (
            <p className="text-sm text-destructive">Falha ao carregar agendamentos.</p>
          ) : schedules.data?.length ? (
            <ul className="max-h-64 space-y-2 overflow-y-auto">
              {schedules.data.map((schedule) => {
                const sent = Boolean(schedule.sentAt) || /enviad/i.test(schedule.status);
                return (
                  <li key={schedule.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">
                          {formatDate(schedule.sendAt)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Agendado por: {scheduleAuthorName(schedule)}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-sm">{schedule.body}</p>
                        <span
                          className={sent ? "text-xs text-emerald-600" : "text-xs text-amber-600"}
                        >
                          {sent ? "Enviado" : "Pendente"}
                        </span>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {!sent && canEdit && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => setEditing(schedule)}
                          >
                            <Pencil className="size-4" />
                            <span className="sr-only">Editar</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => confirmRemove(schedule)}
                          disabled={remove.isPending}
                        >
                          <Trash2 className="size-4" />
                          <span className="sr-only">Excluir</span>
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
              Nenhum agendamento para este contato.
            </p>
          )}
        </section>

        <section className="space-y-4 border-t pt-4">
          <h3 className="text-sm font-semibold">
            {editing ? "Editar agendamento" : "+ Novo agendamento"}
          </h3>
          <div className="space-y-2">
            <Label htmlFor="schedule-send-at">Data e hora</Label>
            <Input
              id="schedule-send-at"
              type="datetime-local"
              min={localDateTime()}
              value={sendAt}
              onChange={(event) => setSendAt(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="schedule-body">Mensagem</Label>
            <textarea
              id="schedule-body"
              rows={4}
              maxLength={2000}
              className="w-full resize-y rounded-md border bg-background px-3 py-2 text-sm"
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          </div>
        </section>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Fechar
          </Button>
          <Button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending || !body.trim()}
          >
            {save.isPending ? "Salvando..." : editing ? "Salvar alteração" : "Agendar mensagem"}
          </Button>
        </DialogFooter>
      </DialogContent>
      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(next) => {
          if (!next) setRemoveTarget(null);
        }}
        title="Excluir agendamento?"
        description={
          removeTarget
            ? `A mensagem agendada para ${formatDate(removeTarget.sendAt)} será excluída.`
            : ""
        }
        confirmLabel="Excluir"
        onConfirm={() => {
          if (removeTarget) remove.mutate(removeTarget.id);
          setRemoveTarget(null);
        }}
      />
    </Dialog>
  );
}

import { useState } from "react";
import { CalendarClock } from "lucide-react";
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
import type { Ticket } from "../types";

function localDateTimeMin() {
  const now = new Date();
  now.setMinutes(now.getMinutes() + 2);
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

export function ScheduleMessageDialog({ ticket }: { ticket: Ticket }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [sendAt, setSendAt] = useState(localDateTimeMin);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const when = new Date(sendAt);
    if (!body.trim()) {
      toast.error("Digite a mensagem que será enviada.");
      return;
    }
    if (!Number.isFinite(when.getTime()) || when.getTime() <= Date.now()) {
      toast.error("Escolha um horário futuro.");
      return;
    }
    setSaving(true);
    try {
      await apiRequest("/schedules", {
        method: "POST",
        body: {
          body: body.trim(),
          sendAt: when.toISOString(),
          contactId: ticket.contact.id,
          userId: ticket.user?.id ?? null,
          ticketUserId: ticket.user?.id ?? null,
          queueId: ticket.queue?.id ?? null,
          openTicket: "open",
          statusTicket: ticket.status,
          whatsappId: ticket.whatsapp?.id ?? null,
          intervalo: 1,
          valorIntervalo: 0,
          enviarQuantasVezes: 1,
          tipoDias: 4,
          contadorEnvio: 0,
          assinar: true,
        },
      });
      toast.success("Mensagem agendada. Ela será enviada automaticamente.");
      setBody("");
      setSendAt(localDateTimeMin());
      setOpen(false);
    } catch {
      toast.error("Não foi possível agendar a mensagem.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={saving}
          aria-label="Agendar mensagem"
          title="Agendar mensagem"
        >
          <CalendarClock className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Agendar mensagem</DialogTitle>
          <DialogDescription>
            A mensagem será enviada automaticamente nesta conversa no horário escolhido.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="schedule-send-at">Data e hora</Label>
            <Input
              id="schedule-send-at"
              type="datetime-local"
              min={localDateTimeMin()}
              value={sendAt}
              onChange={(event) => setSendAt(event.target.value)}
              disabled={saving}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="schedule-body">Mensagem</Label>
            <textarea
              id="schedule-body"
              rows={5}
              className="w-full resize-y rounded-md border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Digite a mensagem..."
              disabled={saving}
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={saving || !body.trim()}>
            {saving ? "Agendando..." : "Agendar envio"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

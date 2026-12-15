import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WhatsAppConnection } from "../types";
import {
  normalizeStatusPhoto,
  qaStatusAllowed,
  readQaStatusCapability,
  sendQaStatusPhoto,
} from "../qa-status";

export function QaStatusPanel({
  origin,
  connections,
}: {
  origin: string;
  connections: WhatsAppConnection[];
}) {
  const [selected, select] = useState<number | null>(null);
  const id = connections.some((c) => c.id === selected)
    ? selected
    : connections.length === 1
      ? (connections[0]?.id ?? null)
      : null;
  const [draft, setDraft] = useState<{ file: File; requestId: string } | null>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const running = useRef(false);
  const capability = useQuery({
    queryKey: ["qa-status-capability", origin, id],
    enabled: id !== null,
    queryFn: ({ signal }) =>
      id === null ? Promise.resolve(null) : readQaStatusCapability(origin, id, signal),
    staleTime: 0,
    retry: false,
  });
  const allowed = !capability.isError && qaStatusAllowed(capability.data);

  const send = async () => {
    if (running.current || id === null || !allowed || !draft || uncertain) return;
    running.current = true;
    setBusy(true);
    let submittingPhoto = false;
    try {
      const jpeg = await normalizeStatusPhoto(draft.file);
      if (!qaStatusAllowed(await readQaStatusCapability(window.location.origin, id))) {
        void capability.refetch();
        toast.error("A conexão não está autorizada a publicar neste teste.");
        return;
      }
      submittingPhoto = true;
      await sendQaStatusPhoto(window.location.origin, id, jpeg, caption, draft.requestId);
      toast.success("Envio aceito. Confira no WhatsApp autorizado.");
      setDraft(null);
      setCaption("");
    } catch {
      if (submittingPhoto) {
        setUncertain(true);
        toast.error("Envio não confirmado. Confira no WhatsApp antes de tentar novamente.");
      } else {
        toast.error("Não foi possível preparar a foto ou confirmar a conexão.");
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return (
    <section
      className="space-y-3 rounded-xl border bg-card p-4"
      aria-label="Status de teste por WuzAPI"
    >
      <h2 className="font-semibold">Publicar Status de teste (WuzAPI)</h2>
      <p className="text-sm text-muted-foreground">
        Uma foto, sem agendamento, apenas para a audiência de teste autorizada.
      </p>
      <label className="block text-sm" htmlFor="qa-status-connection">
        Conexão WuzAPI
      </label>
      <select
        id="qa-status-connection"
        className="h-10 w-full rounded-md border bg-background px-3"
        disabled={busy || uncertain}
        value={id ?? ""}
        onChange={(event) => {
          select(event.currentTarget.value ? Number(event.currentTarget.value) : null);
          setDraft(null);
          setCaption("");
        }}
      >
        <option value="">Selecione a conexão</option>
        {connections.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {id !== null && !allowed && (
        <div className="text-sm text-muted-foreground" role="status">
          {capability.isFetching
            ? "Verificando autorização…"
            : "Esta conexão ainda não está autorizada a publicar Status de teste."}
          {!capability.isFetching && (
            <Button variant="ghost" onClick={() => void capability.refetch()}>
              Verificar novamente
            </Button>
          )}
        </div>
      )}
      <Input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Foto do Status de teste"
        disabled={!allowed || busy || uncertain}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) setDraft({ file, requestId: crypto.randomUUID() });
          event.currentTarget.value = "";
        }}
      />
      {draft && <p className="text-sm">{draft.file.name}</p>}
      <Input
        aria-label="Legenda do Status de teste"
        placeholder="Legenda"
        maxLength={700}
        disabled={!allowed || busy || uncertain}
        value={caption}
        onChange={(event) => setCaption(event.target.value)}
      />
      <Button
        disabled={!allowed || !draft || busy || uncertain || id === null}
        onClick={() => void send()}
      >
        Publicar foto de teste
      </Button>
      {uncertain && (
        <p role="alert" className="text-sm">
          Envio não confirmado. Antes de recarregar ou enviar novamente, confira no WhatsApp
          autorizado.
        </p>
      )}
    </section>
  );
}

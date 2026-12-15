import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/session-store";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WhatsAppConnection } from "../types";
import { StatusImage } from "./StatusImage";
import { QaStatusThumbnail } from "./QaStatusThumbnail";
import {
  listQaStatusLibrary,
  loadQaStatusDraft,
  normalizeStatusPhoto,
  type QaStatusEntry,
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
  const { user } = useSession();
  const [page, setPage] = useState(1);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const reuseLock = useRef(false);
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
  const library = useQuery({
    queryKey: ["qa-status-library", user?.companyId, user?.id, user?.role, origin, id, page],
    enabled: id !== null && Boolean(user?.companyId && user.id),
    queryFn: ({ signal }) =>
      id === null ? Promise.resolve(null) : listQaStatusLibrary(origin, id, page, signal),
    refetchInterval: 30_000,
    retry: false,
    gcTime: 0,
  });

  const reuse = async (item: QaStatusEntry) => {
    if (reuseLock.current || running.current || id === null || !allowed || uncertain) return;
    reuseLock.current = true;
    setLoadingPhoto(true);
    try {
      const saved = await loadQaStatusDraft(window.location.origin, id, item);
      setDraft({ file: saved.file, requestId: crypto.randomUUID() });
      setCaption(saved.caption);
    } catch {
      toast.error("Não foi possível abrir a foto salva.");
    } finally {
      setLoadingPhoto(false);
      reuseLock.current = false;
    }
  };

  const send = async () => {
    if (running.current || reuseLock.current || id === null || !allowed || !draft || uncertain)
      return;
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
      const saved = await sendQaStatusPhoto(
        window.location.origin,
        id,
        jpeg,
        caption,
        draft.requestId,
      );
      toast.success("Envio aceito. Confira no WhatsApp autorizado.");
      if (saved === false)
        toast.warning("O envio foi aceito, mas a foto não foi salva na biblioteca.");
      if (page !== 1) setPage(1);
      else void library.refetch();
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
        disabled={busy || loadingPhoto || uncertain}
        value={id ?? ""}
        onChange={(event) => {
          select(event.currentTarget.value ? Number(event.currentTarget.value) : null);
          setPage(1);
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
        disabled={!allowed || loadingPhoto || busy || uncertain}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) setDraft({ file, requestId: crypto.randomUUID() });
          event.currentTarget.value = "";
        }}
      />
      {draft && (
        <div className="space-y-1">
          <p className="text-sm">{draft.file.name}</p>
          <StatusImage
            photo={draft.file}
            title="Prévia da foto a publicar"
            className="max-h-40 max-w-full rounded object-contain"
          />
        </div>
      )}
      <Input
        aria-label="Legenda do Status de teste"
        placeholder="Legenda"
        maxLength={700}
        disabled={!allowed || loadingPhoto || busy || uncertain}
        value={caption}
        onChange={(event) => setCaption(event.target.value)}
      />
      <Button
        disabled={!allowed || !draft || loadingPhoto || busy || uncertain || id === null}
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
      {id !== null && (
        <section className="space-y-2 border-t pt-4" aria-label="Biblioteca de Status WuzAPI">
          <h3 className="font-semibold">Status ativos e fotos salvas</h3>
          <p className="text-sm text-muted-foreground">
            Status enviados por este painel. O prazo de 24 horas é estimado; confirme a visibilidade
            no WhatsApp.
          </p>
          {library.isError ? (
            <p role="status" className="text-sm">
              Não foi possível carregar a biblioteca desta conexão.
            </p>
          ) : library.isPending ? (
            <p role="status" className="text-sm">
              Carregando fotos salvas…
            </p>
          ) : library.data?.items.length ? (
            <ul className="space-y-2">
              {library.data.items.map((item) => (
                <li key={item.id} className="flex items-start gap-3 rounded border p-3">
                  <QaStatusThumbnail
                    key={id + ":" + item.id}
                    origin={origin}
                    connectionId={id}
                    item={item}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="whitespace-pre-wrap break-words text-sm">
                      {item.caption || "Foto sem legenda"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {Date.parse(item.expiresAt) > Date.now() ? "Ativo (estimado)" : "Expirado"} ·{" "}
                      {new Date(item.acceptedAt).toLocaleString("pt-BR")}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!allowed || busy || loadingPhoto || uncertain}
                      onClick={() => void reuse(item)}
                    >
                      Reutilizar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Ainda não há fotos salvas nesta conexão.
            </p>
          )}
          {(page > 1 || library.data?.hasMore) && (
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={page <= 1 || loadingPhoto}
                onClick={() => setPage((p) => p - 1)}
              >
                Anterior
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={!library.data?.hasMore || page >= 50 || loadingPhoto}
                onClick={() => setPage((p) => p + 1)}
              >
                Próxima
              </Button>
            </div>
          )}
        </section>
      )}
    </section>
  );
}

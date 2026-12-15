import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/session-store";
import { loadQaStatusDraft, type QaStatusEntry } from "../qa-status";
import { StatusImage } from "./StatusImage";

export function QaStatusThumbnail({
  origin,
  connectionId,
  item,
}: {
  origin: string;
  connectionId: number;
  item: QaStatusEntry;
}) {
  const { user } = useSession();
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible || !frame.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "64px" },
    );
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [visible]);

  const photo = useQuery({
    queryKey: [
      "qa-status-thumbnail",
      user?.companyId,
      user?.id,
      user?.role,
      origin,
      connectionId,
      item.id,
    ],
    enabled: visible && Boolean(user?.companyId && user.id),
    queryFn: () => loadQaStatusDraft(origin, connectionId, item),
    gcTime: 0,
    staleTime: 60_000,
    retry: false,
  });

  return (
    <div
      ref={frame}
      className="grid size-16 shrink-0 place-items-center overflow-hidden rounded border bg-muted"
    >
      {photo.data ? (
        <StatusImage
          photo={photo.data.file}
          title={item.caption ? "Foto salva: " + item.caption : "Foto salva sem legenda"}
          className="size-full object-contain"
        />
      ) : photo.isError ? (
        <button
          type="button"
          aria-label="Tentar carregar miniatura novamente"
          className="p-1 text-center text-xs underline"
          onClick={() => void photo.refetch()}
        >
          Indisponível
        </button>
      ) : visible ? (
        <span className="text-xs text-muted-foreground" role="status">
          Carregando
        </span>
      ) : (
        <button
          type="button"
          className="p-1 text-center text-xs underline"
          onClick={() => setVisible(true)}
        >
          Ver foto
        </button>
      )}
    </div>
  );
}

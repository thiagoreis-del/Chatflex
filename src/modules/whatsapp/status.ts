import { queryOptions } from "@tanstack/react-query";
import { apiDownload, apiRequest, apiUpload } from "@/shared/api/client";
import { ApiError } from "@/shared/api/errors";
import { whatsappKeys } from "@/shared/api/query-keys";
import { whatsappEndpoints as ep, withQuery } from "@/shared/config/endpoints";
import type { WhatsAppConnection } from "./types";

export const STATUS_MAX_PHOTOS = 20;
export const STATUS_MAX_BYTES = 8 * 1024 * 1024;
export const STATUS_PHOTO_FORMATS = "image/jpeg,image/png,image/webp";

export interface StatusItem {
  id: string;
  file: File;
  caption: string;
  sourceId?: string;
  unconfirmed?: "send" | "schedule";
}

export interface StatusSchedule {
  id: string;
  filename: string;
  caption: string;
  publishAt: string;
  publishedAt: string | null;
  expiresAt: string | null;
  status:
    | "scheduled"
    | "sending"
    | "accepted"
    | "published"
    | "failed"
    | "unconfirmed"
    | "cancelled"
    | "removing"
    | "removal_unconfirmed"
    | "removed";
  errorCode: string | null;
  hasPhoto: boolean;
  canRemove: boolean;
}

export function statusPublicationState(
  entry: Pick<StatusSchedule, "status" | "expiresAt">,
  now = Date.now(),
) {
  const confirmed = entry.status === "accepted" || entry.status === "published";
  if (!confirmed) return { onAir: false, label: entry.status };
  const expiresAt = entry.expiresAt ? Date.parse(entry.expiresAt) : NaN;
  if (!Number.isFinite(expiresAt)) return { onAir: false, label: "published" };
  return expiresAt > now ? { onAir: true, label: "published" } : { onAir: false, label: "expired" };
}

export interface SavedStatusPhoto {
  entry: StatusSchedule;
  photo: Blob;
}

export type StatusDashboardView = "online" | "scheduled" | "library" | "history";

interface StatusDashboardData {
  entries: StatusSchedule[];
  page: number;
  pageSize: number;
  total: number;
  counts: Record<Exclude<StatusDashboardView, "history">, number>;
}

export class StatusPublishError extends Error {
  constructor(
    readonly code: string,
    readonly photoId: string,
  ) {
    super(code);
    this.name = "StatusPublishError";
  }
}

export function isStatusConnection(connection: WhatsAppConnection) {
  return connection.channel === "whatsapp" && connection.provider?.toLowerCase() !== "wuzapi";
}

export const isNativeStatusConnection = (connection: WhatsAppConnection) =>
  connection.channel === "whatsapp" && connection.provider?.toLowerCase() === "wuzapi";

export function isReleaseStatusCapability(value: unknown, connectionId: number) {
  if (!value || typeof value !== "object") return false;
  const proof = value as Record<string, unknown>;
  return (
    proof["connectionId"] === connectionId &&
    proof["provider"] === "wuzapi" &&
    (proof["publishMode"] === "wuzapi_native_photo" ||
      proof["publishMode"] === "native_endpoint_pending")
  );
}

export function nativeStatusCapabilityQuery(whatsappId: number, enabled: boolean) {
  return queryOptions({
    queryKey: ["whatsapp", "native-status-capability", whatsappId],
    queryFn: ({ signal }) =>
      apiRequest<{
        connectionId: number;
        provider: string;
        canPublish: boolean;
        publishMode: string;
      }>(`/whatsapp/${whatsappId}/status/test-batch`, { signal }),
    enabled: enabled && whatsappId > 0,
    staleTime: 0,
    retry: false,
  });
}

export function localStatusDay(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function statusDashboardQuery(
  whatsappId: number,
  view: StatusDashboardView | "published",
  page: number,
  day: string,
  search = "",
) {
  return queryOptions({
    queryKey: [...whatsappKeys.statusDashboard(whatsappId), view, page, day, search],
    queryFn: ({ signal }) => {
      const filters: Record<string, string | number> = { view, page };
      if (view === "scheduled" && day) {
        const from = new Date(`${day}T00:00:00`);
        const to = new Date(from);
        to.setDate(to.getDate() + 1);
        filters["from"] = from.toISOString();
        filters["to"] = to.toISOString();
      }
      if (view === "published" && search) filters["q"] = search;
      return apiRequest<StatusDashboardData>(withQuery(ep.statusDashboard(whatsappId), filters), {
        signal,
      });
    },
    enabled: Boolean(whatsappId),
    refetchInterval: view === "published" ? false : 30_000,
  });
}

export function statusPhotoQuery(
  whatsappId: number,
  entry: Pick<StatusSchedule, "id" | "hasPhoto">,
) {
  return queryOptions({
    queryKey: whatsappKeys.statusPhoto(whatsappId, entry.id),
    queryFn: async () =>
      (await apiDownload(ep.statusPhoto(whatsappId, entry.id), { mockBlob: true })).blob,
    enabled: entry.hasPhoto,
    staleTime: Infinity,
    gcTime: 120_000,
  });
}

export const cancelStatusSchedule = (whatsappId: number, scheduleId: string) =>
  apiRequest<void>(ep.statusSchedule(whatsappId, scheduleId), { method: "DELETE" });

export const removePublishedStatus = (whatsappId: number, scheduleId: string) =>
  apiRequest<void>(ep.publishedStatus(whatsappId, scheduleId), { method: "DELETE" });

export function mergeStatusFiles(current: StatusItem[], incoming: File[]) {
  const images = incoming.filter(
    (file) =>
      STATUS_PHOTO_FORMATS.split(",").includes(file.type) ||
      (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name)),
  );
  const sized = images.filter((file) => file.size > 0 && file.size <= STATUS_MAX_BYTES);
  const room = Math.max(0, STATUS_MAX_PHOTOS - current.length);
  const accepted = sized.slice(0, room).map((file) => ({
    file,
    caption: "",
    id: crypto.randomUUID(),
  }));
  return {
    items: [...current, ...accepted],
    rejectedNonImage: incoming.length - images.length,
    rejectedSize: images.length - sized.length,
    overflow: sized.length - accepted.length,
  };
}

export async function publishStatusBatch(
  whatsappId: number,
  items: StatusItem[],
  onProgress: (fraction: number) => void,
  onPublished: (photoId: string) => void,
  publishAt?: string,
  audienceMode?: "native",
) {
  for (const [index, item] of items.entries()) {
    const form = new FormData();
    if (item.sourceId) form.append("sourceId", item.sourceId);
    else form.append("file", item.file, item.file.name);
    form.append("caption", item.caption.trim());
    form.append("requestId", item.id);
    if (publishAt) form.append("publishAt", publishAt);
    if (audienceMode === "native") form.append("audienceMode", "native");
    let result:
      | { accepted?: number; published?: number; scheduled?: number; id?: string; status?: string }
      | undefined;
    try {
      result = await apiUpload(ep.publishPhotoStatus(whatsappId), form, {
        onProgress: (fraction) => onProgress((index + fraction) / items.length),
      });
    } catch (error) {
      if (error instanceof ApiError && error.status > 0 && error.status < 500) {
        const body = error.body as { error?: string; code?: string } | undefined;
        throw new StatusPublishError(body?.error || body?.code || "ERR_STATUS_INPUT", item.id);
      }
      throw new StatusPublishError(
        publishAt ? "ERR_STATUS_SCHEDULE_UNCONFIRMED" : "ERR_STATUS_UNCONFIRMED",
        item.id,
      );
    }
    const acknowledged = result?.accepted === 1 && result.status === "accepted";
    const confirmed = publishAt
      ? result?.scheduled === 1
      : audienceMode === "native"
        ? acknowledged
        : acknowledged || result?.published === 1;
    if (!confirmed || typeof result?.id !== "string" || !result.id.trim()) {
      throw new StatusPublishError(
        publishAt
          ? "ERR_STATUS_SCHEDULE_UNCONFIRMED"
          : result?.status === "rejected"
            ? "ERR_STATUS_REJECTED"
            : "ERR_STATUS_UNCONFIRMED",
        item.id,
      );
    }
    onPublished(item.id);
    onProgress((index + 1) / items.length);
  }
}

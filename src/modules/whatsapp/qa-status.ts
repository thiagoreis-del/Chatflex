import { apiDownload, apiRequest, apiUpload } from "@/shared/api/client";
import { normalizeUploadFile } from "@/shared/upload/pdf-file";
import type { WhatsAppConnection } from "./types";

function isQaStatusOrigin(origin: string) {
  try {
    const url = new URL(origin);
    const [service, ...labels] = url.hostname.split(".");
    return (
      url.origin === origin &&
      url.protocol === "https:" &&
      url.port === "" &&
      service === "preview" &&
      labels.join(".") === "notasflexcloud.com.br"
    );
  } catch {
    return false;
  }
}

export function qaStatusCandidates(origin: string, connections: WhatsAppConnection[]) {
  return isQaStatusOrigin(origin)
    ? connections.filter(
        (c) =>
          Number.isSafeInteger(c.id) &&
          c.id > 0 &&
          c.channel === "whatsapp" &&
          c.provider?.toLowerCase() === "wuzapi" &&
          c.status === "CONNECTED",
      )
    : [];
}

export function qaStatusAllowed(value: unknown) {
  if (!value || typeof value !== "object") return false;
  const proof = value as Record<string, unknown>;
  return proof["canPublish"] === true && proof["publishMode"] === "native";
}

function qaStatusPath(origin: string, id: number) {
  if (!isQaStatusOrigin(origin) || !Number.isSafeInteger(id) || id <= 0)
    throw new Error("QA_STATUS_SCOPE");
  return "/whatsapp/" + id + "/status";
}

export const readQaStatusCapability = (origin: string, id: number, signal?: AbortSignal) =>
  apiRequest<unknown>(qaStatusPath(origin, id) + "/test-batch", { signal });

export async function sendQaStatusPhoto(
  origin: string,
  id: number,
  jpeg: File,
  caption: string,
  requestId: string,
) {
  const path = qaStatusPath(origin, id);
  const form = new FormData();
  form.append("file", jpeg, jpeg.name);
  form.append("caption", caption.trim());
  form.append("requestId", requestId);
  const result = await apiUpload<{ accepted?: unknown; librarySaved?: boolean }>(path, form);
  if (result?.accepted !== 1) throw new Error("QA_STATUS_NOT_CONFIRMED");
  return result.librarySaved;
}

export interface QaStatusEntry {
  id: string;
  caption: string;
  acceptedAt: string;
  expiresAt: string;
}

const statusId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

function isQaStatusEntry(value: unknown): value is QaStatusEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry["id"] === "string" &&
    statusId.test(entry["id"]) &&
    typeof entry["caption"] === "string" &&
    entry["caption"].length <= 1400 &&
    typeof entry["acceptedAt"] === "string" &&
    Number.isFinite(Date.parse(entry["acceptedAt"])) &&
    typeof entry["expiresAt"] === "string" &&
    Date.parse(entry["expiresAt"]) > Date.parse(entry["acceptedAt"])
  );
}

export async function listQaStatusLibrary(
  origin: string,
  id: number,
  page: number,
  signal?: AbortSignal,
) {
  const path = qaStatusPath(origin, id);
  if (!Number.isSafeInteger(page) || page < 1 || page > 50) throw new Error("QA_STATUS_PAGE");
  const data = await apiRequest<{ items?: unknown; hasMore?: unknown }>(
    path + "/qa-library?page=" + page,
    { signal },
  );
  if (
    !Array.isArray(data?.items) ||
    data.items.length > 50 ||
    !data.items.every(isQaStatusEntry) ||
    typeof data.hasMore !== "boolean"
  ) {
    throw new Error("QA_STATUS_LIBRARY_INVALID");
  }
  return { items: data.items, hasMore: data.hasMore };
}

export async function loadQaStatusDraft(origin: string, id: number, entry: QaStatusEntry) {
  const path = qaStatusPath(origin, id);
  if (!isQaStatusEntry(entry)) throw new Error("QA_STATUS_LIBRARY_INVALID");
  const { blob } = await apiDownload(path + "/qa-library/" + entry.id + "/photo", {
    mockBlob: true,
  });
  if (blob.type !== "image/jpeg" || !blob.size || blob.size > STATUS_JPEG_LIMIT) {
    throw new Error("QA_STATUS_LIBRARY_IMAGE");
  }
  return {
    file: new File([blob], "status.jpg", { type: "image/jpeg" }),
    caption: entry.caption,
  };
}

const STATUS_JPEG_LIMIT = 5 * 1024 * 1024;
const STATUS_SOURCE_LIMIT = 32 * 1024 * 1024;
const STATUS_MAX_SIDE = 2048;

async function hasJpegSignature(file: File): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("PHOTO_UNREADABLE"));
    reader.onload = () => {
      const data = reader.result;
      if (!(data instanceof ArrayBuffer)) {
        resolve(false);
        return;
      }
      const bytes = new Uint8Array(data);
      resolve(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff);
    };
    reader.readAsArrayBuffer(file.slice(0, 3));
  });
}

/** The Status provider accepts actual JPEG bytes, not merely an image MIME type. */
export async function normalizeStatusPhoto(input: File): Promise<File> {
  if (!input.size || input.size > STATUS_SOURCE_LIMIT) throw new Error("PHOTO_FORMAT_OR_SIZE");
  const file = await normalizeUploadFile(input);
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("PHOTO_FORMAT_OR_SIZE");
  }
  if (
    file.type === "image/jpeg" &&
    file.size <= STATUS_JPEG_LIMIT &&
    (await hasJpegSignature(file))
  ) {
    return file;
  }
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (width <= 0 || height <= 0 || width * height > 64_000_000)
      throw new Error("PHOTO_FORMAT_OR_SIZE");
    const scale = Math.min(1, STATUS_MAX_SIDE / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("PHOTO_UNREADABLE");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.75, 0.6]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (blob?.type === "image/jpeg" && blob.size && blob.size <= STATUS_JPEG_LIMIT) {
        const jpeg = new File([blob], file.name.replace(/\.[^.]*$/, "") + ".jpg", {
          type: "image/jpeg",
          lastModified: file.lastModified,
        });
        if (await hasJpegSignature(jpeg)) return jpeg;
      }
    }
    throw new Error("PHOTO_FORMAT_OR_SIZE");
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
}

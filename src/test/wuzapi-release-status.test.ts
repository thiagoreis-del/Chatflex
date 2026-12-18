import { expect, it, vi } from "vitest";
import { apiUpload } from "@/shared/api/client";
import { publishStatusBatch, statusPublicationState } from "@/modules/whatsapp/status";

vi.mock("@/shared/api/client", () => ({
  apiRequest: vi.fn(),
  apiUpload: vi.fn(),
  apiDownload: vi.fn(),
}));

it("does not treat legacy success as WuzAPI ACK and preserves the library draft", async () => {
  vi.mocked(apiUpload).mockReset();
  vi.mocked(apiUpload)
    .mockResolvedValueOnce({ published: 1, id: "fake" })
    .mockResolvedValueOnce({ accepted: 1, status: "accepted", id: "ack" });
  const items = [
    {
      id: "req",
      caption: " Minha legenda ",
      sourceId: "saved",
      file: new File(["test"], "photo.jpg", { type: "image/jpeg" }),
    },
  ];
  const published = vi.fn();
  const progress = vi.fn();
  await expect(
    publishStatusBatch(1, items, progress, published, undefined, "native"),
  ).rejects.toMatchObject({ code: "ERR_STATUS_UNCONFIRMED" });
  expect(apiUpload).toHaveBeenCalledTimes(1);
  expect(published).not.toHaveBeenCalled();
  await publishStatusBatch(1, items, progress, published, undefined, "native");
  expect(published).toHaveBeenCalledOnce();
  const [path, data] = vi.mocked(apiUpload).mock.lastCall!;
  expect(path).toBe("/whatsapp/1/status");
  const form = data as FormData;
  expect(form.get("audienceMode")).toBe("native");
  expect(form.get("requestId")).toBe("req");
  expect(form.get("sourceId")).toBe("saved");
  expect(form.get("caption")).toBe("Minha legenda");
  expect(form.has("file")).toBe(false);
});

it("shows only confirmed WuzAPI reports with a valid unexpired timestamp as active", () => {
  const now = Date.parse("2026-12-17T16:00:00Z");
  const expiresAt = "2026-12-17T17:00:00Z";
  expect(statusPublicationState({ status: "accepted", expiresAt }, now)).toEqual({
    onAir: true,
    label: "published",
  });
  expect(statusPublicationState({ status: "accepted", expiresAt }, Date.parse(expiresAt))).toEqual({
    onAir: false,
    label: "expired",
  });
  expect(statusPublicationState({ status: "scheduled", expiresAt }, now).onAir).toBe(false);
  expect(statusPublicationState({ status: "accepted", expiresAt: null }, now).onAir).toBe(false);
});

it("recognizes only the selected connection with the canonical WuzAPI capability", async () => {
  const { isReleaseStatusCapability } = await import("@/modules/whatsapp/status");
  const scope = { connectionId: 7, provider: "wuzapi" };
  expect(isReleaseStatusCapability({ ...scope, publishMode: "wuzapi_native_photo" }, 7)).toBe(true);
  expect(isReleaseStatusCapability({ ...scope, publishMode: "native_endpoint_pending" }, 7)).toBe(
    true,
  );
  expect(isReleaseStatusCapability({ ...scope, publishMode: "native" }, 7)).toBe(false);
  expect(isReleaseStatusCapability({ ...scope, publishMode: "wuzapi_native_photo" }, 9)).toBe(
    false,
  );
  expect(
    isReleaseStatusCapability(
      { ...scope, provider: "baileys", publishMode: "wuzapi_native_photo" },
      7,
    ),
  ).toBe(false);
});

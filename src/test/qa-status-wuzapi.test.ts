import { describe, expect, it, vi } from "vitest";
import { apiRequest, apiUpload } from "@/shared/api/client";
import {
  qaStatusAllowed,
  qaStatusCandidates,
  readQaStatusCapability,
  sendQaStatusPhoto,
} from "@/modules/whatsapp/qa-status";
import type { WhatsAppConnection } from "@/modules/whatsapp/types";

const QA_STATUS_ORIGIN = "https://preview.notasflexcloud.com.br";

vi.mock("@/shared/api/client", () => ({ apiRequest: vi.fn(), apiUpload: vi.fn() }));

describe("Status de teste WuzAPI", () => {
  it("não lista WuzAPI em produção nem em domínio parecido", () => {
    const conn = {
      id: 1,
      provider: "wuzapi",
      channel: "whatsapp",
      status: "CONNECTED",
    } as WhatsAppConnection;
    expect(qaStatusCandidates("https://chatbotflex.com.br", [conn])).toEqual([]);
    expect(qaStatusCandidates(QA_STATUS_ORIGIN + ".outro.example", [conn])).toEqual([]);
    expect(
      qaStatusCandidates(QA_STATUS_ORIGIN, [
        conn,
        { ...conn, status: "DISCONNECTED" },
        { ...conn, channel: "whatsapp_oficial" },
      ]),
    ).toEqual([conn]);
  });

  it("exige prova positiva e modo nativo", () => {
    expect(qaStatusAllowed({ canPublish: true, publishMode: "native" })).toBe(true);
    expect(qaStatusAllowed({ canPublish: true, publishMode: "proxy" })).toBe(false);
    expect(qaStatusAllowed({ canPublish: false, publishMode: "native" })).toBe(false);
    expect(qaStatusAllowed(null)).toBe(false);
  });

  it("consulta a capacidade sem publicar e recusa envio fora da homologação", async () => {
    await readQaStatusCapability(QA_STATUS_ORIGIN, 1);
    expect(apiRequest).toHaveBeenCalledWith("/whatsapp/1/status/test-batch", { signal: undefined });
    const file = new File(["photo"], "test.jpg", { type: "image/jpeg" });
    await expect(
      sendQaStatusPhoto("https://chatbotflex.com.br", 1, file, "teste", "request-id"),
    ).rejects.toThrow("QA_STATUS_SCOPE");
    expect(apiUpload).not.toHaveBeenCalled();
  });

  it("envia uma foto com id estável e não confunde HTTP 2xx genérico com aceite", async () => {
    vi.mocked(apiUpload)
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ accepted: 1 });
    const file = new File(["photo"], "test.jpg", { type: "image/jpeg" });
    await expect(
      sendQaStatusPhoto(QA_STATUS_ORIGIN, 1, file, " teste ", "id-estavel"),
    ).rejects.toThrow("QA_STATUS_NOT_CONFIRMED");
    await expect(
      sendQaStatusPhoto(QA_STATUS_ORIGIN, 1, file, " teste ", "id-estavel"),
    ).resolves.toBeUndefined();
    const [path, data] = vi.mocked(apiUpload).mock.lastCall!;
    expect(path).toBe("/whatsapp/1/status");
    expect(Array.from((data as FormData).keys())).toEqual(["file", "caption", "requestId"]);
    expect((data as FormData).get("requestId")).toBe("id-estavel");
  });
});

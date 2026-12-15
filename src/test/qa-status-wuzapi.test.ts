import { describe, expect, it, vi } from "vitest";
import { apiDownload, apiRequest, apiUpload } from "@/shared/api/client";
import {
  listQaStatusLibrary,
  loadQaStatusDraft,
  qaStatusAllowed,
  qaStatusCandidates,
  readQaStatusCapability,
  sendQaStatusPhoto,
} from "@/modules/whatsapp/qa-status";
import type { WhatsAppConnection } from "@/modules/whatsapp/types";

const QA_STATUS_ORIGIN = "https://preview.notasflexcloud.com.br";

vi.mock("@/shared/api/client", () => ({
  apiDownload: vi.fn(),
  apiRequest: vi.fn(),
  apiUpload: vi.fn(),
}));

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

describe("Biblioteca QA WuzAPI", () => {
  const entry = {
    id: "133df94b-8b17-4b43-9066-a12794cb47e9",
    caption: "Minha legenda",
    acceptedAt: "2026-12-15T15:00:00Z",
    expiresAt: "2026-12-16T15:00:00Z",
  };
  it("reutiliza uma foto e sua legenda sem publicar", async () => {
    vi.mocked(apiUpload).mockClear();
    vi.mocked(apiRequest).mockResolvedValueOnce({ items: [entry], hasMore: false });
    vi.mocked(apiDownload).mockResolvedValueOnce({
      blob: new Blob(["jpg"], { type: "image/jpeg" }),
      filename: null,
    });
    const list = await listQaStatusLibrary(QA_STATUS_ORIGIN, 1, 1);
    const draft = await loadQaStatusDraft(QA_STATUS_ORIGIN, 1, list.items[0]!);
    expect(draft.caption).toBe(entry.caption);
    expect(draft.file.type).toBe("image/jpeg");
    expect(apiDownload).toHaveBeenCalledWith(
      "/whatsapp/1/status/qa-library/" + entry.id + "/photo",
      { mockBlob: true },
    );
    expect(apiUpload).not.toHaveBeenCalled();
  });
  it("recusa biblioteca fora de QA e resposta com identificador inválido", async () => {
    await expect(listQaStatusLibrary("https://chatbotflex.com.br", 1, 1)).rejects.toThrow(
      "QA_STATUS_SCOPE",
    );
    vi.mocked(apiRequest).mockResolvedValueOnce({
      items: [{ ...entry, id: "invalid" }],
      hasMore: false,
    });
    await expect(listQaStatusLibrary(QA_STATUS_ORIGIN, 1, 1)).rejects.toThrow(
      "QA_STATUS_LIBRARY_INVALID",
    );
  });
  it("mantém aceite e sinaliza falha de armazenamento separadamente", async () => {
    vi.mocked(apiUpload).mockResolvedValueOnce({ accepted: 1, librarySaved: false });
    const file = new File(["photo"], "test.jpg", { type: "image/jpeg" });
    await expect(sendQaStatusPhoto(QA_STATUS_ORIGIN, 1, file, "", entry.id)).resolves.toBe(false);
  });
});

// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { QaStatusPanel } from "@/modules/whatsapp/pages/QaStatusPanel";
import {
  listQaStatusLibrary,
  loadQaStatusDraft,
  readQaStatusCapability,
  sendQaStatusPhoto,
} from "@/modules/whatsapp/qa-status";
import type { WhatsAppConnection } from "@/modules/whatsapp/types";

vi.mock("@/shared/auth/session-store", () => ({
  useSession: () => ({ user: { id: 2, companyId: 1, role: "admin" } }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock("@/modules/whatsapp/pages/StatusImage", () => ({
  StatusImage: ({ title }: { title: string }) => <img alt={title} />,
}));
vi.mock("@/modules/whatsapp/qa-status", () => ({
  listQaStatusLibrary: vi.fn(),
  loadQaStatusDraft: vi.fn(),
  normalizeStatusPhoto: vi.fn(async (file: File) => file),
  qaStatusAllowed: (proof: unknown) => Boolean(proof),
  readQaStatusCapability: vi.fn(),
  sendQaStatusPhoto: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("mostra o Status ativo e reaproveita foto e legenda antes de publicar separadamente", async () => {
  const entry = {
    id: "133df94b-8b17-4b43-9066-a12794cb47e9",
    caption: "Legenda já publicada",
    acceptedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  };
  const nextId = "efa90002-87f5-44d2-8dae-175cd2976ab4";
  vi.stubGlobal("crypto", { randomUUID: () => nextId });
  vi.mocked(listQaStatusLibrary).mockResolvedValue({ items: [entry], hasMore: false });
  vi.mocked(readQaStatusCapability).mockResolvedValue({ canPublish: true, publishMode: "native" });
  const file = new File(["photo"], "status.jpg", { type: "image/jpeg" });
  vi.mocked(loadQaStatusDraft).mockResolvedValue({ file, caption: entry.caption });
  vi.mocked(sendQaStatusPhoto).mockResolvedValue(true);
  const connection = {
    id: 1,
    name: "QA",
    provider: "wuzapi",
    status: "CONNECTED",
    channel: "whatsapp",
  } as WhatsAppConnection;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <QaStatusPanel origin="https://preview.notasflexcloud.com.br" connections={[connection]} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText(/^Ativo \(estimado\)/)).toBeTruthy();
  const reuse = await screen.findByRole("button", { name: "Reutilizar" });
  await waitFor(() => expect((reuse as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(reuse);
  await waitFor(() =>
    expect(
      (screen.getByRole("textbox", { name: "Legenda do Status de teste" }) as HTMLInputElement)
        .value,
    ).toBe(entry.caption),
  );
  expect(sendQaStatusPhoto).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Publicar foto de teste" }));
  await waitFor(() =>
    expect(sendQaStatusPhoto).toHaveBeenCalledWith(
      window.location.origin,
      1,
      file,
      entry.caption,
      nextId,
    ),
  );
});

it("abre a miniatura privada sem publicar nem preencher o rascunho", async () => {
  const item = {
    id: "133df94b-8b17-4b43-9066-a12794cb47e9",
    caption: "Foto de catálogo",
    acceptedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  };
  vi.stubGlobal("IntersectionObserver", undefined);
  const file = new File(["fixture"], "status.jpg", { type: "image/jpeg" });
  vi.mocked(listQaStatusLibrary).mockResolvedValue({ items: [item], hasMore: false });
  vi.mocked(readQaStatusCapability).mockResolvedValue({ canPublish: true, publishMode: "native" });
  vi.mocked(loadQaStatusDraft).mockResolvedValue({ file, caption: item.caption });
  const connection = {
    id: 1,
    name: "QA",
    provider: "wuzapi",
    status: "CONNECTED",
    channel: "whatsapp",
  } as WhatsAppConnection;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <QaStatusPanel origin="https://preview.notasflexcloud.com.br" connections={[connection]} />
    </QueryClientProvider>,
  );
  const open = await screen.findByRole("button", { name: "Ver foto" });
  expect(loadQaStatusDraft).not.toHaveBeenCalled();
  fireEvent.click(open);
  expect(await screen.findByRole("img", { name: "Foto salva: Foto de catálogo" })).toBeTruthy();
  expect(loadQaStatusDraft).toHaveBeenCalledWith("https://preview.notasflexcloud.com.br", 1, item);
  expect(sendQaStatusPhoto).not.toHaveBeenCalled();
  expect(
    (screen.getByRole("textbox", { name: "Legenda do Status de teste" }) as HTMLInputElement).value,
  ).toBe("");
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { StatusPublishPage } from "@/modules/whatsapp/pages/StatusPublishPage";
import { apiRequest, apiUpload } from "@/shared/api/client";
import "@/shared/i18n";

vi.mock("@/shared/api/client", () => ({
  apiRequest: vi.fn(),
  apiUpload: vi.fn(),
  apiDownload: vi.fn(),
}));

vi.mock("@/modules/whatsapp/qa-status", async (original) => {
  const module = await original<typeof import("@/modules/whatsapp/qa-status")>();
  return {
    ...module,
    qaStatusCandidates: (
      _origin: string,
      connections: Parameters<typeof module.qaStatusCandidates>[1],
    ) => module.qaStatusCandidates("https://preview.notasflexcloud.com.br", connections),
  };
});

it("uses release Status on the preview when the connection confirms that contract", async () => {
  vi.mocked(apiRequest).mockImplementation(async (path) => {
    if (path === "/whatsapp") {
      return [
        { id: 7, name: "QA", channel: "whatsapp", provider: "wuzapi", status: "CONNECTED" },
      ] as never;
    }
    if (path === "/whatsapp/7/status/test-batch") {
      return {
        connectionId: 7,
        provider: "wuzapi",
        canPublish: true,
        publishMode: "wuzapi_native_photo",
      } as never;
    }
    return {
      page: 1,
      pageSize: 12,
      entries: [],
      total: 0,
      counts: { online: 0, scheduled: 0, library: 0 },
    } as never;
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <StatusPublishPage />
    </QueryClientProvider>,
  );
  const newStatus = await screen.findByRole("button", { name: "Novo status" });
  await waitFor(() => expect(newStatus).toBeEnabled());
  fireEvent.click(newStatus);
  const consent = await screen.findByRole("checkbox", {
    name: "Publicar para o público definido na privacidade do Status desta conexão do WhatsApp.",
  });
  expect(consent).not.toBeChecked();
  expect(
    screen.queryByRole("heading", { name: "Publicar Status de teste (WuzAPI)" }),
  ).not.toBeInTheDocument();
  expect(apiUpload).not.toHaveBeenCalled();
});

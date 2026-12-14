import { expect, it, vi } from "vitest";
import { apiRequest } from "@/shared/api/client";
import { whatsappEndpoints } from "@/shared/config/endpoints";
import { updateGroupReception } from "@/modules/whatsapp/api";

vi.mock("@/shared/api/client", () => ({ apiRequest: vi.fn() }));

it("salva apenas a opção de grupos na rota dedicada", async () => {
  vi.mocked(apiRequest).mockResolvedValue({ id: 1, allowGroup: true });
  await expect(updateGroupReception(1, true)).resolves.toEqual({ id: 1, allowGroup: true });
  expect(apiRequest).toHaveBeenCalledOnce();
  expect(apiRequest).toHaveBeenCalledWith(whatsappEndpoints.detail(1) + "/group-reception", {
    method: "PUT",
    body: { allowGroup: true },
  });
});

import { expect, it, vi } from "vitest";
import { apiRequest } from "@/shared/api/client";
import { updateUserGroupVisibility } from "@/modules/users/api";
import { userEndpoints, whatsappEndpoints } from "@/shared/config/endpoints";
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

it("permite editar somente visibilidade de grupos de um usuário", async () => {
  vi.mocked(apiRequest).mockClear();
  vi.mocked(apiRequest).mockResolvedValue({ id: 4, allowGroup: true });
  await expect(updateUserGroupVisibility(4, true)).resolves.toEqual({ id: 4, allowGroup: true });
  expect(apiRequest).toHaveBeenCalledOnce();
  expect(apiRequest).toHaveBeenCalledWith(userEndpoints.detail(4) + "/group-visibility", {
    method: "PUT",
    body: { allowGroup: true },
  });
});

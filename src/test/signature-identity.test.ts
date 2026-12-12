import { it, expect } from "vitest";
import { resolveOwnSignatureName } from "../modules/tickets/attendant-selection";

it("recupera nome faltante apenas de uma identidade com o mesmo ID", () => {
  const other = { id: 22, name: "Outro atendente" };
  const own = { id: 10, name: "Thiago" };
  expect(resolveOwnSignatureName(10, "", [own], other)).toBe("Thiago");
  expect(resolveOwnSignatureName(10, " ", [], own)).toBe("Thiago");
  expect(resolveOwnSignatureName(10, "", [other], other)).toBeUndefined();
  expect(resolveOwnSignatureName(null, "", [own], own)).toBeUndefined();
});

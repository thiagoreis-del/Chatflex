import { describe, expect, it } from "vitest";
import { ticketCompanyIdentity } from "../modules/tickets/ticket-company";

describe("empresa do atendimento", () => {
  it("distingue duas empresas na mesma sessão", () => {
    const session = { companyId: 1, companyName: "Empresa da sessão" };
    expect(
      ticketCompanyIdentity({ companyId: 1, company: { id: "1", name: "Empresa A" } }, session),
    ).toEqual({ id: "1", name: "Empresa A" });
    expect(
      ticketCompanyIdentity({ companyId: 2, company: { id: 2, name: "Empresa B" } }, session),
    ).toEqual({ id: "2", name: "Empresa B" });
  });

  it("rejeita o nome de outra empresa e nunca assume a empresa da sessão", () => {
    expect(
      ticketCompanyIdentity(
        { companyId: 2, company: { id: 1, name: "Empresa errada" } },
        { companyId: 1, companyName: "Empresa da sessão" },
      ),
    ).toEqual({ id: "2", name: null });
    expect(ticketCompanyIdentity({}, { companyId: 1, companyName: "Empresa da sessão" })).toEqual({
      id: null,
      name: null,
    });
  });

  it("reaproveita o nome da sessão só quando o ID confirma a mesma empresa", () => {
    expect(
      ticketCompanyIdentity({ companyId: "3" }, { companyId: 3, companyName: " Empresa C " }),
    ).toEqual({ id: "3", name: "Empresa C" });
  });
});

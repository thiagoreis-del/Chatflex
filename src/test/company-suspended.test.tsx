import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CompanySuspended, getCompanyAccess } from "@/app/layout/CompanySuspended";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const now = Date.parse("2026-12-13T12:00:00Z");
const expired = "2026-12-10T00:00:00Z";

describe("gestão da plataforma em empresa suspensa", () => {
  it("mantém o bloqueio do admin comum sem oferecer retorno privilegiado", () => {
    expect(getCompanyAccess({ role: "company_admin", companyDueDate: expired }, now)).toEqual({
      blocked: true,
      canReturnToPlatform: false,
    });
  });

  it("oferece saída de um acesso delegado sem liberar a operação", () => {
    expect(
      getCompanyAccess({ role: "company_admin", companyActive: false, impersonated: true }, now),
    ).toEqual({ blocked: true, canReturnToPlatform: true });
  });

  it("mantém a gestão da plataforma e a operação da empresa ativa", () => {
    expect(getCompanyAccess({ role: "superadmin", companyActive: false }, now).blocked).toBe(false);
    expect(getCompanyAccess({ role: "company_admin", companyActive: true }, now).blocked).toBe(
      false,
    );
  });

  it("só dispara a ação de retorno se estiver disponível", () => {
    const onLogout = vi.fn();
    const onExit = vi.fn();
    const view = render(<CompanySuspended onLogout={onLogout} />);
    expect(screen.queryByRole("button", { name: "context.exit" })).toBeNull();
    view.rerender(<CompanySuspended onLogout={onLogout} onExit={onExit} />);
    fireEvent.click(screen.getByRole("button", { name: "context.exit" }));
    expect(onExit).toHaveBeenCalledOnce();
    expect(onLogout).not.toHaveBeenCalled();
  });
});

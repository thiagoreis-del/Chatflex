import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "@/shared/i18n";
import { apiRequest } from "@/shared/api/client";
import { clearSession, setSessionUser } from "@/shared/auth/session-store";
import { ScheduleMessageDialog } from "@/modules/tickets/components/ScheduleMessageDialog";
import { localScheduleDate } from "@/modules/tickets/schedules";
import type { Ticket } from "@/modules/tickets/types";

vi.mock("@/shared/api/client", () => ({ apiRequest: vi.fn() }));
const request = vi.mocked(apiRequest);
const user = {
  id: "3",
  companyId: "7",
  name: "Ana",
  email: "",
  role: "company_admin" as const,
  permissions: [],
};
const ticket: Ticket = {
  id: 21,
  status: "open",
  contact: { id: 9, name: "Cliente", number: "5511999999999" },
  whatsapp: { id: 27, name: "ADEPAR" },
  user: null,
  queue: null,
  unreadMessages: 0,
  lastMessage: "",
  updatedAt: "",
};
const clients: QueryClient[] = [];
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  render(
    <QueryClientProvider client={client}>
      <ScheduleMessageDialog ticket={ticket} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  setSessionUser(user);
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  clearSession();
  request.mockReset();
});

it("loads only on opening and re-reads created, edited and deleted messages", async () => {
  const rows: {
    id: number;
    body: string;
    sendAt: string;
    companyId: number;
    contactId: number;
    status: string;
  }[] = [];
  request.mockImplementation(async (path, options) => {
    if (options?.method === "POST") {
      const body = options.body as { body: string; sendAt: string };
      const row = { id: 11, ...body, companyId: 7, contactId: 9, status: "PENDENTE" };
      rows.push(row);
      return row;
    }
    if (options?.method === "PUT") {
      const body = options.body as { body: string; sendAt: string };
      const row = rows[0];
      if (!row) throw new Error("Missing schedule");
      Object.assign(row, body);
      return row;
    }
    if (options?.method === "DELETE") {
      rows.splice(0);
      return { message: "Schedule deleted" };
    }
    if (path === "/schedules/11") return { ...rows[0] };
    return { schedules: rows.map((row) => ({ ...row })), hasMore: false };
  });
  mount();
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Agendamentos" }));
  const date = new Date(Date.now() + 10 * 60_000);
  date.setSeconds(0, 0);
  fireEvent.change(await screen.findByLabelText("Mensagem"), {
    target: { value: "Confirmar consulta" },
  });
  fireEvent.change(screen.getByLabelText("Data e hora"), {
    target: { value: localScheduleDate(date) },
  });
  fireEvent.click(screen.getByRole("button", { name: "Agendar mensagem" }));
  await screen.findByText("Confirmar consulta");
  await waitFor(() =>
    expect(request.mock.calls.filter(([, opts]) => opts?.method === "POST")).toHaveLength(1),
  );
  fireEvent.click(screen.getByRole("button", { name: "Editar agendamento" }));
  fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "Consulta remarcada" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
  await screen.findByText("Consulta remarcada");
  fireEvent.click(screen.getByRole("button", { name: "Excluir agendamento" }));
  const confirmation = await screen.findByRole("alertdialog");
  fireEvent.click(within(confirmation).getByRole("button", { name: "Excluir agendamento" }));
  await waitFor(() => expect(rows).toHaveLength(0));
  await waitFor(() => expect(screen.queryByText("Consulta remarcada")).toBeNull());
});

it("keeps mutation controls unavailable after a failed list request", async () => {
  request.mockRejectedValue(new Error("Unavailable"));
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Agendamentos" }));
  await screen.findByRole("alert");
  expect(screen.queryByRole("button", { name: "Agendar mensagem" })).toBeNull();
  expect(request.mock.calls.every(([, options]) => !options?.method)).toBe(true);
});

it("retains the message when the server refuses creation", async () => {
  request
    .mockResolvedValueOnce({ schedules: [], hasMore: false })
    .mockRejectedValueOnce(new Error("Rejected"));
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Agendamentos" }));
  fireEvent.change(await screen.findByLabelText("Mensagem"), {
    target: { value: "Não perder texto" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Agendar mensagem" }));
  await screen.findByRole("alert");
  expect(screen.getByLabelText("Mensagem")).toHaveValue("Não perder texto");
});

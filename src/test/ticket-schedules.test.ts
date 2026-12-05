import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api/client";
import { clearSession, setSessionUser } from "@/shared/auth/session-store";
import {
  createSchedule,
  deleteSchedule,
  editSchedule,
  schedulesQuery,
} from "@/modules/tickets/schedules-api";
import {
  isPendingSchedule,
  localScheduleDate,
  scheduleInputSchema,
} from "@/modules/tickets/schedules";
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
  user: { id: 5, name: "Bruna" },
  queue: { id: 4, name: "Vendas", color: "" },
  unreadMessages: 0,
  lastMessage: "",
  updatedAt: "",
};
const input = { body: "Mensagem agendada", sendAt: "2027-01-10T15:00:00.000Z" };
const schedule = { id: 11, ...input, companyId: 7, contactId: 9, status: "PENDENTE", sentAt: null };
beforeEach(() => {
  setSessionUser(user);
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-05T22:00:00Z"));
});
afterEach(() => {
  clearSession();
  request.mockReset();
  vi.restoreAllMocks();
});

describe("individual schedule rules", () => {
  it("requires nonblank messages", () => {
    expect(
      scheduleInputSchema().safeParse({ body: "  ", sendAt: "2027-01-10T12:00" }).success,
    ).toBe(false);
  });
  it("rejects past dates and calendar rollover", () => {
    for (const sendAt of ["2026-01-01T12:00", "2027-02-30T12:00"]) {
      expect(scheduleInputSchema().safeParse({ body: "Olá", sendAt }).success).toBe(false);
    }
  });
  it("converts device local time into an explicit instant", () => {
    const date = new Date("2027-01-10T15:00:00.000Z");
    expect(scheduleInputSchema().parse({ body: " Olá ", sendAt: localScheduleDate(date) })).toEqual(
      { body: "Olá", sendAt: date.toISOString() },
    );
  });
  it("rechecks the current clock after opening the form", () => {
    const schema = scheduleInputSchema();
    vi.mocked(Date.now).mockReturnValue(Date.parse("2028-01-01T00:00:00Z"));
    expect(schema.safeParse({ body: "Olá", sendAt: "2027-01-10T12:00" }).success).toBe(false);
  });
  it("allows changes only while pending and not sent", () => {
    expect(isPendingSchedule(schedule)).toBe(true);
    expect(isPendingSchedule({ ...schedule, status: "AGENDADA" })).toBe(false);
    expect(isPendingSchedule({ ...schedule, sentAt: input.sendAt })).toBe(false);
  });
});

describe("verified /schedules contract", () => {
  it("creates one delivery using the conversation connection, queue and owner", async () => {
    request.mockResolvedValueOnce(schedule);
    await createSchedule(ticket, input);
    expect(request).toHaveBeenCalledWith("/schedules", {
      method: "POST",
      body: {
        ...input,
        contactId: 9,
        userId: 3,
        whatsappId: 27,
        ticketUserId: 5,
        queueId: 4,
        openTicket: "enabled",
        statusTicket: "open",
        intervalo: 1,
        valorIntervalo: 0,
        enviarQuantasVezes: 1,
        tipoDias: 4,
        contadorEnvio: 0,
        assinar: false,
      },
    });
  });
  it("does not guess a connection or send expired dates", async () => {
    await expect(createSchedule({ ...ticket, whatsapp: null }, input)).rejects.toThrow();
    await expect(
      createSchedule(ticket, { ...input, sendAt: "2026-01-01T00:00:00.000Z" }),
    ).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
  it("loads every contact page in a session-partitioned query", async () => {
    request
      .mockResolvedValueOnce({ schedules: [schedule], hasMore: true })
      .mockResolvedValueOnce({ schedules: [{ ...schedule, id: 12 }], hasMore: false });
    const q = schedulesQuery(9);
    expect(q.queryKey).toEqual(["company", "schedules", "7", "3", 9]);
    const client = new QueryClient();
    expect(await client.fetchQuery(q)).toHaveLength(2);
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      "/schedules?contactId=9&pageNumber=1",
      "/schedules?contactId=9&pageNumber=2",
    ]);
    client.clear();
  });
  it("rejects another tenant or contact rather than caching their rows", async () => {
    for (const row of [
      { ...schedule, companyId: 8 },
      { ...schedule, contactId: 10 },
    ]) {
      request.mockResolvedValueOnce({ schedules: [row], hasMore: false });
      const client = new QueryClient();
      await expect(client.fetchQuery(schedulesQuery(9))).rejects.toThrow("SCHEDULE_SCOPE_MISMATCH");
      client.clear();
    }
  });
  it("rejects a response received after session switch", async () => {
    request.mockImplementationOnce(async () => {
      setSessionUser({ ...user, companyId: "8" });
      return { schedules: [schedule], hasMore: false };
    });
    const client = new QueryClient();
    await expect(client.fetchQuery(schedulesQuery(9))).rejects.toThrow("SESSION_CHANGED");
    client.clear();
  });
  it("rechecks pending state before editing and sends only text/date", async () => {
    request.mockResolvedValueOnce(schedule).mockResolvedValueOnce({ ...schedule, body: "Editada" });
    await editSchedule(schedule, { ...input, body: "Editada" });
    expect(request.mock.calls.map(([path, options]) => [path, options?.method ?? "GET"])).toEqual([
      ["/schedules/11", "GET"],
      ["/schedules/11", "PUT"],
    ]);
    expect(request).toHaveBeenLastCalledWith("/schedules/11", {
      method: "PUT",
      body: { ...input, body: "Editada" },
    });
  });
  it("prevents edits and deletes by attendants", async () => {
    setSessionUser({ ...user, role: "agent" });
    await expect(editSchedule(schedule, input)).rejects.toThrow();
    await expect(deleteSchedule(schedule)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
  it("does not delete a message already queued for delivery", async () => {
    request.mockResolvedValueOnce({ ...schedule, status: "AGENDADA" });
    await expect(deleteSchedule(schedule)).rejects.toThrow("SCHEDULE_NO_LONGER_PENDING");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("deletes the confirmed pending record without touching tickets or messages", async () => {
    request.mockResolvedValueOnce(schedule).mockResolvedValueOnce({ message: "Schedule deleted" });
    await deleteSchedule(schedule);
    expect(request.mock.calls.map(([path]) => path)).toEqual(["/schedules/11", "/schedules/11"]);
    expect(request).toHaveBeenLastCalledWith("/schedules/11", { method: "DELETE" });
  });
});

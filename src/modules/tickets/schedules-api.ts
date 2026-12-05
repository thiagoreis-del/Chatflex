import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api/client";
import { sessionCacheScope } from "@/shared/api/query-keys";
import { scheduleEndpoints as ep, withQuery } from "@/shared/config/endpoints";
import { sessionStore } from "@/shared/auth/session-store";
import type { Ticket } from "./types";
import { isPendingSchedule, scheduleSchema, type Schedule, type ScheduleInput } from "./schedules";

const pageSchema = z.object({ schedules: z.array(scheduleSchema), hasMore: z.boolean() });
const writeSchema = z.object({
  body: z.string().trim().min(1),
  sendAt: z.iso.datetime().refine((date) => Date.parse(date) > Date.now()),
});

function sessionScope() {
  const session = sessionStore.get();
  if (session.status !== "authenticated" || !session.user) throw new Error("SESSION_REQUIRED");
  return session.user;
}

function checkScope(companyId: string, actor: string) {
  const user = sessionScope();
  if (user.companyId !== companyId || user.id !== actor) throw new Error("SESSION_CHANGED");
}

function checkSchedule(value: unknown, companyId: string, contactId: number): Schedule {
  const schedule = scheduleSchema.parse(value);
  if (String(schedule.companyId) !== companyId || schedule.contactId !== contactId) {
    throw new Error("SCHEDULE_SCOPE_MISMATCH");
  }
  return schedule;
}

export const schedulesQuery = (contactId: number) => {
  const [companyId, actor] = sessionCacheScope();
  return queryOptions({
    queryKey: ["company", "schedules", companyId, actor, contactId],
    queryFn: async ({ signal }): Promise<Schedule[]> => {
      checkScope(companyId, actor);
      const all = new Map<number, Schedule>();
      for (let pageNumber = 1; ; pageNumber += 1) {
        const result = pageSchema.parse(
          await apiRequest(withQuery(ep.list, { contactId, pageNumber }), { signal }),
        );
        checkScope(companyId, actor);
        const previousSize = all.size;
        for (const value of result.schedules) {
          const schedule = checkSchedule(value, companyId, contactId);
          all.set(schedule.id, schedule);
        }
        if (!result.hasMore) return [...all.values()];
        if (all.size === previousSize) throw new Error("SCHEDULE_PAGINATION_STALLED");
      }
    },
    retry: false,
    staleTime: 0,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
};

export async function createSchedule(ticket: Ticket, input: ScheduleInput): Promise<Schedule> {
  const user = sessionScope();
  const validated = writeSchema.parse(input);
  if (!ticket.whatsapp?.id) throw new Error("SCHEDULE_CONNECTION_REQUIRED");
  const value = await apiRequest(ep.list, {
    method: "POST",
    body: {
      ...validated,
      contactId: ticket.contact.id,
      userId: Number(user.id),
      whatsappId: ticket.whatsapp.id,
      openTicket: "enabled",
      statusTicket: ticket.status,
      ...(ticket.user ? { ticketUserId: ticket.user.id } : {}),
      ...(ticket.queue ? { queueId: ticket.queue.id } : {}),
      intervalo: 1,
      valorIntervalo: 0,
      enviarQuantasVezes: 1,
      tipoDias: 4,
      contadorEnvio: 0,
      assinar: false,
    },
  });
  checkScope(user.companyId, user.id);
  return checkSchedule(value, user.companyId, ticket.contact.id);
}

export async function editSchedule(schedule: Schedule, input: ScheduleInput): Promise<Schedule> {
  const user = sessionScope();
  const validated = writeSchema.parse(input);
  checkSchedule(schedule, user.companyId, schedule.contactId);
  if (user.role === "agent" || !isPendingSchedule(schedule))
    throw new Error("SCHEDULE_EDIT_FORBIDDEN");
  // Read the full canonical record; send only editable text/date, preserving hidden settings.
  const current = checkSchedule(
    await apiRequest(ep.detail(schedule.id)),
    user.companyId,
    schedule.contactId,
  );
  checkScope(user.companyId, user.id);
  if (current.id !== schedule.id || !isPendingSchedule(current))
    throw new Error("SCHEDULE_NO_LONGER_PENDING");
  const value = await apiRequest(ep.detail(schedule.id), { method: "PUT", body: validated });
  checkScope(user.companyId, user.id);
  return checkSchedule(value, user.companyId, schedule.contactId);
}

export async function deleteSchedule(schedule: Schedule): Promise<void> {
  const user = sessionScope();
  checkSchedule(schedule, user.companyId, schedule.contactId);
  if (user.role === "agent" || !isPendingSchedule(schedule))
    throw new Error("SCHEDULE_DELETE_FORBIDDEN");
  const current = checkSchedule(
    await apiRequest(ep.detail(schedule.id)),
    user.companyId,
    schedule.contactId,
  );
  checkScope(user.companyId, user.id);
  if (current.id !== schedule.id || !isPendingSchedule(current))
    throw new Error("SCHEDULE_NO_LONGER_PENDING");
  await apiRequest(ep.detail(schedule.id), { method: "DELETE" });
  checkScope(user.companyId, user.id);
}

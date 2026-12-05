import { z } from "zod";

export const scheduleSchema = z
  .object({
    id: z.number().int().positive(),
    body: z.string(),
    sendAt: z.string().refine((date) => Number.isFinite(Date.parse(date))),
    sentAt: z.string().nullable().optional(),
    status: z.string(),
    contactId: z.number().int().positive(),
    companyId: z.number().int().positive(),
    whatsappId: z.number().nullable().optional(),
    mediaName: z.string().nullable().optional(),
  })
  .passthrough();

export type Schedule = z.infer<typeof scheduleSchema>;
export interface ScheduleInput {
  body: string;
  sendAt: string;
}

export function localScheduleDate(date: Date): string {
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function scheduleInputSchema(now?: number) {
  return z.object({
    body: z.string().trim().min(1),
    sendAt: z
      .string()
      .refine((value) => {
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
        const date = new Date(value);
        return localScheduleDate(date) === value && date.getTime() > (now ?? Date.now());
      })
      .transform((value) => new Date(value).toISOString()),
  });
}

export function isPendingSchedule(schedule: Schedule): boolean {
  return schedule.status === "PENDENTE" && !schedule.sentAt;
}

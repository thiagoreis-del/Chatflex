type ScheduleWithAuthor = { user?: { name?: string | null } | null };

export function scheduleAuthorName(schedule: ScheduleWithAuthor): string {
  return schedule.user?.name?.trim() || "Não identificado";
}

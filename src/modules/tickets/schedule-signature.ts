export function scheduleSignature(
  sessionId: string | number | undefined,
  assignedId: number | undefined,
  editing: boolean,
) {
  const userId = Number(sessionId);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new Error("Sessão inválida.");
  // An administrator editing a schedule must not replace its creator.
  return {
    ...(editing ? {} : { userId }),
    ticketUserId: assignedId ?? null,
    assinar: true,
  };
}

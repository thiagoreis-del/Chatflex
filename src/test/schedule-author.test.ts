import { expect, it } from "vitest";
import { scheduleAuthorName } from "@/modules/tickets/schedule-author";

it("mostra o autor registrado e não o atendente atribuído ao ticket", () => {
  const schedule = { user: { name: " Ana " }, ticketUser: { name: "Bruno" } };
  expect(scheduleAuthorName(schedule)).toBe("Ana");
});

it("não atribui um autor a agendamentos antigos sem registro", () => {
  expect(scheduleAuthorName({ user: null })).toBe("Não identificado");
  expect(scheduleAuthorName({ user: { name: "   " } })).toBe("Não identificado");
});

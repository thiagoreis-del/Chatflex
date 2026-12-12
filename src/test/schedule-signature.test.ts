import { expect, it } from "vitest";
import { scheduleSignature } from "../modules/tickets/schedule-signature";

it("separa autor e responsável e preserva o autor ao editar", () => {
  expect(scheduleSignature("7", 8, false)).toEqual({ userId: 7, ticketUserId: 8, assinar: true });
  expect(scheduleSignature(7, undefined, false)).toEqual({
    userId: 7,
    ticketUserId: null,
    assinar: true,
  });
  expect(scheduleSignature(9, 8, true)).not.toHaveProperty("userId");
  expect(() => scheduleSignature(undefined, 8, false)).toThrow();
});

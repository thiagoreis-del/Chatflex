import { describe, expect, it } from "vitest";
import {
  connectedSenders,
  matchesSenderTicket,
  selectedSender,
} from "../modules/tickets/send-connection";
import type { Ticket } from "../modules/tickets/types";
import type { WhatsAppConnection } from "../modules/whatsapp/types";

const first = {
  id: 1,
  name: "NotasFlex",
  status: "CONNECTED",
  isDefault: true,
} as const;
const second = { ...first, id: 2, name: "Anvat", isDefault: false };
const offline = { ...second, status: "DISCONNECTED" } as const;

const ticket: Ticket = {
  id: 11,
  companyId: 3,
  status: "open",
  lastMessage: "",
  updatedAt: "",
  unreadMessages: 0,
  contact: { id: 17, name: "Contato de teste", number: "5550100" },
  whatsapp: { id: 2, name: "Anvat" },
  queue: null,
  user: null,
};

describe("escolha do remetente WhatsApp", () => {
  it("não escolhe a conexão padrão quando há duas ou mais", () => {
    expect(selectedSender([first, second], "")).toBeUndefined();
    expect(selectedSender([first, offline], "")).toBeUndefined();
    expect(selectedSender([first, second], "2")).toBe(second);
  });
  it("usa a única conexão quando conectada e nunca recai em outra se a escolhida sumir", () => {
    expect(selectedSender([first], "")).toBe(first);
    expect(selectedSender([offline], "")).toBeUndefined();
    expect(selectedSender([first], "2")).toBeUndefined();
  });
  it("ignora IDs inválidos, outros canais e desconectadas", () => {
    const candidates: WhatsAppConnection[] = [
      offline,
      { ...first, id: -1 },
      { ...first, channel: "telegram" },
      second,
    ];
    expect(connectedSenders(candidates)).toEqual([second]);
  });
  it("só aceita ticket ativo do mesmo contato, empresa e WhatsApp", () => {
    expect(matchesSenderTicket(ticket, 17, "3", 2)).toBe(true);
    expect(matchesSenderTicket(ticket, 17, "4", 2)).toBe(false);
    expect(matchesSenderTicket(ticket, 20, "3", 2)).toBe(false);
    expect(matchesSenderTicket(ticket, 17, "3", 1)).toBe(false);
    expect(matchesSenderTicket({ ...ticket, status: "closed" }, 17, "3", 2)).toBe(false);
    expect(matchesSenderTicket({ ...ticket, companyId: undefined }, 17, "3", 2)).toBe(false);
    expect(matchesSenderTicket({ ...ticket, isGroup: true }, 17, "3", 2)).toBe(false);
  });
});

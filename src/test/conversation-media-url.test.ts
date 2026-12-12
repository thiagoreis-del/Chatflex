import { describe, expect, it } from "vitest";
import { resolveConversationMediaUrl } from "@/modules/tickets/conversation-media-url";

const api = "https://api-qa.example.test/api";
describe("origem de mídia da conversa", () => {
  it("carrega imagens e áudios relativos pela origem da API", () => {
    expect(resolveConversationMediaUrl("/public/company1/foto.jpg", api)).toBe(
      "https://api-qa.example.test/public/company1/foto.jpg",
    );
    expect(resolveConversationMediaUrl("/public/company1/voz.ogg?v=1", api)).toBe(
      "https://api-qa.example.test/public/company1/voz.ogg?v=1",
    );
  });
  it("mantém URLs absolutas e outros caminhos", () => {
    expect(
      resolveConversationMediaUrl("https://storage.example.test/foto.jpg?token=test", api),
    ).toBe("https://storage.example.test/foto.jpg?token=test");
    expect(resolveConversationMediaUrl("/assets/voice.ogg", api)).toBe("/assets/voice.ogg");
    expect(resolveConversationMediaUrl("/public/company1/%2e%2e/company2/foto.jpg", api)).toBe(
      "/public/company1/%2e%2e/company2/foto.jpg",
    );
  });
});

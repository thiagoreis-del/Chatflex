import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConnectionQrCode } from "@/modules/whatsapp/components/ConnectionQrCode";

const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lFsAAAAASUVORK5CYII=";
const renderQr = (value: string) =>
  renderToStaticMarkup(<ConnectionQrCode value={value} label="QR de conexão" />);

describe("QR de conexão", () => {
  it("mantém a imagem PNG original da WuzAPI", () => {
    expect(renderQr(png)).toContain(`src="${png}"`);
    expect(renderQr(png)).not.toContain("<svg");
  });
  it("renderiza o texto de pareamento do Baileys como QR", () => {
    expect(renderQr("fixture,not-a-real-pairing-token")).toContain("<svg");
    expect(renderQr("fixture,not-a-real-pairing-token")).not.toContain("<img");
  });
  it("ignora imagens malformadas e tipos inesperados", () => {
    expect(renderQr("data:image/svg+xml;base64,PHN2Zz4=")).toBe("");
    expect(renderQr("data:image/png;base64,invalid")).toBe("");
  });
});

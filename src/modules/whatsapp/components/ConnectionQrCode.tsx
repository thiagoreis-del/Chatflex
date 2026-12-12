import { QRCodeSVG } from "qrcode.react";

const pngDataUrl = /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/i;

/** WuzAPI sends a complete QR image; Baileys sends the pairing payload. */
export function ConnectionQrCode({ value, label }: { value: string; label: string }) {
  const raw = value.trim();
  if (!raw) return null;
  if (/^data:/i.test(raw)) {
    if (raw.length > 1_048_576 || !pngDataUrl.test(raw)) return null;
    return (
      <img src={raw} alt={label} width={240} height={240} className="size-60 object-contain" />
    );
  }
  return (
    <QRCodeSVG
      value={raw}
      size={240}
      level="L"
      marginSize={4}
      bgColor="#ffffff"
      fgColor="#000000"
      aria-label={label}
    />
  );
}

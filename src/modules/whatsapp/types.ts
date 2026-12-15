export type WhatsAppStatus =
  "CONNECTED" | "DISCONNECTED" | "qrcode" | "OPENING" | "PAIRING" | "PENDING" | "TIMEOUT";

export interface WhatsAppConnection {
  id: number;
  name: string;
  status: WhatsAppStatus;
  qrcode?: string | null;
  number?: string | null;
  isDefault: boolean;
  greetingMessage?: string | null;
  channel?: string;
  provider?: string;
  updatedAt?: string;
  allowGroup?: boolean;
}

export interface MetaOAuthStart {
  url: string;
}

export interface WhatsAppInput {
  provider?: "beta" | "wuzapi";
  name: string;
  isDefault: boolean;
  greetingMessage: string;
}

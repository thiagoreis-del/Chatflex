export interface Contact {
  id: number;
  name: string;
  number: string;
  profilePicUrl?: string | null;
  email?: string | null;
  tags?: string[];
  extraInfo?: Array<{ id?: number; name: string; value: string }>;
  whatsapp?: { id: number; name: string } | null;
  isGroup?: boolean | undefined;
  active?: boolean;
  channel?: string;
  defaultUserId?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ContactInput {
  name: string;
  number: string;
  email: string;
  tags: string[];
  defaultUserId?: number | null;
}

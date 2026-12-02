import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { sessionStore } from "@/shared/auth/session-store";
import { allCompanyUsersQuery } from "@/modules/users/api";
import { createContact, updateContact } from "../api";
import { isValidNumber, normalizeNumber } from "../import";
import type { Contact, ContactInput } from "../types";

export function ContactFormDialog({
  value,
  existing = [],
  onClose,
  onSaved,
}: {
  value: Contact | "new";
  existing?: Contact[];
  onClose: () => void;
  onSaved: () => unknown;
}) {
  const { t } = useTranslation("contacts");
  const editing = value !== "new" ? value : null;
  const currentUser = sessionStore.get().user;
  const isAdmin = currentUser?.role === "company_admin" || currentUser?.role === "superadmin";
  const users = useQuery({ ...allCompanyUsersQuery(), enabled: isAdmin });
  const activeUsers = (users.data ?? []).filter((user) => !user.blocked);
  const isGroup = editing?.isGroup === true;
  const [data, setData] = useState<ContactInput>({
    name: editing?.name ?? "",
    number: editing?.number ?? "",
    email: editing?.email ?? "",
    tags: editing?.tags ?? [],
    ...(isAdmin ? { defaultUserId: editing?.defaultUserId ?? null } : {}),
  });
  const [tagsText, setTagsText] = useState((editing?.tags ?? []).join(", "));
  const [errors, setErrors] = useState({ name: false, number: false, email: false });
  const [duplicate, setDuplicate] = useState<Contact | null>(null);

  const payload = (): ContactInput => {
    if (isAdmin) return data;
    const { defaultUserId: _forbidden, ...safe } = data;
    return safe;
  };

  const save = useMutation({
    mutationFn: () => {
      const body = payload();
      if (!editing) return createContact(body);
      if (isGroup && !body.number.trim()) {
        const { number: _omit, ...rest } = body;
        const keep = editing.number?.trim();
        return updateContact(editing.id, (keep ? { ...rest, number: keep } : rest) as ContactInput);
      }
      return updateContact(editing.id, body);
    },
    onSuccess: () => {
      toast.success(t("toast.saved"));
      void onSaved();
      onClose();
    },
    onError: () => toast.error(t("toast.error")),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const normalized = normalizeNumber(data.number);
    const next = {
      name: !data.name.trim(),
      number: !isGroup && (!data.number.trim() || !isValidNumber(data.number)),
      email: !!data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    const found =
      !isGroup && normalized
        ? existing.find(
            (contact) =>
              contact.id !== editing?.id && normalizeNumber(contact.number) === normalized,
          )
        : undefined;
    if (found) {
      setDuplicate(found);
      return;
    }
    setDuplicate(null);
    save.mutate();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{editing ? t("edit") : t("new")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="ct-name">{t("form.name")}</Label>
            <Input
              id="ct-name"
              value={data.name}
              aria-invalid={errors.name}
              onChange={(event) => setData({ ...data, name: event.target.value })}
            />
            {errors.name && <p className="text-xs text-destructive">{t("form.nameRequired")}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="ct-number">{t("form.number")}</Label>
            <Input
              id="ct-number"
              value={data.number}
              aria-invalid={errors.number}
              onChange={(event) => {
                setData({ ...data, number: event.target.value });
                setDuplicate(null);
              }}
              onBlur={() => {
                if (isGroup) return;
                const normalized = normalizeNumber(data.number);
                if (normalized) setData((current) => ({ ...current, number: normalized }));
              }}
            />
            {isGroup ? (
              <p className="text-xs text-muted-foreground">{t("form.numberGroupHint")}</p>
            ) : (
              errors.number && (
                <p className="text-xs text-destructive">
                  {data.number.trim() ? t("form.numberInvalid") : t("form.numberRequired")}
                </p>
              )
            )}
            {duplicate && (
              <p className="text-xs text-destructive">
                {t("form.duplicate", { name: duplicate.name })}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="ct-email">{t("form.email")}</Label>
            <Input
              id="ct-email"
              type="email"
              value={data.email}
              aria-invalid={errors.email}
              onChange={(event) => setData({ ...data, email: event.target.value })}
            />
            {errors.email && <p className="text-xs text-destructive">{t("form.emailInvalid")}</p>}
          </div>
          {isAdmin && (
            <div className="space-y-2">
              <Label htmlFor="ct-owner">Atendente responsável</Label>
              <Select
                value={data.defaultUserId == null ? "none" : String(data.defaultUserId)}
                onValueChange={(value) =>
                  setData({ ...data, defaultUserId: value === "none" ? null : Number(value) })
                }
              >
                <SelectTrigger id="ct-owner">
                  <SelectValue placeholder="Sem atendente fixo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem atendente fixo</SelectItem>
                  {activeUsers.map((user) => (
                    <SelectItem key={user.id} value={String(user.id)}>
                      {user.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {users.isError && (
                <p className="text-xs text-destructive">Não foi possível carregar os atendentes.</p>
              )}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="ct-tags">{t("form.tags")}</Label>
            <Input
              id="ct-tags"
              value={tagsText}
              onChange={(event) => {
                setTagsText(event.target.value);
                setData({
                  ...data,
                  tags: event.target.value
                    .split(",")
                    .map((item) => item.trim())
                    .filter(Boolean),
                });
              }}
            />
            <p className="text-xs text-muted-foreground">{t("form.tagsHint")}</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("actions.cancel")}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {t("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

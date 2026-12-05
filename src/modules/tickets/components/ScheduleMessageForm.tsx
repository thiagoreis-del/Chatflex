import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { CalendarClock, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  localScheduleDate,
  scheduleInputSchema,
  type Schedule,
  type ScheduleInput,
} from "../schedules";

export interface ScheduleMessageFormProps {
  editing: Schedule | null;
  busy: boolean;
  onSave: (input: ScheduleInput) => Promise<void>;
  onCancel: () => void;
}

export function ScheduleMessageForm({ editing, busy, onSave, onCancel }: ScheduleMessageFormProps) {
  const { t } = useTranslation("tickets");
  const form = useForm<ScheduleInput>({
    resolver: zodResolver(scheduleInputSchema()),
    defaultValues: {
      body: editing?.body ?? "",
      sendAt: localScheduleDate(
        editing ? new Date(editing.sendAt) : new Date(Date.now() + 5 * 60_000),
      ),
    },
  });
  return (
    <form className="space-y-4 border-t pt-4" onSubmit={form.handleSubmit(onSave)}>
      <div className="space-y-2">
        <Label htmlFor="schedule-body">{t("scheduling.message")}</Label>
        <Textarea
          id="schedule-body"
          rows={3}
          disabled={busy}
          aria-invalid={!!form.formState.errors.body}
          {...form.register("body")}
        />
        {form.formState.errors.body && (
          <p role="alert" className="text-sm text-destructive">
            {t("scheduling.bodyRequired")}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="schedule-date">{t("scheduling.date")}</Label>
        <Input
          id="schedule-date"
          type="datetime-local"
          disabled={busy}
          aria-invalid={!!form.formState.errors.sendAt}
          {...form.register("sendAt")}
        />
        {form.formState.errors.sendAt && (
          <p role="alert" className="text-sm text-destructive">
            {t("scheduling.futureRequired")}
          </p>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {editing && (
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            <X className="size-4" />
            {t("scheduling.cancelEdit")}
          </Button>
        )}
        <Button type="submit" disabled={busy || form.formState.isSubmitting}>
          {editing ? <Save className="size-4" /> : <CalendarClock className="size-4" />}
          {t(busy ? "scheduling.saving" : editing ? "scheduling.save" : "scheduling.create")}
        </Button>
      </div>
    </form>
  );
}

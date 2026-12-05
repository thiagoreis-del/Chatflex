import { useTranslation } from "react-i18next";
import { Clock, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isPendingSchedule, type Schedule } from "../schedules";

export interface ScheduleMessageListProps {
  schedules: Schedule[];
  canEdit: boolean;
  busy: boolean;
  onEdit: (schedule: Schedule) => void;
  onRemove: (schedule: Schedule) => void;
}

export function ScheduleMessageList({
  schedules,
  canEdit,
  busy,
  onEdit,
  onRemove,
}: ScheduleMessageListProps) {
  const { t, i18n } = useTranslation("tickets");
  if (!schedules.length)
    return <p className="py-4 text-sm text-muted-foreground">{t("scheduling.empty")}</p>;
  return (
    <ul className="max-h-60 space-y-2 overflow-y-auto" aria-label={t("scheduling.list")}>
      {schedules.map((schedule) => (
        <li key={schedule.id} className="space-y-2 rounded-md border p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 whitespace-pre-wrap break-words text-sm">{schedule.body}</p>
            {canEdit && isPendingSchedule(schedule) && (
              <div className="flex shrink-0">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title={t("scheduling.edit")}
                  aria-label={t("scheduling.edit")}
                  disabled={busy}
                  onClick={() => onEdit(schedule)}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title={t("scheduling.remove")}
                  aria-label={t("scheduling.remove")}
                  disabled={busy}
                  onClick={() => onRemove(schedule)}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            )}
          </div>
          {schedule.mediaName && (
            <p className="break-all text-xs text-muted-foreground">{schedule.mediaName}</p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Clock className="size-3" aria-hidden />
            <time dateTime={schedule.sendAt}>
              {new Date(schedule.sendAt).toLocaleString(i18n.language)}
            </time>
            <span
              className={cn(
                "rounded px-2 py-1",
                isPendingSchedule(schedule)
                  ? "bg-warning/10 text-warning"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {t(`scheduling.status.${schedule.status}`, { defaultValue: schedule.status })}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

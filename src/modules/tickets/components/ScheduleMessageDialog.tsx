import { CalendarClock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/shared/components/ConfirmDialog";
import { useScheduleDialog } from "../use-schedule-dialog";
import type { Ticket } from "../types";
import { ScheduleMessageForm } from "./ScheduleMessageForm";
import { ScheduleMessageList } from "./ScheduleMessageList";

export interface ScheduleMessageDialogProps {
  ticket: Ticket;
}

export function ScheduleMessageDialog({ ticket }: ScheduleMessageDialogProps) {
  const {
    t,
    query,
    open,
    setOpen,
    editing,
    setEditing,
    removeTarget,
    setRemoveTarget,
    revision,
    error,
    setError,
    canEdit,
    save,
    remove,
    busy,
    unavailable,
  } = useScheduleDialog(ticket);
  return (
    <>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label={t("scheduling.title")}
        title={t("scheduling.title")}
        onClick={() => {
          setOpen(true);
          setError("");
        }}
      >
        <CalendarClock className="size-4" />
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) {
            setOpen(value);
            setEditing(null);
            setError("");
          }
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("scheduling.title")}</DialogTitle>
            <DialogDescription>{ticket.contact.name}</DialogDescription>
          </DialogHeader>
          {query.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : query.isError ? (
            <div role="alert" className="space-y-3 text-sm">
              <p>{t(unavailable ? "scheduling.unavailable" : "scheduling.loadError")}</p>
              <Button variant="outline" onClick={() => void query.refetch()}>
                <RefreshCw className="size-4" />
                {t("scheduling.retry")}
              </Button>
            </div>
          ) : (
            <>
              <ScheduleMessageList
                schedules={query.data}
                canEdit={canEdit}
                busy={busy}
                onEdit={(schedule) => {
                  setEditing(schedule);
                  setError("");
                }}
                onRemove={setRemoveTarget}
              />
              {ticket.whatsapp?.id || editing ? (
                <ScheduleMessageForm
                  key={`${revision}:${editing?.id ?? "new"}`}
                  editing={editing}
                  busy={busy}
                  onSave={async (input) => {
                    await save.mutateAsync(input).catch(() => undefined);
                  }}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <p role="alert" className="text-sm text-muted-foreground">
                  {t("scheduling.noConnection")}
                </p>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!removeTarget}
        onOpenChange={(value) => {
          if (!value) setRemoveTarget(null);
        }}
        title={t("scheduling.removeTitle")}
        description={t("scheduling.removeDescription")}
        confirmLabel={t("scheduling.remove")}
        onConfirm={() => {
          if (removeTarget && !busy) remove.mutate(removeTarget);
        }}
      />
    </>
  );
}

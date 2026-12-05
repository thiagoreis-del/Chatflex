import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useSession } from "@/shared/auth/session-store";
import { ApiError } from "@/shared/api/errors";
import { createSchedule, deleteSchedule, editSchedule, schedulesQuery } from "./schedules-api";
import type { Schedule, ScheduleInput } from "./schedules";
import type { Ticket } from "./types";

export function useScheduleDialog(ticket: Ticket) {
  const { t } = useTranslation("tickets");
  const session = useSession();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Schedule | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const query = useQuery({ ...schedulesQuery(ticket.contact.id), enabled: open && !!session.user });
  const canEdit = session.user?.role === "company_admin" || session.user?.role === "superadmin";
  const failure = (err: unknown) => {
    const key = err instanceof ApiError && err.status === 403 ? "forbidden" : "saveError";
    setError(t(`scheduling.${key}`));
  };
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: schedulesQuery(ticket.contact.id).queryKey });
  };
  const save = useMutation({
    mutationFn: (input: ScheduleInput) =>
      editing ? editSchedule(editing, input) : createSchedule(ticket, input),
    onSuccess: async () => {
      setEditing(null);
      setRevision((v) => v + 1);
      setError("");
      toast.success(t("scheduling.saved"));
      await refresh();
    },
    onError: failure,
  });
  const remove = useMutation({
    mutationFn: deleteSchedule,
    onSuccess: async (_data, schedule) => {
      if (editing?.id === schedule.id) {
        setEditing(null);
        setRevision((v) => v + 1);
      }
      setRemoveTarget(null);
      setError("");
      toast.success(t("scheduling.removed"));
      await refresh();
    },
    onError: failure,
  });
  return {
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
    busy: save.isPending || remove.isPending,
    unavailable: query.error instanceof ApiError && query.error.status === 404,
  };
}

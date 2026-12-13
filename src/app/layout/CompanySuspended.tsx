import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { AuthenticatedUser } from "@/shared/auth/types";

type CompanyAccessContext = Pick<
  AuthenticatedUser,
  "role" | "companyActive" | "companyDueDate" | "impersonated"
>;

export function trialDaysLeft(due?: string | null, now = Date.now()) {
  if (!due) return null;
  return Math.ceil((new Date(due).getTime() - now) / 86400000);
}

export function getCompanyAccess(user?: CompanyAccessContext | null, now = Date.now()) {
  const daysLeft = trialDaysLeft(user?.companyDueDate, now);
  const inCompany = Boolean(user && (user.role !== "superadmin" || user.impersonated));
  const blocked =
    inCompany && (user?.companyActive === false || (daysLeft !== null && daysLeft < 0));
  return {
    blocked,
    // This is only an exit action. The API still verifies and restores the
    // original platform session; this flag does not grant access to any route.
    canReturnToPlatform: blocked && user?.impersonated === true,
  };
}

export function CompanySuspended({
  onLogout,
  onExit,
}: {
  onLogout: () => void;
  onExit?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="max-w-md space-y-4 rounded-xl border bg-card p-8 text-center shadow-sm">
        <h1 className="text-xl font-bold">{t("trial.blockedTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("trial.blockedText")}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {onExit && <Button onClick={onExit}>{t("context.exit")}</Button>}
          <Button variant="outline" onClick={onLogout}>
            {t("trial.logout")}
          </Button>
        </div>
      </div>
    </div>
  );
}

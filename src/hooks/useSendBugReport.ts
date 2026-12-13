import { t } from "@lingui/core/macro";
import { toast } from "@/lib/shell-toast";
import { useNavigate } from "@tanstack/react-router";
import { useSentryConsent } from "@/hooks/useSentryConsent";
import { openSentryBugReport } from "@/lib/sentry";

export function useSendBugReport() {
  const hasConsent = useSentryConsent();
  const navigate = useNavigate();

  const sendBugReport = () => {
    if (!hasConsent) {
      toast.warning(t`Cookie consent required`, {
        description: t`You need to accept cookies to send an error report.`,
        action: {
          label: t`Open cookies`,
          onClick: () => navigate({ to: "/cookies" }),
        },
        duration: 6000,
      });
      return;
    }

    try {
      if (typeof openSentryBugReport === "function") {
        openSentryBugReport();
        return;
      }
      toast.error(t`Could not send error report.`);
    } catch (e) {
      console.error("Failed to open Sentry bug report", e);
      toast.error(t`Could not send error report.`);
    }
  };

  return sendBugReport;
}

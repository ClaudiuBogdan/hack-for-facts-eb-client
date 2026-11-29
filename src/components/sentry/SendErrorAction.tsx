import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Bug } from "lucide-react";
import { t } from "@lingui/core/macro";
import { ReactElement } from "react";
import { useSendBugReport } from "@/hooks/useSendBugReport";
import { TELEMETRY_OFF } from "@/lib/telemetry-switch";

export function SendErrorAction(): ReactElement | null {
  const sendBugReport = useSendBugReport();
  // TEL-001: no error reports while telemetry is off: the item would claim a report it cannot send.
  if (TELEMETRY_OFF) return null;
  return (
    <DropdownMenuItem
      onSelect={() => {
        sendBugReport();
      }}
    >
      <Bug className="h-4 w-4" />
      <span>{t`Report bug`}</span>
    </DropdownMenuItem>
  );
}



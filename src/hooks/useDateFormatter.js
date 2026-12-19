import { useCallback, useMemo } from "react";
import { useOrgSettings } from "../context/useOrgSettings";
import { formatDate, resolveDatePreferences } from "../utils/dateFormat";

// Returns formatters bound to the user's date format and timezone
// (personal preference first, then the organization default).
export const useDateFormatter = () => {
  const { org, personal } = useOrgSettings();
  const preferences = useMemo(() => resolveDatePreferences(personal, org), [personal, org]);

  const date = useCallback((value) => formatDate(value, preferences), [preferences]);
  const dateTime = useCallback(
    (value) => formatDate(value, { ...preferences, withTime: true }),
    [preferences],
  );

  return { formatDate: date, formatDateTime: dateTime, ...preferences };
};

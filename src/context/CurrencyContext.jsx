import React, { createContext, useCallback, useEffect, useMemo } from "react";
import { setAppCurrency } from "../services/currency";
import { useOrgSettings } from "./useOrgSettings";

const CurrencyContext = createContext({
  currency: "NGN",
  setCurrency: () => {},
  refreshCurrency: () => {},
});

// The organization currency applies to every user and is managed in System Settings.
export const CurrencyProvider = ({ children }) => {
  const { org, setOrg, refresh } = useOrgSettings();
  const currency = org.currency || "NGN";

  useEffect(() => {
    setAppCurrency(currency);
  }, [currency]);

  const setCurrency = useCallback(
    (newCurrency) => {
      setOrg((previous) => ({ ...previous, currency: newCurrency }));
      setAppCurrency(newCurrency);
    },
    [setOrg],
  );

  const value = useMemo(
    () => ({ currency, setCurrency, refreshCurrency: refresh }),
    [currency, setCurrency, refresh],
  );

  return (
    <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>
  );
};

export default CurrencyContext;

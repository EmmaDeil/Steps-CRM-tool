import React, { createContext, useState, useEffect, useCallback } from "react";
import { apiService } from "../services/api";
import { setAppCurrency, getCurrencyConfig } from "../services/currency";
import { useAuth } from "./useAuth";

const CurrencyContext = createContext({
  currency: "NGN",
  setCurrency: () => {},
  refreshCurrency: () => {},
});

export const CurrencyProvider = ({ children }) => {
  const [currency, setCurrencyState] = useState(getCurrencyConfig().currency);
  const { isAuthenticated, user } = useAuth();

  const fetchCurrency = useCallback(async () => {
    if (!isAuthenticated || user?.role !== "Admin") return;
    try {
      const response = await apiService.get("/api/admin/system-settings");
      if (response.currency) {
        setCurrencyState(response.currency);
        setAppCurrency(response.currency);
      }
    } catch (error) {
      console.error("Failed to fetch currency settings:", error);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    fetchCurrency();
  }, [fetchCurrency]);

  const setCurrency = useCallback((newCurrency) => {
    setCurrencyState(newCurrency);
    setAppCurrency(newCurrency);
  }, []);

  return (
    <CurrencyContext.Provider
      value={{ currency, setCurrency, refreshCurrency: fetchCurrency }}
    >
      {children}
    </CurrencyContext.Provider>
  );
};

export default CurrencyContext;

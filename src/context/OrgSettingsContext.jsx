import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import PropTypes from "prop-types";
import apiService from "../services/api";
import { onRestored } from "../services/connectivity";
import { setAppCurrency } from "../services/currency";
import { useAuth } from "./useAuth";

const OrgSettingsContext = createContext(null);

const REFRESH_INTERVAL_MS = 60000;
const MAINTENANCE_EVENT = "app:maintenance";

const DEFAULT_ORG = {
  companyName: "",
  currency: "NGN",
  timezone: "UTC",
  dateFormat: "MM/DD/YYYY",
  logoUrl: "",
  primaryColor: "#137fec",
  maintenanceMode: false,
};

export const OrgSettingsProvider = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const userId = user?._id;
  const [org, setOrg] = useState(DEFAULT_ORG);
  const [personal, setPersonal] = useState({});
  const [maintenanceBlocked, setMaintenanceBlocked] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const response = await apiService.get("/api/settings/public", {
        noRetry: true,
      });
      if (!mounted.current || !response?.data) return;
      setOrg({ ...DEFAULT_ORG, ...response.data });
      setAppCurrency(response.data.currency);
      if (!response.data.maintenanceMode) setMaintenanceBlocked(false);
    } catch (error) {
      if (error.response)
        console.warn("Could not refresh organization settings:", error.message);
    } finally {
      if (mounted.current) setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    const stopRestored = onRestored(refresh);
    const onMaintenance = () => {
      setMaintenanceBlocked(true);
      refresh();
    };
    window.addEventListener(MAINTENANCE_EVENT, onMaintenance);
    return () => {
      window.clearInterval(timer);
      stopRestored();
      window.removeEventListener(MAINTENANCE_EVENT, onMaintenance);
    };
  }, [refresh, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !userId) {
      setPersonal({});
      return undefined;
    }
    let cancelled = false;
    apiService
      .get(`/api/user/settings/${userId}`, { noRetry: true })
      .then((response) => {
        if (!cancelled) setPersonal(response?.data?.preferences || {});
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, userId]);

  const value = useMemo(
    () => ({
      org,
      personal,
      setPersonal,
      setOrg,
      refresh,
      maintenanceBlocked,
      loaded,
    }),
    [org, personal, refresh, maintenanceBlocked, loaded],
  );

  return (
    <OrgSettingsContext.Provider value={value}>
      {children}
    </OrgSettingsContext.Provider>
  );
};

OrgSettingsProvider.propTypes = { children: PropTypes.node };

export default OrgSettingsContext;

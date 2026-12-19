import { useContext } from "react";
import OrgSettingsContext from "./OrgSettingsContext";

export const useOrgSettings = () => {
  const context = useContext(OrgSettingsContext);
  if (!context) {
    throw new Error("useOrgSettings must be used within an OrgSettingsProvider");
  }
  return context;
};

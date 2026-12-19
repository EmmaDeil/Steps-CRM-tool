import { useAuth } from "../context/useAuth";
import { useOrgSettings } from "../context/useOrgSettings";

const BYPASS_ROLES = ["admin", "security admin"];
const isAdminRole = (role) => BYPASS_ROLES.includes(String(role || "").trim().toLowerCase());

const MaintenanceNotice = ({ children }) => (
  <div
    role="status"
    className="fixed top-0 inset-x-0 z-[90] bg-amber-500 px-4 py-2 text-center text-sm font-medium text-white shadow"
  >
    {children}
  </div>
);

// Blocks signed-in non-admin users while maintenance mode is on and shows a notice
// to everyone else who can still sign in.
const MaintenanceGate = ({ children }) => {
  const { isAuthenticated, user, logout } = useAuth();
  const { org, maintenanceBlocked } = useOrgSettings();

  const maintenanceOn = org.maintenanceMode || maintenanceBlocked;
  if (!maintenanceOn) return children;

  if (isAuthenticated && !isAdminRole(user?.role)) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-100 px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-xl border border-slate-200">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <i className="fa-solid fa-screwdriver-wrench text-2xl" aria-hidden="true"></i>
          </div>
          <h1 className="text-xl font-bold text-slate-900">Scheduled maintenance</h1>
          <p className="mt-2 text-sm text-slate-600">
            {org.companyName ? `${org.companyName} is` : "The system is"} currently undergoing
            maintenance. Please check back shortly. Your work is saved.
          </p>
          <button
            type="button"
            onClick={() => logout(true)}
            className="mt-6 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <MaintenanceNotice>
        {isAuthenticated
          ? "Maintenance mode is on. Only administrators can use the system right now."
          : "The system is under maintenance. Only administrators can sign in right now."}
      </MaintenanceNotice>
      {children}
    </>
  );
};

export default MaintenanceGate;

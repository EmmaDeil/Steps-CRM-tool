import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiService } from "../../services/api";
import toast from "react-hot-toast";
import Footer from "../Footer";
import Breadcrumb from "../Breadcrumb";
import SecuritySettings from "./SecuritySettings";
import ApprovalSettings from "./ApprovalSettings";
import SystemSettings from "./SystemSettings";
import SkuItemManager from "./SkuItemManager";
import StoreLocations from "./StoreLocations";
import AuditAvatar from "../common/AuditAvatar";
import { useDateFormatter } from "../../hooks/useDateFormatter";

const DEFAULT_ROLE_PERMISSIONS = {
  userManagement: {
    viewUsers: false,
    editUsers: false,
    inviteUsers: false,
  },
  billingFinance: {
    viewInvoices: false,
    manageSubscription: false,
  },
  systemSettings: {
    globalConfiguration: false,
  },
  security: {
    viewLogs: false,
    exportLogs: false,
    manageSettings: false,
    manageNotifications: false,
    viewAnalytics: false,
    manageSessions: false,
    generateReports: false,
  },
};

const withDefaultPermissions = (permissions = {}) => ({
  userManagement: {
    ...DEFAULT_ROLE_PERMISSIONS.userManagement,
    ...(permissions.userManagement || {}),
  },
  billingFinance: {
    ...DEFAULT_ROLE_PERMISSIONS.billingFinance,
    ...(permissions.billingFinance || {}),
  },
  systemSettings: {
    ...DEFAULT_ROLE_PERMISSIONS.systemSettings,
    ...(permissions.systemSettings || {}),
  },
  security: {
    ...DEFAULT_ROLE_PERMISSIONS.security,
    ...(permissions.security || {}),
  },
});

const formatUptime = (seconds) => {
  if (!seconds) return "Waiting for server data";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [days && `${days}d`, hours && `${hours}h`, `${minutes}m`].filter(Boolean).join(" ");
};

const formatDuration = (totalSeconds) => {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (seconds < 60) return `${seconds}s`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  if (hours) return `${hours}h ${minutes}m`;
  return remainingSeconds ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
};

const Admin = () => {
  const { formatDateTime } = useDateFormatter();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedView = searchParams.get("view");
  const activeView = ["user-invitations", "user-job-titles"].includes(requestedView)
    ? "users"
    : requestedView || "dashboard";
  const [systemStats, setSystemStats] = useState({
    activeUsers: 0,
    usersGrowth: 0,
    pendingApprovals: 0,
    totalRequests: 0,
    downtime: null,
    systemLoad: null,
    loadTrend: "Sampling",
    uptime: 0,
    totalAdvanceRequests: 0,
    totalRefundRequests: 0,
    totalRetirementBreakdowns: 0,
  });
  const [statsLoading, setStatsLoading] = useState(true);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [serviceStatus, setServiceStatus] = useState([]);
  const [servicesLoading, setServicesLoading] = useState(true);

  // User Management States
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRole, setFilterRole] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [isSavingUser, setIsSavingUser] = useState(false);
  const [modulesLoading, setModulesLoading] = useState(false);
  const [showEditUserModal, setShowEditUserModal] = useState(false);
  const [showDeleteUserModal, setShowDeleteUserModal] = useState(false);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [statusUpdatingByUser, setStatusUpdatingByUser] = useState({});
  const [passwordResettingByUser, setPasswordResettingByUser] = useState({});
  const [reviewerUpdatingByUser, setReviewerUpdatingByUser] = useState({});
  const [showConfigureRolesModal, setShowConfigureRolesModal] = useState(false);
  const [showPasswordField, setShowPasswordField] = useState(false);
  const [selectedRoleTab, setSelectedRoleTab] = useState("Admin");
  const [selectedUser, setSelectedUser] = useState(null);
  const [availableModules, setAvailableModules] = useState([]);
  const [availableJobTitles, setAvailableJobTitles] = useState([]);
  const [jobTitlesLoading, setJobTitlesLoading] = useState(false);
  const errorToastShownRef = useRef({});
  const resetToastTimerRef = useRef(null);

  // Audit Logs State
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logFilterAction, setLogFilterAction] = useState("");
  const [logFilterStatus, setLogFilterStatus] = useState("");
  const [logPage, setLogPage] = useState(1);
  const [logPagination, setLogPagination] = useState({ total: 0, pages: 1 });

  const [newUser, setNewUser] = useState({
    fullName: "",
    email: "",
    password: "",
    role: "Editor",
  });

  const [dbRoles, setDbRoles] = useState([]);
  const [rolePermissions, setRolePermissions] = useState({
    Admin: withDefaultPermissions(),
    Editor: withDefaultPermissions(),
    Viewer: withDefaultPermissions(),
  });

  const fetchUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterRole) params.append("role", filterRole);
      if (filterStatus) params.append("status", filterStatus);
      if (searchQuery) params.append("search", searchQuery);

      const response = await apiService.get(`/api/users?${params.toString()}`);
      setUsers(Array.isArray(response) ? response : response?.data || []);
      // Reset error flag on success
      if (errorToastShownRef.current["users"]) {
        errorToastShownRef.current["users"] = false;
      }
    } catch (error) {
      console.error("Error fetching users:", error);
      if (!errorToastShownRef.current["users"]) {
        toast.error("Failed to load users");
        errorToastShownRef.current["users"] = true;
        // Reset after 3 seconds
        if (resetToastTimerRef.current)
          clearTimeout(resetToastTimerRef.current);
        resetToastTimerRef.current = setTimeout(() => {
          errorToastShownRef.current["users"] = false;
        }, 3000);
      }
    } finally {
      setUsersLoading(false);
    }
  }, [filterRole, filterStatus, searchQuery]);

  const fetchModules = useCallback(async () => {
    setModulesLoading(true);
    try {
      const response = await apiService.get("/api/modules");
      const modules = Array.isArray(response)
        ? response
        : Array.isArray(response?.data)
          ? response.data
          : [];

      if (modules.length > 0) {
        setAvailableModules(modules);
      } else {
        // Keep edit-user module assignment usable even if modules endpoint is empty.
        setAvailableModules([
          { id: "hrm", name: "HR Management", icon: "fa-people-group" },
          { id: "inventory", name: "Inventory", icon: "fa-boxes-stacked" },
          {
            id: "finance",
            name: "Finance & Accounting",
            icon: "fa-chart-line",
          },
          {
            id: "procurement",
            name: "Procurement",
            icon: "fa-cart-shopping",
          },
          { id: "facility", name: "Facility Management", icon: "fa-building" },
          {
            id: "documents",
            name: "Document Management",
            icon: "fa-file-alt",
          },
          {
            id: "security",
            name: "Security & Audit",
            icon: "fa-shield-halved",
          },
          { id: "budget", name: "Budget", icon: "fa-wallet" },
          { id: "assets", name: "Asset Management", icon: "fa-server" },
          { id: "crm", name: "CRM", icon: "fa-handshake" },
          { id: "admin", name: "Admin Panel", icon: "fa-gear" },
        ]);
      }
    } catch (error) {
      console.error("Error fetching modules:", error);
    } finally {
      setModulesLoading(false);
    }
  }, []);

  const fetchJobTitles = useCallback(async () => {
    setJobTitlesLoading(true);
    try {
      const response = await apiService.get("/api/admin/job-titles");
      setAvailableJobTitles(Array.isArray(response?.jobTitles) ? response.jobTitles : []);
    } catch (error) {
      console.error("Error fetching job titles:", error);
      toast.error(error.serverData?.message || "Failed to load job titles.");
    } finally {
      setJobTitlesLoading(false);
    }
  }, []);

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const params = new URLSearchParams({ page: logPage, limit: 50 });
      if (logFilterAction) params.append("action", logFilterAction);
      if (logFilterStatus) params.append("status", logFilterStatus);
      const res = await apiService.get(`/api/admin/logs?${params}`);
      setLogs(res.logs || []);
      setLogPagination(res.pagination || { total: 0, pages: 1 });
    } catch (err) {
      console.error("Error fetching logs:", err);
      toast.error("Failed to load audit logs");
    } finally {
      setLogsLoading(false);
    }
  }, [logPage, logFilterAction, logFilterStatus]);

  const fetchRoles = useCallback(async () => {
    try {
      const res = await apiService.get("/api/admin/roles");
      const rolesArray = Array.isArray(res)
        ? res
        : Array.isArray(res?.data)
          ? res.data
          : [];
      setDbRoles(rolesArray);

      const permissionsMap = {};
      rolesArray.forEach((r) => {
        permissionsMap[r.name] = withDefaultPermissions(r.permissions);
      });
      // Fallback for UI if db doesn't have default roles seeded yet
      setRolePermissions({
        Admin: permissionsMap.Admin || withDefaultPermissions(),
        Editor: permissionsMap.Editor || withDefaultPermissions(),
        Viewer: permissionsMap.Viewer || withDefaultPermissions(),
      });
    } catch (error) {
      console.error("Error fetching roles:", error);
      toast.error("Failed to load system roles");
    }
  }, []);

  useEffect(() => {
    fetchAdminData();
    fetchModules();
    fetchRoles();
    if (activeView === "users") {
      fetchUsers();
    }
    if (activeView === "logs") {
      fetchLogs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, fetchUsers, fetchModules, fetchLogs, fetchRoles]);

  const fetchAdminData = async () => {
    setStatsLoading(true);
    try {
      // Fetch all data for dashboard
      const [advanceRes, refundRes, retirementRes, usersRes] =
        await Promise.all([
          apiService.get("/api/advance-requests"),
          apiService.get("/api/refund-requests"),
          apiService.get("/api/retirement-breakdown"),
          apiService.get("/api/users"),
        ]);

      const asArray = (response) => Array.isArray(response)
        ? response
        : Array.isArray(response?.data)
          ? response.data
          : [];
      const advanceRequests = asArray(advanceRes);
      const refundRequests = asArray(refundRes);
      const retirementBreakdowns = asArray(retirementRes);
      const users = asArray(usersRes);
      const activeUsersCount = users.filter(
        (u) => u.status === "Active",
      ).length;
      const pendingUsersCount = users.filter(
        (u) => u.status === "Pending",
      ).length;
      const isApprovalPending = (item) => ["pending", "awaiting"].includes(String(item?.status || "").toLowerCase());

      const pendingApprovals = advanceRequests.filter(isApprovalPending).length
        + refundRequests.filter(isApprovalPending).length
        + pendingUsersCount;

      setSystemStats({
        activeUsers: activeUsersCount,
        usersGrowth: null,
        pendingApprovals,
        totalRequests: advanceRequests.length + refundRequests.length,
        downtime: null,
        systemLoad: null,
        loadTrend: "Sampling",
        uptime: 0,
        totalAdvanceRequests: advanceRequests.length,
        totalRefundRequests: refundRequests.length,
        totalRetirementBreakdowns: retirementBreakdowns.length,
      });

      // Fetch system stats and service status
      await Promise.all([fetchSystemStats(), fetchServiceStatus()]);
      // Reset error flag on success
      if (errorToastShownRef.current["adminData"]) {
        errorToastShownRef.current["adminData"] = false;
      }
    } catch (error) {
      console.error("Error fetching admin data:", error);
      if (!errorToastShownRef.current["adminData"]) {
        toast.error("Failed to load admin data");
        errorToastShownRef.current["adminData"] = true;
        // Reset after 3 seconds
        if (resetToastTimerRef.current)
          clearTimeout(resetToastTimerRef.current);
        resetToastTimerRef.current = setTimeout(() => {
          errorToastShownRef.current["adminData"] = false;
        }, 3000);
      }
    } finally {
      setStatsLoading(false);
    }
  };

  const fetchServiceStatus = async () => {
    setServicesLoading(true);
    try {
      const response = await apiService.get("/api/admin/service-status");
      setServiceStatus(response.data || []);
    } catch (error) {
      console.error("Error fetching service status:", error);
      // Set offline status as fallback
      setServiceStatus([
        {
          id: 1,
          name: "Services",
          status: "error",
          uptime: "N/A",
          color: "red",
        },
      ]);
    } finally {
      setServicesLoading(false);
    }
  };

  const fetchSystemStats = async () => {
    try {
      const response = await apiService.get("/api/admin/system-stats");
      if (response.data) {
        setSystemStats((prev) => ({
          ...prev,
          systemLoad: Number.isFinite(response.data.systemLoad) ? response.data.systemLoad : null,
          loadTrend: response.data.loadTrend || "Sampling",
          uptime: Number(response.data.uptime) || 0,
          downtime: response.data.downtime || null,
        }));
      }
    } catch (error) {
      console.error("Error fetching system stats:", error);
    }
  };

  useEffect(() => {
    if (activeView !== "dashboard") return undefined;
    const timer = setInterval(fetchSystemStats, 30000);
    return () => clearInterval(timer);
  }, [activeView]);

  useEffect(() => {
    if (activeView === "users") {
      const timer = setTimeout(() => {
        fetchUsers();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [searchQuery, filterRole, filterStatus, activeView, fetchUsers]);

  // Fetch modules when Edit User modal opens
  useEffect(() => {
    if (showEditUserModal) {
      fetchModules();
      fetchJobTitles();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showEditUserModal, fetchModules, fetchJobTitles]);

  const handleAddUser = async () => {
    if (!newUser.fullName || !newUser.email) {
      toast.error("Please fill in all required fields");
      return;
    }

    setIsAddingUser(true);
    try {
      const userData = {
        fullName: newUser.fullName,
        email: newUser.email,
        role: newUser.role,
        permissions: rolePermissions[newUser.role],
      };

      await apiService.post("/api/users", userData);
      toast.success("User added successfully!");
      setShowAddUserModal(false);
      setNewUser({ fullName: "", email: "", password: "", role: "Editor" });
      fetchUsers();
    } catch (error) {
      console.error("Error adding user:", error);
      toast.error(error.response?.data?.message || "Failed to add user");
    } finally {
      setIsAddingUser(false);
    }
  };

  const handleSaveRolePermissions = async () => {
    try {
      const roleObj = dbRoles.find((r) => r.name === selectedRoleTab);
      if (!roleObj) {
        toast.error("Could not find role definition");
        return;
      }

      await apiService.put(`/api/admin/roles/${roleObj._id}`, {
        permissions: rolePermissions[selectedRoleTab],
      });

      toast.success("Role permissions updated successfully!");
      setShowConfigureRolesModal(false);
      // Refresh user endpoints internally so cached roles update
      fetchRoles();
    } catch (error) {
      console.error("Error saving role:", error);
      toast.error("Failed to update role permissions");
    }
  };

  const togglePermission = (role, category, permission) => {
    setRolePermissions((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        [category]: {
          ...prev[role][category],
          [permission]: !prev[role][category][permission],
        },
      },
    }));
  };

  const toggleUserOverride = (category, permission) => {
    setSelectedUser((prev) => {
      if (!prev) return prev;
      const roleDef =
        rolePermissions[prev.role]?.[category]?.[permission] || false;
      const current = prev.permissions?.[category]?.[permission];
      const nextVal = typeof current === "boolean" ? !current : !roleDef;

      return {
        ...prev,
        permissions: {
          ...(prev.permissions || {}),
          [category]: {
            ...((prev.permissions && prev.permissions[category]) || {}),
            [permission]: nextVal,
          },
        },
      };
    });
  };

  const hasUserOverride = (category, permission) => {
    if (!selectedUser) return false;
    const current = selectedUser.permissions?.[category]?.[permission];
    if (typeof current === "boolean") return current;
    return (
      rolePermissions[selectedUser.role]?.[category]?.[permission] || false
    );
  };

  const handleEditUser = (userId) => {
    const user = users.find((u) => u._id === userId);
    if (user) {
      setSelectedUser({
        ...user,
        permissions: user.permissions || {},
        selectedModules: user.permissions?.modules || [],
      });
      setShowEditUserModal(true);
    }
  };

  const closeEditUserDrawer = () => {
    setShowEditUserModal(false);
    setSelectedUser(null);
  };

  const handleReviewerAssignment = async (user) => {
    const enabled = user.attendanceRegularizationReviewer !== true;
    setReviewerUpdatingByUser((previous) => ({ ...previous, [user._id]: true }));
    try {
      const result = await apiService.put(`/api/admin/users/${user._id}/attendance-regularization-reviewer`, { enabled });
      setUsers((previous) => previous.map((item) => item._id === user._id
        ? { ...item, attendanceRegularizationReviewer: result.enabled } : item));
      toast.success(result.enabled ? "Attendance reviewer access granted." : "Attendance reviewer access revoked.");
    } catch (error) {
      toast.error(error.serverData?.message || "Could not update attendance reviewer access. Refresh and retry.");
      fetchUsers();
    } finally {
      setReviewerUpdatingByUser((previous) => ({ ...previous, [user._id]: false }));
    }
  };

  const handleUpdateUser = async () => {
    if (!selectedUser) return;
    setIsSavingUser(true);
    try {
      const updateData = {
        fullName: selectedUser.fullName,
        email: selectedUser.email,
        role: selectedUser.role,
        jobTitle: selectedUser.jobTitle || null,
        status: selectedUser.status,
        permissions: {
          ...selectedUser.permissions, // Preserve overrides
          modules: selectedUser.selectedModules,
        },
      };

      await apiService.patch(`/api/users/${selectedUser._id}`, updateData);
      toast.success("User updated successfully!");
      setShowEditUserModal(false);
      setSelectedUser(null);
      fetchUsers();
    } catch (error) {
      console.error("Error updating user:", error);
      toast.error("Failed to update user");
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleDeleteUser = (userId) => {
    const user = users.find((u) => u._id === userId);
    if (user) {
      setSelectedUser(user);
      setShowDeleteUserModal(true);
    }
  };

  const confirmDeleteUser = async () => {
    if (!selectedUser) return;

    setIsDeletingUser(true);
    try {
      await apiService.delete(`/api/users/${selectedUser._id}`);
      toast.success("User deleted successfully");
      setShowDeleteUserModal(false);
      setSelectedUser(null);
      fetchUsers();
    } catch (error) {
      console.error("Error deleting user:", error);
      toast.error("Failed to delete user");
    } finally {
      setIsDeletingUser(false);
    }
  };

  const handleChangeStatus = async (userId) => {
    const user = users.find((u) => u._id === userId);
    if (!user) return;

    const newStatus =
      user.status === "Active"
        ? "Inactive"
        : user.status === "Inactive"
          ? "Active"
          : "Active";

    setStatusUpdatingByUser((prev) => ({ ...prev, [userId]: true }));
    try {
      await apiService.patch(`/api/users/${userId}/status`, {
        status: newStatus,
      });
      toast.success(`User status changed to ${newStatus}`);
      fetchUsers();
    } catch (error) {
      console.error("Error changing status:", error);
      toast.error("Failed to change user status");
    } finally {
      setStatusUpdatingByUser((prev) => ({ ...prev, [userId]: false }));
    }
  };

  const handleResetPassword = async (userId) => {
    const user = users.find((u) => u._id === userId);
    if (!user) return;

    setPasswordResettingByUser((prev) => ({ ...prev, [userId]: true }));
    try {
      await apiService.post(`/api/users/${userId}/reset-password`);
      toast.success(`Password reset link sent to ${user.email}`);
    } catch (error) {
      console.error("Error resetting password:", error);
      toast.error("Failed to send password reset email");
    } finally {
      setPasswordResettingByUser((prev) => ({ ...prev, [userId]: false }));
    }
  };

  const toggleModuleAccess = (moduleId) => {
    if (!selectedUser) return;

    const modules = selectedUser.selectedModules || [];
    const moduleIndex = modules.findIndex((m) => m.moduleId === moduleId);
    const module = availableModules.find((m) => m.id === moduleId);

    if (moduleIndex >= 0) {
      // Remove module
      setSelectedUser({
        ...selectedUser,
        selectedModules: modules.filter((m) => m.moduleId !== moduleId),
      });
    } else {
      // Add module
      setSelectedUser({
        ...selectedUser,
        selectedModules: [
          ...modules,
          {
            moduleId: moduleId,
            moduleName: module?.name || "",
            access: true,
          },
        ],
      });
    }
  };

  const hasModuleAccess = (moduleId) => {
    if (!selectedUser) return false;
    return (
      selectedUser.selectedModules?.some((m) => m.moduleId === moduleId) ||
      false
    );
  };

  const applyFilters = () => {
    setShowFilterModal(false);
    fetchUsers();
  };

  const clearFilters = () => {
    setFilterRole("");
    setFilterStatus("");
    setShowFilterModal(false);
    fetchUsers();
  };

  const filteredUsers = users;

  const getRoleBadgeColor = (role) => {
    const colors = {
      Admin: "bg-purple-100 text-purple-700",
      "Security Admin": "bg-red-100 text-red-700",
      "Security Analyst": "bg-orange-100 text-orange-700",
      Editor: "bg-blue-100 text-blue-700",
      Viewer: "bg-gray-100 text-gray-700",
      user: "bg-green-100 text-green-700",
    };
    return colors[role] || "bg-gray-100 text-gray-700";
  };

  const getStatusBadge = (status) => {
    const badges = {
      Active: (
        <span className="flex items-center gap-1 text-green-600 text-sm">
          <span className="w-2 h-2 bg-green-500 rounded-full"></span>
          Active
        </span>
      ),
      Pending: (
        <span className="flex items-center gap-1 text-yellow-600 text-sm">
          <span className="w-2 h-2 bg-yellow-500 rounded-full"></span>
          Pending
        </span>
      ),
      Inactive: (
        <span className="flex items-center gap-1 text-gray-500 text-sm">
          <span className="w-2 h-2 bg-gray-400 rounded-full"></span>
          Inactive
        </span>
      ),
    };
    return badges[status] || badges.Inactive;
  };

  const getInitials = (name) => {
    if (!name) return "U";
    return name
      .split(" ")
      .filter((n) => n.length > 0)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const getRoleDescription = (role) => {
    const descriptions = {
      Administrator: "Full access to all settings and user management.",
      Editor: "Can edit content but cannot manage users.",
      Viewer: "Read-only access to published content.",
    };
    return descriptions[role] || "";
  };

  const systemsOperational = serviceStatus.length > 0 && serviceStatus.every((service) => service.status === "online");

  if (activeView === "security") {
    return <SecuritySettings />;
  }

  if (activeView === "approval-settings") {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Breadcrumb
          items={[
            { label: "Home", href: "/home", icon: "fa-house" },
            {
              label: "Admin Controls",
              onClick: () => setSearchParams({ view: "dashboard" }),
              icon: "fa-user-shield",
            },
            { label: "Approval Flow Settings", icon: "fa-clipboard-check" },
          ]}
        />
        <div className="w-full max-w-8xl mx-auto px-4 sm:px-6 lg:px-4 py-8 flex-1">
          <ApprovalSettings />
        </div>
        <Footer variant="admin" />
      </div>
    );
  }

  if (activeView === "system-settings") {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Breadcrumb
          items={[
            { label: "Home", href: "/home", icon: "fa-house" },
            {
              label: "Admin Controls",
              onClick: () => setSearchParams({ view: "dashboard" }),
              icon: "fa-user-shield",
            },
            { label: "System Settings", icon: "fa-gear" },
          ]}
        />
        <div className="w-full max-w-8xl mx-auto px-4 sm:px-6 lg:px-4 py-8 flex-1">
          <SystemSettings />
        </div>
        <Footer variant="admin" />
      </div>
    );
  }

  if (activeView === "sku-items") {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Breadcrumb
          items={[
            { label: "Home", href: "/home", icon: "fa-house" },
            {
              label: "Admin Controls",
              onClick: () => setSearchParams({ view: "dashboard" }),
              icon: "fa-user-shield",
            },
            { label: "Item / SKU Management", icon: "fa-barcode" },
          ]}
        />
        <div className="w-full max-w-8xl mx-auto px-4 sm:px-6 lg:px-4 py-8 flex-1">
          <SkuItemManager />
        </div>
        <Footer variant="admin" />
      </div>
    );
  }

  if (activeView === "store-locations") {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Breadcrumb
          items={[
            { label: "Home", href: "/home", icon: "fa-house" },
            {
              label: "Admin Controls",
              onClick: () => setSearchParams({ view: "dashboard" }),
              icon: "fa-user-shield",
            },
            { label: "Store Locations", icon: "fa-warehouse" },
          ]}
        />
        <div className="w-full max-w-none min-w-0 px-3 py-4 sm:px-5 sm:py-6 lg:px-8 flex-1 flex flex-col">
          <StoreLocations />
        </div>
        <Footer variant="admin" />
      </div>
    );
  }

  if (activeView === "logs") {
    const actionTypes = [
      "Login",
      "Logout",
      "Failed Login",
      "Config Update",
      "User Created",
      "User Updated",
      "User Deleted",
      "Role Changed",
      "Access Denied",
      "Export",
      "API Key",
      "Password Reset",
      "MFA Enabled",
      "MFA Disabled",
      "Session Terminated",
      "Backup",
      "Restore",
      "Import",
      "Approval Flow",
      "Approval",
      "Other",
    ];
    const statusTypes = ["Success", "Failed", "Warning"];
    const actionColors = {
      Login: "blue",
      Logout: "gray",
      "Failed Login": "red",
      "Config Update": "orange",
      "User Created": "green",
      "User Updated": "blue",
      "User Deleted": "red",
      "Role Changed": "purple",
      "Access Denied": "red",
      Export: "blue",
      "API Key": "purple",
      "Password Reset": "orange",
      "MFA Enabled": "green",
      "MFA Disabled": "red",
      "Session Terminated": "red",
      Backup: "blue",
      Restore: "green",
      Import: "blue",
      "Approval Flow": "purple",
      Approval: "green",
      Other: "gray",
    };
    const badgeClasses = {
      blue: "bg-blue-100 text-blue-700",
      green: "bg-green-100 text-green-700",
      red: "bg-red-100 text-red-700",
      orange: "bg-orange-100 text-orange-700",
      purple: "bg-purple-100 text-purple-700",
      gray: "bg-gray-100 text-gray-600",
    };
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Breadcrumb
          items={[
            { label: "Home", href: "/home", icon: "fa-house" },
            {
              label: "Admin Controls",
              onClick: () => setSearchParams({ view: "dashboard" }),
              icon: "fa-user-shield",
            },
            { label: "Audit Logs", icon: "fa-file-lines" },
          ]}
        />
        <div className="w-full max-w-8xl mx-auto px-4 sm:px-6 lg:px-4 py-8 flex-1">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Audit Logs</h1>
              <p className="text-sm text-gray-500 mt-1">
                {logPagination.total} total events recorded
              </p>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 mb-6 flex flex-wrap gap-3 items-center">
            <select
              value={logFilterAction}
              onChange={(e) => {
                setLogFilterAction(e.target.value);
                setLogPage(1);
              }}
              className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
            >
              <option value="">All Actions</option>
              {actionTypes.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <select
              value={logFilterStatus}
              onChange={(e) => {
                setLogFilterStatus(e.target.value);
                setLogPage(1);
              }}
              className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none w-40"
            >
              <option value="">All Statuses</option>
              {statusTypes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              onClick={() => fetchLogs()}
              className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <i className="fa-solid fa-magnifying-glass"></i> Filter
            </button>
            <button
              onClick={() => {
                setLogFilterAction("");
                setLogFilterStatus("");
                setLogPage(1);
              }}
              className="px-3 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50 transition-colors text-gray-600"
            >
              Clear
            </button>
          </div>

          {/* Logs Table */}
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
            {logsLoading ? (
              <div className="flex items-center justify-center py-16">
                <i className="fa-solid fa-circle-notch fa-spin text-3xl text-blue-500"></i>
              </div>
            ) : logs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                <i className="fa-solid fa-file-lines text-5xl mb-4"></i>
                <p className="font-medium">No audit logs found</p>
                <p className="text-sm">
                  Logs will appear here as users interact with the system
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Timestamp</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Actor</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Action</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Description</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Device location</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {logs.map((log, i) => (
                      <tr
                        key={log._id || i}
                        className="hover:bg-gray-50 transition-colors"
                      >
                        <td className="px-4 py-3 text-gray-500 font-mono text-xs whitespace-nowrap">
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <AuditAvatar log={log} className="w-7 h-7 text-xs" />
                            <div>
                              <p className="font-medium text-gray-800 text-xs">
                                {log.actor?.userName || "System"}
                              </p>
                              <p className="text-gray-400 text-[10px]">
                                {log.actor?.userEmail}
                              </p>
                              <p className="text-gray-500 text-[10px]">{log.actor?.identitySource === "authenticated" ? "Authenticated account" : "Identity unverified"}</p>
                              {log.eventSource === "client-submitted" && <p className="text-gray-500 text-[10px]">Client-submitted event</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${badgeClasses[actionColors[log.action] || "gray"]}`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-700 max-w-xs truncate">{log.description}</td>
                        <td className="px-4 py-3 text-gray-700 text-xs">
                          {(log.attendanceLocation || log.loginLocation)?.status === 'available'
                            ? `${(log.attendanceLocation || log.loginLocation).latitude}, ${(log.attendanceLocation || log.loginLocation).longitude} (±${(log.attendanceLocation || log.loginLocation).accuracy} m; self-reported)`
                            : (log.attendanceLocation || log.loginLocation)?.status === 'unavailable' ? 'Unavailable' : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              log.status === "Success"
                                ? "bg-green-100 text-green-700"
                                : log.status === "Failed"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-500 font-mono text-xs">
                          {log.ipAddress}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pagination */}
          {logPagination.pages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-gray-500">
                Page {logPage} of {logPagination.pages}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                  disabled={logPage === 1}
                  className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50 transition-colors"
                >
                  <i className="fa-solid fa-chevron-left"></i>
                </button>
                <button
                  onClick={() =>
                    setLogPage((p) => Math.min(logPagination.pages, p + 1))
                  }
                  disabled={logPage === logPagination.pages}
                  className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50 transition-colors"
                >
                  <i className="fa-solid fa-chevron-right"></i>
                </button>
              </div>
            </div>
          )}
        </div>
        <Footer variant="admin" />
      </div>
    );
  }

  if (activeView === "users") {
    return (
      <div className="min-h-screen bg-gray-50">
        <Breadcrumb
          items={[
            { label: "Home", href: "/home", icon: "fa-house" },
            {
              label: "Admin Controls",
              onClick: () => setSearchParams({ view: "dashboard" }),
              icon: "fa-user-shield",
            },
            { label: "User Management", icon: "fa-users" },
          ]}
        />
        <div className="w-full min-w-0 px-3 py-5 sm:px-5 lg:px-8">
          {/* Search and Filter */}
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1 relative">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
              <input
                type="text"
                placeholder="Search users by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm shadow-sm transition focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100"
              />
            </div>
            <button
              onClick={() => setShowFilterModal(true)}
              className="relative inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50"
            >
              <i className="fa-solid fa-filter"></i>
              Filter
              {(filterRole || filterStatus) && (
                <span className="absolute -top-1 -right-1 w-2 h-2 bg-blue-600 rounded-full"></span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowConfigureRolesModal(true)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50"
            >
              <i className="fa-solid fa-shield-halved text-indigo-600" aria-hidden="true"></i>
              Role settings
            </button>
            <button
              onClick={() => setShowAddUserModal(true)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200"
            >
              <i className="fa-solid fa-plus"></i>
              Add User
            </button>
          </div>

          {/* Users Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    User
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {usersLoading ? (
                  <tr>
                    <td colSpan="4" className="px-6 py-12 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                        <span className="text-gray-600">Loading users...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="px-6 py-12 text-center">
                      <div className="text-gray-500">
                        <i className="fa-solid fa-users text-4xl mb-3"></i>
                        <p className="font-medium">No users found</p>
                        <p className="text-sm">
                          Try adjusting your search or filters
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => (
                    <tr key={user._id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <button
                          type="button"
                          onClick={() => handleEditUser(user._id)}
                          aria-label={`Open ${user.fullName || user.email}`}
                          className="group flex items-center gap-3 rounded-xl text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-100"
                        >
                          <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-semibold">
                            {getInitials(user.fullName)}
                          </div>
                          <div>
                            <p className="font-medium text-gray-900 group-hover:text-indigo-700">
                              {user.fullName}
                            </p>
                            <p className="text-sm text-gray-500">
                              {user.email}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-3 py-1 rounded-full text-sm font-medium ${getRoleBadgeColor(
                            user.role,
                          )}`}
                        >
                          {user.role}
                        </span>
                        {user.organizationRole && (
                          <p className="mt-1 text-xs font-medium text-indigo-700 capitalize">
                            Tasks: {user.organizationRole}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {getStatusBadge(user.status)}
                        {user.attendanceRegularizationReviewer === true && <p className="mt-1 text-xs font-medium text-blue-700">Attendance reviewer assigned</p>}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleReviewerAssignment(user)}
                            disabled={!!reviewerUpdatingByUser[user._id]}
                            aria-label={`${user.attendanceRegularizationReviewer ? "Revoke" : "Grant"} attendance reviewer assignment for ${user.fullName || user.email}`}
                            className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors disabled:opacity-60"
                          >
                            {reviewerUpdatingByUser[user._id] ? "Updating..." : user.attendanceRegularizationReviewer ? "Revoke attendance reviewer" : "Grant attendance reviewer"}
                          </button>
                          <button
                            onClick={() => handleEditUser(user._id)}
                            className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors flex items-center gap-1.5"
                          >
                            <i className="fa-solid fa-pen-to-square"></i>
                            Edit
                          </button>
                          <button
                            onClick={() => handleChangeStatus(user._id)}
                            disabled={!!statusUpdatingByUser[user._id]}
                            className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {statusUpdatingByUser[user._id] ? (
                              <>
                                <i className="fa-solid fa-spinner fa-spin"></i>
                                Updating...
                              </>
                            ) : (
                              <>
                                <i className="fa-solid fa-toggle-on"></i>
                                {user.status === "Active"
                                  ? "Deactivate"
                                  : "Activate"}
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => handleResetPassword(user._id)}
                            disabled={!!passwordResettingByUser[user._id]}
                            className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {passwordResettingByUser[user._id] ? (
                              <>
                                <i className="fa-solid fa-spinner fa-spin"></i>
                                Sending...
                              </>
                            ) : (
                              <>
                                <i className="fa-solid fa-key"></i>
                                Reset Password
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => handleDeleteUser(user._id)}
                            className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md transition-colors flex items-center gap-1.5"
                          >
                            <i className="fa-solid fa-trash"></i>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
            <div className="border-t border-slate-200 bg-slate-50 px-5 py-4 text-sm text-slate-600">
              Showing {filteredUsers.length} of {users.length} results
            </div>
          </div>
        </div>

        {/* Add User Modal */}
        {showAddUserModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 sm:p-6">
            <div className="bg-white rounded-lg w-full max-w-md max-h-[95vh] sm:max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200 sticky top-0 bg-white z-10">
                <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                  Add New User
                </h2>
                <button
                  onClick={() => setShowAddUserModal(false)}
                  className="text-gray-400 hover:text-gray-600 ml-2"
                >
                  <i className="fa-solid fa-xmark text-xl"></i>
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Full Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Jane Doe"
                    value={newUser.fullName}
                    onChange={(e) =>
                      setNewUser({ ...newUser, fullName: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm sm:text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="jane@company.com"
                    value={newUser.email}
                    onChange={(e) =>
                      setNewUser({ ...newUser, email: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm sm:text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Temporary Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPasswordField ? "text" : "password"}
                      placeholder="••••••••"
                      value={newUser.password}
                      onChange={(e) =>
                        setNewUser({ ...newUser, password: e.target.value })
                      }
                      className="w-full px-3 py-2 pr-10 text-sm sm:text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordField(!showPasswordField)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      <i
                        className={`fa-solid ${
                          showPasswordField ? "fa-eye-slash" : "fa-eye"
                        }`}
                      ></i>
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    User will be prompted to change this upon login.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Assign Role
                  </label>
                  <div className="space-y-3">
                    {["Administrator", "Editor", "Viewer"].map((role) => (
                      <label
                        key={role}
                        className={`flex items-start p-3 sm:p-4 border rounded-lg cursor-pointer transition-all ${
                          newUser.role === role
                            ? "border-blue-500 bg-blue-50"
                            : "border-gray-200 hover:border-gray-300"
                        }`}
                      >
                        <input
                          type="radio"
                          name="role"
                          value={role}
                          checked={newUser.role === role}
                          onChange={(e) =>
                            setNewUser({ ...newUser, role: e.target.value })
                          }
                          className="mt-0.5 sm:mt-1 w-4 h-4 text-blue-600 flex-shrink-0"
                        />
                        <div className="ml-3">
                          <p className="font-medium text-gray-900 text-sm sm:text-base">
                            {role}
                          </p>
                          <p className="text-xs sm:text-sm text-gray-600">
                            {getRoleDescription(role)}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 p-4 sm:p-6 border-t border-gray-200 sticky bottom-0 bg-white">
                <button
                  onClick={() => setShowAddUserModal(false)}
                  className="w-full sm:w-auto px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddUser}
                  disabled={isAddingUser}
                  className="w-full sm:w-auto px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isAddingUser && (
                    <i className="fa-solid fa-circle-notch fa-spin"></i>
                  )}
                  {isAddingUser ? "Adding User..." : "Add User"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Edit User Modal */}
        {showEditUserModal && selectedUser && (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-sm"
            onClick={closeEditUserDrawer}
          >
            <aside
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-user-drawer-title"
              onClick={(event) => event.stopPropagation()}
              className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
            >
              <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-5 sm:px-7">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">User profile</p>
                  <h2 id="edit-user-drawer-title" className="mt-1 truncate text-xl font-bold text-slate-950">
                    {selectedUser.fullName || "Edit user"}
                  </h2>
                  <p className="mt-1 truncate text-sm text-slate-500">{selectedUser.email}</p>
                </div>
                <button
                  type="button"
                  onClick={closeEditUserDrawer}
                  aria-label="Close user profile"
                  className="ml-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <i className="fa-solid fa-xmark text-lg" aria-hidden="true"></i>
                </button>
              </header>

              <main className="flex-1 overflow-y-auto p-5 sm:p-7">
                <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={selectedUser.fullName}
                      onChange={(e) =>
                        setSelectedUser({
                          ...selectedUser,
                          fullName: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={selectedUser.email}
                      onChange={(e) =>
                        setSelectedUser({
                          ...selectedUser,
                          email: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Role
                    </label>
                    <select
                      value={selectedUser.role}
                      onChange={(e) =>
                        setSelectedUser({
                          ...selectedUser,
                          role: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="Admin">Admin</option>
                      <option value="Security Admin">Security Admin</option>
                      <option value="Security Analyst">Security Analyst</option>
                      <option value="Editor">Editor</option>
                      <option value="Viewer">Viewer</option>
                      <option value="user">User</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Status
                    </label>
                    <select
                      value={selectedUser.status}
                      onChange={(e) =>
                        setSelectedUser({
                          ...selectedUser,
                          status: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="Pending">Pending</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2" htmlFor="edit-user-job-title">
                    Job title
                  </label>
                  <select
                    id="edit-user-job-title"
                    value={selectedUser.jobTitle || ""}
                    disabled={jobTitlesLoading}
                    onChange={(event) =>
                      setSelectedUser({
                        ...selectedUser,
                        jobTitle: event.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm shadow-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:cursor-wait disabled:bg-slate-50"
                  >
                    <option value="">
                      {jobTitlesLoading ? "Loading job titles..." : "No job title"}
                    </option>
                    {selectedUser.jobTitle && !availableJobTitles.some((jobTitle) => jobTitle.title === selectedUser.jobTitle) && (
                      <option value={selectedUser.jobTitle}>{selectedUser.jobTitle}</option>
                    )}
                    {availableJobTitles.map((jobTitle) => (
                      <option key={jobTitle._id} value={jobTitle.title}>{jobTitle.title}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Module Access Permissions
                  </label>
                  <div className="border border-gray-200 rounded-lg max-h-64 overflow-y-auto">
                    {modulesLoading ? (
                      <div className="p-6 text-center text-gray-500">
                        <i className="fa-solid fa-spinner fa-spin text-blue-500 text-xl mb-2 block"></i>
                        <p className="text-sm">Loading modules...</p>
                      </div>
                    ) : availableModules.length === 0 ? (
                      <div className="p-4 text-center text-gray-500">
                        <p className="text-sm">No modules available</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-200">
                        {availableModules.map((module) => (
                          <div
                            key={module.id}
                            className="flex items-center justify-between p-3 hover:bg-gray-50"
                          >
                            <div className="flex items-center gap-3">
                              <i
                                className={`fa-solid ${
                                  module.icon || "fa-cube"
                                } text-blue-600`}
                              ></i>
                              <span className="font-medium text-gray-900">
                                {module.name}
                              </span>
                            </div>
                            <button
                              onClick={() => toggleModuleAccess(module.id)}
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                hasModuleAccess(module.id)
                                  ? "bg-blue-600"
                                  : "bg-gray-200"
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                  hasModuleAccess(module.id)
                                    ? "translate-x-6"
                                    : "translate-x-1"
                                }`}
                              />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-2">
                    Select which modules this user can access
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Security Access Overrides
                  </label>
                  <div className="border border-gray-200 rounded-lg max-h-64 overflow-y-auto p-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">View Logs</p>
                        <p className="text-sm text-gray-600">
                          Access to system audit logs
                        </p>
                      </div>
                      <button
                        onClick={() =>
                          toggleUserOverride("security", "viewLogs")
                        }
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          hasUserOverride("security", "viewLogs")
                            ? "bg-blue-600"
                            : "bg-gray-200"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            hasUserOverride("security", "viewLogs")
                              ? "translate-x-6"
                              : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">Export Logs</p>
                        <p className="text-sm text-gray-600">
                          Download audit logs report
                        </p>
                      </div>
                      <button
                        onClick={() =>
                          toggleUserOverride("security", "exportLogs")
                        }
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          hasUserOverride("security", "exportLogs")
                            ? "bg-blue-600"
                            : "bg-gray-200"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            hasUserOverride("security", "exportLogs")
                              ? "translate-x-6"
                              : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">
                          Manage Settings
                        </p>
                        <p className="text-sm text-gray-600">
                          Global configuration access
                        </p>
                      </div>
                      <button
                        onClick={() =>
                          toggleUserOverride("security", "manageSettings")
                        }
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          hasUserOverride("security", "manageSettings")
                            ? "bg-blue-600"
                            : "bg-gray-200"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            hasUserOverride("security", "manageSettings")
                              ? "translate-x-6"
                              : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-2">
                    Override role defaults explicitly for this user
                  </p>
                </div>
                </div>
              </main>

              <footer className="flex items-center justify-end gap-3 border-t border-slate-200 bg-white p-5 sm:px-7">
                <button
                  type="button"
                  onClick={closeEditUserDrawer}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleUpdateUser}
                  disabled={isSavingUser}
                  className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:bg-indigo-400"
                >
                  {isSavingUser ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin text-sm"></i>
                      Saving...
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </button>
              </footer>
            </aside>
          </div>
        )}

        {/* Delete User Modal */}
        {showDeleteUserModal && selectedUser && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg w-full max-w-md">
              <div className="p-6">
                <div className="flex items-center justify-center w-12 h-12 bg-red-100 rounded-full mx-auto mb-4">
                  <i className="fa-solid fa-trash text-red-600 text-xl"></i>
                </div>
                <h2 className="text-xl font-bold text-gray-900 text-center mb-2">
                  Delete User
                </h2>
                <p className="text-gray-600 text-center mb-6">
                  Are you sure you want to delete{" "}
                  <strong>{selectedUser.fullName}</strong>? This action cannot
                  be undone.
                </p>

                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-6">
                  <div className="flex gap-2">
                    <i className="fa-solid fa-triangle-exclamation text-yellow-600 mt-0.5"></i>
                    <div className="text-sm text-yellow-800">
                      <p className="font-medium mb-1">Warning</p>
                      <p>
                        All user data and permissions will be permanently
                        removed from the system.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setShowDeleteUserModal(false)}
                    disabled={isDeletingUser}
                    className="flex-1 px-4 py-2 text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={confirmDeleteUser}
                    disabled={isDeletingUser}
                    className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors disabled:bg-red-400 disabled:cursor-not-allowed"
                  >
                    {isDeletingUser ? (
                      <span className="inline-flex items-center gap-2">
                        <i className="fa-solid fa-spinner fa-spin text-sm"></i>
                        Deleting...
                      </span>
                    ) : (
                      "Delete User"
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Filter Modal */}
        {showFilterModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg w-full max-w-md">
              <div className="flex items-center justify-between p-6 border-b border-gray-200">
                <h2 className="text-xl font-bold text-gray-900">
                  Filter Users
                </h2>
                <button
                  onClick={() => setShowFilterModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <i className="fa-solid fa-xmark text-xl"></i>
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Role
                  </label>
                  <select
                    value={filterRole}
                    onChange={(e) => setFilterRole(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">All Roles</option>
                    <option value="Admin">Admin</option>
                    <option value="Editor">Editor</option>
                    <option value="Viewer">Viewer</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Status
                  </label>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">All Statuses</option>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-3 p-6 border-t border-gray-200">
                <button
                  onClick={clearFilters}
                  className="flex-1 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg font-medium transition-colors"
                >
                  Clear Filters
                </button>
                <button
                  onClick={applyFilters}
                  className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Configure Roles Drawer */}
        {showConfigureRolesModal && (
          <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-sm">
            <aside
              role="dialog"
              aria-modal="true"
              aria-labelledby="configure-roles-title"
              className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white p-5 sm:p-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">
                    Access control
                  </p>
                  <h2 id="configure-roles-title" className="mt-1 text-xl font-bold text-slate-950">
                    Configure role permissions
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Choose a role, then review and update its access.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfigureRolesModal(false)}
                  aria-label="Close role permissions"
                  className="ml-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <i className="fa-solid fa-xmark text-lg" aria-hidden="true"></i>
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50">
              <div className="grid gap-3 border-b border-slate-200 p-5 sm:grid-cols-3">
                {["Admin", "Editor", "Viewer"].map((role) => (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={selectedRoleTab === role}
                    onClick={() => setSelectedRoleTab(role)}
                    className={`flex min-h-20 items-center gap-3 rounded-2xl border p-4 text-left transition ${
                      selectedRoleTab === role
                        ? "border-indigo-200 bg-white shadow-sm ring-2 ring-indigo-100"
                        : "border-slate-200 bg-white hover:border-indigo-200 hover:shadow-sm"
                    }`}
                  >
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                      selectedRoleTab === role ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                    }`}>
                      {role.slice(0, 1)}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-900">{role}</span>
                      <span className="mt-1 block text-xs text-slate-500">Permissions for this role</span>
                    </span>
                  </button>
                ))}
              </div>

              {/* Permissions */}
              <div className="p-5 sm:p-6">
                <div className="grid gap-4">
                  {/* User Management */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2 mb-3">
                      <i className="fa-solid fa-users text-indigo-600"></i>
                      <h3 className="font-semibold text-slate-900 uppercase text-xs tracking-wider">
                        User Management
                      </h3>
                    </div>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">
                            View Users
                          </p>
                          <p className="text-sm text-gray-600">
                            Can see the list of all users
                          </p>
                        </div>
                        <button
                          onClick={() =>
                            togglePermission(
                              selectedRoleTab,
                              "userManagement",
                              "viewUsers",
                            )
                          }
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            rolePermissions[selectedRoleTab].userManagement
                              .viewUsers
                              ? "bg-blue-600"
                              : "bg-gray-200"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              rolePermissions[selectedRoleTab].userManagement
                                .viewUsers
                                ? "translate-x-6"
                                : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">
                            Edit Users
                          </p>
                          <p className="text-sm text-gray-600">
                            Modify user details and roles
                          </p>
                        </div>
                        <button
                          onClick={() =>
                            togglePermission(
                              selectedRoleTab,
                              "userManagement",
                              "editUsers",
                            )
                          }
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            rolePermissions[selectedRoleTab].userManagement
                              .editUsers
                              ? "bg-blue-600"
                              : "bg-gray-200"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              rolePermissions[selectedRoleTab].userManagement
                                .editUsers
                                ? "translate-x-6"
                                : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">
                            Invite Users
                          </p>
                          <p className="text-sm text-gray-600">
                            Send email invitations
                          </p>
                        </div>
                        <button
                          onClick={() =>
                            togglePermission(
                              selectedRoleTab,
                              "userManagement",
                              "inviteUsers",
                            )
                          }
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            rolePermissions[selectedRoleTab].userManagement
                              .inviteUsers
                              ? "bg-blue-600"
                              : "bg-gray-200"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              rolePermissions[selectedRoleTab].userManagement
                                .inviteUsers
                                ? "translate-x-6"
                                : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Billing & Finance */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2 mb-3">
                      <i className="fa-solid fa-credit-card text-indigo-600"></i>
                      <h3 className="font-semibold text-slate-900 uppercase text-xs tracking-wider">
                        Billing & Finance
                      </h3>
                    </div>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">
                            View Invoices
                          </p>
                          <p className="text-sm text-gray-600">
                            Access billing history
                          </p>
                        </div>
                        <button
                          onClick={() =>
                            togglePermission(
                              selectedRoleTab,
                              "billingFinance",
                              "viewInvoices",
                            )
                          }
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            rolePermissions[selectedRoleTab].billingFinance
                              .viewInvoices
                              ? "bg-blue-600"
                              : "bg-gray-200"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              rolePermissions[selectedRoleTab].billingFinance
                                .viewInvoices
                                ? "translate-x-6"
                                : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">
                            Manage Subscription
                          </p>
                          <p className="text-sm text-gray-600">
                            Upgrade or downgrade plans
                          </p>
                        </div>
                        <button
                          onClick={() =>
                            togglePermission(
                              selectedRoleTab,
                              "billingFinance",
                              "manageSubscription",
                            )
                          }
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            rolePermissions[selectedRoleTab].billingFinance
                              .manageSubscription
                              ? "bg-blue-600"
                              : "bg-gray-200"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              rolePermissions[selectedRoleTab].billingFinance
                                .manageSubscription
                                ? "translate-x-6"
                                : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* System Settings */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
                    <div className="flex items-center gap-2 mb-3">
                      <i className="fa-solid fa-gear text-indigo-600"></i>
                      <h3 className="font-semibold text-slate-900 uppercase text-xs tracking-wider">
                        System Settings
                      </h3>
                    </div>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">
                            Global Configuration
                          </p>
                          <p className="text-sm text-gray-600">
                            Modify core app settings
                          </p>
                        </div>
                        <button
                          onClick={() =>
                            togglePermission(
                              selectedRoleTab,
                              "systemSettings",
                              "globalConfiguration",
                            )
                          }
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            rolePermissions[selectedRoleTab].systemSettings
                              .globalConfiguration
                              ? "bg-blue-600"
                              : "bg-gray-200"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              rolePermissions[selectedRoleTab].systemSettings
                                .globalConfiguration
                                ? "translate-x-6"
                                : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </section>
                </div>
              </div>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-200 bg-white p-5 sm:p-6">
                <button
                  type="button"
                  onClick={() => setShowConfigureRolesModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveRolePermissions}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200"
                >
                  Save permissions
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-gray-50 px-1">
      <Breadcrumb
        items={[
          { label: "Home", href: "/home", icon: "fa-house" },
          { label: "Admin Controls", icon: "fa-user-shield" },
        ]}
      />
      <div className="w-full p-3">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold text-[#111418] mb-1"></h1>
            <p className="text-[#617589]">
              Overview of system performance, user activity, and administrative
              tasks.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="flex items-center gap-2 text-green-600 text-sm font-semibold">
                <i className="fa-solid fa-circle text-green-500"></i>
                System Online
              </div>
              <p className="text-xs text-gray-500">Last updated: Just now</p>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="mb-8 flex gap-3 flex-wrap">
          <button
            onClick={() => setSearchParams({ view: "users" })}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium flex items-center gap-2 transition-colors"
          >
            <i className="fa-solid fa-user-plus"></i>
            Manage Users
          </button>
          <button
            onClick={() => setSearchParams({ view: "logs" })}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-[#111418] rounded-lg font-medium flex items-center gap-2 transition-colors"
          >
            <i className="fa-solid fa-file-lines"></i>
            View Logs
          </button>
          <button
            onClick={() => setSearchParams({ view: "system-settings" })}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-[#111418] rounded-lg font-medium flex items-center gap-2 transition-colors"
          >
            <i className="fa-solid fa-gear"></i>
            System Settings
          </button>
          <button
            onClick={() => setSearchParams({ view: "sku-items" })}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-[#111418] rounded-lg font-medium flex items-center gap-2 transition-colors"
          >
            <i className="fa-solid fa-barcode"></i>
            Item / SKU Management
          </button>
          <button
            onClick={() => setSearchParams({ view: "store-locations" })}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-[#111418] rounded-lg font-medium flex items-center gap-2 transition-colors"
          >
            <i className="fa-solid fa-warehouse"></i>
            Store Locations
          </button>
          <button
            disabled={backingUp}
            onClick={async () => {
              const toastId = toast.loading("Starting backup...");
              setBackingUp(true);
              try {
                const blob = await apiService.get("/api/admin/backup", {
                  responseType: "blob",
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `backup-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success("Backup downloaded!", { id: toastId });
              } catch (e) {
                console.error(e);
                toast.error("Backup failed", { id: toastId });
              } finally {
                setBackingUp(false);
              }
            }}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 disabled:bg-gray-300 disabled:cursor-not-allowed text-[#111418] rounded-lg font-medium flex items-center gap-2 transition-colors"
          >
            {backingUp ? (
              <>
                <i className="fa-solid fa-spinner fa-spin"></i>
                Backing up...
              </>
            ) : (
              <>
                <i className="fa-solid fa-database"></i>
                Backup Data
              </>
            )}
          </button>
          <button
            onClick={() => setShowRestoreModal(true)}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-[#111418] rounded-lg font-medium flex items-center gap-2 transition-colors"
          >
            <i className="fa-solid fa-upload"></i>
            Restore Data
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {statsLoading ? (
            // Loading skeleton for stats
            Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="bg-white rounded-lg p-6 border border-gray-200 animate-pulse"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex-1">
                    <div className="h-4 bg-gray-200 rounded w-24 mb-2"></div>
                    <div className="h-8 bg-gray-200 rounded w-16"></div>
                  </div>
                  <div className="w-14 h-14 bg-gray-200 rounded-lg"></div>
                </div>
                <div className="h-4 bg-gray-200 rounded w-20"></div>
              </div>
            ))
          ) : (
            <>
              {/* Active Users */}
              <div className="bg-white rounded-lg p-6 border border-gray-200">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm font-medium text-gray-600 mb-1">
                      Active Users
                    </p>
                    <p className="text-3xl font-bold text-[#111418]">
                      {systemStats.activeUsers.toLocaleString()}
                    </p>
                  </div>
                  <div className="w-14 h-14 bg-blue-100 rounded-lg flex items-center justify-center">
                    <i className="fa-solid fa-users text-blue-600 text-2xl"></i>
                  </div>
                </div>
                <p className="text-sm text-gray-500 font-medium">Current active accounts</p>
              </div>

              {/* Pending Approvals */}
              <div className="bg-white rounded-lg p-6 border-2 border-yellow-300 bg-gradient-to-br from-yellow-50 to-white">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm font-medium text-gray-600 mb-1">
                      Pending Approvals
                    </p>
                    <p className="text-3xl font-bold text-[#111418]">
                      {systemStats.pendingApprovals}
                    </p>
                  </div>
                  <div className="w-14 h-14 bg-yellow-100 rounded-lg flex items-center justify-center">
                    <i className="fa-solid fa-clock text-yellow-600 text-2xl"></i>
                  </div>
                </div>
                <p className={`text-sm font-semibold px-2 py-1 rounded w-fit ${systemStats.pendingApprovals > 0 ? "text-yellow-700 bg-yellow-100" : "text-emerald-700 bg-emerald-100"}`}>
                  {systemStats.pendingApprovals > 0 ? `${systemStats.pendingApprovals} require review` : "All caught up"}
                </p>
              </div>

              {/* Average Server Downtime (24h) */}
              <div className="bg-white rounded-lg p-6 border border-gray-200">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm font-medium text-gray-600 mb-1">
                      Avg. Server Downtime (24h)
                    </p>
                    <p className="text-3xl font-bold text-[#111418]">
                      {!systemStats.downtime?.available
                        ? "—"
                        : systemStats.downtime.outageCount === 0
                          ? "None"
                          : formatDuration(systemStats.downtime.averageDowntimeSeconds)}
                    </p>
                  </div>
                  <div className={`w-14 h-14 rounded-lg flex items-center justify-center ${systemStats.downtime?.available && systemStats.downtime.outageCount > 0 ? "bg-amber-100" : "bg-green-100"}`}>
                    <i className={`fa-solid fa-server text-2xl ${systemStats.downtime?.available && systemStats.downtime.outageCount > 0 ? "text-amber-600" : "text-green-600"}`}></i>
                  </div>
                </div>
                <p className="text-sm font-semibold text-gray-600">
                  {!systemStats.downtime?.available
                    ? systemStats.downtime?.reason === "serverless"
                      ? "Not tracked on serverless hosting"
                      : "Collecting uptime data"
                    : systemStats.downtime.outageCount === 0
                      ? `${systemStats.downtime.availabilityPercent}% availability`
                      : `${systemStats.downtime.outageCount} ${systemStats.downtime.outageCount === 1 ? "outage" : "outages"} · ${formatDuration(systemStats.downtime.totalDowntimeSeconds)} total · ${systemStats.downtime.availabilityPercent}% availability`}
                </p>
              </div>

              {/* System Load */}
              <div className="bg-white rounded-lg p-6 border border-gray-200">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm font-medium text-gray-600 mb-1">
                      System Load
                    </p>
                    <p className="text-3xl font-bold text-[#111418]">
                      {systemStats.systemLoad === null ? "—" : `${systemStats.systemLoad}%`}
                    </p>
                  </div>
                  <div className="w-14 h-14 bg-purple-100 rounded-lg flex items-center justify-center">
                    <i className="fa-solid fa-gauge text-purple-600 text-2xl"></i>
                  </div>
                </div>
                <p className="text-sm text-gray-600 font-semibold">
                  {systemStats.systemLoad === null ? "Collecting CPU sample" : `${systemStats.loadTrend} · measured server CPU`}
                </p>
              </div>
            </>
          )}
        </div>

        {/* System Health & Service Status */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* System Health */}
          <div className="lg:col-span-1 bg-gradient-to-br from-slate-900 to-slate-800 rounded-lg p-8 text-white flex flex-col items-center justify-center border border-gray-700">
            <div className={`w-20 h-20 ${systemsOperational ? "bg-green-500/20" : "bg-amber-500/20"} rounded-full flex items-center justify-center mb-4`}>
              <i className={`fa-solid ${systemsOperational ? "fa-check-circle text-green-400" : "fa-triangle-exclamation text-amber-400"} text-4xl`}></i>
            </div>
            <h3 className="text-2xl font-bold mb-2">{servicesLoading ? "Checking System" : systemsOperational ? "System Healthy" : "System Status Unavailable"}</h3>
            <p className="text-gray-300">Server runtime: {formatUptime(systemStats.uptime)}</p>
            <div className="mt-6 text-sm text-gray-400">
              {servicesLoading ? "Loading monitored services" : systemsOperational ? "All monitored services operational" : "Check service status for current details"}
            </div>
          </div>

          {/* Service Status */}
          <div className="lg:col-span-2 bg-white rounded-lg p-6 border border-gray-200">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-[#111418]">
                Service Status
              </h3>
              <button
                onClick={() => navigate("/admin?tab=logs")}
                className="text-blue-600 text-sm font-semibold hover:underline flex items-center gap-1"
              >
                View All Logs <i className="fa-solid fa-arrow-right"></i>
              </button>
            </div>

            {servicesLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg animate-pulse"
                  >
                    <div className="flex items-center gap-3 flex-1">
                      <div className="w-3 h-3 bg-gray-300 rounded-full"></div>
                      <div className="flex-1">
                        <div className="h-4 bg-gray-300 rounded w-32 mb-2"></div>
                        <div className="h-3 bg-gray-200 rounded w-20"></div>
                      </div>
                    </div>
                    <div className="h-4 bg-gray-300 rounded w-16"></div>
                  </div>
                ))}
              </div>
            ) : serviceStatus.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <i className="fa-solid fa-server text-4xl mb-3"></i>
                <p className="font-medium">No service data available</p>
              </div>
            ) : (
              <div className="space-y-3">
                {serviceStatus.map((service) => (
                  <div
                    key={service.id}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-3 h-3 rounded-full ${
                          service.status === "online"
                            ? "bg-green-500"
                            : service.status === "warning"
                              ? "bg-yellow-500"
                              : "bg-red-500"
                        }`}
                      ></div>
                      <div>
                        <p className="font-medium text-[#111418]">
                          {service.name}
                        </p>
                        <p className="text-xs text-gray-500 capitalize">
                          {service.status}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-gray-600">
                      {service.uptime}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button className="w-full mt-4 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium transition-colors">
              View Detailed Report
            </button>
          </div>
        </div>

        {/* Administration Modules */}
        <div>
          <h2 className="text-2xl font-bold text-[#111418] mb-6">
            Administration Modules
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* User Management */}
            <div
              onClick={() => setSearchParams({ view: "users" })}
              className="bg-white rounded-lg p-6 border border-gray-200 hover:shadow-lg transition-all cursor-pointer hover:border-blue-400"
            >
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                <i className="fa-solid fa-users text-blue-600 text-xl"></i>
              </div>
              <h3 className="text-lg font-bold text-[#111418] mb-2">
                User Management
              </h3>
              <p className="text-sm text-gray-600">
                Manage users, roles, and permissions across the platform.
              </p>
            </div>

            {/* System Settings */}
            <div
              onClick={() => setSearchParams({ view: "system-settings" })}
              className="bg-white rounded-lg p-6 border border-gray-200 hover:shadow-lg transition-all cursor-pointer hover:border-green-400"
            >
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                <i className="fa-solid fa-gear text-green-600 text-xl"></i>
              </div>
              <h3 className="text-lg font-bold text-[#111418] mb-2">
                System Settings
              </h3>
              <p className="text-sm text-gray-600">
                Configure global parameters, APIs, and integrations.
              </p>
            </div>

            {/* Security & Audit */}
            <div
              onClick={() => setSearchParams({ view: "security" })}
              className="bg-white rounded-lg p-6 border border-gray-200 hover:shadow-lg transition-all cursor-pointer hover:border-purple-400"
            >
              <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                <i className="fa-solid fa-shield text-purple-600 text-xl"></i>
              </div>
              <h3 className="text-lg font-bold text-[#111418] mb-2">
                Security & Audit
              </h3>
              <p className="text-sm text-gray-600">
                Review security protocols, login attempts, and audit logs.
              </p>
            </div>

            {/* Reports & Logs */}
            <div
              onClick={() => setSearchParams({ view: "logs" })}
              className="bg-white rounded-lg p-6 border border-gray-200 hover:shadow-lg transition-all cursor-pointer hover:border-orange-400"
            >
              <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                <i className="fa-solid fa-chart-bar text-orange-600 text-xl"></i>
              </div>
              <h3 className="text-lg font-bold text-[#111418] mb-2">
                Reports & Logs
              </h3>
              <p className="text-sm text-gray-600">
                View audit logs, system reports, and activity history.
              </p>
            </div>

            {/* Approval Flow */}
            <div
              onClick={() => setSearchParams({ view: "approval-settings" })}
              className="bg-white rounded-lg p-6 border border-gray-200 hover:shadow-lg transition-all cursor-pointer hover:border-blue-400"
            >
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                <i className="fa-solid fa-clipboard-check text-blue-600 text-xl"></i>
              </div>
              <h3 className="text-lg font-bold text-[#111418] mb-2">
                Approval Flow
              </h3>
              <p className="text-sm text-gray-600">
                Manage your pending approvals and expense requests.
              </p>
            </div>

            {/* Item / SKU Management */}
            <div
              onClick={() => setSearchParams({ view: "sku-items" })}
              className="bg-white rounded-lg p-6 border border-gray-200 hover:shadow-lg transition-all cursor-pointer hover:border-teal-400"
            >
              <div className="w-12 h-12 bg-teal-100 rounded-lg flex items-center justify-center mb-4">
                <i className="fa-solid fa-barcode text-teal-600 text-xl"></i>
              </div>
              <h3 className="text-lg font-bold text-[#111418] mb-2">
                Item / SKU Management
              </h3>
              <p className="text-sm text-gray-600">
                Manage inventory items, SKU codes, and stock tracking.
              </p>
            </div>
          </div>
        </div>

        <Footer variant="admin" />
      </div>

      {/* Restore Data Modal */}
      {showRestoreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h2 className="text-lg font-bold text-[#111418] flex items-center gap-2">
                <i className="fa-solid fa-upload text-orange-500"></i>
                Restore Data
              </h2>
              <button
                onClick={() => {
                  setShowRestoreModal(false);
                  setRestoreFile(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <i className="fa-solid fa-times text-xl"></i>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <div className="flex gap-3">
                  <i className="fa-solid fa-triangle-exclamation text-amber-500 mt-0.5"></i>
                  <div>
                    <p className="text-sm font-semibold text-amber-800">
                      Warning
                    </p>
                    <p className="text-sm text-amber-700 mt-1">
                      Restoring will replace all existing data (except audit
                      logs) with the data from the backup file. This action
                      cannot be undone.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select backup file (.json)
                </label>
                <input
                  type="file"
                  accept=".json"
                  onChange={(e) => setRestoreFile(e.target.files[0] || null)}
                  className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                />
              </div>

              {restoreFile && (
                <div className="text-sm text-gray-600 bg-gray-50 rounded-lg p-3">
                  <p>
                    <span className="font-medium">File:</span>{" "}
                    {restoreFile.name}
                  </p>
                  <p>
                    <span className="font-medium">Size:</span>{" "}
                    {(restoreFile.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-200">
              <button
                onClick={() => {
                  setShowRestoreModal(false);
                  setRestoreFile(null);
                }}
                className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium transition-colors"
                disabled={restoring}
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!restoreFile) return;
                  const toastId = toast.loading("Restoring data...");
                  setRestoring(true);
                  try {
                    const text = await restoreFile.text();
                    const backup = JSON.parse(text);

                    if (!backup.collections) {
                      throw new Error("Invalid backup file format");
                    }

                    const data = await apiService.post(
                      "/api/admin/restore",
                      backup,
                    );

                    toast.success(
                      `Restored ${data.restored.length} collections successfully!`,
                      { id: toastId },
                    );
                    setShowRestoreModal(false);
                    setRestoreFile(null);
                  } catch (e) {
                    console.error(e);
                    toast.error(e.message || "Restore failed", { id: toastId });
                  } finally {
                    setRestoring(false);
                  }
                }}
                disabled={!restoreFile || restoring}
                className="px-4 py-2 bg-orange-500 hover:bg-orange-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors flex items-center gap-2"
              >
                {restoring ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    Restoring...
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-upload"></i>
                    Restore
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Admin;

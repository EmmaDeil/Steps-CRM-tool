import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { apiService } from "../../services/api";
import toast from "react-hot-toast";
import Breadcrumb from "../Breadcrumb";
import webSocketService from "../../services/websocket";
import AuditLogDetail from "../common/AuditLogDetail";
import AuditAvatar from "../common/AuditAvatar";

const SecuritySettings = () => {
  // eslint-disable-next-line no-unused-vars
  const navigate = useNavigate();

  // Loading States
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [logsLoading, setLogsLoading] = useState(true);
  const [realTimeEnabled, setRealTimeEnabled] = useState(false);

  // Password Policy State
  const [passwordPolicy, setPasswordPolicy] = useState({
    enabled: true,
    minLength: 12,
    specialChars: true,
    expiry: 90,
  });

  // Multi-Factor Auth State
  const [mfaSettings, setMfaSettings] = useState({
    enabled: true,
    method: "Authenticator App",
    enforcement: "All Users",
    gracePeriod: "None",
  });

  // Session Control State
  const [sessionControl, setSessionControl] = useState({
    idleTimeout: 30,
    concurrentSessions: 3,
    activeUsers: 0,
  });

  // Activity Logs State
  const [activityLogs, setActivityLogs] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    pages: 0,
  });

  // Modal States
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showMFAModal, setShowMFAModal] = useState(false);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [showLogDetailsModal, setShowLogDetailsModal] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [showCustomDateModal, setShowCustomDateModal] = useState(false);

  // Filters
  const [dateFilter, setDateFilter] = useState("Last 30 Days");
  const [customDateRange, setCustomDateRange] = useState({
    start: "",
    end: "",
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("All Actions");
  const [statusFilter, setStatusFilter] = useState("All Statuses");

  // Bulk Actions
  const [selectedLogs, setSelectedLogs] = useState([]);
  const selectAll = activityLogs.length > 0 && activityLogs.every(log => selectedLogs.includes(log._id));

  // Notification Rules
  const [notificationRules, setNotificationRules] = useState([]);

  // Settings History
  const [settingsHistory, setSettingsHistory] = useState([]);
  const [showSettingsHistory, setShowSettingsHistory] = useState(false);

  // Phase 2 Enhancement States
  const [showSessionManagement, setShowSessionManagement] = useState(false);
  const [showAnalyticsDashboard, setShowAnalyticsDashboard] = useState(false);
  const [show2FAWizard, setShow2FAWizard] = useState(false);
  const [showComplianceReports, setShowComplianceReports] = useState(false);
  const [showExportOptions, setShowExportOptions] = useState(false);
  const [activeSessions, setActiveSessions] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);

  const unwrapResponse = (response) => response?.data ?? response;

  // Fetch security settings
  const fetchSecuritySettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const response = await apiService.get("/api/security/settings");
      const data = unwrapResponse(response);
      if (data) {
        setPasswordPolicy((prev) => data.passwordPolicy || prev);
        setMfaSettings((prev) => data.mfaSettings || prev);
        setSessionControl((prev) => ({
          ...prev,
          ...(data.sessionControl || {}),
        }));
      }
    } catch (error) {
      console.error("Error fetching security settings:", error);
      toast.error("Failed to load security settings");
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  // Fetch notification rules
  const fetchNotificationRules = useCallback(async () => {
    try {
      const response = await apiService.get("/api/security/notification-rules");
      const data = unwrapResponse(response);
      setNotificationRules(data?.rules || []);
    } catch (error) {
      console.error("Error fetching notification rules:", error);
    }
  }, []);

  // Fetch settings history
  const fetchSettingsHistory = useCallback(async () => {
    try {
      const response = await apiService.get("/api/security/settings-history");
      const data = unwrapResponse(response);
      setSettingsHistory(data?.history || []);
    } catch (error) {
      console.error("Error fetching settings history:", error);
    }
  }, []);

  // Fetch active sessions
  const fetchActiveSessions = useCallback(async () => {
    try {
      const response = await apiService.get("/api/security/active-sessions");
      const data = unwrapResponse(response);
      setActiveSessions(data?.sessions || []);
    } catch (error) {
      console.error("Error fetching active sessions:", error);
      toast.error("Failed to load active sessions");
    }
  }, []);

  // Fetch analytics data
  const fetchAnalytics = useCallback(async () => {
    try {
      const response = await apiService.get("/api/security/analytics");
      const data = unwrapResponse(response);
      setAnalyticsData(data || null);
    } catch (error) {
      console.error("Error fetching analytics:", error);
      toast.error("Failed to load analytics data");
    }
  }, []);

  // Fetch active users count
  const fetchActiveUsers = useCallback(async () => {
    try {
      const response = await apiService.get("/api/security/active-users");
      const data = unwrapResponse(response);
      if (data) {
        setSessionControl((prev) => ({
          ...prev,
          activeUsers: data.count,
        }));
      }
    } catch (error) {
      console.error("Error fetching active users:", error);
    }
  }, []);

  // Fetch audit logs
  const fetchAuditLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const params = new URLSearchParams({
        page: pagination.page.toString(),
        limit: pagination.limit.toString(),
      });

      if (actionFilter && actionFilter !== "All Actions") {
        params.append("action", actionFilter);
      }
      if (statusFilter && statusFilter !== "All Statuses") {
        params.append("status", statusFilter);
      }
      if (searchQuery) {
        params.append("search", searchQuery);
      }

      // Add date filtering
      if (dateFilter !== "All Time") {
        let startDate;

        if (
          dateFilter === "Custom Range" &&
          customDateRange.start &&
          customDateRange.end
        ) {
          startDate = new Date(customDateRange.start);
          params.append("endDate", new Date(customDateRange.end).toISOString());
        } else {
          const now = new Date();
          switch (dateFilter) {
            case "Last 24 Hours":
              startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
              break;
            case "Last 7 Days":
              startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
              break;
            case "Last 30 Days":
              startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
              break;
            case "Last 90 Days":
              startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
              break;
            case "Last 6 Months":
              startDate = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
              break;
            case "Last Year":
              startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
              break;
            case "Today":
              startDate = new Date(now.setHours(0, 0, 0, 0));
              break;
            case "Yesterday": {
              const yesterday = new Date(now);
              yesterday.setDate(yesterday.getDate() - 1);
              startDate = new Date(yesterday.setHours(0, 0, 0, 0));
              params.append(
                "endDate",
                new Date(yesterday.setHours(23, 59, 59, 999)).toISOString(),
              );
              break;
            }
            case "This Week": {
              const weekStart = new Date(now);
              weekStart.setDate(now.getDate() - now.getDay());
              startDate = new Date(weekStart.setHours(0, 0, 0, 0));
              break;
            }
            case "This Month":
              startDate = new Date(now.getFullYear(), now.getMonth(), 1);
              break;
            case "This Quarter": {
              const quarter = Math.floor(now.getMonth() / 3);
              startDate = new Date(now.getFullYear(), quarter * 3, 1);
              break;
            }
            case "All Time":
              startDate = null;
              break;
            default:
              startDate = null;
          }
        }

        if (startDate) {
          params.append("startDate", startDate.toISOString());
        }
      }

      const response = await apiService.get(
        `/api/audit-logs?${params.toString()}`,
      );
      const data = unwrapResponse(response);
      if (data) {
        setActivityLogs(data.logs || []);
        if (data.pagination) {
          setPagination(data.pagination);
        }
      }
    } catch (error) {
      console.error("Error fetching audit logs:", error);
      toast.error("Failed to load activity logs");
    } finally {
      setLogsLoading(false);
    }
  }, [
    pagination.page,
    pagination.limit,
    actionFilter,
    statusFilter,
    searchQuery,
    dateFilter,
    customDateRange,
  ]);

  // Initial load
  useEffect(() => {
    fetchSecuritySettings();
    fetchActiveUsers();
    fetchAuditLogs();
    fetchNotificationRules();
    fetchSettingsHistory();
  }, [
    fetchSecuritySettings,
    fetchActiveUsers,
    fetchAuditLogs,
    fetchNotificationRules,
    fetchSettingsHistory,
  ]);

  // WebSocket real-time updates
  useEffect(() => {
    let listenerId;

    if (realTimeEnabled) {
      // Connect to WebSocket
      webSocketService.connect();
      webSocketService.subscribeToSecurityLogs();

      // Listen for new audit logs
      listenerId = webSocketService.onNewAuditLog((newLog) => {
        console.log("📨 Real-time log received:", newLog);

        // Add new log to the beginning of the list
        setActivityLogs((prev) => {
          const updated = [newLog, ...prev];
          // Keep only the first page worth of logs
          return updated.slice(0, pagination.limit);
        });

        // Update pagination total
        setPagination((prev) => ({
          ...prev,
          total: prev.total + 1,
          pages: Math.ceil((prev.total + 1) / prev.limit),
        }));

        // Show toast notification for important events
        if (newLog.status === "Failed" || newLog.action === "Access Denied") {
          toast.error(
            `Security Alert: ${newLog.action} - ${newLog.actor.userName}`,
          );
        }
      });

      toast.success("🔴 Real-time updates enabled");
    } else {
      // Disconnect when disabled
      if (webSocketService.isConnected()) {
        webSocketService.unsubscribeFromSecurityLogs();
        toast("Real-time updates disabled", { icon: "⏸️" });
      }
    }

    // Cleanup
    return () => {
      if (listenerId) {
        webSocketService.removeListener(listenerId);
      }
      if (!realTimeEnabled && webSocketService.isConnected()) {
        webSocketService.unsubscribeFromSecurityLogs();
      }
    };
  }, [realTimeEnabled, pagination.limit]);

  // Disconnect WebSocket on unmount
  useEffect(() => {
    return () => {
      if (webSocketService.isConnected()) {
        webSocketService.disconnect();
      }
    };
  }, []);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (pagination.page === 1) {
        fetchAuditLogs();
      } else {
        setPagination((prev) => ({ ...prev, page: 1 }));
      }
    }, 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  // Refetch when filters change
  useEffect(() => {
    fetchAuditLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionFilter, statusFilter, dateFilter, pagination.page]);

  // Fetch sessions when modal opens
  useEffect(() => {
    if (showSessionManagement) {
      fetchActiveSessions();
    }
  }, [showSessionManagement, fetchActiveSessions]);

  // Fetch analytics when modal opens
  useEffect(() => {
    if (showAnalyticsDashboard) {
      fetchAnalytics();
    }
  }, [showAnalyticsDashboard, fetchAnalytics]);

  // Handle export CSV
  const handleExportCSV = async () => {
    try {
      const params = new URLSearchParams();
      if (actionFilter && actionFilter !== "All Actions")
        params.append("action", actionFilter);
      if (statusFilter && statusFilter !== "All Statuses")
        params.append("status", statusFilter);

      const response = await apiService.get(
        `/api/audit-logs/export?${params.toString()}`,
        { responseType: "blob" },
      );
      const blob = unwrapResponse(response);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success("CSV exported successfully");
    } catch (error) {
      console.error("Error exporting CSV:", error);
      toast.error("Failed to export CSV");
    }
  };

  // Handle pagination
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.pages) {
      setPagination((prev) => ({ ...prev, page: newPage }));
    }
  };

  // Handle bulk selection
  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedLogs([]);
    } else {
      setSelectedLogs(activityLogs.map((log) => log._id));
    }
  };

  const handleSelectLog = (logId) => {
    setSelectedLogs((prev) => {
      if (prev.includes(logId)) {
        return prev.filter((id) => id !== logId);
      } else {
        return [...prev, logId];
      }
    });
  };

  // Handle bulk export
  const handleBulkExport = async () => {
    if (selectedLogs.length === 0) {
      toast.error("No logs selected");
      return;
    }

    try {
      const response = await apiService.post(
        "/api/audit-logs/export",
        { logIds: selectedLogs },
        { responseType: "blob" },
      );
      const blob = unwrapResponse(response);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `selected-logs-${
        new Date().toISOString().split("T")[0]
      }.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success(`Exported ${selectedLogs.length} logs`);
      setSelectedLogs([]);
    } catch (error) {
      console.error("Error exporting logs:", error);
      toast.error("Failed to export logs");
    }
  };

  // Handle update password policy
  const handleUpdatePasswordPolicy = async (updatedPolicy) => {
    try {
      await apiService.patch("/api/security/settings", {
        passwordPolicy: updatedPolicy,
      });
      setPasswordPolicy(updatedPolicy);
      setShowPasswordModal(false);
      toast.success("Password policy updated");
      fetchSettingsHistory(); // Refresh history
    } catch (error) {
      console.error("Error updating password policy:", error);
      toast.error("Failed to update password policy");
    }
  };

  // Handle update MFA settings
  const handleUpdateMFASettings = async (updatedSettings) => {
    try {
      await apiService.patch("/api/security/settings", {
        mfaSettings: updatedSettings,
      });
      setMfaSettings(updatedSettings);
      setShowMFAModal(false);
      toast.success("MFA settings updated");
      fetchSettingsHistory();
    } catch (error) {
      console.error("Error updating MFA settings:", error);
      toast.error("Failed to update MFA settings");
    }
  };

  // Handle update session control
  const handleUpdateSessionControl = async (updatedControl) => {
    try {
      await apiService.patch("/api/security/settings", {
        sessionControl: updatedControl,
      });
      setSessionControl(updatedControl);
      setShowSessionModal(false);
      toast.success("Session control updated");
      fetchSettingsHistory();
    } catch (error) {
      console.error("Error updating session control:", error);
      toast.error("Failed to update session control");
    }
  };

  // Handle panic logout all users
  const handlePanicLogout = async () => {
    if (
      !window.confirm(
        "Are you sure you want to log out ALL users? This action cannot be undone.",
      )
    ) {
      return;
    }

    try {
      await apiService.post("/api/security/panic-logout");
      toast.success("All users have been logged out");
      fetchActiveUsers();
    } catch (error) {
      console.error("Error during panic logout:", error);
      toast.error("Failed to logout all users");
    }
  };

  // Handle add notification rule
  const handleAddNotificationRule = async (rule) => {
    try {
      const response = await apiService.post(
        "/api/security/notification-rules",
        rule,
      );
      const data = unwrapResponse(response);
      setNotificationRules((prev) => [...prev, data.rule]);
      toast.success("Notification rule added");
    } catch (error) {
      console.error("Error adding notification rule:", error);
      toast.error("Failed to add notification rule");
    }
  };

  // Handle delete notification rule
  const handleDeleteNotificationRule = async (ruleId) => {
    try {
      await apiService.delete(`/api/security/notification-rules/${ruleId}`);
      setNotificationRules((prev) =>
        prev.filter((rule) => rule._id !== ruleId),
      );
      toast.success("Notification rule deleted");
    } catch (error) {
      console.error("Error deleting notification rule:", error);
      toast.error("Failed to delete notification rule");
    }
  };

  // Handle view log details
  const handleViewLogDetails = (log) => {
    setSelectedLog(log);
    setShowLogDetailsModal(true);
  };

  // Handle apply custom date range
  const handleApplyCustomDate = () => {
    if (!customDateRange.start || !customDateRange.end) {
      toast.error("Please select both start and end dates");
      return;
    }
    setDateFilter("Custom Range");
    setShowCustomDateModal(false);
    // fetchAuditLogs will be triggered by useEffect
  };

  const getStatusColor = (status) => {
    return status === "Success"
      ? "bg-green-100 text-green-700"
      : "bg-red-100 text-red-700";
  };

  const getStatusIcon = (status) => {
    return status === "Success" ? "fa-circle-check" : "fa-circle-xmark";
  };

  const getActionColor = (color) => {
    const colors = {
      blue: "text-blue-600",
      purple: "text-purple-600",
      red: "text-red-600",
      orange: "text-orange-600",
    };
    return colors[color] || "text-gray-600";
  };

  return (
    <div className="w-full min-h-screen bg-gray-50 px-1">
      <Breadcrumb
        items={[
          { label: "Home", href: "/home", icon: "fa-house" },
          { label: "Admin Controls", href: "/home/7", icon: "fa-user-shield" },
          { label: "Security Settings", icon: "fa-shield" },
        ]}
      />

      <div className="w-full p-6">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-[#111418] mb-2">
              Security Settings
            </h1>
            <p className="text-gray-600">
              Manage system-wide security configurations and monitor audit logs.
            </p>
          </div>
        </div>

        {/* Security Settings Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {settingsLoading ? (
            // Loading skeletons
            [...Array(3)].map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-lg border border-gray-200 p-6 animate-pulse"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 bg-gray-200 rounded-lg"></div>
                  <div className="flex-1">
                    <div className="h-5 bg-gray-200 rounded w-32 mb-2"></div>
                    <div className="h-6 bg-gray-200 rounded-full w-12"></div>
                  </div>
                </div>
                <div className="h-4 bg-gray-200 rounded w-full mb-4"></div>
                <div className="space-y-3">
                  <div className="h-4 bg-gray-200 rounded w-full"></div>
                  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                  <div className="h-4 bg-gray-200 rounded w-5/6"></div>
                </div>
                <div className="h-10 bg-gray-200 rounded-lg w-full mt-4"></div>
              </div>
            ))
          ) : (
            <>
              {/* Password Policy */}
              <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                      <i className="fa-solid fa-key text-blue-600 text-xl"></i>
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-[#111418]">
                        Password Policy
                      </h3>
                      <button className="w-6 h-6 rounded-full bg-blue-600 relative flex-shrink-0 mt-1">
                        <span className="absolute right-1 top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full transition-transform"></span>
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 mb-4">
                    Strict rules to ensure strong user credentials.
                  </p>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Min Length</span>
                      <span className="font-semibold text-gray-900">
                        {passwordPolicy.minLength} chars
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Special Chars</span>
                      <span className="font-semibold text-gray-900">
                        Required
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Expiry</span>
                      <span className="font-semibold text-gray-900">
                        {passwordPolicy.expiry} days
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => setShowPasswordModal(true)}
                    className="w-full mt-4 px-4 py-2 text-blue-600 hover:bg-blue-50 rounded-lg font-medium transition-colors text-sm"
                  >
                    Configure Rules
                  </button>
                </div>
              </div>

              {/* Multi-Factor Auth */}
              <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                      <i className="fa-solid fa-mobile-screen text-green-600 text-xl"></i>
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-[#111418]">
                        Multi-Factor Auth
                      </h3>
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-green-100 text-green-700 rounded text-xs font-medium mt-1">
                        <i className="fa-solid fa-circle-check"></i>
                        Enabled
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 mb-4">
                    Add an extra layer of security for all accounts.
                  </p>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Method</span>
                      <span className="font-semibold text-gray-900">
                        {mfaSettings.method}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Enforcement</span>
                      <span className="font-semibold text-gray-900">
                        {mfaSettings.enforcement}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Grace Period</span>
                      <span className="font-semibold text-gray-900">
                        {mfaSettings.gracePeriod}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => setShowMFAModal(true)}
                    className="w-full mt-4 px-4 py-2 text-blue-600 hover:bg-blue-50 rounded-lg font-medium transition-colors text-sm"
                  >
                    Manage Providers
                  </button>
                  <button
                    onClick={() => setShow2FAWizard(true)}
                    className="w-full mt-2 px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg font-medium transition-colors text-sm"
                  >
                    <i className="fa-solid fa-shield-halved mr-2"></i>Setup My
                    2FA
                  </button>
                </div>
              </div>

              {/* Session Control */}
              <div className="bg-white rounded-lg border-2 border-red-300 bg-gradient-to-br from-red-50 to-white overflow-hidden">
                <div className="p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center">
                      <i className="fa-solid fa-clock text-red-600 text-xl"></i>
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-[#111418]">
                        Session Control
                      </h3>
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-red-100 text-red-700 rounded text-xs font-medium mt-1">
                        Panic Logout
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 mb-4">
                    Manage timeouts and active device sessions.
                  </p>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Idle Timeout</span>
                      <span className="font-semibold text-gray-900">
                        {sessionControl.idleTimeout} Mins
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Concurrent Sessions</span>
                      <span className="font-semibold text-gray-900">
                        Max {sessionControl.concurrentSessions}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Active Users</span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded-full text-xs">
                        <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span>
                        {sessionControl.activeUsers} Online
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setShowSessionManagement(true);
                      fetchActiveSessions();
                    }}
                    className="w-full mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors text-sm flex items-center justify-center gap-2"
                  >
                    <i className="fa-solid fa-users"></i>
                    View Active Sessions
                  </button>
                  <button
                    onClick={() => setShowSessionModal(true)}
                    className="w-full mt-2 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium transition-colors text-sm border border-gray-200"
                  >
                    <i className="fa-solid fa-gear mr-1"></i>
                    Configure Settings
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* System Activity Logs */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-gray-200">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xl font-bold text-[#111418]">
                  System Activity Logs
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  View and export detailed records of all system events.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                {selectedLogs.length > 0 && (
                  <>
                    <span className="text-sm text-gray-600">
                      {selectedLogs.length} selected
                    </span>
                    <button
                      onClick={handleBulkExport}
                      aria-label="Export selected logs"
                      title="Export selected logs"
                      className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium flex items-center gap-2 transition-colors"
                    >
                      <i aria-hidden="true" className="fa-solid fa-download"></i>
                      <span className="hidden sm:inline">Export Selected</span>
                    </button>
                    <button
                      onClick={() => {
                        setSelectedLogs([]);
                      }}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition-colors"
                    >
                      Clear
                    </button>
                  </>
                )}
                <button
                  onClick={() => setShowNotificationModal(true)}
                  aria-label="Alert rules"
                  title="Alert rules"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-medium flex items-center gap-2 transition-colors"
                >
                  <i aria-hidden="true" className="fa-solid fa-bell"></i>
                  <span className="hidden sm:inline">Alert Rules</span>
                </button>
                <button
                  onClick={handleExportCSV}
                  aria-label="Export all logs"
                  title="Export all logs"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium flex items-center gap-2 transition-colors"
                >
                  <i aria-hidden="true" className="fa-solid fa-download"></i>
                  <span className="hidden sm:inline">Export All</span>
                </button>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <i className="fa-solid fa-calendar absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
                <select
                  value={dateFilter}
                  onChange={(e) => {
                    if (e.target.value === "Custom Range") {
                      setShowCustomDateModal(true);
                    } else {
                      setDateFilter(e.target.value);
                    }
                  }}
                  className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none"
                >
                  <option>All Time</option>
                  <option>Last 24 Hours</option>
                  <option>Last 7 Days</option>
                  <option>Last 30 Days</option>
                  <option>Last 90 Days</option>
                  <option>Last 6 Months</option>
                  <option>Last Year</option>
                  <option>Today</option>
                  <option>Yesterday</option>
                  <option>This Week</option>
                  <option>This Month</option>
                  <option>This Quarter</option>
                  <option>Custom Range</option>
                </select>
              </div>

              <div className="flex-1 min-w-0 relative">
                <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
                <input
                  type="text"
                  placeholder="Search by user or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="relative">
                <i className="fa-solid fa-filter absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
                <select
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none"
                >
                  <option>All Actions</option>
                  <option>Login</option>
                  <option>Logout</option>
                  <option>Config Update</option>
                  <option>Password Change</option>
                  <option>MFA Enable</option>
                  <option>MFA Disable</option>
                  <option>User Created</option>
                  <option>User Deleted</option>
                  <option>Permission Change</option>
                  <option>Export</option>
                  <option>Import</option>
                  <option>Access Denied</option>
                  <option>Session Terminated</option>
                  <option>Attendance Check-in</option>
                  <option>Attendance Check-out</option>
                  <option>Policy Updated</option>
                  <option>Data Access</option>
                </select>
              </div>

              <div className="relative">
                <i className="fa-solid fa-circle-check absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="pl-10 pr-4 py-2 px-5 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none"
                >
                  <option>All Statuses</option>
                  <option>Success</option>
                  <option>Failed</option>
                </select>
              </div>

              <button
                onClick={() => setShowSettingsHistory(true)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium flex items-center gap-2 transition-colors"
              >
                <i className="fa-solid fa-history"></i>
                Settings History
              </button>

              <button
                onClick={() => setRealTimeEnabled(!realTimeEnabled)}
                className={`px-4 py-2 rounded-lg font-medium flex items-center gap-2 transition-all ${
                  realTimeEnabled
                    ? "bg-gradient-to-r from-red-500 to-pink-500 text-white shadow-lg"
                    : "bg-gray-100 hover:bg-gray-200 text-gray-700"
                }`}
                title={
                  realTimeEnabled
                    ? "Disable real-time updates"
                    : "Enable real-time updates"
                }
              >
                <i
                  className={`fa-solid ${
                    realTimeEnabled ? "fa-wifi" : "fa-wifi text-gray-400"
                  }`}
                ></i>
                {realTimeEnabled ? (
                  <>
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                    </span>
                    Live
                  </>
                ) : (
                  "Real-Time"
                )}
              </button>

              <button
                onClick={() => setShowSessionManagement(true)}
                className="px-4 py-2 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg font-medium flex items-center gap-2 transition-colors"
              >
                <i className="fa-solid fa-users"></i>
                Active Sessions
              </button>

              <button
                onClick={() => setShowAnalyticsDashboard(true)}
                className="px-4 py-2 bg-purple-100 hover:bg-purple-200 text-purple-700 rounded-lg font-medium flex items-center gap-2 transition-colors"
              >
                <i className="fa-solid fa-chart-line"></i>
                Analytics
              </button>

              <button
                onClick={() => setShowExportOptions(true)}
                className="px-4 py-2 bg-green-100 hover:bg-green-200 text-green-700 rounded-lg font-medium flex items-center gap-2 transition-colors"
              >
                <i className="fa-solid fa-file-export"></i>
                Export
              </button>

              <button
                onClick={() => setShowComplianceReports(true)}
                className="px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-700 rounded-lg font-medium flex items-center gap-2 transition-colors"
              >
                <i className="fa-solid fa-clipboard-check"></i>
                Compliance
              </button>
            </div>
          </div>

          {/* Logs Table */}
          <div className="min-w-0">
            <label className="flex lg:hidden items-center gap-2 px-4 py-3 bg-gray-50 text-sm text-gray-700">
              <input type="checkbox" checked={selectAll} disabled={!activityLogs.length || logsLoading} onChange={handleSelectAll} className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500" />
              Select all visible logs
            </label>
            <table className="block lg:table w-full lg:table-fixed">
              <thead className="hidden lg:table-header-group bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="w-10 px-2 py-3 text-left">
                    <input
                      type="checkbox"
                      checked={selectAll}
                      onChange={handleSelectAll}
                      disabled={!activityLogs.length || logsLoading}
                      aria-label="Select all visible logs"
                      className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                    />
                  </th>
                  <th className="px-2 py-3 text-left text-xs font-semibold text-gray-600 uppercase">
                    Timestamp
                  </th>
                  <th className="px-2 py-3 text-left text-xs font-semibold text-gray-600 uppercase">
                    Actor
                  </th>
                  <th className="px-2 py-3 text-left text-xs font-semibold text-gray-600 uppercase">
                    Action
                  </th>
                  <th className="px-2 py-3 text-left text-xs font-semibold text-gray-600 uppercase">
                    IP Address
                  </th>
                  <th className="px-2 py-3 text-left text-xs font-semibold text-gray-600 uppercase">
                    Description
                  </th>
                  <th className="px-2 py-3 text-left text-xs font-semibold text-gray-600 uppercase">
                    Status
                  </th>
                  <th className="w-14 px-2 py-3 text-left text-xs font-semibold text-gray-600 uppercase">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="block lg:table-row-group divide-y divide-gray-200">
                {logsLoading ? (
                  <tr className="block lg:table-row">
                    <td colSpan="8" className="block lg:table-cell px-4 py-8 text-center text-sm text-gray-500" role="status">Loading activity logs...</td>
                  </tr>
                ) : activityLogs.length === 0 ? (
                  <tr className="block lg:table-row">
                    <td colSpan="8" className="block lg:table-cell px-4 py-12 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <i className="fa-solid fa-inbox text-gray-300 text-4xl"></i>
                        <p className="text-gray-500 font-medium">
                          No activity logs found
                        </p>
                        <p className="text-gray-400 text-sm">
                          Try adjusting your filters
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  activityLogs.map((log) => (
                    <tr key={log._id} className="block lg:table-row py-3 lg:py-0 hover:bg-gray-50">
                      <td className="block lg:table-cell px-4 lg:px-2 py-1 lg:py-4">
                        <input
                          type="checkbox"
                          checked={selectedLogs.includes(log._id)}
                          onChange={() => handleSelectLog(log._id)}
                          aria-label={`Select log for ${log.actor?.userName || "unknown user"}`}
                          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                        />
                      </td>
                      <td className="block lg:table-cell px-4 lg:px-2 py-1 lg:py-4 align-top break-words">
                        <span className="lg:hidden text-xs font-semibold text-gray-500">Timestamp: </span>
                        <span className="text-sm text-gray-900">
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                      </td>
                      <td className="block lg:table-cell px-4 lg:px-2 py-1 lg:py-4 align-top break-words">
                        <span className="lg:hidden text-xs font-semibold text-gray-500">Actor</span>
                        <div className="flex items-center gap-2">
                          <AuditAvatar log={log} className="w-8 h-8 text-xs" />
                          <div className="min-w-0 break-words"><span className="text-sm text-gray-900">{log.actor?.userName || "Unknown"}</span>
                            <p className="text-xs text-gray-500">{log.actor?.identitySource === "authenticated" ? "Authenticated account" : "Identity unverified"}</p>
                            {log.eventSource === "client-submitted" && <p className="text-xs text-gray-500">Client-submitted event</p>}
                          </div>
                        </div>
                      </td>
                      <td className="block lg:table-cell px-4 lg:px-2 py-1 lg:py-4 align-top break-words">
                        <span className="lg:hidden text-xs font-semibold text-gray-500">Action: </span>
                        <span
                          className={`text-sm font-medium ${getActionColor(
                            log.actionColor,
                          )}`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="block lg:table-cell px-4 lg:px-2 py-1 lg:py-4 align-top break-all">
                        <span className="lg:hidden text-xs font-semibold text-gray-500">IP address: </span>
                        <span className="text-sm text-gray-900 font-mono">
                          {log.ipAddress || "N/A"}
                        </span>
                      </td>
                      <td className="block lg:table-cell px-4 lg:px-2 py-1 lg:py-4 align-top break-words">
                        <span className="lg:hidden text-xs font-semibold text-gray-500">Description: </span>
                        <span className="text-sm text-gray-600">
                          {log.description}
                        </span>
                      </td>
                      <td className="block lg:table-cell px-4 lg:px-2 py-1 lg:py-4 align-top break-words">
                        <span className="lg:hidden text-xs font-semibold text-gray-500 mr-1">Status:</span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(
                            log.status,
                          )}`}
                        >
                          <i
                            className={`fa-solid ${getStatusIcon(log.status)}`}
                          ></i>
                          {log.status}
                        </span>
                      </td>
                      <td className="block lg:table-cell px-4 lg:px-2 py-1 lg:py-4 align-top">
                        <button
                          onClick={() => handleViewLogDetails(log)}
                          aria-label={`View details for ${log.actor?.userName || "unknown user"}`}
                          title="View details"
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg text-sm font-medium transition-colors"
                        >
                          <i aria-hidden="true" className="fa-solid fa-eye"></i>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="px-4 sm:px-6 py-4 bg-gray-50 border-t border-gray-200 flex flex-wrap gap-3 items-center justify-between">
            <p className="text-sm text-gray-600">
              Showing {(pagination.page - 1) * pagination.limit + 1} to{" "}
              {Math.min(pagination.page * pagination.limit, pagination.total)}{" "}
              of {pagination.total} results
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => handlePageChange(pagination.page - 1)}
                disabled={pagination.page === 1}
                className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-100 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              {[...Array(Math.min(5, pagination.pages))].map((_, idx) => {
                const pageNum = idx + 1;
                return (
                  <button
                    key={pageNum}
                    onClick={() => handlePageChange(pageNum)}
                    className={`hidden sm:inline-block px-3 py-1 rounded text-sm font-medium ${
                      pagination.page === pageNum
                        ? "bg-blue-600 text-white"
                        : "border border-gray-300 hover:bg-gray-100"
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
              {pagination.pages > 5 && (
                <>
                  <span className="hidden sm:inline px-2 text-gray-500">...</span>
                  <button
                    onClick={() => handlePageChange(pagination.pages)}
                    className="hidden sm:inline-block px-3 py-1 border border-gray-300 rounded hover:bg-gray-100 text-sm"
                  >
                    {pagination.pages}
                  </button>
                </>
              )}
              <button
                onClick={() => handlePageChange(pagination.page + 1)}
                disabled={pagination.page === pagination.pages}
                className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-100 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Password Policy Modal */}
      {showPasswordModal && (
        <PasswordPolicyModal
          passwordPolicy={passwordPolicy}
          onClose={() => setShowPasswordModal(false)}
          onSave={handleUpdatePasswordPolicy}
        />
      )}

      {/* MFA Settings Modal */}
      {showMFAModal && (
        <MFASettingsModal
          mfaSettings={mfaSettings}
          onClose={() => setShowMFAModal(false)}
          onSave={handleUpdateMFASettings}
        />
      )}

      {/* Session Control Modal */}
      {showSessionModal && (
        <SessionControlModal
          sessionControl={sessionControl}
          onClose={() => setShowSessionModal(false)}
          onSave={handleUpdateSessionControl}
          onPanicLogout={handlePanicLogout}
        />
      )}

      {/* Log Details Modal */}
      {showLogDetailsModal && selectedLog && (
        <AuditLogDetail
          log={selectedLog}
          onClose={() => setShowLogDetailsModal(false)}
        />
      )}

      {/* Custom Date Range Modal */}
      {showCustomDateModal && (
        <CustomDateRangeModal
          customDateRange={customDateRange}
          setCustomDateRange={setCustomDateRange}
          onClose={() => setShowCustomDateModal(false)}
          onApply={handleApplyCustomDate}
        />
      )}

      {/* Notification Rules Modal */}
      {showNotificationModal && (
        <NotificationRulesModal
          notificationRules={notificationRules}
          onClose={() => setShowNotificationModal(false)}
          onAddRule={handleAddNotificationRule}
          onDeleteRule={handleDeleteNotificationRule}
        />
      )}

      {/* Settings History Modal */}
      {showSettingsHistory && (
        <SettingsHistoryModal
          settingsHistory={settingsHistory}
          onClose={() => setShowSettingsHistory(false)}
        />
      )}

      {/* Session Management Modal */}
      {showSessionManagement && (
        <SessionManagementModal
          isOpen={showSessionManagement}
          onClose={() => setShowSessionManagement(false)}
          sessions={activeSessions}
          onKillSession={async (sessionId) => {
            try {
              await apiService.delete(`/api/security/sessions/${sessionId}`);
              toast.success("Session terminated successfully");
              fetchActiveSessions();
            } catch (error) {
              console.error("Error killing session:", error);
              toast.error("Failed to terminate session");
            }
          }}
          onRefresh={fetchActiveSessions}
        />
      )}

      {/* Analytics Dashboard Modal */}
      {showAnalyticsDashboard && (
        <AnalyticsDashboardModal
          isOpen={showAnalyticsDashboard}
          onClose={() => setShowAnalyticsDashboard(false)}
          data={analyticsData}
        />
      )}

      {/* Export Options Modal */}
      {showExportOptions && (
        <ExportOptionsModal
          isOpen={showExportOptions}
          onClose={() => setShowExportOptions(false)}
          onExport={async (options) => {
            try {
              const { format, dateRange, includeMetadata } = options;
              const params = new URLSearchParams();

              if (dateRange !== "all") {
                params.append("dateRange", dateRange);
              }
              if (!includeMetadata) {
                params.append("noMetadata", "true");
              }

              const response = await apiService.get(
                `/api/audit-logs/export/${format}?${params.toString()}`,
                { responseType: "blob" },
              );

              const payload = response?.data ?? response;
              const blob = new Blob([payload]);
              const url = window.URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = `audit-logs-${
                new Date().toISOString().split("T")[0]
              }.${format}`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              window.URL.revokeObjectURL(url);

              toast.success(`Audit logs exported as ${format.toUpperCase()}`);
              setShowExportOptions(false);
            } catch (error) {
              console.error("Error exporting logs:", error);
              toast.error("Failed to export logs");
            }
          }}
        />
      )}

      {/* Compliance Reports Modal */}
      {showComplianceReports && (
        <ComplianceReportsModal
          isOpen={showComplianceReports}
          onClose={() => setShowComplianceReports(false)}
          onGenerate={async (reportType) => {
            try {
              toast.loading("Generating compliance report...");
              const response = await apiService.post(
                "/api/security/compliance-report",
                {
                  type: reportType,
                },
              );
              const payload = response?.data ?? response;

              toast.dismiss();
              toast.success("Compliance report generated successfully");

              // Download the report
              const blob = new Blob([JSON.stringify(payload, null, 2)]);
              const url = window.URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = `${reportType}-compliance-report-${
                new Date().toISOString().split("T")[0]
              }.json`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              window.URL.revokeObjectURL(url);

              setShowComplianceReports(false);
            } catch (error) {
              toast.dismiss();
              console.error("Error generating compliance report:", error);
              toast.error("Failed to generate compliance report");
            }
          }}
        />
      )}

      {/* 2FA Setup Wizard Modal */}
      {show2FAWizard && (
        <TwoFAWizardModal
          isOpen={show2FAWizard}
          onClose={() => setShow2FAWizard(false)}
          onComplete={() => {
            toast.success("2FA setup completed successfully");
            setShow2FAWizard(false);
          }}
        />
      )}
    </div>
  );
};

// Password Policy Modal Component
const PasswordPolicyModal = ({ passwordPolicy, onClose, onSave }) => {
  const [formData, setFormData] = useState(passwordPolicy);
  const [isSaving, setIsSaving] = useState(false);

  const isDirty =
    formData.enabled !== passwordPolicy.enabled ||
    formData.minLength !== passwordPolicy.minLength ||
    formData.specialChars !== passwordPolicy.specialChars ||
    formData.expiry !== passwordPolicy.expiry;

  const handleSave = async () => {
    if (!isDirty || isSaving) return;
    setIsSaving(true);
    try {
      await onSave(formData);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-gray-900">
              Password Policy Settings
            </h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <i className="fa-solid fa-times text-xl"></i>
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <label className="flex items-center gap-3 mb-4">
              <input
                type="checkbox"
                checked={formData.enabled}
                onChange={(e) =>
                  setFormData({ ...formData, enabled: e.target.checked })
                }
                className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="text-lg font-semibold text-gray-900">
                Enable Password Policy
              </span>
            </label>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Minimum Length <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              value={formData.minLength}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  minLength: parseInt(e.target.value),
                })
              }
              min="8"
              max="32"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-sm text-gray-500 mt-1">
              Password must be at least {formData.minLength} characters long
            </p>
          </div>

          <div>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.specialChars}
                onChange={(e) =>
                  setFormData({ ...formData, specialChars: e.target.checked })
                }
                className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-gray-900">
                Require special characters (!@#$%^&*)
              </span>
            </label>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Password Expiry (days)
            </label>
            <input
              type="number"
              value={formData.expiry}
              onChange={(e) =>
                setFormData({ ...formData, expiry: parseInt(e.target.value) })
              }
              min="30"
              max="365"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-sm text-gray-500 mt-1">
              Users will be prompted to change password after {formData.expiry}{" "}
              days
            </p>
          </div>
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            disabled={isSaving}
            className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isSaving && (
              <i className="fa-solid fa-circle-notch fa-spin text-sm"></i>
            )}
            {isSaving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
};

// MFA Settings Modal Component
const MFASettingsModal = ({ mfaSettings, onClose, onSave }) => {
  const [formData, setFormData] = useState(mfaSettings);
  const [isSaving, setIsSaving] = useState(false);

  // Test OTP state
  const [showTestOTP, setShowTestOTP] = useState(false);
  const [testOTPSent, setTestOTPSent] = useState(false);
  const [testOTPCode, setTestOTPCode] = useState("");
  const [testMaskedTarget, setTestMaskedTarget] = useState("");
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [isVerifyingTest, setIsVerifyingTest] = useState(false);

  const isDirty =
    formData.enabled !== mfaSettings.enabled ||
    formData.method !== mfaSettings.method ||
    formData.enforcement !== mfaSettings.enforcement ||
    formData.gracePeriod !== mfaSettings.gracePeriod;

  const isOTPMethod = formData.method === "Email" || formData.method === "SMS";

  const methodInfoMap = {
    Email: {
      icon: "fa-envelope",
      color: "blue",
      message:
        "A 6-digit code will be sent to each user's registered email address when they log in.",
    },
    SMS: {
      icon: "fa-mobile-screen",
      color: "green",
      message:
        "A 6-digit code will be sent via SMS to each user's registered phone number when they log in.",
    },
    "Authenticator App": {
      icon: "fa-key",
      color: "purple",
      message:
        "TOTP-based authenticator apps (Google Authenticator, Authy, etc.) are supported.",
    },
  };

  const currentInfo =
    methodInfoMap[formData.method] || methodInfoMap["Authenticator App"];

  const handleSave = async () => {
    if (!isDirty || isSaving) return;
    setIsSaving(true);
    try {
      await onSave(formData);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTestOTP = async () => {
    setIsSendingTest(true);
    setTestOTPSent(false);
    setTestOTPCode("");
    try {
      const response = await apiService.post("/api/mfa/send-otp", {});
      const payload = response?.data ?? response;
      setTestMaskedTarget(payload.maskedTarget || "");
      setTestOTPSent(true);
      toast.success(`OTP sent to ${payload.maskedTarget}`);
    } catch (error) {
      const msg = error?.response?.data?.message || "Failed to send test OTP";
      toast.error(msg);
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleVerifyTestOTP = async () => {
    if (!testOTPCode.trim()) return;
    setIsVerifyingTest(true);
    try {
      await apiService.post("/api/mfa/verify-otp", { code: testOTPCode });
      toast.success("✅ OTP verified successfully! Delivery is working.");
      setTestOTPSent(false);
      setTestOTPCode("");
      setShowTestOTP(false);
    } catch (error) {
      const msg = error?.response?.data?.message || "OTP verification failed";
      toast.error(msg);
    } finally {
      setIsVerifyingTest(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-gray-900">
              Multi-Factor Authentication
            </h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <i className="fa-solid fa-times text-xl"></i>
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Enable toggle */}
          <div>
            <label className="flex items-center gap-3 mb-4">
              <input
                type="checkbox"
                checked={formData.enabled}
                onChange={(e) =>
                  setFormData({ ...formData, enabled: e.target.checked })
                }
                className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="text-lg font-semibold text-gray-900">
                Enable MFA
              </span>
            </label>
          </div>

          {/* Authentication Method */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Authentication Method
            </label>
            <select
              value={formData.method}
              onChange={(e) =>
                setFormData({ ...formData, method: e.target.value })
              }
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="Authenticator App">Authenticator App</option>
              <option value="Email">Email OTP</option>
              <option value="SMS">SMS OTP</option>
            </select>

            {/* Info banner */}
            <div
              className={`mt-3 flex items-start gap-3 p-3 rounded-lg ${
                currentInfo.color === "blue"
                  ? "bg-blue-50 border border-blue-200"
                  : currentInfo.color === "green"
                    ? "bg-green-50 border border-green-200"
                    : "bg-purple-50 border border-purple-200"
              }`}
            >
              <i
                className={`fa-solid ${currentInfo.icon} mt-0.5 ${
                  currentInfo.color === "blue"
                    ? "text-blue-500"
                    : currentInfo.color === "green"
                      ? "text-green-500"
                      : "text-purple-500"
                }`}
              ></i>
              <p
                className={`text-sm ${
                  currentInfo.color === "blue"
                    ? "text-blue-700"
                    : currentInfo.color === "green"
                      ? "text-green-700"
                      : "text-purple-700"
                }`}
              >
                {currentInfo.message}
              </p>
            </div>
          </div>

          {/* Test OTP (only for Email/SMS) */}
          {isOTPMethod && (
            <div className="border border-dashed border-gray-300 rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-flask text-gray-500 text-sm"></i>
                  <span className="text-sm font-medium text-gray-700">
                    Test OTP Delivery
                  </span>
                </div>
                <button
                  onClick={() => {
                    setShowTestOTP(!showTestOTP);
                    setTestOTPSent(false);
                    setTestOTPCode("");
                  }}
                  className="text-xs text-blue-600 hover:underline"
                >
                  {showTestOTP ? "Hide" : "Send a test"}
                </button>
              </div>
              <p className="text-xs text-gray-500">
                Verify that OTP delivery is working before saving.
              </p>

              {showTestOTP && (
                <div className="mt-4 space-y-3">
                  {!testOTPSent ? (
                    <button
                      onClick={handleSendTestOTP}
                      disabled={isSendingTest}
                      className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {isSendingTest ? (
                        <>
                          <i className="fa-solid fa-circle-notch fa-spin"></i>
                          Sending...
                        </>
                      ) : (
                        <>
                          <i
                            className={`fa-solid ${
                              formData.method === "SMS"
                                ? "fa-mobile-screen"
                                : "fa-paper-plane"
                            }`}
                          ></i>
                          Send Test OTP via {formData.method}
                        </>
                      )}
                    </button>
                  ) : (
                    <>
                      <p className="text-sm text-green-700 bg-green-50 p-2 rounded">
                        <i className="fa-solid fa-check-circle mr-1"></i>
                        Code sent to <strong>{testMaskedTarget}</strong>. Enter
                        it below to verify.
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={testOTPCode}
                          onChange={(e) =>
                            setTestOTPCode(
                              e.target.value.replace(/\D/g, "").slice(0, 6),
                            )
                          }
                          placeholder="Enter 6-digit code"
                          maxLength={6}
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono tracking-widest"
                        />
                        <button
                          onClick={handleVerifyTestOTP}
                          disabled={testOTPCode.length !== 6 || isVerifyingTest}
                          className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                        >
                          {isVerifyingTest ? (
                            <i className="fa-solid fa-circle-notch fa-spin"></i>
                          ) : (
                            "Verify"
                          )}
                        </button>
                      </div>
                      <button
                        onClick={handleSendTestOTP}
                        disabled={isSendingTest}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        Resend code
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Enforcement Policy */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Enforcement Policy
            </label>
            <select
              value={formData.enforcement}
              onChange={(e) =>
                setFormData({ ...formData, enforcement: e.target.value })
              }
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option>All Users</option>
              <option>Admins Only</option>
              <option>Optional</option>
            </select>
          </div>

          {/* Grace Period */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Grace Period
            </label>
            <select
              value={formData.gracePeriod}
              onChange={(e) =>
                setFormData({ ...formData, gracePeriod: e.target.value })
              }
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option>None</option>
              <option>7 Days</option>
              <option>14 Days</option>
              <option>30 Days</option>
            </select>
          </div>
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            disabled={isSaving}
            className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isSaving && (
              <i className="fa-solid fa-circle-notch fa-spin text-sm"></i>
            )}
            {isSaving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Session Control Modal Component
const SessionControlModal = ({
  sessionControl,
  onClose,
  onSave,
  onPanicLogout,
}) => {
  const [formData, setFormData] = useState(sessionControl);
  const [isSaving, setIsSaving] = useState(false);

  const isDirty =
    formData.idleTimeout !== sessionControl.idleTimeout ||
    formData.concurrentSessions !== sessionControl.concurrentSessions;

  const handleSave = async () => {
    if (!isDirty || isSaving) return;
    setIsSaving(true);
    try {
      await onSave(formData);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-gray-900">
              Session Control
            </h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <i className="fa-solid fa-times text-xl"></i>
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Idle Timeout (minutes)
            </label>
            <input
              type="number"
              value={formData.idleTimeout}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  idleTimeout: parseInt(e.target.value),
                })
              }
              min="5"
              max="120"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-sm text-gray-500 mt-1">
              Automatically log out inactive users after {formData.idleTimeout}{" "}
              minutes
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Maximum Concurrent Sessions
            </label>
            <input
              type="number"
              value={formData.concurrentSessions}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  concurrentSessions: parseInt(e.target.value),
                })
              }
              min="1"
              max="10"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-sm text-gray-500 mt-1">
              Maximum number of simultaneous logins per user
            </p>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">
                Active Users
              </span>
              <span className="inline-flex items-center gap-1.5 text-2xl font-bold text-blue-600">
                {sessionControl.activeUsers}
              </span>
            </div>
            <p className="text-xs text-gray-500">
              Currently active users in the system
            </p>
          </div>

          <div className="bg-red-50 border-2 border-red-300 p-4 rounded-lg">
            <div className="flex items-center gap-3 mb-3">
              <i className="fa-solid fa-triangle-exclamation text-red-600 text-xl"></i>
              <h3 className="font-bold text-red-900">Emergency Panic Logout</h3>
            </div>
            <p className="text-sm text-red-700 mb-4">
              This will immediately terminate all active user sessions. Use only
              in emergency situations.
            </p>
            <button
              onClick={onPanicLogout}
              className="w-full px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium flex items-center justify-center gap-2"
            >
              <i className="fa-solid fa-power-off"></i>
              Logout All Users Now
            </button>
          </div>
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            disabled={isSaving}
            className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isSaving && (
              <i className="fa-solid fa-circle-notch fa-spin text-sm"></i>
            )}
            {isSaving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Old LogDetailsModal replaced with enhanced AuditLogDetail component (see imports)

// Custom Date Range Modal Component
const CustomDateRangeModal = ({
  customDateRange,
  setCustomDateRange,
  onClose,
  onApply,
}) => {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-md w-full">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-gray-900">
              Custom Date Range
            </h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <i className="fa-solid fa-times text-xl"></i>
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Start Date
            </label>
            <input
              type="date"
              value={customDateRange.start}
              onChange={(e) =>
                setCustomDateRange({
                  ...customDateRange,
                  start: e.target.value,
                })
              }
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              End Date
            </label>
            <input
              type="date"
              value={customDateRange.end}
              onChange={(e) =>
                setCustomDateRange({ ...customDateRange, end: e.target.value })
              }
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium"
          >
            Cancel
          </button>
          <button
            onClick={onApply}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};

// Notification Rules Modal Component
const NotificationRulesModal = ({
  notificationRules,
  onClose,
  onAddRule,
  onDeleteRule,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newRule, setNewRule] = useState({
    name: "",
    event: "Login",
    condition: "Failed",
    recipient: "",
    enabled: true,
  });

  const handleAddRule = () => {
    if (!newRule.name || !newRule.recipient) {
      toast.error("Please fill in all required fields");
      return;
    }
    onAddRule(newRule);
    setNewRule({
      name: "",
      event: "Login",
      condition: "Failed",
      recipient: "",
      enabled: true,
    });
    setShowAddForm(false);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">
                Notification Rules
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Configure alerts for specific security events
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <i className="fa-solid fa-times text-xl"></i>
            </button>
          </div>
        </div>

        <div className="p-6">
          <div className="mb-6">
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium flex items-center gap-2"
            >
              <i className="fa-solid fa-plus"></i>
              Add New Rule
            </button>
          </div>

          {showAddForm && (
            <div className="bg-gray-50 p-4 rounded-lg mb-6 border-2 border-blue-200">
              <h3 className="font-semibold text-gray-900 mb-4">
                New Notification Rule
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Rule Name
                  </label>
                  <input
                    type="text"
                    value={newRule.name}
                    onChange={(e) =>
                      setNewRule({ ...newRule, name: e.target.value })
                    }
                    placeholder="e.g., Failed Login Alerts"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Event Type
                  </label>
                  <select
                    value={newRule.event}
                    onChange={(e) =>
                      setNewRule({ ...newRule, event: e.target.value })
                    }
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option>Login</option>
                    <option>Config Update</option>
                    <option>Export</option>
                    <option>Access Denied</option>
                    <option>Password Change</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Condition
                  </label>
                  <select
                    value={newRule.condition}
                    onChange={(e) =>
                      setNewRule({ ...newRule, condition: e.target.value })
                    }
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option>Failed</option>
                    <option>Success</option>
                    <option>Any</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Recipient Email
                  </label>
                  <input
                    type="email"
                    value={newRule.recipient}
                    onChange={(e) =>
                      setNewRule({ ...newRule, recipient: e.target.value })
                    }
                    placeholder="admin@example.com"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-4">
                <button
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddRule}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Add Rule
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {notificationRules.length === 0 ? (
              <div className="text-center py-12">
                <i className="fa-solid fa-bell-slash text-gray-300 text-4xl mb-3"></i>
                <p className="text-gray-500 font-medium">
                  No notification rules configured
                </p>
                <p className="text-gray-400 text-sm">
                  Add a rule to receive alerts for security events
                </p>
              </div>
            ) : (
              notificationRules.map((rule) => (
                <div
                  key={rule._id}
                  className="bg-white border border-gray-200 rounded-lg p-4 flex items-center justify-between"
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                        rule.enabled ? "bg-green-100" : "bg-gray-100"
                      }`}
                    >
                      <i
                        className={`fa-solid fa-bell ${
                          rule.enabled ? "text-green-600" : "text-gray-400"
                        }`}
                      ></i>
                    </div>
                    <div>
                      <h4 className="font-semibold text-gray-900">
                        {rule.name}
                      </h4>
                      <p className="text-sm text-gray-600">
                        Alert on{" "}
                        <span className="font-medium">{rule.event}</span> -{" "}
                        <span className="font-medium">{rule.condition}</span> →{" "}
                        {rule.recipient}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => onDeleteRule(rule._id)}
                    className="px-3 py-1 text-red-600 hover:bg-red-50 rounded-lg text-sm font-medium"
                  >
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// Settings History Modal Component
const SettingsHistoryModal = ({ settingsHistory, onClose }) => {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">
                Settings Change History
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Track all changes to security configurations
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <i className="fa-solid fa-times text-xl"></i>
            </button>
          </div>
        </div>

        <div className="p-6">
          {settingsHistory.length === 0 ? (
            <div className="text-center py-12">
              <i className="fa-solid fa-clock-rotate-left text-gray-300 text-4xl mb-3"></i>
              <p className="text-gray-500 font-medium">
                No settings history available
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {settingsHistory.map((item, idx) => (
                <div
                  key={idx}
                  className="border-l-4 border-blue-500 bg-gray-50 p-4 rounded-r-lg"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <span className="font-semibold text-gray-900">
                          {item.setting}
                        </span>
                        <span className="text-sm text-gray-500">
                          {new Date(item.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 mb-2">
                        {item.change}
                      </p>
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 text-xs font-semibold">
                          {item.changedBy?.initials || "??"}
                        </div>
                        <span className="text-sm text-gray-600">
                          {item.changedBy?.userName || "Unknown"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// Session Management Modal Component
const SessionManagementModal = ({
  isOpen,
  onClose,
  sessions,
  onKillSession,
  onRefresh,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-6 bg-gradient-to-r from-blue-600 to-blue-700 text-white flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold">Active Sessions Management</h2>
            <p className="text-blue-100 mt-1">
              View and manage user sessions in real-time
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:text-gray-200 transition-colors"
          >
            <i className="fa-solid fa-times text-2xl"></i>
          </button>
        </div>

        <div className="p-6 flex-1 overflow-y-auto">
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-gray-900">
                {sessions.length}
              </span>
              <span className="text-gray-600">Active Sessions</span>
            </div>
            <button
              onClick={onRefresh}
              className="px-4 py-2 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg font-medium flex items-center gap-2 transition-colors"
            >
              <i className="fa-solid fa-rotate"></i>
              Refresh
            </button>
          </div>

          {sessions.length === 0 ? (
            <div className="text-center py-12">
              <i className="fa-solid fa-users-slash text-gray-300 text-5xl mb-4"></i>
              <p className="text-gray-500 font-medium">No active sessions</p>
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 flex-1">
                      <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white font-bold text-lg flex-shrink-0">
                        {session.userName?.charAt(0)?.toUpperCase() || "U"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <h3 className="font-semibold text-gray-900">
                            {session.userName}
                          </h3>
                          <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs font-medium rounded-full flex items-center gap-1">
                            <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span>
                            Active
                          </span>
                          {session.role && (
                            <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs font-medium rounded-full">
                              {session.role}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 truncate">
                          {session.userEmail}
                        </p>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-3 text-sm">
                          {session.department && (
                            <div>
                              <span className="text-gray-500">Department:</span>
                              <p className="text-gray-900 font-medium">
                                {session.department}
                              </p>
                            </div>
                          )}
                          {session.jobTitle && (
                            <div>
                              <span className="text-gray-500">Job Title:</span>
                              <p className="text-gray-900 font-medium">
                                {session.jobTitle}
                              </p>
                            </div>
                          )}
                          <div>
                            <span className="text-gray-500">Last Active:</span>
                            <p className="text-gray-900 font-medium">
                              {session.lastActivity}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => onKillSession(session.id)}
                      className="ml-4 px-4 py-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg font-medium flex items-center gap-2 transition-colors flex-shrink-0"
                    >
                      <i className="fa-solid fa-ban"></i>
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// Advanced Analytics Dashboard Modal Component
const AnalyticsDashboardModal = ({ isOpen, onClose, data }) => {
  if (!isOpen || !data) return null;

  const { summary, actionStats, dailyActivity, topUsers } = data;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-[1400px] w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-6 bg-gradient-to-r from-purple-600 to-pink-600 text-white flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold">Security Analytics Dashboard</h2>
            <p className="text-purple-100 mt-1">
              Comprehensive security metrics and insights
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:text-gray-200 transition-colors"
          >
            <i className="fa-solid fa-times text-2xl"></i>
          </button>
        </div>

        <div className="p-6 flex-1 overflow-y-auto">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg p-6 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-100 text-sm font-medium">
                    Total Audit Logs
                  </p>
                  <p className="text-3xl font-bold mt-2">
                    {summary.totalLogs?.toLocaleString() || 0}
                  </p>
                  <p className="text-blue-100 text-xs mt-2">
                    {summary.recentLogs} in last 30 days
                  </p>
                </div>
                <div className="bg-white bg-opacity-20 rounded-full p-4">
                  <i className="fa-solid fa-chart-line text-3xl"></i>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-lg p-6 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-green-100 text-sm font-medium">
                    Successful Logins
                  </p>
                  <p className="text-3xl font-bold mt-2">
                    {summary.successfulLogins?.toLocaleString() || 0}
                  </p>
                  <p className="text-green-100 text-xs mt-2">
                    Authentication succeeded
                  </p>
                </div>
                <div className="bg-white bg-opacity-20 rounded-full p-4">
                  <i className="fa-solid fa-check-circle text-3xl"></i>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-red-500 to-red-600 rounded-lg p-6 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-red-100 text-sm font-medium">
                    Failed Logins
                  </p>
                  <p className="text-3xl font-bold mt-2">
                    {summary.failedLogins?.toLocaleString() || 0}
                  </p>
                  <p className="text-red-100 text-xs mt-2">
                    Authentication failed
                  </p>
                </div>
                <div className="bg-white bg-opacity-20 rounded-full p-4">
                  <i className="fa-solid fa-exclamation-triangle text-3xl"></i>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-lg p-6 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-purple-100 text-sm font-medium">
                    Config Changes
                  </p>
                  <p className="text-3xl font-bold mt-2">
                    {summary.configChanges?.toLocaleString() || 0}
                  </p>
                  <p className="text-purple-100 text-xs mt-2">
                    System configurations
                  </p>
                </div>
                <div className="bg-white bg-opacity-20 rounded-full p-4">
                  <i className="fa-solid fa-cog text-3xl"></i>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-amber-500 to-amber-600 rounded-lg p-6 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-amber-100 text-sm font-medium">
                    Access Denied
                  </p>
                  <p className="text-3xl font-bold mt-2">
                    {summary.accessDenied?.toLocaleString() || 0}
                  </p>
                  <p className="text-amber-100 text-xs mt-2">
                    Unauthorized attempts
                  </p>
                </div>
                <div className="bg-white bg-opacity-20 rounded-full p-4">
                  <i className="fa-solid fa-ban text-3xl"></i>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-cyan-500 to-cyan-600 rounded-lg p-6 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-cyan-100 text-sm font-medium">
                    Recent Activity
                  </p>
                  <p className="text-3xl font-bold mt-2">
                    {summary.recentLogs?.toLocaleString() || 0}
                  </p>
                  <p className="text-cyan-100 text-xs mt-2">Last 30 days</p>
                </div>
                <div className="bg-white bg-opacity-20 rounded-full p-4">
                  <i className="fa-solid fa-clock text-3xl"></i>
                </div>
              </div>
            </div>
          </div>

          {/* Charts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* Action Statistics */}
            <div className="bg-white border border-gray-200 rounded-lg p-6 shadow">
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <i className="fa-solid fa-chart-bar text-purple-600"></i>
                Activity by Action Type
              </h3>
              <div className="space-y-3">
                {actionStats?.slice(0, 8).map((stat, idx) => {
                  const total = actionStats.reduce(
                    (sum, s) => sum + s.count,
                    0,
                  );
                  const percentage = ((stat.count / total) * 100).toFixed(1);
                  return (
                    <div key={idx}>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-sm font-medium text-gray-700">
                          {stat._id || "Unknown"}
                        </span>
                        <span className="text-sm font-bold text-gray-900">
                          {stat.count} ({percentage}%)
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-gradient-to-r from-purple-500 to-pink-500 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${percentage}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Users */}
            <div className="bg-white border border-gray-200 rounded-lg p-6 shadow">
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <i className="fa-solid fa-users text-blue-600"></i>
                Top Active Users
              </h3>
              <div className="space-y-3">
                {topUsers?.slice(0, 8).map((user, idx) => {
                  const maxCount = topUsers[0]?.count || 1;
                  const percentage = ((user.count / maxCount) * 100).toFixed(1);
                  return (
                    <div key={idx} className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                        {(user._id || "U").charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1">
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-sm font-medium text-gray-700">
                            {user._id || "Unknown"}
                          </span>
                          <span className="text-sm font-bold text-gray-900">
                            {user.count}
                          </span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-gradient-to-r from-blue-500 to-purple-500 h-2 rounded-full transition-all duration-500"
                            style={{ width: `${percentage}%` }}
                          ></div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Daily Activity Chart */}
          <div className="bg-white border border-gray-200 rounded-lg p-6 shadow">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <i className="fa-solid fa-calendar-days text-green-600"></i>
              Daily Activity (Last 7 Days)
            </h3>
            <div className="flex items-end justify-between gap-2 h-48">
              {dailyActivity?.map((day, idx) => {
                const maxCount = Math.max(...dailyActivity.map((d) => d.count));
                const height = (day.count / maxCount) * 100;
                return (
                  <div
                    key={idx}
                    className="flex-1 flex flex-col items-center gap-2"
                  >
                    <div className="relative flex-1 w-full flex items-end">
                      <div
                        className="w-full bg-gradient-to-t from-green-500 to-green-400 rounded-t-lg hover:from-green-600 hover:to-green-500 transition-all duration-300 cursor-pointer group relative"
                        style={{ height: `${height}%` }}
                      >
                        <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 bg-gray-900 text-white text-xs py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                          {day.count} events
                        </div>
                      </div>
                    </div>
                    <span className="text-xs text-gray-600 font-medium">
                      {new Date(day._id).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={() => window.print()}
            className="px-6 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium flex items-center gap-2"
          >
            <i className="fa-solid fa-print"></i>
            Print Report
          </button>
          <button
            onClick={onClose}
            className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// Export Options Modal Component
const ExportOptionsModal = ({ isOpen, onClose, onExport }) => {
  const [exportFormat, setExportFormat] = useState("csv");
  const [dateRange, setDateRange] = useState("all");
  const [includeMetadata, setIncludeMetadata] = useState(true);

  if (!isOpen) return null;

  const handleExport = () => {
    onExport({ format: exportFormat, dateRange, includeMetadata });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-6 bg-gradient-to-r from-green-600 to-emerald-600 text-white flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold">Export Audit Logs</h2>
            <p className="text-green-100 mt-1">
              Choose your export format and options
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:text-gray-200 transition-colors"
          >
            <i className="fa-solid fa-times text-2xl"></i>
          </button>
        </div>

        <div className="p-6 flex-1 overflow-y-auto">
          {/* Export Format */}
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-700 mb-3">
              Export Format
            </label>
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  value: "csv",
                  label: "CSV",
                  icon: "fa-file-csv",
                  color: "green",
                },
                {
                  value: "json",
                  label: "JSON",
                  icon: "fa-file-code",
                  color: "blue",
                },
                {
                  value: "xml",
                  label: "XML",
                  icon: "fa-file-code",
                  color: "orange",
                },
                {
                  value: "pdf",
                  label: "PDF",
                  icon: "fa-file-pdf",
                  color: "red",
                },
              ].map((format) => (
                <button
                  key={format.value}
                  onClick={() => setExportFormat(format.value)}
                  className={`p-4 rounded-lg border-2 transition-all ${
                    exportFormat === format.value
                      ? `border-${format.color}-500 bg-${format.color}-50`
                      : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <i
                      className={`fa-solid ${format.icon} text-2xl text-${format.color}-600`}
                    ></i>
                    <div className="text-left">
                      <p className="font-bold text-gray-900">{format.label}</p>
                      <p className="text-xs text-gray-500">
                        {format.value.toUpperCase()} format
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Date Range */}
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-700 mb-3">
              Date Range
            </label>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="week">Last 7 Days</option>
              <option value="month">Last 30 Days</option>
              <option value="quarter">Last 90 Days</option>
              <option value="year">Last Year</option>
            </select>
          </div>

          {/* Options */}
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-700 mb-3">
              Export Options
            </label>
            <div className="space-y-3">
              <label className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeMetadata}
                  onChange={(e) => setIncludeMetadata(e.target.checked)}
                  className="w-4 h-4 text-green-600 border-gray-300 rounded focus:ring-green-500"
                />
                <div>
                  <p className="font-medium text-gray-900">Include Metadata</p>
                  <p className="text-xs text-gray-500">
                    IP addresses, user agents, and timestamps
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Info Box */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex gap-3">
              <i className="fa-solid fa-info-circle text-blue-600 text-xl"></i>
              <div>
                <p className="text-sm font-medium text-blue-900">
                  Export Information
                </p>
                <p className="text-xs text-blue-700 mt-1">
                  The export will include all audit logs matching your selected
                  filters and date range. Large exports may take a few moments
                  to generate.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleExport}
            className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium flex items-center gap-2"
          >
            <i className="fa-solid fa-download"></i>
            Export {exportFormat.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  );
};

// Compliance Reports Modal Component
const ComplianceReportsModal = ({ isOpen, onClose, onGenerate }) => {
  const [selectedReport, setSelectedReport] = useState("");

  if (!isOpen) return null;

  const reports = [
    {
      id: "soc2",
      name: "SOC 2 Compliance",
      description: "System and Organization Controls audit report",
      icon: "fa-shield-halved",
      color: "blue",
    },
    {
      id: "hipaa",
      name: "HIPAA Compliance",
      description: "Health Insurance Portability and Accountability Act",
      icon: "fa-hospital",
      color: "red",
    },
    {
      id: "gdpr",
      name: "GDPR Compliance",
      description: "General Data Protection Regulation report",
      icon: "fa-lock",
      color: "purple",
    },
    {
      id: "iso27001",
      name: "ISO 27001",
      description: "Information Security Management System",
      icon: "fa-certificate",
      color: "green",
    },
    {
      id: "pci-dss",
      name: "PCI-DSS",
      description: "Payment Card Industry Data Security Standard",
      icon: "fa-credit-card",
      color: "amber",
    },
    {
      id: "nist",
      name: "NIST Cybersecurity",
      description: "National Institute of Standards and Technology",
      icon: "fa-flag-usa",
      color: "indigo",
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-6 bg-gradient-to-r from-amber-600 to-orange-600 text-white flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold">Compliance Reports</h2>
            <p className="text-amber-100 mt-1">
              Generate pre-built compliance audit reports
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:text-gray-200 transition-colors"
          >
            <i className="fa-solid fa-times text-2xl"></i>
          </button>
        </div>

        <div className="p-6 flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reports.map((report) => (
              <button
                key={report.id}
                onClick={() => setSelectedReport(report.id)}
                className={`p-5 rounded-lg border-2 transition-all text-left ${
                  selectedReport === report.id
                    ? "border-amber-500 bg-amber-50 shadow-md"
                    : "border-gray-200 hover:border-gray-300 hover:shadow"
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`w-12 h-12 bg-${report.color}-100 rounded-lg flex items-center justify-center flex-shrink-0`}
                  >
                    <i
                      className={`fa-solid ${report.icon} text-${report.color}-600 text-xl`}
                    ></i>
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-gray-900 mb-1">
                      {report.name}
                    </h3>
                    <p className="text-sm text-gray-600">
                      {report.description}
                    </p>
                    {selectedReport === report.id && (
                      <div className="mt-3 flex items-center gap-2 text-amber-600">
                        <i className="fa-solid fa-check-circle"></i>
                        <span className="text-sm font-medium">Selected</span>
                      </div>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {selectedReport && (
            <div className="mt-6 bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex gap-3">
                <i className="fa-solid fa-circle-check text-green-600 text-xl"></i>
                <div>
                  <p className="text-sm font-medium text-green-900">
                    Report Ready to Generate
                  </p>
                  <p className="text-xs text-green-700 mt-1">
                    This report will analyze your audit logs and generate a
                    comprehensive compliance report with recommendations.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium"
          >
            Cancel
          </button>
          <button
            onClick={() => selectedReport && onGenerate(selectedReport)}
            disabled={!selectedReport}
            className="px-6 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className="fa-solid fa-file-contract"></i>
            Generate Report
          </button>
        </div>
      </div>
    </div>
  );
};

// 2FA Setup Wizard Modal Component
const TwoFAWizardModal = ({ isOpen, onClose, onComplete }) => {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [backupCodes, setBackupCodes] = useState([]);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState("");
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [confirmationUncertain, setConfirmationUncertain] = useState(false);
  const [codesSaved, setCodesSaved] = useState(false);
  const codeInputRef = useRef(null);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError("");
    try {
      const response = await apiService.get("/api/auth/mfa-status");
      if (typeof response?.data?.mfaEnabled !== "boolean") {
        throw new Error("The server returned an invalid 2FA status.");
      }
      setMfaEnabled(response.data.mfaEnabled);
      setConfirmationUncertain(false);
      setError("");
    } catch (err) {
      setStatusError(err.serverData?.error || err.message || "Unable to load 2FA status.");
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (step === 2) codeInputRef.current?.focus();
  }, [step]);

  if (!isOpen) return null;

  const handleSetup = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiService.post("/api/auth/mfa-setup");
      const mfaData = response?.data;
      if (!mfaData?.qrCode || !mfaData?.secret) {
        throw new Error("The server returned incomplete setup details. Try again.");
      }
      setQrCode(mfaData.qrCode);
      setSecret(mfaData.secret);
      setStep(2);
    } catch (err) {
      setError(err.serverData?.error || err.serverData?.message || err.message || "Failed to initialize 2FA setup.");
      if (err.response?.status === 409) setConfirmationUncertain(true);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    if (!/^\d{6}$/.test(verificationCode)) {
      setError("Please enter a 6-digit code");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await apiService.post("/api/auth/mfa-confirm", {
        code: verificationCode,
      });
      const codes = response?.data?.backupCodes;
      setBackupCodes(Array.isArray(codes) ? codes : []);
      setWarning([
        response?.auditWarning,
        !Array.isArray(codes) || codes.length === 0
          ? "2FA was enabled, but recovery codes were not received. Contact your administrator before signing out."
          : "",
      ].filter(Boolean).join(" "));
      setMfaEnabled(true);
      setSecret("");
      setQrCode("");
      setStep(3);
    } catch (err) {
      if (!err.response || err.response.status >= 500) {
        setConfirmationUncertain(true);
        setError("We could not confirm whether 2FA was enabled. Check your status before trying again.");
      } else {
        setError(err.serverData?.error || err.serverData?.message || "Unable to verify the code.");
        if (err.response.status === 409) {
          setConfirmationUncertain(true);
          setStep(1);
          setSecret("");
          setQrCode("");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (loading) return;
    if (step === 3 && backupCodes.length > 0 && !codesSaved &&
      !window.confirm("Your recovery codes will not be shown again. Close without confirming that you saved them?")) return;
    if (step === 3) onComplete?.();
    else onClose();
  };

  const copyText = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied.`);
    } catch {
      toast.error(`Could not copy ${label.toLowerCase()}. Please copy it manually.`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="two-fa-title" className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="shrink-0 border-b border-slate-200 bg-white px-5 py-5 sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <i className="fa-solid fa-shield-halved" aria-hidden="true"></i>
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Account security</p>
                <h2 id="two-fa-title" className="mt-1 text-xl font-bold text-slate-950">Two-factor authentication</h2>
                <p className="mt-1 text-sm text-slate-500">Protect your account with an authenticator app.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              aria-label="Close 2FA setup"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            >
              <i className="fa-solid fa-xmark text-lg" aria-hidden="true"></i>
            </button>
          </div>

          {/* Progress Steps */}
          {(!mfaEnabled || step === 3) && (
          <ol className="mt-6 flex items-start" aria-label="Setup progress">
            {["Prepare", "Verify", "Recovery"].map((label, index) => {
              const s = index + 1;
              return (
              <li key={s} className="flex flex-1 items-center last:flex-none" aria-current={step === s ? "step" : undefined}>
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    step >= s ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {step > s ? <i className="fa-solid fa-check text-xs" aria-hidden="true"></i> : s}
                </div>
                <span className="ml-2 hidden text-xs font-semibold text-slate-600 sm:inline">{label}</span>
                {s < 3 && (
                  <div
                    className={`mx-3 h-0.5 flex-1 ${
                      step > s ? "bg-indigo-500" : "bg-slate-200"
                    }`}
                  ></div>
                )}
              </li>
            );})}
          </ol>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-5 sm:p-7">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <i className="fa-solid fa-exclamation-circle mr-2"></i>
              {error}
            </div>
          )}

          {statusLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Checking your 2FA status...</p>
          ) : statusError ? (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {statusError}{" "}
              <button type="button" onClick={loadStatus} className="font-semibold underline">Try again</button>
            </div>
          ) : mfaEnabled && step !== 3 ? (
            <div className="rounded-2xl border border-emerald-200 bg-white p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
                </span>
                <div>
                  <h3 className="font-semibold text-slate-900">Two-factor authentication is active</h3>
                  <p className="mt-1 text-sm text-slate-600">Your authenticator is already set up. Manage it in your profile security settings.</p>
                </div>
              </div>
              {step === 2 && <p className="mt-4 text-sm text-amber-700">If setup just completed, recovery codes could not be retrieved. Contact your administrator before signing out.</p>}
            </div>
          ) : (
          <>
          {/* Step 1: Introduction */}
          {step === 1 && (
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">
                Set Up Authenticator App
              </h3>
              <p className="text-gray-600 mb-6">
                Two-factor authentication adds an extra layer of security by
                requiring a verification code from your authenticator app when
                signing in.
              </p>

              <div className="space-y-4">
                <div className="p-4 rounded-lg border-2 border-blue-500 bg-blue-50">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                      <i className="fa-solid fa-mobile-screen text-blue-600 text-xl"></i>
                    </div>
                    <div className="flex-1">
                      <h4 className="font-bold text-gray-900">
                        Authenticator App
                      </h4>
                      <p className="text-sm text-gray-600">
                        Use Google Authenticator, Authy, or similar TOTP app
                      </p>
                    </div>
                    <i className="fa-solid fa-check-circle text-blue-600 text-xl"></i>
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <div className="flex gap-3">
                    <i className="fa-solid fa-info-circle text-amber-600 text-lg mt-0.5"></i>
                    <div>
                      <p className="text-sm font-medium text-amber-900">
                        Before you begin
                      </p>
                      <p className="text-xs text-amber-700 mt-1">
                        Make sure you have an authenticator app installed on
                        your phone (e.g., Google Authenticator, Authy, Microsoft
                        Authenticator).
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Scan QR Code */}
          {step === 2 && (
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">
                Scan QR Code
              </h3>
              <p className="text-gray-600 mb-4">
                Open your authenticator app and scan the QR code below
              </p>

              <div className="text-center">
                {qrCode ? (
                  <div className="bg-white border-4 border-gray-200 rounded-lg p-4 inline-block mb-4">
                    <img src={qrCode} alt="MFA QR Code" className="w-48 h-48" />
                  </div>
                ) : (
                  <div className="bg-white border-4 border-gray-200 rounded-lg p-8 inline-block mb-4">
                    <div className="w-48 h-48 bg-gray-100 flex items-center justify-center rounded">
                      <i className="fa-solid fa-spinner fa-spin text-gray-400 text-4xl"></i>
                    </div>
                  </div>
                )}
                <p className="text-gray-600 mb-3 text-sm">
                  Can't scan? Enter this key manually:
                </p>
                <div className="inline-flex items-center gap-2 bg-gray-100 px-4 py-2 rounded-lg">
                  <code className="text-sm font-mono font-bold text-gray-800 tracking-wider">
                    {secret}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(secret, "Setup key")}
                    className="text-blue-600 hover:text-blue-800"
                    title="Copy key"
                    aria-label="Copy setup key"
                  >
                    <i className="fa-solid fa-copy"></i>
                  </button>
                </div>
              </div>

              <div className="mt-6">
                <label htmlFor="two-fa-code" className="block text-sm font-semibold text-gray-700 mb-2">
                  Enter Verification Code
                </label>
                <input
                  ref={codeInputRef}
                  id="two-fa-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={verificationCode}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setVerificationCode(val);
                  }}
                  placeholder="000000"
                  maxLength="6"
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && verificationCode.length === 6 && !loading && !confirmationUncertain) handleVerify();
                  }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-center text-2xl font-mono tracking-widest"
                />
                <p className="text-sm text-gray-500 mt-2 text-center">
                  Enter the 6-digit code from your authenticator app
                </p>
              </div>
            </div>
          )}

          {/* Step 3: Backup Codes */}
          {step === 3 && (
            <div>
              {warning && (
                <div role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{warning}</div>
              )}
              <h3 className="text-lg font-bold text-gray-900 mb-2">
                {backupCodes.length ? "Save Your Recovery Codes" : "Recovery Codes Unavailable"}
              </h3>
              <p className="text-gray-600 mb-4">
                {backupCodes.length
                  ? "Store these codes in a safe place. Each code can be used once if you lose access to your authenticator app."
                  : "Your account is protected, but no recovery codes were received."}
              </p>

              {backupCodes.length > 0 && <>
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-4">
                <div className="grid grid-cols-2 gap-2">
                  {backupCodes.map((code, i) => (
                    <div
                      key={i}
                      className="font-mono text-sm bg-white px-3 py-2 rounded border border-gray-200 text-center"
                    >
                      {code}
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => copyText(backupCodes.join("\n"), "Recovery codes")}
                className="w-full px-4 py-2 text-blue-600 hover:bg-blue-50 rounded-lg font-medium transition-colors text-sm border border-blue-200"
              >
                <i className="fa-solid fa-copy mr-2"></i>Copy All Codes
              </button>
              <label className="mt-4 flex items-start gap-3 text-sm text-slate-700">
                <input type="checkbox" checked={codesSaved} onChange={(event) => setCodesSaved(event.target.checked)} className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
                <span>I have saved my recovery codes in a safe place.</span>
              </label>
              </>}

              <div className="mt-4 bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex gap-3">
                  <i className="fa-solid fa-shield-halved text-green-600 text-xl"></i>
                  <div>
                    <p className="text-sm font-medium text-green-900">
                      2FA is Now Active
                    </p>
                    <p className="text-xs text-green-700 mt-1">
                      Your account is now protected with two-factor
                      authentication. You'll need your authenticator app code
                      each time you sign in.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
          </>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {mfaEnabled && step !== 3 ? "Close" : "Cancel"}
          </button>
          {confirmationUncertain && !statusLoading && !statusError && (
            <button type="button" onClick={loadStatus} className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
              Check 2FA status
            </button>
          )}
          {step === 1 && !mfaEnabled && !statusLoading && !statusError && !confirmationUncertain && (
            <button
              type="button"
              onClick={handleSetup}
              disabled={loading}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin mr-2"></i>Setting
                  up...
                </>
              ) : (
                "Begin Setup"
              )}
            </button>
          )}
          {step === 2 && !mfaEnabled && !statusLoading && !statusError && !confirmationUncertain && (
            <button
              type="button"
              onClick={handleVerify}
              disabled={loading || verificationCode.length !== 6}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin mr-2"></i>
                  Verifying...
                </>
              ) : (
                "Verify & Enable"
              )}
            </button>
          )}
          {step === 3 && (
            <button
              type="button"
              onClick={handleClose}
              disabled={backupCodes.length > 0 && !codesSaved}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <i className="fa-solid fa-check mr-2"></i>Complete Setup
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default SecuritySettings;

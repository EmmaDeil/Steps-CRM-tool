import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppContext } from "../context/useAppContext";
import { apiService } from "../services/api";

let cachedTasksModuleId = null;

async function resolveTasksModuleId() {
  if (cachedTasksModuleId) return cachedTasksModuleId;
  try {
    const modules = await apiService.get("/api/modules");
    const list = Array.isArray(modules) ? modules : [];
    const match = list.find(
      (m) =>
        String(m.name || "").toLowerCase() === "tasks" ||
        String(m.componentName || "").toLowerCase() === "tasks",
    );
    if (match) {
      cachedTasksModuleId = String(match.id ?? match._id);
      return cachedTasksModuleId;
    }
  } catch {
    // Fall back to default seeded Tasks module ID.
  }
  return "16";
}

const getEntityId = (val) => {
  if (!val) return "";
  if (typeof val === "string") return val;
  return String(val._id || val.id || "");
};

const getNotificationIcon = (notification) => {
  const eventType = notification?.eventType;
  switch (eventType) {
    case "task_assigned":
      return "📋";
    case "task_completed":
      return "✅";
    case "task_overdue":
      return "⚠️";
    case "deadline_approaching":
      return "⏰";
    case "comment_added":
      return "💬";
    case "project_created":
    case "project_updated":
      return "📁";
    case "team_invite":
      return "👥";
    default:
      break;
  }

  switch (notification?.type) {
    case "success":
      return "✅";
    case "warning":
      return "⚠️";
    case "error":
      return "❌";
    case "info":
    default:
      return "ℹ️";
  }
};

const formatRelativeTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString();
};

const NotificationCenter = () => {
  const navigate = useNavigate();
  const {
    notifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    performNotificationAction,
    clearNotifications,
  } = useAppContext();
  const [showDropdown, setShowDropdown] = useState(false);
  const [filter, setFilter] = useState("all");

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible =
    filter === "unread" ? notifications.filter((n) => !n.read) : notifications;

  const handleNotificationClick = async (notification) => {
    const id = notification.id || notification._id;
    if (!notification.read) {
      markAsRead(id);
    }

    const taskId = getEntityId(notification.relatedTask);
    const projectId = getEntityId(notification.relatedProject);
    if (taskId || projectId || notification.category === "tasks") {
      const moduleId = await resolveTasksModuleId();
      const params = new URLSearchParams();
      if (taskId) params.set("taskId", taskId);
      else if (projectId) params.set("projectId", projectId);
      const query = params.toString();
      setShowDropdown(false);
      navigate(`/home/${moduleId}${query ? `?${query}` : ""}`);
    }
  };

  const handleClearAll = () => {
    clearNotifications();
    setShowDropdown(false);
  };

  return (
    <div className="relative">
      <button
        className="relative p-2 text-gray-700 hover:text-gray-900 transition-colors"
        onClick={() => setShowDropdown(!showDropdown)}
        aria-label="Notifications"
      >
        <svg width="20" height="20" fill="currentColor" viewBox="0 0 16 16">
          <path d="M8 16a2 2 0 0 0 2-2H6a2 2 0 0 0 2 2zM8 1.918l-.797.161A4.002 4.002 0 0 0 4 6c0 .628-.134 2.197-.459 3.742-.16.767-.376 1.566-.663 2.258h10.244c-.287-.692-.502-1.49-.663-2.258C12.134 8.197 12 6.628 12 6a4.002 4.002 0 0 0-3.203-3.92L8 1.917zM14.22 12c.223.447.481.801.78 1H1c.299-.199.557-.553.78-1C2.68 10.2 3 6.88 3 6c0-2.42 1.72-4.44 4.005-4.901a1 1 0 1 1 1.99 0A5.002 5.002 0 0 1 13 6c0 .88.32 4.2 1.22 6z" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[20px] h-5 px-1 text-xs font-bold text-white bg-red-600 rounded-full">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {showDropdown && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setShowDropdown(false)}
          />
          <div className="absolute right-0 mt-2 w-[380px] max-w-[calc(100vw-2rem)] max-h-[520px] bg-white rounded-xl shadow-xl border border-gray-200 overflow-hidden z-50">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 space-y-2">
              <div className="flex justify-between items-center gap-2">
                <h6 className="text-base font-semibold text-gray-900 mb-0">
                  Notifications
                  {unreadCount > 0 && (
                    <span className="ml-2 text-xs font-medium text-blue-600">
                      ({unreadCount} unread)
                    </span>
                  )}
                </h6>
                <div className="flex items-center gap-3">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                      onClick={markAllAsRead}
                    >
                      Mark all read
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      className="text-xs text-red-600 hover:text-red-700 font-medium transition-colors"
                      onClick={handleClearAll}
                    >
                      Clear All
                    </button>
                  )}
                </div>
              </div>

              <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
                {["all", "unread"].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFilter(mode)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                      filter === mode
                        ? "bg-blue-600 text-white"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[400px] overflow-y-auto">
              {visible.length === 0 ? (
                <div className="text-center p-6 text-gray-500">
                  <div className="text-2xl mb-2">🔔</div>
                  <p className="mb-0 text-sm">
                    {filter === "unread"
                      ? "You're all caught up!"
                      : "No notifications"}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-gray-200">
                  {visible.map((notification) => {
                    const id = notification.id || notification._id;
                    const isTask =
                      notification.category === "tasks" ||
                      Boolean(notification.relatedTask) ||
                      Boolean(notification.relatedProject);
                    const hasTask = Boolean(notification.relatedTask);

                    return (
                      <div
                        key={id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleNotificationClick(notification)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleNotificationClick(notification);
                          }
                        }}
                        className={`p-4 cursor-pointer transition-colors hover:bg-gray-50 ${
                          !notification.read ? "bg-blue-50/70" : "bg-white"
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2 mb-1">
                          <h6 className="text-sm font-semibold text-gray-900 flex items-center gap-2 min-w-0">
                            <span className="shrink-0">
                              {getNotificationIcon(notification)}
                            </span>
                            <span className="truncate">{notification.title}</span>
                          </h6>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <small className="text-[11px] text-gray-500 whitespace-nowrap">
                              {formatRelativeTime(
                                notification.timestamp || notification.createdAt,
                              )}
                            </small>
                            <button
                              type="button"
                              aria-label="Delete notification"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteNotification(id);
                              }}
                              className="text-gray-400 hover:text-red-600 px-1 text-xs"
                            >
                              ✕
                            </button>
                          </div>
                        </div>

                        <p className="text-xs text-gray-600 mb-2">
                          {notification.message}
                        </p>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {!notification.read && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-600 text-white">
                                New
                              </span>
                            )}
                            {isTask && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-indigo-50 text-indigo-700">
                                Tasks
                              </span>
                            )}
                          </div>

                          {hasTask && !notification.read && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                performNotificationAction(id, "complete");
                              }}
                              className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                            >
                              Mark Done
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default NotificationCenter;

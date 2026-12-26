import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Building2, Save, Upload } from "lucide-react";
import {
  filesAPI,
  organizationsAPI,
  workspaceUsersAPI,
} from "../../services/tasksApi";
import { useAuth } from "../../context/useAuth";
import {
  MAX_UPLOAD_BYTES,
  TASK_COLUMNS,
  resolveOrgRole,
} from "../modules/tasks/utils/taskHelpers";
import {
  errorMessages,
  handleError,
  successMessages,
} from "../modules/tasks/utils/errorHandler";

export default function TasksWorkspaceSettingsSection() {
  const { user, refreshUser } = useAuth();
  const isOrgAdmin = resolveOrgRole(user) === "admin";
  const avatarInputRef = useRef(null);

  const [organization, setOrganization] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [form, setForm] = useState({
    name: "",
    defaultTaskStatus: "todo",
    reminderLeadHours: 24,
  });

  useEffect(() => {
    let mounted = true;
    organizationsAPI
      .getCurrent()
      .then((org) => {
        if (!mounted || !org) return;
        setOrganization(org);
        setForm({
          name: org.name || "",
          defaultTaskStatus: org.settings?.defaultTaskStatus || "todo",
          reminderLeadHours: org.settings?.reminderLeadHours ?? 24,
        });
      })
      .catch((err) => {
        if (mounted) toast.error(handleError(err, "Load Workspace"));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isOrgAdmin) return;
    setSaving(true);
    try {
      const updated = await organizationsAPI.updateCurrent({
        name: form.name.trim(),
        settings: {
          defaultTaskStatus: form.defaultTaskStatus,
          reminderLeadHours: Number(form.reminderLeadHours) || 24,
        },
      });
      setOrganization(updated);
      toast.success(successMessages.organizationUpdated);
    } catch (err) {
      toast.error(handleError(err, "Save Workspace Settings"));
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error(errorMessages.fileTooLarge);
      return;
    }

    setUploadingAvatar(true);
    try {
      const uploaded = await filesAPI.upload(file, "avatar");
      await workspaceUsersAPI.setAvatar(uploaded.id || uploaded._id);
      await refreshUser?.();
      toast.success(successMessages.avatarUpdated);
    } catch (err) {
      toast.error(handleError(err, "Upload Avatar"));
    } finally {
      setUploadingAvatar(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading workspace settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-2xl font-bold text-slate-800 mb-1">
          Tasks Workspace
        </h3>
        <p className="text-sm text-slate-500">
          Organization defaults and reminder timing for the Tasks module.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-blue-600" />
            <div>
              <h4 className="text-base font-semibold text-slate-800">
                {organization?.name || "Workspace"}
              </h4>
              <p className="text-xs text-slate-500">
                Domain: {organization?.domain || "—"}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold capitalize text-blue-700">
            {organization?.plan || "free"} plan
          </span>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Workspace Name
          </label>
          <input
            type="text"
            required
            disabled={!isOrgAdmin}
            value={form.name}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, name: e.target.value }))
            }
            className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-50 disabled:text-slate-500 focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Default Task Status
            </label>
            <select
              disabled={!isOrgAdmin}
              value={form.defaultTaskStatus}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  defaultTaskStatus: e.target.value,
                }))
              }
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white disabled:bg-slate-50 focus:ring-2 focus:ring-blue-500 outline-none"
            >
              {TASK_COLUMNS.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Reminder Lead Time (hours)
            </label>
            <input
              type="number"
              min={1}
              max={168}
              disabled={!isOrgAdmin}
              value={form.reminderLeadHours}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  reminderLeadHours: e.target.value,
                }))
              }
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-50 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
        </div>

        {isOrgAdmin ? (
          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Workspace Settings"}
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Only workspace admins can edit organization settings.
          </p>
        )}
      </form>

      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h4 className="text-base font-semibold text-slate-800">
            Profile Avatar
          </h4>
          <p className="text-sm text-slate-500 mt-1">
            Upload a PNG, JPEG, GIF, or WebP avatar (max 5MB).
          </p>
        </div>
        <button
          type="button"
          disabled={uploadingAvatar}
          onClick={() => avatarInputRef.current?.click()}
          className="inline-flex items-center gap-2 px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Upload className="w-4 h-4" />
          {uploadingAvatar ? "Uploading..." : "Upload Avatar"}
        </button>
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          className="hidden"
          onChange={handleAvatarUpload}
        />
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { apiService } from "../../services/api";
import { useOrgSettings } from "../../context/useOrgSettings";
import { useAuth } from "../../context/useAuth";

const TIMEZONES = [
  "UTC",
  "Africa/Lagos",
  "Africa/Accra",
  "Africa/Nairobi",
  "Africa/Johannesburg",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Australia/Sydney",
];

const LEGACY_TIMEZONES = {
  EST: "America/New_York",
  PST: "America/Los_Angeles",
};

const DATE_FORMATS = ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"];

const CURRENCIES = [
  ["NGN", "Nigerian Naira (₦)"],
  ["USD", "US Dollar ($)"],
  ["EUR", "Euro (€)"],
  ["GBP", "British Pound (£)"],
  ["GHS", "Ghanaian Cedi (₵)"],
  ["KES", "Kenyan Shilling (KSh)"],
  ["ZAR", "South African Rand (R)"],
  ["CAD", "Canadian Dollar (CA$)"],
  ["AUD", "Australian Dollar (A$)"],
  ["INR", "Indian Rupee (₹)"],
  ["CNY", "Chinese Yuan (¥)"],
  ["JPY", "Japanese Yen (¥)"],
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Values created by earlier versions of the app that should not be shown as real settings.
const PLACEHOLDER_VALUES = new Set(["Acme Corp", "admin@acmecorp.com"]);

const DEFAULT_SETTINGS = {
  companyName: "",
  contactEmail: "",
  timezone: "Africa/Lagos",
  dateFormat: "DD/MM/YYYY",
  currency: "NGN",
  primaryColor: "#137fec",
  logoUrl: "",
  attendanceSchedule: {
    startTime: "09:00",
    endTime: "",
    timezone: "Africa/Lagos",
    graceMinutes: 20,
    workdays: [1, 2, 3, 4, 5],
  },
  maintenanceMode: false,
};

// An empty timezone or date format means "follow the organization default".
const DEFAULT_PREFERENCES = {
  timezone: "",
  dateFormat: "",
  emailNotifications: true,
  inAppNotifications: true,
};

// Accounts created before these became optional store UTC + MM/DD/YYYY by default.
const fromStoredPreferences = (stored) => {
  const legacyDefault = stored.timezone === "UTC" && stored.dateFormat === "MM/DD/YYYY";
  return {
    ...DEFAULT_PREFERENCES,
    timezone: legacyDefault ? "" : normalizeTimezone(stored.timezone, ""),
    dateFormat: legacyDefault ? "" : stored.dateFormat || "",
    emailNotifications: stored.emailNotifications !== false,
    inAppNotifications: stored.inAppNotifications !== false,
  };
};

const inputClass =
  "w-full h-10 px-3 rounded-lg border border-gray-300 bg-white text-sm text-gray-900 outline-none focus:border-[#137fec] focus:ring-1 focus:ring-[#137fec] transition-shadow";

const normalizeTimezone = (value, fallback) =>
  LEGACY_TIMEZONES[value] || value || fallback;

const cleanText = (value) => (PLACEHOLDER_VALUES.has(value) ? "" : value || "");

const fromServer = (response) => ({
  companyName: cleanText(response.companyName),
  contactEmail: cleanText(response.contactEmail),
  timezone: normalizeTimezone(response.timezone, DEFAULT_SETTINGS.timezone),
  dateFormat: DATE_FORMATS.includes(response.dateFormat)
    ? response.dateFormat
    : DEFAULT_SETTINGS.dateFormat,
  currency: response.currency || DEFAULT_SETTINGS.currency,
  primaryColor: response.primaryColor || DEFAULT_SETTINGS.primaryColor,
  logoUrl: response.logoUrl || "",
  attendanceSchedule: {
    ...DEFAULT_SETTINGS.attendanceSchedule,
    ...(response.attendanceSchedule || {}),
    workdays: Array.isArray(response.attendanceSchedule?.workdays)
      ? response.attendanceSchedule.workdays
      : DEFAULT_SETTINGS.attendanceSchedule.workdays,
  },
  maintenanceMode: Boolean(response.maintenanceMode),
});

const Section = ({ icon, title, description, children, tone = "default" }) => (
  <section
    className={`rounded-xl border ${tone === "danger" ? "border-red-200 bg-red-50/40" : "border-gray-200 bg-white"}`}
  >
    <div
      className={`px-6 py-4 border-b ${tone === "danger" ? "border-red-200" : "border-gray-100"}`}
    >
      <h3
        className={`text-base font-semibold flex items-center gap-2 ${tone === "danger" ? "text-red-700" : "text-gray-900"}`}
      >
        <i
          className={`fa-solid ${icon} ${tone === "danger" ? "text-red-500" : "text-gray-400"}`}
        ></i>
        {title}
      </h3>
      {description && (
        <p
          className={`text-sm mt-1 ${tone === "danger" ? "text-red-600" : "text-gray-500"}`}
        >
          {description}
        </p>
      )}
    </div>
    <div className="p-6">{children}</div>
  </section>
);

const Field = ({ label, hint, htmlFor, children, className = "" }) => (
  <div className={className}>
    <label
      htmlFor={htmlFor}
      className="block text-sm font-medium text-gray-700 mb-1"
    >
      {label}
    </label>
    {children}
    {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
  </div>
);

const TimezoneSelect = ({ id, value, onChange, allowDefault = false }) => (
  <select id={id} value={value} onChange={onChange} className={inputClass}>
    {allowDefault && <option value="">Organization default</option>}
    {!TIMEZONES.includes(value) && value && <option value={value}>{value}</option>}
    {TIMEZONES.map((zone) => (
      <option key={zone} value={zone}>
        {zone.replace("_", " ")}
      </option>
    ))}
  </select>
);

const Toggle = ({ checked, onChange, label }) => (
  <label className="relative inline-flex items-center cursor-pointer">
    <input
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={label}
      className="sr-only peer"
    />
    <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:bg-red-600 peer-focus-visible:ring-2 peer-focus-visible:ring-red-500 peer-focus-visible:ring-offset-2 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:border-gray-300 after:rounded-full after:h-5 after:w-5 after:transition-all"></div>
  </label>
);

const SystemSettings = () => {
  const { user } = useAuth();
  const { refresh, setPersonal } = useOrgSettings();

  const [integrations, setIntegrations] = useState({
    slackEnabled: false,
    emailSmtp: "smtp.mailtrap.io",
    attendanceApiKey: "",
  });
  const [attendanceSchedule, setAttendanceSchedule] = useState({
    startTime: "09:00", timezone: "Africa/Lagos", graceMinutes: 20, workdays: [1, 2, 3, 4, 5],
  });

  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [userStandardSettings, setUserStandardSettings] = useState({
    theme: "system",
    language: "en",
    timezone: "UTC",
    dateFormat: "MM/DD/YYYY",
    currency: "NGN",
    emailNotifications: true,
    inAppNotifications: true,
    weeklyDigest: false,
  });

  const [isSaving, setIsSaving] = useState(false);
  const [isSavingUserSettings, setIsSavingUserSettings] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingPreferences, setIsSavingPreferences] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await apiService.get("/api/admin/system-settings");
        if (response) {
          setGeneralSettings({
            companyName: response.companyName || "Acme Corp",
            contactEmail: response.contactEmail || "admin@acmecorp.com",
            timezone: response.timezone || "UTC",
            dateFormat: response.dateFormat || "MM/DD/YYYY",
            currency: response.currency || "NGN",
          });
          setThemeSettings({
            primaryColor: response.primaryColor || "#137fec",
            logoUrl: response.logoUrl || "",
          });
          setIntegrations({
            slackEnabled: response.slackEnabled || false,
            emailSmtp: response.emailSmtp || "smtp.mailtrap.io",
            attendanceApiKey: response.attendanceApiKey || "",
          });
          if (response.attendanceSchedule) setAttendanceSchedule(response.attendanceSchedule);
          setMaintenanceMode(Boolean(response.maintenanceMode));
        }
      } catch (error) {
        console.error("Error fetching system settings:", error);
        toast.error("Failed to load settings");
      } finally {
        setIsLoading(false);
      }
    };

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (!user?._id) return;
    apiService
      .get(`/api/user/settings/${user._id}`)
      .then((response) => {
        const stored = response?.data?.preferences;
        if (stored) setPreferences(fromStoredPreferences(stored));
      })
      .catch((error) => console.error("Error fetching user settings:", error));
  }, [user?._id]);

  const isDirty = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings],
  );

  const updateSetting = (name, value) =>
    setSettings((current) => ({ ...current, [name]: value }));

  const updateSchedule = (name, value) =>
    setSettings((current) => ({
      ...current,
      attendanceSchedule: { ...current.attendanceSchedule, [name]: value },
    }));

  const toggleWorkday = (day) =>
    setSettings((current) => {
      const workdays = current.attendanceSchedule.workdays;
      return {
        ...current,
        attendanceSchedule: {
          ...current.attendanceSchedule,
          workdays: workdays.includes(day)
            ? workdays.filter((value) => value !== day)
            : [...workdays, day].sort((a, b) => a - b),
        },
      };
    });

  const handleMaintenanceToggle = (event) => {
    const enabled = event.target.checked;
    if (
      enabled &&
      !window.confirm(
        "Maintenance mode blocks all non-admin users once saved. Enable it?",
      )
    ) {
      return;
    }
    updateSetting("maintenanceMode", enabled);
  };

  const validate = () => {
    if (settings.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.contactEmail)) {
      return "Enter a valid contact email address.";
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(settings.primaryColor)) {
      return "Enter the brand color as a 6-digit hex value, for example #137FEC.";
    }
    if (settings.logoUrl && !/^https?:\/\//i.test(settings.logoUrl)) {
      return "The logo URL must start with http:// or https://.";
    }
    const { graceMinutes, workdays } = settings.attendanceSchedule;
    const grace = Number(graceMinutes);
    const { startTime, endTime } = settings.attendanceSchedule;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) return "Enter a valid work start time.";
    if (endTime && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || endTime <= startTime)) {
      return "Work end time must be after the start time on the same day.";
    }
    if (graceMinutes === "" || !Number.isInteger(grace) || grace < 0 || grace > 1439) {
      return "Grace period must be a whole number between 0 and 1439 minutes.";
    }
    if (workdays.length === 0) return "Select at least one working day.";
    return "";
  };

  const handleSave = async () => {
    const problem = validate();
    if (problem) {
      toast.error(problem);
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        ...generalSettings,
        ...themeSettings,
        ...integrations,
        attendanceSchedule,
        maintenanceMode,
      };
      await apiService.patch("/api/admin/system-settings", payload);
      setSavedSettings(payload);
      setSettings(payload);
      await refresh();
      toast.success("System settings saved");
    } catch (error) {
      console.error("Error saving system settings:", error);
      toast.error(error.serverData?.message || "Failed to save settings");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSavePreferences = async () => {
    if (!user?._id) {
      toast.error("Unable to identify the current user");
      return;
    }
    setIsSavingPreferences(true);
    try {
      await apiService.patch(`/api/user/settings/${user._id}`, { preferences });
      setPersonal(preferences);
      toast.success("Your preferences were saved");
    } catch (error) {
      console.error("Error saving user settings:", error);
      toast.error(error?.serverData?.error || "Failed to save your preferences");
    } finally {
      setIsSavingPreferences(false);
    }
  };

  const updatePreference = (event) => {
    const { name, value, type, checked } = event.target;
    setPreferences((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-full pt-10">
        <i className="fa-solid fa-spinner fa-spin text-3xl text-[#137fec]"></i>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
        <i className="fa-solid fa-triangle-exclamation text-3xl text-amber-500 mb-3"></i>
        <h2 className="text-lg font-semibold text-gray-900">
          System settings could not be loaded
        </h2>
        <p className="text-sm text-gray-500 mt-1 mb-4">
          Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={() => {
            setIsLoading(true);
            loadSettings();
          }}
          className="px-4 py-2 bg-[#137fec] text-white rounded-lg text-sm font-medium hover:bg-blue-600 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  const { attendanceSchedule } = settings;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-[calc(100vh-140px)] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-5 border-b border-gray-200 flex flex-wrap gap-3 justify-between items-center bg-gray-50/50">
        <div>
          <h2 className="text-xl font-bold text-[#111418]">System Settings</h2>
          <p className="text-sm text-gray-500 mt-1">
            Organization-wide configuration that applies to every module and
            user.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isDirty && (
            <span className="text-sm text-amber-600 font-medium">
              Unsaved changes
            </span>
          )}
          <button
            type="button"
            onClick={() => setSettings(savedSettings)}
            disabled={!isDirty || isSaving}
            className="px-4 py-2 border border-gray-300 bg-white text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className="px-4 py-2 bg-[#137fec] text-white rounded-lg text-sm font-medium hover:bg-blue-600 transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            <i
              className={`fa-solid ${isSaving ? "fa-spinner fa-spin" : "fa-check"}`}
            ></i>
            Save Changes
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
        <div className="w-full space-y-6">
          <Section
            icon="fa-building"
            title="Organization"
            description="Defaults applied to new users, reports, and notifications."
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Field label="Company name" htmlFor="companyName">
                <input
                  id="companyName"
                  type="text"
                  maxLength={120}
                  value={settings.companyName}
                  onChange={(e) => updateSetting("companyName", e.target.value)}
                  placeholder="Your organization's legal or trading name"
                  className={inputClass}
                />
              </Field>
              <Field
                label="Operations contact email"
                htmlFor="contactEmail"
                hint="Receives operational alerts such as inventory expiry notices."
              >
                <input
                  id="contactEmail"
                  type="email"
                  value={settings.contactEmail}
                  onChange={(e) => updateSetting("contactEmail", e.target.value)}
                  placeholder="operations@yourcompany.com"
                  className={inputClass}
                />
              </Field>
              <Field label="Default timezone" htmlFor="timezone">
                <TimezoneSelect
                  id="timezone"
                  value={settings.timezone}
                  onChange={(e) => updateSetting("timezone", e.target.value)}
                />
              </Field>
              <Field label="Date format" htmlFor="dateFormat">
                <select
                  id="dateFormat"
                  value={settings.dateFormat}
                  onChange={(e) => updateSetting("dateFormat", e.target.value)}
                  className={inputClass}
                >
                  {DATE_FORMATS.map((format) => (
                    <option key={format} value={format}>
                      {format}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Currency"
                htmlFor="currency"
                hint="Used for amounts across Finance, Procurement, Payroll, and Sales."
              >
                <select
                  id="currency"
                  value={settings.currency}
                  onChange={(e) => updateSetting("currency", e.target.value)}
                  className={inputClass}
                >
                  {CURRENCIES.map(([code, name]) => (
                    <option key={code} value={code}>
                      {code} - {name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </Section>

          <Section
            icon="fa-id-badge"
            title="Attendance Schedule"
            description="Check-ins after the grace period are marked late. The optional end time flags early check-outs without blocking them."
          >
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
              <Field label="Work start time" htmlFor="startTime">
                <input
                  id="startTime"
                  type="time"
                  value={attendanceSchedule.startTime}
                  onChange={(e) => updateSchedule("startTime", e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Work end time" htmlFor="endTime" hint="Optional; same-day schedules only. Uses the schedule timezone.">
                <input
                  id="endTime"
                  type="time"
                  value={attendanceSchedule.endTime || ""}
                  onChange={(e) => updateSchedule("endTime", e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Schedule timezone" htmlFor="scheduleTimezone">
                <TimezoneSelect
                  id="scheduleTimezone"
                  value={attendanceSchedule.timezone}
                  onChange={(e) => updateSchedule("timezone", e.target.value)}
                />
              </Field>
              <Field label="Grace period (minutes)" htmlFor="graceMinutes">
                <input
                  id="graceMinutes"
                  type="number"
                  min="0"
                  max="1439"
                  value={attendanceSchedule.graceMinutes}
                  onChange={(e) => updateSchedule("graceMinutes", e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          </section>

          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Attendance schedule</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 p-6 rounded-xl border border-gray-100">
              <label>Start time
                <input type="time" value={attendanceSchedule.startTime} onChange={(e) => setAttendanceSchedule({ ...attendanceSchedule, startTime: e.target.value })} className="block w-full rounded border-gray-300" />
              </label>
              <label>Timezone (IANA)
                <input type="text" value={attendanceSchedule.timezone} onChange={(e) => setAttendanceSchedule({ ...attendanceSchedule, timezone: e.target.value })} className="block w-full rounded border-gray-300" />
              </label>
              <label>Grace period (minutes)
                <input type="number" min="0" max="1439" value={attendanceSchedule.graceMinutes} onChange={(e) => setAttendanceSchedule({ ...attendanceSchedule, graceMinutes: Number(e.target.value) })} className="block w-full rounded border-gray-300" />
              </label>
              <fieldset className="md:col-span-3">
                <legend>Working days</legend>
                <div className="flex flex-wrap gap-3 mt-2">
                  {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day, index) => (
                    <label key={day} className="flex items-center gap-1">
                      <input type="checkbox" checked={attendanceSchedule.workdays.includes(index)} onChange={(e) => setAttendanceSchedule({ ...attendanceSchedule, workdays: e.target.checked ? [...attendanceSchedule.workdays, index] : attendanceSchedule.workdays.filter(value => value !== index) })} /> {day}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </section>

          {/* Theme & Branding Section */}
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <i className="fa-solid fa-paint-roller text-gray-400"></i>
              Theme & Branding
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-gray-50 p-6 rounded-xl border border-gray-100">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Primary Color
                </label>
                <div className="flex gap-3">
                  <input
                    type="color"
                    aria-label="Pick brand color"
                    value={/^#[0-9a-fA-F]{6}$/.test(settings.primaryColor) ? settings.primaryColor : "#137fec"}
                    onChange={(e) => updateSetting("primaryColor", e.target.value)}
                    className="h-10 w-12 p-1 rounded border border-gray-300 cursor-pointer bg-white"
                  />
                  <input
                    id="primaryColorHex"
                    type="text"
                    maxLength={7}
                    value={settings.primaryColor}
                    onChange={(e) => updateSetting("primaryColor", e.target.value)}
                    className={`${inputClass} flex-1 font-mono uppercase`}
                  />
                </div>
              </Field>
              <Field
                label="Logo URL"
                htmlFor="logoUrl"
                hint="Use a publicly accessible https image URL."
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 shrink-0 rounded border border-gray-200 bg-gray-100 flex items-center justify-center overflow-hidden">
                    {settings.logoUrl ? (
                      <img
                        src={settings.logoUrl}
                        alt="Logo preview"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <i className="fa-solid fa-image text-gray-400"></i>
                    )}
                  </div>
                  <input
                    id="logoUrl"
                    type="url"
                    value={settings.logoUrl}
                    onChange={(e) => updateSetting("logoUrl", e.target.value)}
                    placeholder="https://yourcompany.com/logo.png"
                    className={inputClass}
                  />
                </div>
              </Field>
            </div>
          </Section>

          <Section
            icon="fa-triangle-exclamation"
            title="Maintenance Mode"
            tone="danger"
            description="Temporarily blocks access for all non-admin users while you perform critical updates. Takes effect when you save."
          >
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm text-red-700">
                {settings.maintenanceMode
                  ? "Maintenance mode is on. Non-admin users cannot use the system."
                  : "Maintenance mode is off. All users have normal access."}
              </p>
              <Toggle
                label="Maintenance mode"
                checked={settings.maintenanceMode}
                onChange={handleMaintenanceToggle}
              />
            </div>
          </Section>

          <Section
            icon="fa-user-gear"
            title="My Preferences"
            description="Personal choices that apply only to your account. Leave date and time settings on the organization default unless you need something different."
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Field label="Timezone" htmlFor="prefTimezone">
                <TimezoneSelect
                  id="prefTimezone"
                  allowDefault
                  value={preferences.timezone}
                  onChange={(e) =>
                    setPreferences((current) => ({ ...current, timezone: e.target.value }))
                  }
                />
              </Field>
              <Field label="Date format" htmlFor="prefDateFormat">
                <select
                  id="prefDateFormat"
                  name="dateFormat"
                  value={preferences.dateFormat}
                  onChange={updatePreference}
                  className={inputClass}
                >
                  <option value="">Organization default</option>
                  {DATE_FORMATS.map((format) => (
                    <option key={format} value={format}>
                      {format}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="mt-6 space-y-3">
              {[
                ["emailNotifications", "Email notifications for approvals, requests and updates"],
                ["inAppNotifications", "In-app notifications"],
              ].map(([name, label]) => (
                <label key={name} className="flex items-center gap-3 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    name={name}
                    checked={Boolean(preferences[name])}
                    onChange={updatePreference}
                    className="h-4 w-4 rounded border-gray-300 text-[#137fec] focus:ring-[#137fec]"
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={handleSavePreferences}
                disabled={isSavingPreferences}
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                <i
                  className={`fa-solid ${isSavingPreferences ? "fa-spinner fa-spin" : "fa-floppy-disk"}`}
                ></i>
                Save My Preferences
              </button>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
};

export default SystemSettings;

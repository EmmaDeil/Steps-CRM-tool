import React, { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import Breadcrumb from "../Breadcrumb";
import ModuleLoader from "../common/ModuleLoader";
import { apiService } from "../../services/api";
import { useAuth } from "../../context/useAuth";
import { isOnline, onRestored } from "../../services/connectivity";
import { archiveQueueItem, flushQueue, readQueue } from "../../services/attendanceQueue";
import { useConnectivity } from "../../hooks/useConnectivity";
import { formatCheckedInDuration } from "../../utils/attendanceTime";
import { getDeviceLocation } from "../../utils/deviceLocation";
import AttendanceRegularizations from "./AttendanceRegularizations";

function CheckedInTimer({ checkInTime }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const duration = formatCheckedInDuration(checkInTime, now);
  return <p role="timer" className="text-sm text-green-700 mt-2">{duration ? `Checked in for ${duration}` : "Unable to calculate check-in duration."}</p>;
}

function WeeklyDuration({ checkInTime, checkOutTime }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!checkInTime || checkOutTime) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [checkInTime, checkOutTime]);
  const end = checkOutTime ? new Date(checkOutTime).getTime() : now;
  return <span>{formatCheckedInDuration(checkInTime, end) || "—"}</span>;
}

const Attendance = () => {
  const { user } = useAuth();
  const userId = user?._id || user?.id;
  const connectivity = useConnectivity();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState([]);
  const [legacyError, setLegacyError] = useState("");
  const [exporting, setExporting] = useState(false);
  const loadVersion = useRef(0);

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      const result = await apiService.attendance.getAll();
      if (version === loadVersion.current) {
        setData(result);
        setError("");
      }
    } catch (err) {
      if (version === loadVersion.current) setError(err.serverData?.message || (!err.response ? "Cannot reach the server. Check your connection and retry." : "Unable to load attendance."));
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, []);

  const sync = useCallback(async () => {
    if (!userId) return;
    try {
      const queued = readQueue(userId);
      setPending(queued);
      if (!queued.length || !isOnline()) return;
      const result = await flushQueue(userId, apiService.attendance);
      setPending(result.remaining);
      setLegacyError(result.rejected[0]?.message || (result.remaining.length ? "Sync is waiting for the server or your session." : ""));
      if (result.synced) {
        toast.success(`${result.synced} previous offline attendance action${result.synced > 1 ? "s" : ""} synced.`);
        await load();
      }
    } catch (err) {
      setLegacyError(`Cannot read or sync the saved offline actions: ${err.message}`);
    }
  }, [userId, load]);

  useEffect(() => {
    const versionRef = loadVersion;
    load();
    try {
      setPending(userId ? readQueue(userId) : []);
    } catch (err) {
      setLegacyError(`Cannot read saved offline actions: ${err.message}`);
    }
    const timer = window.setInterval(() => {
      if (isOnline()) load();
    }, 15000);
    const stopListening = onRestored(load);
    window.addEventListener("focus", load);
    const onLegacySync = (event) => {
      if (event.detail.userId !== userId) return;
      const { result } = event.detail;
      setPending(result.remaining);
      setLegacyError(result.rejected[0]?.message || (result.remaining.length ? "Sync is waiting for the server or your session." : ""));
      if (result.synced) load();
    };
    window.addEventListener("attendance:legacy-sync", onLegacySync);
    return () => {
      window.clearInterval(timer);
      versionRef.current++;
      stopListening();
      window.removeEventListener("focus", load);
      window.removeEventListener("attendance:legacy-sync", onLegacySync);
    };
  }, [load, userId]);

  const submit = async (checkout) => {
    setSaving(true);
    try {
      const location = checkout ? undefined : await getDeviceLocation();
      if (!isOnline()) {
        toast.error("Attendance requires a connection. Request a correction if you missed a check-in.");
        return;
      }
      if (checkout) {
        await apiService.attendance.checkOut();
      } else {
        const result = await apiService.attendance.create({ location });
        if (!result?.record?.checkInTime) throw new Error("Check-in response did not include a time.");
        setData((current) => ({ ...current, openRecord: result.record }));
        if (location.status === "unavailable") toast("Checked in without location.");
      }
      toast.success(checkout ? "Checked out successfully." : "Checked in successfully.");
      await load();
    } catch (err) {
      toast.error(err.serverData?.message || "Attendance could not be confirmed. Refresh to check whether it was recorded.");
      await load();
    } finally {
      setSaving(false);
    }
  };

  const markHandled = async (item) => {
    if (!window.confirm("Only mark this action handled after it has been reconciled. A copy will remain on this device. Continue?")) return;
    try {
      setPending(archiveQueueItem(userId, item.id));
      setLegacyError("");
      await sync();
    } catch (err) {
      setLegacyError(`Cannot archive the offline action: ${err.message}`);
    }
  };

  const exportAttendance = async () => {
    setExporting(true);
    try {
      const blob = await apiService.attendance.export({
        format: "csv",
        startDate: data.date,
        endDate: data.date,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance-${data.date}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Attendance exported successfully.");
    } catch (err) {
      toast.error(err.serverData?.message || "Attendance export failed.");
    } finally {
      setExporting(false);
    }
  };

  if (loading) return <ModuleLoader moduleName="Attendance" />;
  if (error) return <div className="p-4"><p role="alert">{error}</p><button onClick={load} className="text-blue-600">Retry</button></div>;

  const open = Boolean(data.openRecord);
  const checkedInToday = data.records.some(record => record.date === data.date);
  const formatTeamTime = (time) => time ? new Date(time).toLocaleTimeString(undefined, { timeZone: data.schedule.timezone, hour: "2-digit", minute: "2-digit" }) : "—";
  const statusLabels = { present: "Present", late: "Late", leave: "Leave", "leave-unverified": "Leave unverified", absent: "Absent", pending: "Pending", off: "Off duty", upcoming: "Upcoming", unknown: "Unknown", "not-employed": "Before start date" };
  const statusColors = { present: "bg-emerald-50 text-emerald-700", late: "bg-amber-50 text-amber-700", leave: "bg-blue-50 text-blue-700", "leave-unverified": "bg-amber-50 text-amber-700", absent: "bg-red-50 text-red-700", pending: "bg-slate-100 text-slate-700", off: "bg-slate-100 text-slate-600" };
  const counts = data.team && data.team.reduce((result, employee) => {
    result[employee.status] = (result[employee.status] || 0) + 1;
    return result;
  }, {});

  return (
    <div className="min-h-screen bg-gray-50">
      <Breadcrumb items={[{ label: "Home", href: "/home", icon: "fa-house" }, { label: "Attendance", icon: "fa-calendar-check" }]} />
      <div className="p-4 space-y-5">
        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="text-xl font-semibold">Your attendance</h2>
          <p>{data.employee ? `${data.employee.name} (${data.employee.employeeId || data.employee.id})` : "No uniquely matched employee profile."}</p>
          <p className="text-sm text-gray-600">Start: {data.schedule.startTime} ({data.schedule.timezone}) · {data.schedule.graceMinutes} min grace</p>
          {/* <p className="text-sm text-gray-600">Optional location is recorded for admin review.</p> */}
          {open && <CheckedInTimer key={data.openRecord.checkInTime} checkInTime={data.openRecord.checkInTime} />}
          {(pending.length > 0 || legacyError) && (
            <div role="status" className="text-sm text-amber-700 mt-2">
              <p>Previous offline actions ({pending.length}):</p>
              <ul className="list-disc ml-5">
                {pending.map(item => <li key={item.id}>{item.type === "checkin" ? "Check-in" : "Check-out"} at {new Date(item.clientTimestamp).toLocaleString()} <button type="button" onClick={() => markHandled(item)} className="underline">Mark handled</button></li>)}
              </ul>
              <p>{legacyError || "A final sync will be attempted when connected."} Unaccepted actions remain on this device; use the correction form below if needed.</p>
              <button type="button" onClick={sync} className="underline">Retry legacy sync</button>
            </div>
          )}
          <button type="button" disabled={saving || connectivity !== "online" || !data.employee || (!open && (!data.employee.canCheckIn || checkedInToday))} onClick={() => submit(open)} className="mt-3 px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50">
            {saving ? "Saving..." : open ? "Check out" : !data.employee?.canCheckIn ? "Check-in unavailable" : checkedInToday ? "Already checked in today" : "Check in"}
          </button>
        </div>
        <AttendanceRegularizations isAdmin={user?.role === "Admin"} onReviewed={load} />
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="p-4">
            <h3 className="font-semibold text-lg">Your week</h3>
            <p className="text-sm text-slate-500 mt-1">Monday–Sunday · {data.schedule.timezone}.</p>
            {/* Absences are inferred from the current schedule and may need correction. */}
          </div>
          {data.week?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] table-fixed text-left">
                <caption className="sr-only">Your attendance this week</caption>
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>{data.week.map(day => <th key={day.date} scope="col" className="px-4 py-3">{new Date(`${day.date}T12:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })}</th>)}</tr>
                </thead>
                <tbody><tr className="align-top">
                  {data.week.map(day => (
                    <td key={day.date} className="px-4 py-4 border-t border-slate-100">
                      <p className="font-semibold tabular-nums text-slate-800"><WeeklyDuration checkInTime={day.checkInTime} checkOutTime={day.checkOutTime} /></p>
                      {day.checkInTime && <p className="mt-1 text-xs text-slate-500">In: {formatTeamTime(day.checkInTime)}<br />Out: {formatTeamTime(day.checkOutTime)}</p>}
                      <div className="mt-2 flex flex-wrap gap-1">
                        <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${statusColors[day.status] || "bg-slate-100 text-slate-700"}`}>{statusLabels[day.status] || day.status}{day.inferred ? " (inferred)" : ""}</span>
                        {day.leave && day.status !== "leave" && <span className="rounded-full bg-blue-50 px-2 py-1 text-xs text-blue-700">Leave</span>}
                        {day.workFromHome && <span className="rounded-full bg-indigo-50 px-2 py-1 text-xs text-indigo-700">Remote</span>}
                        {day.halfDay && <span className="rounded-full bg-violet-50 px-2 py-1 text-xs text-violet-700" title={`${day.halfDay.startTime}–${day.halfDay.endTime} ${day.halfDay.timezone}`}>Hybrid</span>}
                      </div>
                    </td>
                  ))}
                </tr></tbody>
              </table>
            </div>
          ) : <p className="px-4 pb-4 text-sm text-slate-500">A matched employee profile is required to show your week.</p>}
        </div>
        {data.team && (
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-lg">Today’s team attendance</h3>
                  <p className="text-sm text-gray-600 mt-1">Present: {(counts.present || 0) + (counts.late || 0)} · Late: {counts.late || 0} · Leave: {counts.leave || 0} · Leave unverified: {counts["leave-unverified"] || 0} · Absent: {counts.absent || 0} · Pending: {counts.pending || 0} · Off: {counts.off || 0}</p>
                </div>
                {String(user?.role || "").toLowerCase() === "admin" && (
                  <button type="button" onClick={exportAttendance} disabled={exporting} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
                    <i className="fa-solid fa-file-export" />
                    {exporting ? "Exporting..." : "Export attendance"}
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Today’s employee attendance in {data.schedule.timezone}</caption>
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr><th scope="col" className="px-4 py-3">Employee</th><th scope="col" className="px-4 py-3">Status</th><th scope="col" className="px-4 py-3">Work arrangement</th><th scope="col" className="px-4 py-3">Check-in</th><th scope="col" className="px-4 py-3">Check-out</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.team.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No team members to display.</td></tr>}
                  {data.team.map((employee) => (
                    <tr key={employee.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3"><span className="font-medium text-slate-900">{employee.name}</span>{employee.employeeId && <span className="block text-xs text-slate-500">{employee.employeeId}</span>}</td>
                      <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusColors[employee.status] || "bg-slate-100 text-slate-700"}`}>{statusLabels[employee.status] || employee.status}</span></td>
                      <td className="px-4 py-3 text-slate-600">{employee.workArrangement || (employee.workFromHome ? "Remote" : "Not specified")}{employee.halfDay && <span className="block text-xs">Hybrid: {employee.halfDay.startTime}–{employee.halfDay.endTime} ({employee.halfDay.timezone})</span>}</td>
                      <td className="px-4 py-3 text-slate-600">{formatTeamTime(employee.checkInTime)}</td>
                      <td className="px-4 py-3 text-slate-600">{formatTeamTime(employee.checkOutTime)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Attendance;

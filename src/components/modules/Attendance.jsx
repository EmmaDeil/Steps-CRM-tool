import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import Breadcrumb from "../Breadcrumb";
import { apiService } from "../../services/api";
import { useAuth } from "../../context/useAuth";
import { isOnline, onRestored } from "../../services/connectivity";
import { enqueue, flushQueue, readQueue } from "../../services/attendanceQueue";

function getLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({ status: "unavailable" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ status: "available", latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }),
      () => resolve({ status: "unavailable" }),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });
}

const cacheKey = (userId) => `attendanceCache:${userId}`;

function readCache(userId) {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(userId)) || "null");
  } catch {
    return null;
  }
}

const Attendance = () => {
  const { user } = useAuth();
  const userId = user?._id || user?.id;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [pending, setPending] = useState(() => (userId ? readQueue(userId) : []));

  const load = useCallback(async () => {
    try {
      const result = await apiService.attendance.getAll();
      setData(result);
      setStale(false);
      setError("");
      if (userId && result.employee) {
        localStorage.setItem(cacheKey(userId), JSON.stringify({ ...result, team: undefined }));
      }
    } catch (err) {
      const cached = !err.response && userId ? readCache(userId) : null;
      if (cached) {
        setData(cached);
        setStale(true);
        setError("");
      } else {
        setError(err.serverData?.message || (!err.response ? "Cannot reach the server. Check your connection and retry." : "Unable to load attendance."));
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const sync = useCallback(async () => {
    if (!userId || readQueue(userId).length === 0) return;
    const result = await flushQueue(userId, apiService.attendance);
    setPending(result.remaining);
    if (result.synced) toast.success(`${result.synced} offline attendance action${result.synced > 1 ? "s" : ""} synced.`);
    result.rejected.forEach(({ item, message }) => {
      toast.error(`Offline ${item.type === "checkin" ? "check-in" : "check-out"} was not accepted: ${message}`, { duration: 8000 });
    });
    if (result.synced || result.rejected.length) await load();
  }, [userId, load]);

  useEffect(() => {
    load().then(() => (isOnline() ? sync() : undefined));
    const timer = window.setInterval(() => {
      if (isOnline()) load();
    }, 30000);
    const stopListening = onRestored(() => {
      sync().then(load);
    });
    return () => {
      window.clearInterval(timer);
      stopListening();
    };
  }, [load, sync]);

  const saveOffline = (type, location) => {
    setPending(enqueue(userId, type, location));
    toast(`Saved offline. Your ${type === "checkin" ? "check-in" : "check-out"} will be sent when you reconnect.`, { icon: "📴" });
  };

  const submit = async (checkout) => {
    setSaving(true);
    try {
      const location = checkout ? undefined : await getLocation();
      if (!isOnline()) {
        saveOffline(checkout ? "checkout" : "checkin", location);
        return;
      }
      try {
        if (checkout) {
          await apiService.attendance.checkOut();
        } else {
          await apiService.attendance.create({ location });
          if (location.status === "unavailable") toast("Checked in without location.");
        }
        toast.success(checkout ? "Checked out successfully." : "Checked in successfully.");
        await load();
      } catch (err) {
        if (err.response) throw err;
        saveOffline(checkout ? "checkout" : "checkin", location);
      }
    } catch (err) {
      toast.error(err.serverData?.message || "Unable to save attendance.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="p-4">Loading attendance...</p>;
  if (error) return <div className="p-4"><p role="alert">{error}</p><button onClick={load} className="text-blue-600">Retry</button></div>;

  let open = Boolean(data.openRecord);
  let checkedInToday = data.records.some(record => record.date === data.date);
  pending.forEach((item) => {
    open = item.type === "checkin";
    if (item.type === "checkin") checkedInToday = true;
  });
  const checkoutPending = pending.length > 0 && pending[pending.length - 1].type === "checkout";
  const formatTime = (time) => time ? new Date(time).toLocaleString(undefined, { timeZone: data.schedule.timezone }) : "—";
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
          <p className="text-sm text-gray-600">Attendance day: {data.date} ({data.schedule.timezone}). Start: {data.schedule.startTime}; grace: {data.schedule.graceMinutes} minutes.</p>
          <p className="text-sm text-gray-600 mt-2">Check-in requests your device location for the admin audit log. You can still check in if location is unavailable or denied. Device location is self-reported.</p>
          {stale && <p role="status" className="text-sm text-amber-700 mt-2">Showing your last saved attendance data. It will refresh when the server is reachable.</p>}
          {pending.length > 0 && (
            <div role="status" className="text-sm text-amber-700 mt-2">
              <p>Waiting to sync ({pending.length}):</p>
              <ul className="list-disc ml-5">
                {pending.map(item => <li key={item.id}>{item.type === "checkin" ? "Check-in" : "Check-out"} at {new Date(item.clientTimestamp).toLocaleString()}</li>)}
              </ul>
              <p>Offline times come from this device's clock and are marked for admin review. Actions older than 24 hours are not accepted.</p>
            </div>
          )}
          <button type="button" disabled={saving || !data.employee || checkoutPending || (!open && (!data.employee.canCheckIn || checkedInToday))} onClick={() => submit(open)} className="mt-3 px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50">
            {saving ? "Saving..." : checkoutPending ? "Check-out pending sync" : open ? "Check out" : !data.employee?.canCheckIn ? "Check-in unavailable" : checkedInToday ? "Already checked in today" : "Check in"}
          </button>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="font-semibold text-lg">Your recent check-ins</h3>
          {data.records.length === 0 ? <p>No check-ins yet.</p> : data.records.map(record => (
            <div className="border-t py-2" key={record._id}>
              {record.date} — {record.status} — In: {formatTime(record.checkInTime)} — Out: {formatTime(record.checkOutTime)}
            </div>
          ))}
        </div>
        {data.team && (
          <div className="bg-white rounded-lg shadow p-4">
            <h3 className="font-semibold text-lg">Today’s team attendance</h3>
            <p className="text-sm text-gray-600">Present: {(counts.present || 0) + (counts.late || 0)} · Late: {counts.late || 0} · Leave: {counts.leave || 0} · Leave unverified: {counts["leave-unverified"] || 0} · Absent: {counts.absent || 0} · Pending: {counts.pending || 0} · Off: {counts.off || 0}</p>
            {data.team.map((employee, index) => (
              <div className="border-t py-2" key={`${employee.employeeId || employee.name}-${index}`}>
                {employee.name} {employee.employeeId && `(${employee.employeeId})`} — {employee.status} {employee.checkInTime && `— In: ${formatTime(employee.checkInTime)}`} {employee.checkOutTime && `— Out: ${formatTime(employee.checkOutTime)}`}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Attendance;

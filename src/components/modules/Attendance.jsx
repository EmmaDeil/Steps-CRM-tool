import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import Breadcrumb from "../Breadcrumb";
import { apiService } from "../../services/api";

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

const Attendance = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await apiService.attendance.getAll();
      setData(result);
      setError("");
    } catch (err) {
      setError(err.serverData?.message || "Unable to load attendance.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  const submit = async (checkout) => {
    setSaving(true);
    try {
      if (checkout) {
        await apiService.attendance.checkOut();
      } else {
        const location = await getLocation();
        await apiService.attendance.create({ location });
        if (location.status === "unavailable") toast("Checked in without location.");
      }
      toast.success(checkout ? "Checked out successfully." : "Checked in successfully.");
      await load();
    } catch (err) {
      toast.error(err.serverData?.message || "Unable to save attendance.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="p-4">Loading attendance...</p>;
  if (error) return <div className="p-4"><p role="alert">{error}</p><button onClick={load} className="text-blue-600">Retry</button></div>;

  const checkedInToday = data.records.some(record => record.date === data.date);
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
          <button type="button" disabled={saving || !data.employee || (!data.openRecord && (!data.employee.canCheckIn || checkedInToday))} onClick={() => submit(Boolean(data.openRecord))} className="mt-3 px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50">
            {saving ? "Saving..." : data.openRecord ? "Check out" : !data.employee?.canCheckIn ? "Check-in unavailable" : checkedInToday ? "Already checked in today" : "Check in"}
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

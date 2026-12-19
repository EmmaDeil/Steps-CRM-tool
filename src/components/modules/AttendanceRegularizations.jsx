import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { apiService } from "../../services/api";

const AttendanceRegularizations = ({ isAdmin, onReviewed }) => {
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const [form, setForm] = useState({ checkInTime: "", checkOutTime: "", reason: "" });

  const load = useCallback(async () => {
    try {
      const result = await apiService.attendance.getRegularizations();
      setRequests(result.requests);
      setError("");
    } catch (err) {
      setError(err.serverData?.message || "Unable to load attendance correction requests.");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setSubmissionError("");
    try {
      const start = new Date(form.checkInTime);
      const end = new Date(form.checkOutTime);
      if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
        throw new Error("Enter valid check-in and check-out times.");
      }
      await apiService.attendance.requestRegularization({
        checkInTime: start.toISOString(), checkOutTime: end.toISOString(), reason: form.reason,
      });
      setForm({ checkInTime: "", checkOutTime: "", reason: "" });
      toast.success("Correction request submitted.");
      await load();
    } catch (err) {
      setSubmissionError(err.response?.status === 404
        ? "The correction service was not found. Restart the backend and try again."
        : (err.serverData?.message || err.message || "Unable to submit correction request."));
    } finally {
      setSaving(false);
    }
  };

  const review = async (request, decision) => {
    setSaving(true);
    try {
      const current = request.currentRecord;
      await apiService.attendance.reviewRegularization(request._id, {
        decision,
        ...(decision === "approved" && { expectedRecord: current ? { id: current._id, updatedAt: current.updatedAt || null } : null }),
      });
      toast.success(`Request ${decision}.`);
      await Promise.all([load(), onReviewed()]);
    } catch (err) {
      toast.error(err.serverData?.message || "Unable to review correction request.");
      if (err.response?.status === 409) await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <h3 className="font-semibold text-lg">Attendance corrections</h3>
      <p className="text-sm text-gray-600">Request a correction for missed or incorrect attendance. Times use your device timezone and require administrator approval.</p>
      <form onSubmit={submit} className="flex flex-wrap gap-3 mt-3">
        <label>Check-in <input required type="datetime-local" value={form.checkInTime} onChange={(e) => setForm({ ...form, checkInTime: e.target.value })} className="border rounded p-2" /></label>
        <label>Check-out <input required type="datetime-local" value={form.checkOutTime} onChange={(e) => setForm({ ...form, checkOutTime: e.target.value })} className="border rounded p-2" /></label>
        <label>Reason <input required minLength={3} maxLength={1000} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="border rounded p-2" /></label>
        <button disabled={saving} className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50">Submit request</button>
      </form>
      {submissionError && <p role="alert" className="text-red-700 mt-2">{submissionError}</p>}
      {error && <p role="alert" className="text-red-700 mt-2">{error} <button type="button" onClick={load} className="underline">Retry</button></p>}
      <h4 className="font-semibold mt-4">{isAdmin ? "Pending correction requests" : "Your recent requests"}</h4>
      {requests.length === 0 && !error && <p>No requests yet.</p>}
      {requests.map((request) => (
        <div key={request._id} className="border-t py-2">
          <p>{request.employeeName} — {request.date} — {request.status}</p>
          <p>In: {new Date(request.checkInTime).toLocaleString()} — Out: {new Date(request.checkOutTime).toLocaleString()}</p>
          <p>Reason: {request.reason}</p>
          {isAdmin && <p>Current record: {request.currentRecord
            ? `In ${new Date(request.currentRecord.checkInTime).toLocaleString()}, out ${request.currentRecord.checkOutTime ? new Date(request.currentRecord.checkOutTime).toLocaleString() : "open"} (${request.currentRecord.status})`
            : "No existing record for this day."}</p>}
          {request.reviewNote && <p>Review: {request.reviewNote}</p>}
          {isAdmin && request.status === "pending" && (
            <div className="flex gap-2 mt-2">
              <button type="button" disabled={saving} onClick={() => review(request, "approved")} className="px-3 py-1 bg-green-700 text-white rounded disabled:opacity-50">Approve</button>
              <button type="button" disabled={saving} onClick={() => review(request, "rejected")} className="px-3 py-1 bg-red-700 text-white rounded disabled:opacity-50">Reject</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default AttendanceRegularizations;

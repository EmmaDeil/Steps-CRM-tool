import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../../context/useAuth";
import { apiService } from "../../services/api";

const emptyForm = { date: "", checkInTime: "", checkOutTime: "", requestedArrangement: "", reason: "" };
const inputClass = "mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-blue-500";
const sourceLabels = {
  "approved-work-request": "Approved date-specific work request",
  "current-employee-profile": "Current employee profile (not a date-specific approval)",
  "conflicting-work-requests": "Conflicting approved work requests",
  unknown: "Unavailable",
};

function scheduleDate(value, timezone) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
  const part = (type) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function deviceDateTime(date, time) {
  const value = new Date(`${date}T${time}`);
  if (!Number.isFinite(value.getTime())) return null;
  // Reject nonexistent local times, such as a skipped daylight-saving hour.
  const local = `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}T${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`;
  return local === `${date}T${time}` ? value : null;
}

function formatTime(value, timezone) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Unavailable";
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: timezone, year: "numeric", month: "short", day: "numeric",
      hour: "numeric", minute: "2-digit", timeZoneName: "shortOffset",
    }).format(date);
  } catch {
    return `${date.toISOString()} (UTC)`;
  }
}

function ArrangementDetails({ arrangement }) {
  if (!arrangement) return <p className="text-sm text-slate-500">Arrangement snapshot unavailable.</p>;
  return <div className="space-y-1 text-sm text-slate-700">
    <p><span className="font-medium">Current HR-set profile:</span> {arrangement.currentProfileArrangement || "Not available"}</p>
    <p><span className="font-medium">Recorded arrangement for this date:</span> {arrangement.value || "Not available"}</p>
    <p><span className="font-medium">Source:</span> {sourceLabels[arrangement.source] || arrangement.source || "Unavailable"}</p>
    {arrangement.historicalProfileUnavailable && <p className="text-amber-800">The historical HR profile is unavailable; the current profile may not reflect this date.</p>}
    {arrangement.uncertain && <p className="font-medium text-amber-800">The recorded arrangement is uncertain. Please explain any discrepancy in the reason.</p>}
  </div>;
}

function stageLabel(request) {
  if (request.status === "approved") return "Approved by HR";
  if (request.status === "rejected") return "Rejected";
  if (request.managerAvailable === false) return "Waiting for an available manager";
  return request.reviewStage === "hr" ? "Manager approved · awaiting HR" : "Awaiting manager review";
}

function RequestCard({ request, actionable, note, onNoteChange, onReview, busy }) {
  const timezone = request.schedule?.timezone;
  const current = request.currentRecord;
  return <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h5 className="font-semibold text-slate-900">{request.employeeName} <span className="font-normal text-slate-500">· {request.date}</span></h5>
        <p className="mt-1 text-xs text-slate-500">Schedule timezone: {timezone || "Unavailable; times shown in device timezone"}</p>
      </div>
      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800">{stageLabel(request)}</span>
    </div>
    <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
      <div className="rounded-lg bg-slate-50 p-3">
        <p className="font-semibold text-slate-700">Claimed attendance</p>
        <p className="mt-1">In: {formatTime(request.checkInTime, timezone)}</p>
        <p>Out: {formatTime(request.checkOutTime, timezone)}</p>
        <p>Claimed arrangement: <strong>{request.requestedArrangement || "Not specified"}</strong></p>
      </div>
      <div className="rounded-lg bg-slate-50 p-3">
        <p className="font-semibold text-slate-700">Current attendance record</p>
        {current ? <>
          <p className="mt-1">In: {formatTime(current.checkInTime, timezone)}</p>
          <p>Out: {current.checkOutTime ? formatTime(current.checkOutTime, timezone) : "Open / not recorded"}</p>
          <p>Status: {current.status || "Unavailable"}</p>
        </> : <p className="mt-1">No attendance record for this date.</p>}
      </div>
    </div>
    <div className="mt-3 rounded-lg border border-slate-200 p-3">
      <p className="mb-1 text-sm font-semibold text-slate-700">Recorded arrangement at submission</p>
      <ArrangementDetails arrangement={request.authoritativeArrangement} />
    </div>
    <p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-700"><span className="font-semibold">Reason:</span> {request.reason}</p>
    {request.managerReviewNote && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700"><span className="font-semibold">Manager note:</span> {request.managerReviewNote}</p>}
    {request.reviewNote && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700"><span className="font-semibold">Review note:</span> {request.reviewNote}</p>}
    {actionable && <div className="mt-4 border-t border-slate-100 pt-4">
      <label className="block text-sm font-medium text-slate-700">Reviewer note <span className="font-normal text-slate-500">(optional, including for rejection)</span>
        <textarea maxLength={1000} rows={2} value={note} onChange={(event) => onNoteChange(event.target.value)} className={inputClass} />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => onReview("approved")} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50">{request.reviewStage === "hr" ? "Approve and update attendance" : "Approve for HR review"}</button>
        <button type="button" disabled={busy} onClick={() => onReview("rejected")} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">Reject</button>
      </div>
    </div>}
  </article>;
}

const AttendanceRegularizations = ({ onReviewed }) => {
  const { user } = useAuth();
  const userId = user?._id || user?.id;
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [uncertainSubmission, setUncertainSubmission] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [notes, setNotes] = useState({});
  const [arrangementState, setArrangementState] = useState({ date: "", value: null, error: "" });
  const [arrangementRetry, setArrangementRetry] = useState(0);
  const actionLock = useRef(false);
  const loadVersion = useRef(0);
  const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "device local timezone";

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    try {
      const result = await apiService.attendance.getRegularizations();
      if (!Array.isArray(result.requests)) throw new Error("Invalid request list received.");
      if (version === loadVersion.current) {
        setRequests(result.requests);
        setError("");
      }
      return result.requests;
    } catch (err) {
      if (version === loadVersion.current) setError(err.serverData?.message || err.message || "Unable to load attendance correction requests.");
      return null;
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => { loadVersion.current += 1; };
  }, [load]);

  useEffect(() => {
    if (!form.date) return undefined;
    let active = true;
    apiService.get("/api/attendance/regularizations/arrangement", { params: { date: form.date } })
      .then((result) => {
        if (active) setArrangementState({ date: form.date, value: result.arrangement, error: result.arrangement?.timezone ? "" : "Schedule timezone is unavailable." });
      })
      .catch((err) => {
        if (active) setArrangementState({ date: form.date, value: null, error: err.serverData?.message || "Unable to load the arrangement and schedule timezone." });
      });
    return () => { active = false; };
  }, [form.date, arrangementRetry]);

  const arrangement = arrangementState.date === form.date ? arrangementState.value : null;
  const arrangementLoading = Boolean(form.date && arrangementState.date !== form.date);
  const ownRequests = requests.filter((request) => userId && String(request.user?._id || request.user) === String(userId));
  const actionable = requests.filter((request) => request.canReview);
  const duplicate = ownRequests.some((request) => request.date === form.date && request.status === "pending");
  const start = form.date && form.checkInTime ? deviceDateTime(form.date, form.checkInTime) : null;
  const end = form.date && form.checkOutTime ? deviceDateTime(form.date, form.checkOutTime) : null;
  let converted = null;
  if (start && end && arrangement?.timezone) {
    try {
      converted = { start: scheduleDate(start, arrangement.timezone), end: scheduleDate(end, arrangement.timezone) };
    } catch { /* Invalid schedule timezone is reported on submission. */ }
  }

  const submit = async (event) => {
    event.preventDefault();
    if (actionLock.current) return;
    setSubmissionError("");
    if (!userId || loading || error || uncertainSubmission || !arrangement || arrangementState.error || !arrangement.timezone) {
      setSubmissionError("Verify your request history and schedule arrangement before submitting.");
      return;
    }
    if (!start || !end || !converted) {
      setSubmissionError("Enter valid device-local times and ensure the schedule timezone is available. Nonexistent daylight-saving times cannot be used.");
      return;
    }
    if (converted.start !== form.date || converted.end !== form.date) {
      setSubmissionError("Both times must convert to the selected date in the schedule timezone. Adjust the device-local times or date.");
      return;
    }
    if (start >= end || end > new Date()) {
      setSubmissionError("Check-out must be after check-in, and both must be in the past.");
      return;
    }
    if (!form.requestedArrangement || form.reason.trim().length < 3) {
      setSubmissionError("Select your claimed arrangement and enter a reason of at least 3 characters.");
      return;
    }
    actionLock.current = true;
    setBusy(true);
    try {
      const latest = await load();
      if (!latest) throw new Error("Could not verify existing requests. Please retry.");
      if (latest.some((request) => String(request.user?._id || request.user) === String(userId) && request.date === form.date && request.status === "pending")) {
        throw new Error("You already have a pending request for this schedule date.");
      }
      try {
        await apiService.attendance.requestRegularization({ checkInTime: start.toISOString(), checkOutTime: end.toISOString(), reason: form.reason.trim(), requestedArrangement: form.requestedArrangement });
      } catch (err) {
        if (!err.response || err.response.status >= 500) setUncertainSubmission("refresh");
        throw err;
      }
      setForm(emptyForm);
      toast.success("Correction request submitted for manager review.");
      await load();
    } catch (err) {
      setSubmissionError(err.serverData?.message || err.message || "Unable to submit correction request.");
      await load();
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  const review = async (request, decision) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setReviewError("");
    try {
      const current = request.currentRecord;
      await apiService.attendance.reviewRegularization(request._id, {
        decision, note: (notes[request._id] || "").trim(),
        ...(decision === "approved" && request.reviewStage === "hr" && { expectedRecord: current ? { id: current._id, updatedAt: current.updatedAt || null } : null }),
      });
      toast.success(decision === "approved" && request.reviewStage === "manager" ? "Approved and sent to HR." : `Request ${decision}.`);
      setNotes((previous) => ({ ...previous, [request._id]: "" }));
      await Promise.all([load(), Promise.resolve().then(() => onReviewed?.()).catch(() => setReviewError("Review saved, but attendance could not be refreshed."))]);
    } catch (err) {
      setReviewError(err.serverData?.message || "Unable to confirm the review. The queue has been refreshed; check its status before retrying.");
      await load();
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  const updateForm = (field) => (event) => {
    const value = event.target.value;
    if (field === "date") setArrangementState({ date: "", value: null, error: "" });
    setForm((previous) => ({ ...previous, [field]: value }));
  };

  return <section className="rounded-xl bg-white p-4 shadow sm:p-6">
    <div>
      <h3 className="text-lg font-semibold text-slate-900">Attendance Regularization</h3>
      <p className="mt-1 text-sm text-slate-600">Correct missed or inaccurate attendance.</p>
      <p className="mt-2 text-sm text-slate-600">Your reporting manager reviews the request first. A different HR reviewer or administrator must then approve it before attendance is updated.</p>
    </div>
    <form onSubmit={submit} className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <h4 className="font-semibold text-slate-900">New correction request</h4>
      <p className="text-sm text-slate-600">Date and times are entered in your device timezone ({deviceTimezone}).</p>
      <div className="grid gap-4 sm:grid-cols-3">
      {/* They are converted to the attendance schedule timezone before submission. For ambiguous daylight-saving times, your device chooses the offset; check the converted times below. */}
        <label className="text-sm font-medium text-slate-700">Date<input required type="date" value={form.date} onChange={updateForm("date")} className={inputClass} /></label>
        <label className="text-sm font-medium text-slate-700">Check-in<input required type="time" value={form.checkInTime} onChange={updateForm("checkInTime")} className={inputClass} /></label>
        <label className="text-sm font-medium text-slate-700">Check-out<input required type="time" value={form.checkOutTime} onChange={updateForm("checkOutTime")} className={inputClass} /></label>
      </div>
      {form.date && <div className="rounded-lg border border-slate-200 bg-white p-3" aria-live="polite">
        {arrangementLoading ? <p className="text-sm text-slate-500">Loading schedule and arrangement…</p> : arrangementState.error ? <p role="alert" className="text-sm text-red-700">{arrangementState.error} <button type="button" onClick={() => { setArrangementState({ date: "", value: null, error: "" }); setArrangementRetry((value) => value + 1); }} className="underline">Retry</button></p> : arrangement && <>
          <p className="mb-2 text-sm font-semibold text-slate-800">Schedule timezone: {arrangement.timezone}</p>
          <ArrangementDetails arrangement={arrangement} />
          {converted && <p className={`mt-2 text-sm ${converted.start !== form.date || converted.end !== form.date ? "font-medium text-red-700" : "text-slate-600"}`}>Converted: {formatTime(start, arrangement.timezone)} → {formatTime(end, arrangement.timezone)}. {converted.start !== form.date || converted.end !== form.date ? "Both schedule dates must match the selected date." : "Both match the selected schedule date."}</p>}
        </>}
      </div>}
      <label className="block text-sm font-medium text-slate-700">Your work arrangement on this date
        <span className="mt-1 block text-xs font-normal text-slate-500">This is your stated arrangement; it does not change your HR-set profile.</span>
        <select required value={form.requestedArrangement} onChange={updateForm("requestedArrangement")} className={inputClass}>
          <option value="">Select arrangement</option><option>On-site</option><option>Hybrid</option><option>Remote</option>
        </select>
      </label>
      <label className="block text-sm font-medium text-slate-700">Reason<textarea required minLength={3} maxLength={1000} rows={3} value={form.reason} onChange={updateForm("reason")} className={inputClass} placeholder="Explain the correction and any arrangement discrepancy" /></label>
      {duplicate && <p role="alert" className="text-sm text-amber-800">You already have a pending request for this date. Check your history before submitting another.</p>}
      {uncertainSubmission && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        The previous submission may have reached the server and could still be processing. Refresh and verify your history before trying again; contact an administrator if the outcome is unclear. A refresh alone cannot guarantee the request was not received.{' '}
        {uncertainSubmission === "refresh"
          ? <button type="button" disabled={loading || busy} onClick={async () => { const latest = await load(); if (latest) setUncertainSubmission("verify"); }} className="font-semibold underline disabled:opacity-50">Refresh history</button>
          : <button type="button" disabled={loading || busy || duplicate} onClick={() => setUncertainSubmission("")} className="font-semibold underline disabled:opacity-50">I verified it is safe to retry</button>}
      </div>}
      {submissionError && <p role="alert" className="text-sm text-red-700">{submissionError}</p>}
      <button type="submit" disabled={busy || loading || Boolean(error) || !userId || duplicate || uncertainSubmission || !arrangement || Boolean(arrangementState.error)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Please wait…" : "Submit correction"}</button>
    </form>
    {error && <p role="alert" className="mt-4 text-sm text-red-700">{error} <button type="button" onClick={load} className="underline">Retry</button></p>}
    {reviewError && <p role="alert" className="mt-4 text-sm text-red-700">{reviewError}</p>}
    <div className="mt-6 space-y-3">
      <div><h4 className="font-semibold text-slate-900">Requests awaiting your review</h4><p className="text-sm text-slate-500">Only requests you can review at their current stage appear here.</p></div>
      {loading ? <p className="text-sm text-slate-500">Loading requests…</p> : !error && !actionable.length ? <p className="text-sm text-slate-500">No requests awaiting your review.</p> : null}
      {actionable.map((request) => <RequestCard key={request._id} request={request} actionable note={notes[request._id] || ""} onNoteChange={(value) => setNotes((previous) => ({ ...previous, [request._id]: value }))} onReview={(decision) => review(request, decision)} busy={busy || loading || Boolean(error)} />)}
    </div>
    <div className="mt-6 space-y-3">
      <div><h4 className="font-semibold text-slate-900">Your request history</h4><p className="text-sm text-slate-500">Track manager and HR decisions on your corrections.</p></div>
      {loading ? <p className="text-sm text-slate-500">Loading requests…</p> : !error && !userId ? <p className="text-sm text-red-700">Your account identity is unavailable. Refresh or sign in again.</p> : !error && !ownRequests.length ? <p className="text-sm text-slate-500">No correction requests yet.</p> : null}
      {ownRequests.map((request) => <RequestCard key={request._id} request={request} />)}
    </div>
  </section>;
};

export default AttendanceRegularizations;

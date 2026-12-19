import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { apiService } from "../../services/api";

const label = (type) => ({ remote: "Remote", "work-from-home": "Remote", hybrid: "Hybrid", "half-day": "Hybrid", "on-site": "On-site" }[type] || type);
const isHybrid = (type) => type === "hybrid" || type === "half-day";

export default function AttendanceWorkRequests() {
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState({ date: "", startTime: "", endTime: "", reason: "", description: "" });
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const dialogRef = useRef(null);
  const loadVersion = useRef(0);

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      const result = await apiService.attendance.getWorkRequests();
      if (version === loadVersion.current) {
        setRequests(result);
        setError("");
      }
    } catch (err) {
      if (version === loadVersion.current) setError(err.serverData?.message || "Unable to load work requests.");
    }
  }, []);

  useEffect(() => {
    const versionRef = loadVersion;
    load();
    window.addEventListener("focus", load);
    const timer = window.setInterval(load, 30000);
    return () => {
      window.removeEventListener("focus", load);
      window.clearInterval(timer);
      versionRef.current++;
    };
  }, [load]);
  useEffect(() => {
    if (!dialog) return;
    const element = dialogRef.current;
    element.showModal();
    return () => element.close();
  }, [dialog]);

  const open = (type) => {
    setForm({ date: requests.date, startTime: "", endTime: "", reason: "", description: "" });
    setError("");
    setDialog(type);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await apiService.attendance.requestWork({
        type: dialog, date: form.date,
        ...(dialog === "hybrid" && { startTime: form.startTime, endTime: form.endTime, reason: form.reason.trim(), description: form.description.trim() }),
      });
      setDialog(null);
      toast.success("Request sent to your manager.");
      await load();
    } catch (err) {
      setError(err.serverData?.message || "Unable to submit work request.");
    } finally {
      setSaving(false);
    }
  };

  const review = async (id, decision) => {
    setSaving(true);
    setError("");
    try {
      await apiService.attendance.reviewWorkRequest(id, decision);
      toast.success(`Request ${decision}.`);
      await load();
    } catch (err) {
      setError(err.serverData?.message || "Unable to review work request.");
      if (err.response?.status === 409) await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="bg-white rounded-xl border border-[#dbe0e6] shadow-lg p-6 hover:shadow-xl transition-shadow flex flex-col items-center justify-center min-h-64 relative">
        {requests?.pending.length > 0 && (
          <span className="absolute top-4 right-4 inline-flex items-center justify-center min-w-[1.5rem] h-6 px-1.5 rounded-full bg-red-600 text-white text-xs font-bold" aria-label={`${requests.pending.length} requests awaiting review`}>
            {requests.pending.length}
          </span>
        )}
        <div className="text-center">
          <div className="w-16 h-16 rounded-full bg-indigo-100 flex items-center justify-center mx-auto mb-4">
            <i className="fa-solid fa-briefcase text-indigo-600 text-3xl"></i>
          </div>
          <h3 className="text-2xl font-bold text-[#111418] mb-2">Work Request</h3>
          <p className="text-sm text-[#617589] mb-6">Request a work arrangement</p>
          <button type="button" aria-expanded={showOptions} aria-controls="work-request-options" onClick={() => setShowOptions(!showOptions)} className="px-6 py-3 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white rounded-lg hover:shadow-lg transition-all font-semibold flex items-center gap-2 mx-auto">
            <i className={`fa-solid ${showOptions ? "fa-minus" : "fa-plus"} text-lg`}></i> {showOptions ? "Close" : "New Request"}
          </button>
          {showOptions && (
            <div id="work-request-options" className="flex flex-col gap-2 mt-3">
              <button type="button" disabled={!requests?.canRequest || saving} onClick={() => open("hybrid")} className="px-4 py-2 rounded-lg border border-indigo-600 text-indigo-700 disabled:opacity-50">Hybrid</button>
              <button type="button" disabled={!requests?.canRequest || saving || requests?.workArrangement === "Remote"} onClick={() => open("remote")} className="px-4 py-2 rounded-lg border border-indigo-600 text-indigo-700 disabled:opacity-50">Remote</button>
              {requests?.workArrangement === "Remote" && <button type="button" disabled={!requests?.canRequest || saving} onClick={() => open("on-site")} className="px-4 py-2 rounded-lg border border-indigo-600 text-indigo-700 disabled:opacity-50">On-site</button>}
              {requests?.workArrangement === "Remote" && <p className="text-xs text-gray-600">Your profile is already Remote, so request On-site or Hybrid for a temporary change.</p>}
              {requests && !requests.canRequest && <p className="text-sm text-gray-600">An active employee profile is required to request work arrangements.</p>}
              {!requests && !error && <p className="text-sm text-gray-600">Loading work requests...</p>}
            </div>
          )}
          {error && !dialog && <p role="alert" className="text-red-700 mt-2">{error} <button type="button" onClick={load} className="underline">Retry</button></p>}
        </div>
      </section>
      {(requests?.pending.length > 0 || requests?.own.length > 0) && (
      <section className="lg:col-span-3 bg-white rounded-xl border border-[#dbe0e6] shadow-lg p-6">
      <h3 className="font-semibold text-lg">Work requests</h3>
      {/* <p className="text-sm text-gray-600">Requests require your manager’s approval. Check-in and check-out are still required.</p> */}
      {requests?.pending.length > 0 && (
        <div className="mt-4">
          <h4 className="font-semibold">Requests awaiting your review</h4>
          {requests.pending.map((request) => (
            <div key={request._id} className="border-t py-2">
              <p>{request.employeeName} · {label(request.type)} · {request.date}{isHybrid(request.type) && ` · ${request.startTime}–${request.endTime} (${request.timezone})`}</p>
              {isHybrid(request.type) && <div className="mt-1 text-sm text-gray-600"><p><strong>Reason:</strong> {request.reason || "Not provided"}</p><p className="whitespace-pre-wrap"><strong>Description:</strong> {request.description || "Not provided"}</p></div>}
              <div className="flex gap-2 mt-2">
                <button type="button" disabled={saving} onClick={() => review(request._id, "approved")} className="px-3 py-1 bg-green-700 text-white rounded disabled:opacity-50">Approve</button>
                <button type="button" disabled={saving} onClick={() => review(request._id, "rejected")} className="px-3 py-1 bg-red-700 text-white rounded disabled:opacity-50">Reject</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {requests?.own.length > 0 && (
        <div className="mt-4">
          <h4 className="font-semibold">Your requests</h4>
          {requests.own.map((request) => <div key={request._id} className="border-t py-2 text-sm"><p>{label(request.type)} · {request.date}{isHybrid(request.type) && ` · ${request.startTime}–${request.endTime} (${request.timezone})`} · {request.status}</p>{isHybrid(request.type) && <p className="text-gray-600 whitespace-pre-wrap">Reason: {request.reason || "Not provided"} · {request.description || "No description provided"}</p>}</div>)}
        </div>
      )}
      </section>
      )}
      {dialog && (
          <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); if (!saving) setDialog(null); }} aria-labelledby="work-request-title" className="w-[calc(100%-2rem)] max-w-md rounded-xl bg-white p-6 shadow-xl backdrop:bg-black/50">
            <h4 id="work-request-title" className="text-lg font-semibold">Request {label(dialog).toLowerCase()}</h4>
            <p className="text-sm text-gray-600 mt-1">Times use {requests.timezone}. Your manager will review this request.</p>
            <form onSubmit={submit} className="space-y-4 mt-4">
              <label className="block text-sm font-medium">Date
                <input required autoFocus type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} className="mt-1 block w-full rounded border p-2" />
              </label>
              {dialog === "hybrid" && (
                <>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm font-medium">Work from
                    <input required type="time" value={form.startTime} onChange={(event) => setForm({ ...form, startTime: event.target.value })} className="mt-1 block w-full rounded border p-2" />
                  </label>
                  <label className="block text-sm font-medium">Work until
                    <input required type="time" value={form.endTime} onChange={(event) => setForm({ ...form, endTime: event.target.value })} className="mt-1 block w-full rounded border p-2" />
                  </label>
                </div>
                <label className="block text-sm font-medium">Reason
                  <input required minLength={3} maxLength={200} value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} className="mt-1 block w-full rounded border p-2" />
                </label>
                <label className="block text-sm font-medium">Description
                  <textarea required minLength={3} maxLength={1000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="mt-1 block w-full rounded border p-2" rows={3} />
                </label>
                </>
              )}
              {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" disabled={saving} onClick={() => setDialog(null)} className="px-4 py-2 rounded border">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50">{saving ? "Submitting..." : "Submit request"}</button>
              </div>
            </form>
          </dialog>
      )}
    </>
  );
}

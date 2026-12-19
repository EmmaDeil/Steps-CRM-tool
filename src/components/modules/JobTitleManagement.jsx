import { useCallback, useEffect, useState } from "react";
import { apiService } from "../../services/api";
import toast from "react-hot-toast";

export default function JobTitleManagement() {
  const [jobTitles, setJobTitles] = useState([]);
  const [title, setTitle] = useState("");
  const [reportsTo, setReportsTo] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadJobTitles = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiService.get("/api/admin/job-titles");
      setJobTitles(Array.isArray(response?.jobTitles) ? response.jobTitles : []);
    } catch (error) {
      toast.error(error.serverData?.message || "Failed to load job titles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadJobTitles(); }, [loadJobTitles]);

  const resetForm = () => {
    setTitle("");
    setReportsTo("");
    setEditingId(null);
  };

  const saveTitle = async (event) => {
    event.preventDefault();
    const normalizedTitle = title.trim();
    if (!normalizedTitle) return;
    setSaving(true);
    try {
      if (editingId) {
        await apiService.put(`/api/admin/job-titles/${editingId}`, { title: normalizedTitle, reportsTo: reportsTo || null });
        toast.success("Job title updated.");
      } else {
        await apiService.post("/api/admin/job-titles", { title: normalizedTitle, reportsTo: reportsTo || null });
        toast.success("Job title added.");
      }
      resetForm();
      await loadJobTitles();
    } catch (error) {
      toast.error(error.serverData?.message || "Unable to save job title.");
    } finally {
      setSaving(false);
    }
  };

  const getReportsToId = (jobTitle) => String(jobTitle.reportsTo?._id || jobTitle.reportsTo || "");
  const titleById = new Map(jobTitles.map((jobTitle) => [String(jobTitle._id), jobTitle]));
  const availableManagers = jobTitles.filter((jobTitle) => String(jobTitle._id) !== String(editingId || ""));

  const deleteTitle = async (jobTitle) => {
    if (!window.confirm(`Delete “${jobTitle.title}”? This is only allowed when it is not assigned to an employee or job posting.`)) return;
    try {
      await apiService.delete(`/api/admin/job-titles/${jobTitle._id}`);
      toast.success("Job title deleted.");
      if (editingId === jobTitle._id) resetForm();
      await loadJobTitles();
    } catch (error) {
      toast.error(error.serverData?.message || "Unable to delete job title.");
    }
  };

  return (
    <section className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">User management</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Job title management</h1>
        <p className="mt-2 text-sm text-slate-600">Maintain the title options used in employee profiles, sign-up, and job requisitions.</p>
        </div>
        <span className="w-fit rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{jobTitles.length} titles</span>
      </div>

      <form onSubmit={saveTitle} className="mb-8 flex flex-col gap-3 sm:flex-row">
        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700" htmlFor="managed-job-title">Job title
            <input
              id="managed-job-title"
              required
              maxLength={100}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Operations Manager"
              className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700" htmlFor="managed-job-title-reports-to">Reports to
            <select
              id="managed-job-title-reports-to"
              value={reportsTo}
              onChange={(event) => setReportsTo(event.target.value)}
              className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">No parent title / top-level role</option>
              {availableManagers.map((jobTitle) => <option key={jobTitle._id} value={jobTitle._id}>{jobTitle.title}</option>)}
            </select>
          </label>
        </div>
        <div className="flex items-end gap-2 sm:pb-0.5">
          {editingId && <button type="button" onClick={resetForm} className="rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700">Cancel</button>}
          <button disabled={saving} className="whitespace-nowrap rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
            {saving ? "Saving…" : editingId ? "Save changes" : "Add job title"}
          </button>
        </div>
      </form>
      <p className="-mt-5 mb-6 text-xs text-slate-500">Choose the title this role reports to. Senior-manager and direct-report titles are shown from the configured reporting chain; employee-specific managers remain assigned in HRM.</p>

      <div className="w-full overflow-hidden rounded-xl border border-slate-200">
        <div className="flex items-center justify-between bg-slate-50 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">Available titles</h2>
          <span className="text-xs text-slate-500">{jobTitles.length} total</span>
        </div>
        {loading ? <p className="p-5 text-sm text-slate-500">Loading job titles…</p> : jobTitles.length === 0 ? <p className="p-5 text-sm text-slate-500">No job titles configured yet.</p> : (
          <ul className="divide-y divide-slate-100">
            {jobTitles.map((jobTitle) => (
              <li key={jobTitle._id} className="flex min-w-0 flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium text-slate-800">{jobTitle.title}</span>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>Reports to: {titleById.get(getReportsToId(jobTitle))?.title || "No parent"}</span>
                      {(() => {
                        const parent = titleById.get(getReportsToId(jobTitle));
                        const seniorManager = parent ? titleById.get(getReportsToId(parent)) : null;
                        return seniorManager ? <span>Senior manager: {seniorManager.title}</span> : null;
                      })()}
                      <span>Direct reports: {jobTitles.filter((candidate) => getReportsToId(candidate) === String(jobTitle._id)).map((candidate) => candidate.title).join(", ") || "None"}</span>
                    </div>
                  </div>
                  <button type="button" onClick={() => { setEditingId(jobTitle._id); setTitle(jobTitle.title); setReportsTo(getReportsToId(jobTitle)); }} className="rounded-md px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50">Edit</button>
                  <button type="button" onClick={() => deleteTitle(jobTitle)} className="rounded-md px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

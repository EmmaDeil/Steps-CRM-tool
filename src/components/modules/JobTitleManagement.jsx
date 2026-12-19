import { useCallback, useEffect, useState } from "react";
import { apiService } from "../../services/api";
import toast from "react-hot-toast";

export default function JobTitleManagement() {
  const [jobTitles, setJobTitles] = useState([]);
  const [title, setTitle] = useState("");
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
    setEditingId(null);
  };

  const saveTitle = async (event) => {
    event.preventDefault();
    const normalizedTitle = title.trim();
    if (!normalizedTitle) return;
    setSaving(true);
    try {
      if (editingId) {
        await apiService.put(`/api/admin/job-titles/${editingId}`, { title: normalizedTitle });
        toast.success("Job title updated.");
      } else {
        await apiService.post("/api/admin/job-titles", { title: normalizedTitle });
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
    <section className="mx-auto w-full max-w-5xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Admin controls</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Job title management</h1>
        <p className="mt-2 text-sm text-slate-600">Maintain the title options used in employee profiles, sign-up, and job requisitions.</p>
      </div>

      <form onSubmit={saveTitle} className="mb-8 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="managed-job-title">Job title</label>
        <input
          id="managed-job-title"
          required
          maxLength={100}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Enter a job title"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
        />
        <div className="flex gap-2">
          {editingId && <button type="button" onClick={resetForm} className="rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700">Cancel</button>}
          <button disabled={saving} className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
            {saving ? "Saving…" : editingId ? "Save changes" : "Add job title"}
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-slate-200">
        <div className="flex items-center justify-between bg-slate-50 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">Available titles</h2>
          <span className="text-xs text-slate-500">{jobTitles.length} total</span>
        </div>
        {loading ? <p className="p-5 text-sm text-slate-500">Loading job titles…</p> : jobTitles.length === 0 ? <p className="p-5 text-sm text-slate-500">No job titles configured yet.</p> : (
          <ul className="divide-y divide-slate-100">
            {jobTitles.map((jobTitle) => (
              <li key={jobTitle._id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0 flex-1 break-words text-sm font-medium text-slate-800">{jobTitle.title}</span>
                <div className="flex shrink-0 gap-2">
                  <button type="button" onClick={() => { setEditingId(jobTitle._id); setTitle(jobTitle.title); }} className="rounded-md px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50">Edit</button>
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

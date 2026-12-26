import { useCallback, useEffect, useState } from "react";
import { Briefcase, ChevronRight, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { apiService } from "../../services/api";
import toast from "react-hot-toast";

export default function JobTitleManagement() {
  const [jobTitles, setJobTitles] = useState([]);
  const [title, setTitle] = useState("");
  const [reportsTo, setReportsTo] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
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
    if (!normalizedTitle) {
      toast.error("Job title is required.");
      return;
    }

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
  const filteredJobTitles = jobTitles.filter((jobTitle) =>
    jobTitle.title.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  );
  const topLevelCount = jobTitles.filter((jobTitle) => !getReportsToId(jobTitle)).length;
  const managerCount = jobTitles.filter((jobTitle) =>
    jobTitles.some((candidate) => getReportsToId(candidate) === String(jobTitle._id)),
  ).length;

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

  const startEditing = (jobTitle) => {
    setEditingId(jobTitle._id);
    setTitle(jobTitle.title);
    setReportsTo(getReportsToId(jobTitle));
  };

  return (
    <section className="w-full min-w-0 space-y-6">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-6 text-white shadow-lg sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-300">People / Organization structure</p>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Job titles &amp; reporting lines</h1>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              Maintain the titles used across employee profiles, sign-up, and job requisitions.
            </p>
          </div>
          <div className="flex w-fit items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-200">
              <Briefcase size={19} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-2xl font-bold leading-none">{jobTitles.length}</span>
              <span className="mt-1 block text-xs text-slate-300">Configured titles</span>
            </span>
          </div>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Total titles", value: jobTitles.length, icon: Briefcase, accent: "text-indigo-700 bg-indigo-50" },
          { label: "Top-level roles", value: topLevelCount, icon: Users, accent: "text-sky-700 bg-sky-50" },
          { label: "Roles with reports", value: managerCount, icon: ChevronRight, accent: "text-emerald-700 bg-emerald-50" },
        ].map(({ label, value, icon: Icon, accent }) => (
          <div key={label} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${accent}`}>
              <Icon size={19} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-2xl font-bold leading-none text-slate-900">{value}</span>
              <span className="mt-1 block text-xs font-medium text-slate-500">{label}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
        <section className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              {editingId ? <Pencil size={18} aria-hidden="true" /> : <Plus size={19} aria-hidden="true" />}
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">{editingId ? "Edit job title" : "Add a job title"}</h2>
              <p className="mt-1 text-sm leading-5 text-slate-500">
                {editingId ? "Update the title or its reporting relationship." : "Create a role and place it in your reporting structure."}
              </p>
            </div>
          </div>

          <form onSubmit={saveTitle} className="space-y-4">
            <label className="block text-sm font-medium text-slate-700" htmlFor="managed-job-title">
              Job title
              <input
                id="managed-job-title"
                required
                maxLength={100}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Operations Manager"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700" htmlFor="managed-job-title-reports-to">
              Reports to
              <select
                id="managed-job-title-reports-to"
                value={reportsTo}
                onChange={(event) => setReportsTo(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm shadow-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
              >
                <option value="">No parent title / top-level role</option>
                {availableManagers.map((jobTitle) => (
                  <option key={jobTitle._id} value={jobTitle._id}>{jobTitle.title}</option>
                ))}
              </select>
            </label>
            <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-5 text-slate-500">
              Reporting relationships define the organization chart. Employee-specific managers are assigned in HRM.
            </p>
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? "Saving..." : editingId ? "Save changes" : "Add title"}
              </button>
            </div>
          </form>
        </section>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Organization titles</h2>
                <p className="mt-1 text-sm text-slate-500">Browse and manage configured roles.</p>
              </div>
              <span className="w-fit rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
                {filteredJobTitles.length} of {jobTitles.length}
              </span>
            </div>
            <label className="relative mt-4 block">
              <span className="sr-only">Search job titles</span>
              <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search titles..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
              />
            </label>
          </div>

          {loading ? (
            <div className="space-y-3 p-5" aria-label="Loading job titles">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-20 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : filteredJobTitles.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <Briefcase size={21} aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-slate-900">
                {jobTitles.length === 0 ? "No job titles yet" : "No matching titles"}
              </h3>
              <p className="mt-1 max-w-xs text-sm text-slate-500">
                {jobTitles.length === 0
                  ? "Add your first job title to start defining the reporting structure."
                  : "Try a different search term."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filteredJobTitles.map((jobTitle) => {
                const parentId = getReportsToId(jobTitle);
                const parent = titleById.get(parentId);
                const seniorManager = parent ? titleById.get(getReportsToId(parent)) : null;
                const directReports = jobTitles.filter(
                  (candidate) => getReportsToId(candidate) === String(jobTitle._id),
                );

                return (
                  <li key={jobTitle._id} className="p-4 transition hover:bg-slate-50/80 sm:p-5">
                    <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                        <Briefcase size={18} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="break-words text-sm font-semibold text-slate-900">{jobTitle.title}</h3>
                          {!parent && <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">Top level</span>}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs leading-5 text-slate-500">
                          <span>Reports to <strong className="font-medium text-slate-700">{parent?.title || "No parent"}</strong></span>
                          {seniorManager && <span>Senior manager <strong className="font-medium text-slate-700">{seniorManager.title}</strong></span>}
                          <span>Direct reports <strong className="font-medium text-slate-700">{directReports.length}</strong></span>
                        </div>
                        {directReports.length > 0 && (
                          <p className="mt-1 break-words text-xs leading-5 text-slate-400">
                            {directReports.map((candidate) => candidate.title).join(", ")}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2 sm:pt-0.5">
                        <button
                          type="button"
                          onClick={() => startEditing(jobTitle)}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          <Pencil size={14} aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTitle(jobTitle)}
                          aria-label={`Delete ${jobTitle.title}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </section>
  );
}

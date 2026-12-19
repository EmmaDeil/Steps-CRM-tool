import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { apiService } from "../services/api";

export default function PublicJobApplication() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", coverLetter: "", linkedinUrl: "" });
  const [cvFile, setCvFile] = useState(null);
  const [state, setState] = useState({ loading: true, saving: false, error: "", success: false });

  useEffect(() => {
    apiService.get(`/api/public/jobs/${id}`)
      .then((response) => setJob(response.job))
      .catch((error) => setState((current) => ({ ...current, error: error.serverData?.message || "This job is no longer available." })))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [id]);

  const submit = async (event) => {
    event.preventDefault();
    setState((current) => ({ ...current, saving: true, error: "" }));
    try {
      let cv;
      if (cvFile) {
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("Unable to read the selected CV."));
          reader.readAsDataURL(cvFile);
        });
        cv = { fileName: cvFile.name, contentType: cvFile.type, data };
      }
      await apiService.post(`/api/public/jobs/${id}/applications`, { ...form, cv });
      setState({ loading: false, saving: false, error: "", success: true });
    } catch (error) {
      setState((current) => ({ ...current, saving: false, error: error.serverData?.message || "Unable to submit application." }));
    }
  };

  const compensation = () => {
    const range = job?.salaryRange;
    if (!range || (range.min == null && range.max == null)) return "Not disclosed";
    const currency = ["NGN", "USD", "GBP", "EUR"].includes(range.currency) ? range.currency : "NGN";
    const amount = new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 });
    const bounds = range.min != null && range.max != null
      ? `${amount.format(range.min)} – ${amount.format(range.max)}`
      : range.min != null ? `From ${amount.format(range.min)}` : `Up to ${amount.format(range.max)}`;
    return `${bounds} ${range.period ? `per ${range.period.replace("annually", "year")}` : ""}`.trim();
  };

  const deadlineLabel = job?.applicationDeadline
    ? new Date(job.applicationDeadline).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
    : "Not specified";

  if (state.loading) return <main className="min-h-screen bg-slate-50 p-8 text-center">Loading job…</main>;
  if (state.error && !job) return <main className="min-h-screen bg-slate-50 px-4 py-20"><div className="mx-auto max-w-xl border border-slate-200 bg-white p-10 text-center"><h1 className="text-2xl font-semibold text-slate-900">Job posting unavailable</h1><p className="mt-3 text-slate-600">{state.error}</p></div></main>;
  if (state.success) return <main className="min-h-screen bg-slate-50 px-4 py-20"><div className="mx-auto max-w-xl border border-slate-200 bg-white p-10 text-center"><h1 className="text-2xl font-semibold text-slate-900">Application received</h1><p className="mt-3 text-slate-600">Thank you for applying for {job.title}. The hiring team will review your application.</p></div></main>;

  return (
    <main className="min-h-screen w-full bg-[#f5f6f7] px-4 py-8 text-slate-800 sm:px-8 lg:px-12 xl:px-16">
      <div className="w-full">
        <header className="border-b border-slate-300 pb-7">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Careers</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{job.title}</h1>
          <p className="mt-3 text-sm text-slate-600">{job.department} <span className="px-2">·</span> {job.experienceLevel} level</p>
        </header>

        <div className="grid min-w-0 gap-8 pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)] xl:gap-12">
          <article className="space-y-8">
            <section><h2 className="text-lg font-semibold text-slate-950">Role summary</h2><p className="mt-3 whitespace-pre-wrap leading-7 text-slate-700">{job.jobSummary || job.description}</p></section>
            {job.description && job.jobSummary && <section><h2 className="text-lg font-semibold text-slate-950">About the role</h2><p className="mt-3 whitespace-pre-wrap leading-7 text-slate-700">{job.description}</p></section>}
            {job.responsibilities?.length > 0 && <section><h2 className="text-lg font-semibold text-slate-950">Responsibilities</h2><ul className="mt-3 list-disc space-y-2 pl-5 leading-6 text-slate-700">{job.responsibilities.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></section>}
            {job.requirements?.length > 0 && <section><h2 className="text-lg font-semibold text-slate-950">Requirements</h2><ul className="mt-3 list-disc space-y-2 pl-5 leading-6 text-slate-700">{job.requirements.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></section>}
            <section className="border-t border-slate-200 pt-7"><h2 className="text-lg font-semibold text-slate-950">Application</h2><p className="mt-2 text-sm text-slate-600">Submit your details and CV for consideration.</p>
              <form onSubmit={submit} className="mt-5 space-y-4">
                {state.error && <p role="alert" className="border border-red-200 bg-white p-3 text-sm text-red-700">{state.error}</p>}
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-medium">Full name<input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="mt-1 w-full border border-slate-300 bg-white p-3 focus:border-slate-600 focus:outline-none" /></label>
                  <label className="text-sm font-medium">Email address<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full border border-slate-300 bg-white p-3 focus:border-slate-600 focus:outline-none" /></label>
                </div>
                <label className="block text-sm font-medium">Phone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full border border-slate-300 bg-white p-3 focus:border-slate-600 focus:outline-none" /></label>
                <label className="block text-sm font-medium">LinkedIn profile<input type="url" placeholder="https://www.linkedin.com/in/your-profile" value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} className="mt-1 w-full border border-slate-300 bg-white p-3 focus:border-slate-600 focus:outline-none" /></label>
                <label className="block text-sm font-medium">Upload CV <span className="font-normal text-slate-500">(PDF, DOC, or DOCX; max 5 MB)</span><input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => { const selected = e.target.files?.[0] || null; setCvFile(selected); if (selected && selected.size > 5 * 1024 * 1024) { setCvFile(null); e.target.value = ""; setState((current) => ({ ...current, error: "CV must be no larger than 5 MB." })); } else { setState((current) => ({ ...current, error: "" })); } }} className="mt-1 w-full min-w-0 border border-slate-300 bg-white p-3 file:mr-3 file:border-0 file:bg-slate-100 file:px-3 file:py-1.5" /></label>
                <label className="block text-sm font-medium">Cover letter<textarea rows={5} value={form.coverLetter} onChange={(e) => setForm({ ...form, coverLetter: e.target.value })} className="mt-1 w-full border border-slate-300 bg-white p-3 focus:border-slate-600 focus:outline-none" /></label>
                <button disabled={state.saving} className="border border-slate-900 bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">{state.saving ? "Submitting…" : "Submit application"}</button>
              </form>
            </section>
          </article>

          <aside className="h-fit border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Position details</h2>
            <dl className="mt-4 divide-y divide-slate-100 text-sm">
              <Detail label="Employment type" value={job.employmentType?.replace("-", " ") || "Not specified"} />
              <Detail label="Work arrangement" value={job.workArrangement || "Not specified"} />
              <Detail label="Location" value={job.location || "Not specified"} />
              <Detail label="Reports to" value={job.reportsTo || "Not specified"} />
              <Detail label="Compensation" value={compensation()} />
              <Detail label="Apply by" value={deadlineLabel} />
            </dl>
          </aside>
        </div>
        <footer className="mt-12 border-t border-slate-300 pt-5 text-xs text-slate-500">Equal opportunity employer. We appreciate your interest.</footer>
      </div>
    </main>
  );
}

function Detail({ label, value }) {
  return <div className="py-3"><dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 capitalize text-slate-800">{value}</dd></div>;
}

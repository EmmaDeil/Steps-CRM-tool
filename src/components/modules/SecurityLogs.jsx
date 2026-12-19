import React, { useCallback, useEffect, useState } from "react";
import Breadcrumb from "../Breadcrumb";
import ModuleLoader from "../common/ModuleLoader";
import AuditAvatar from "../common/AuditAvatar";
import AuditLogDetail from "../common/AuditLogDetail";
import { apiService } from "../../services/api";

const SecurityLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedLog, setSelectedLog] = useState(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiService.get(`/api/audit-logs?page=${page}&limit=20`);
      setLogs(result.logs);
      setPages(result.pagination.pages);
      setError("");
    } catch (err) {
      setError(err.serverData?.message || err.serverData?.error || "Unable to load security logs.");
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);
  if (loading) return <ModuleLoader moduleName="Security Logs" />;

  return (
    <div className="min-h-screen bg-gray-50">
      <Breadcrumb items={[{ label: "Home", href: "/home", icon: "fa-house" }, { label: "Security Logs", icon: "fa-shield" }]} />
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div><h2 className="text-2xl font-bold">Security Logs</h2><p className="text-gray-600 text-sm">Recorded security and audit events</p></div>
          <button type="button" onClick={load} className="rounded border border-gray-300 bg-white px-3 py-2 text-sm">Refresh</button>
        </div>
        {error ? <p role="alert" className="text-red-700">{error}</p> : (
          <div className="overflow-x-auto rounded-lg bg-white shadow">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
                <th scope="col" className="p-3">Time</th><th scope="col" className="p-3">Account</th><th scope="col" className="p-3">Action</th>
                <th scope="col" className="p-3">Status</th><th scope="col" className="p-3">IP</th><th scope="col" className="p-3"><span className="sr-only">Details</span></th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {!logs.length && <tr><td colSpan={6} className="p-6 text-center text-slate-500">No audit events found.</td></tr>}
                {logs.map(log => <tr key={log._id}>
                  <td className="p-3 whitespace-nowrap">{new Date(log.timestamp).toLocaleString()}</td>
                  <td className="p-3"><div className="flex items-center gap-2"><AuditAvatar log={log} className="w-8 h-8 text-xs" /><div>
                    <p>{log.actor?.userName || "Unknown"}</p><p className="text-xs text-slate-500">{log.actor?.userEmail || "Email unavailable"}</p>
                    <p className="text-xs text-slate-500">{log.actor?.identitySource === "authenticated" ? "Authenticated account" : "Identity unverified"}</p>
                    {log.eventSource === "client-submitted" && <p className="text-xs text-slate-500">Client-submitted event</p>}
                  </div></div></td>
                  <td className="p-3">{log.action}</td><td className="p-3">{log.status}</td><td className="p-3 font-mono text-xs">{log.ipAddress || "Unknown"}</td>
                  <td className="p-3"><button type="button" onClick={() => setSelectedLog(log)} className="text-blue-700 underline">Details</button></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        )}
        {!error && <div className="flex items-center justify-end gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)} className="disabled:opacity-40">Previous</button>
          <span>Page {page} of {Math.max(pages, 1)}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage(value => value + 1)} className="disabled:opacity-40">Next</button>
        </div>}
      </div>
      {selectedLog && <AuditLogDetail log={selectedLog} onClose={() => setSelectedLog(null)} />}
    </div>
  );
};

export default SecurityLogs;

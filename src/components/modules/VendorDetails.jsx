import { useState } from "react";
import toast from "react-hot-toast";
import Breadcrumb from "../Breadcrumb";
import apiService from "../../services/api";
import { useDateFormatter } from "../../hooks/useDateFormatter";

const VendorDetails = ({ vendor, onBack, onEdit, onVendorUpdated }) => {
  const { formatDate } = useDateFormatter();
  const [documents, setDocuments] = useState(vendor.documents || []);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [documentAction, setDocumentAction] = useState(null);
  const vendorId = vendor._id || vendor.id;
  const vendorName = String(vendor.companyName || vendor.name || "Vendor").trim();
  const location = [vendor.address, [vendor.city, vendor.state, vendor.zipCode || vendor.zip].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join("\n");

  const initials = vendorName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const statusStyles = {
    Active: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    Pending: "bg-amber-50 text-amber-700 ring-amber-600/20",
    Inactive: "bg-slate-100 text-slate-600 ring-slate-500/20",
  };

  const handleStatusToggle = async () => {
    const nextStatus = vendor.status === "Active" ? "Inactive" : "Active";
    if (!window.confirm(`${nextStatus === "Inactive" ? "Deactivate" : "Activate"} ${vendorName}?`)) return;
    try {
      setIsUpdatingStatus(true);
      const response = await apiService.put(`/api/vendors/${vendorId}`, { status: nextStatus });
      const updatedVendor = response?.data || { ...vendor, status: nextStatus };
      onVendorUpdated?.(updatedVendor);
      toast.success(`${vendorName} ${nextStatus.toLowerCase()}`);
    } catch (error) {
      toast.error(error?.serverData?.error || "Could not update vendor status");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleDocumentDownload = async (vendorDocument, index) => {
    try {
      setDocumentAction(`download-${index}`);
      const response = await apiService.get(`/api/vendors/${vendorId}/documents/${index}`);
      const payload = response?.data || response;
      if (!payload?.data) throw new Error("Document data is unavailable");
      const link = window.document.createElement("a");
      link.href = payload.data;
      link.download = payload.name || vendorDocument.name || `vendor-document-${index + 1}`;
      link.rel = "noopener";
      link.click();
    } catch (error) {
      toast.error(error?.serverData?.error || "Could not download document");
    } finally {
      setDocumentAction(null);
    }
  };

  const handleDocumentDelete = async (document, index) => {
    if (!window.confirm(`Remove ${document.name || "this document"} from ${vendorName}?`)) return;
    try {
      setDocumentAction(`delete-${index}`);
      await apiService.delete(`/api/vendors/${vendorId}/documents/${index}`);
      setDocuments((current) => current.filter((_, itemIndex) => itemIndex !== index));
      toast.success("Document removed");
    } catch (error) {
      toast.error(error?.serverData?.error || "Could not remove document");
    } finally {
      setDocumentAction(null);
    }
  };

  const InfoItem = ({ label, value, icon, href }) => (
    <div className="min-w-0 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <i className={`fa-solid ${icon} text-slate-400`} aria-hidden="true"></i>{label}
      </div>
      {href && value ? (
        <a className="break-words text-sm font-medium text-blue-700 hover:underline" href={href}>{value}</a>
      ) : (
        <p className="break-words whitespace-pre-line text-sm font-medium text-slate-900">{value || "Not provided"}</p>
      )}
    </div>
  );

  return (
    <div className="flex min-h-full flex-col bg-slate-50">
      <Breadcrumb items={[
        { label: "Home", href: "/home", icon: "fa-house" },
        { label: "Finance", icon: "fa-coins" },
        { label: "Vendor Management", icon: "fa-users", onClick: onBack },
        { label: vendorName, icon: "fa-building" },
      ]} />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <button onClick={onBack} className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-700">
          <i className="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to vendors
        </button>

        <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="h-2 bg-gradient-to-r from-blue-700 via-indigo-600 to-cyan-500" />
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-xl font-bold text-blue-700 ring-1 ring-blue-100">{initials || "V"}</div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="truncate text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{vendorName}</h1>
                  <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[vendor.status] || statusStyles.Inactive}`}>
                    <span className="size-1.5 rounded-full bg-current" />{vendor.status || "Inactive"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-500">Vendor ID <span className="font-mono font-semibold text-slate-700">{vendor.vendorId || "Not assigned"}</span>
                  {vendor.createdAt && <> <span className="mx-1">·</span> Added {formatDate(vendor.createdAt)}</>}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {vendor.email && <a href={`mailto:${vendor.email}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"><i className="fa-regular fa-envelope" /> Email</a>}
              {vendor.phone && <a href={`tel:${vendor.phone}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"><i className="fa-solid fa-phone" /> Call</a>}
              <button onClick={handleStatusToggle} disabled={isUpdatingStatus} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                <i className={`fa-solid ${isUpdatingStatus ? "fa-spinner fa-spin" : vendor.status === "Active" ? "fa-ban" : "fa-circle-check"}`} />{vendor.status === "Active" ? "Deactivate" : "Activate"}
              </button>
              <button onClick={onEdit} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"><i className="fa-solid fa-pen" /> Edit vendor</button>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
              <div><h2 className="font-bold text-slate-900">Vendor profile</h2><p className="mt-1 text-sm text-slate-500">Contact and service information on record</p></div>
              <span className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><i className="fa-solid fa-building" /></span>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 sm:p-6">
              <InfoItem label="Primary contact" value={vendor.contactPerson || vendor.contactName} icon="fa-user" />
              <InfoItem label="Contact title" value={vendor.contactTitle} icon="fa-id-badge" />
              <InfoItem label="Email address" value={vendor.email} icon="fa-envelope" href={vendor.email ? `mailto:${vendor.email}` : null} />
              <InfoItem label="Phone number" value={vendor.phone} icon="fa-phone" href={vendor.phone ? `tel:${vendor.phone}` : null} />
              <InfoItem label="Service category" value={vendor.serviceType} icon="fa-layer-group" />
              <InfoItem label="Website" value={vendor.website?.replace(/^https?:\/\//, "")} icon="fa-globe" href={vendor.website ? (/^https?:\/\//i.test(vendor.website) ? vendor.website : `https://${vendor.website}`) : null} />
              <InfoItem label="Business address" value={location} icon="fa-location-dot" />
              <InfoItem label="Tax ID" value={vendor.taxId} icon="fa-file-invoice" />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
              <h2 className="font-bold text-slate-900">Payment preferences</h2>
              <p className="mt-1 text-sm text-slate-500">Saved settlement details</p>
            </div>
            <dl className="divide-y divide-slate-100 px-5 sm:px-6">
              <div className="flex justify-between gap-4 py-4"><dt className="text-sm text-slate-500">Method</dt><dd className="text-right text-sm font-semibold text-slate-900">{vendor.paymentMethod || "Not provided"}</dd></div>
              <div className="flex justify-between gap-4 py-4"><dt className="text-sm text-slate-500">Payment terms</dt><dd className="text-right text-sm font-semibold text-slate-900">{vendor.paymentTerms || "Not provided"}</dd></div>
              <div className="flex justify-between gap-4 py-4"><dt className="text-sm text-slate-500">Bank</dt><dd className="text-right text-sm font-semibold text-slate-900">{vendor.bankName || "Not provided"}</dd></div>
              <div className="flex justify-between gap-4 py-4"><dt className="text-sm text-slate-500">Account</dt><dd className="font-mono text-sm font-semibold text-slate-900">{vendor.accountNumber ? `•••• ${vendor.accountNumber.slice(-4)}` : "Not provided"}</dd></div>
            </dl>
            <p className="mx-5 mb-5 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 sm:mx-6">Bank details are masked for privacy. Edit the vendor to update payment information.</p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-3">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
              <div><h2 className="font-bold text-slate-900">Vendor documents</h2><p className="mt-1 text-sm text-slate-500">Files attached to this vendor record</p></div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{documents.length} {documents.length === 1 ? "file" : "files"}</span>
            </div>
            {documents.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500"><i className="fa-regular fa-folder-open text-lg" /></span>
                <p className="mt-3 font-semibold text-slate-800">No documents uploaded</p>
                <p className="mt-1 text-sm text-slate-500">You can attach compliance or contract files when editing this vendor.</p>
                <button onClick={onEdit} className="mt-4 text-sm font-semibold text-blue-700 hover:underline">Edit vendor details</button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {documents.map((file, index) => (
                  <li key={`${file.name || "document"}-${index}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><i className="fa-regular fa-file-lines" /></span>
                      <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{file.name || `Document ${index + 1}`}</p><p className="mt-1 text-xs text-slate-500">{file.type || "File"}{file.size ? ` · ${(file.size / 1024).toFixed(0)} KB` : ""}{file.uploadedAt ? ` · ${formatDate(file.uploadedAt)}` : ""}</p></div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => handleDocumentDownload(file, index)} disabled={Boolean(documentAction)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50" title="Download document">
                        {documentAction === `download-${index}` ? <i className="fa-solid fa-spinner fa-spin" /> : <><i className="fa-solid fa-download mr-1.5" />Download</>}
                      </button>
                      <button onClick={() => handleDocumentDelete(file, index)} disabled={Boolean(documentAction)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50" title="Remove document">
                        {documentAction === `delete-${index}` ? <i className="fa-solid fa-spinner fa-spin" /> : <><i className="fa-solid fa-trash mr-1.5" />Remove</>}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};

export default VendorDetails;

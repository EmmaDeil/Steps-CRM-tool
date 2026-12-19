import React, { useState, useEffect } from "react";
import Breadcrumb from "../Breadcrumb";
import { apiService } from "../../services/api";
import toast from "react-hot-toast";
import { useDepartments } from "../../context/useDepartments";
import { useDateFormatter } from "../../hooks/useDateFormatter";

const CATEGORY_OPTIONS = [
  "HVAC",
  "Electrical",
  "Plumbing",
  "IT Equipment",
  "Vehicle",
  "Furniture",
  "Safety Equipment",
  "Machinery",
  "Other",
];

const STATUS_COLORS = {
  Operational: "bg-green-100 text-green-800",
  "Under Maintenance": "bg-yellow-100 text-yellow-800",
  "Out of Service": "bg-red-100 text-red-800",
  Retired: "bg-gray-100 text-gray-800",
  Disposed: "bg-gray-100 text-gray-500",
};

const MaintenanceAssets = ({ onBack }) => {
  const { formatDate } = useDateFormatter();
  const [assets, setAssets] = useState([]);
  const [receivedRegistrations, setReceivedRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [registrationLoading, setRegistrationLoading] = useState(true);
  const [filters, setFilters] = useState({ category: "", status: "", search: "" });
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 0 });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [registrationToComplete, setRegistrationToComplete] = useState(null);
  const [selectedAsset, setSelectedAsset] = useState(null);

  const fetchAssets = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: pagination.page,
        limit: pagination.limit,
        ...filters,
      });
      const response = await apiService.get(`/api/maintenance/assets?${params}`);
      setAssets(response.assets || []);
      setPagination((prev) => ({
        ...prev,
        total: response.pagination?.total || 0,
        pages: response.pagination?.pages || 0,
      }));
    } catch (error) {
      console.error("Error fetching assets:", error);
      toast.error("Failed to load assets");
    } finally {
      setLoading(false);
    }
  };

  const fetchReceivedRegistrations = async () => {
    try {
      setRegistrationLoading(true);
      const response = await apiService.get("/api/maintenance/assets/received-registrations");
      setReceivedRegistrations(response.registrations || []);
    } catch (error) {
      console.error("Error fetching received assets for registration:", error);
    } finally {
      setRegistrationLoading(false);
    }
  };

  useEffect(() => {
    fetchAssets();
    fetchReceivedRegistrations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, pagination.page]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handleViewAsset = async (assetId) => {
    try {
      const response = await apiService.get(`/api/maintenance/assets/${assetId}`);
      setSelectedAsset(response);
    } catch (error) {
      console.error("Error fetching asset details:", error);
      toast.error("Failed to load asset details");
    }
  };

  return (
    <div className="w-full min-h-screen bg-gray-50 px-1">
      <Breadcrumb
        items={[
          { label: "Home", href: "/home", icon: "fa-house" },
          { label: "Facility Maintenance", icon: "fa-wrench", onClick: onBack },
          { label: "Equipment & Assets", icon: "fa-toolbox" },
        ]}
      />

      <div className="p-6">
        <div className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">Equipment & Assets</h2>
            <p className="text-gray-600 mt-1">Registry of facility equipment and assets</p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="items-center px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium shadow-sm"
          >
            <i className="fa-solid fa-plus mr-2"></i>
            New Asset
          </button>
        </div>

        {(registrationLoading || receivedRegistrations.length > 0) && (
          <section className="mb-6 overflow-hidden rounded-xl border border-amber-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-amber-100 bg-amber-50 px-5 py-4">
              <div>
                <h3 className="font-semibold text-gray-900">Received — registration needed</h3>
                <p className="mt-1 text-sm text-gray-600">Approved, fully paid asset purchases confirmed as delivered.</p>
              </div>
              {!registrationLoading && (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800">
                  {receivedRegistrations.length} pending
                </span>
              )}
            </div>
            <div className="divide-y divide-gray-100">
              {registrationLoading ? (
                <div className="px-5 py-6 text-sm text-gray-500"><i className="fa-solid fa-spinner fa-spin mr-2"></i>Checking received items…</div>
              ) : receivedRegistrations.map((item) => (
                <div key={item._id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900">{item.itemName}</p>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                      {item.serialNumber && <span>Serial: {item.serialNumber}</span>}
                      {item.vendorName && <span>Vendor: {item.vendorName}</span>}
                      {item.materialRequest?.requestId && <span>Request: {item.materialRequest.requestId}</span>}
                      {item.purchaseOrder?.poNumber && <span>PO: {item.purchaseOrder.poNumber}</span>}
                      {item.receipt?.receiptNumber && <span>Receipt: {item.receipt.receiptNumber}</span>}
                      <span>Received: {formatDate(item.purchaseDate)}</span>
                      <span>Cost: {Number(item.purchaseCost || 0).toLocaleString()}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRegistrationToComplete(item)}
                    className="shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                  >
                    <i className="fa-solid fa-pen-to-square mr-2"></i>Register asset
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 mb-6">
          <div className="p-6 border-b border-gray-200 bg-gray-50">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Search</label>
                <input
                  type="text"
                  placeholder="Search assets..."
                  value={filters.search}
                  onChange={(e) => handleFilterChange("search", e.target.value)}
                  className="block w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Category</label>
                <select
                  value={filters.category}
                  onChange={(e) => handleFilterChange("category", e.target.value)}
                  className="block w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">All Categories</option>
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Status</label>
                <select
                  value={filters.status}
                  onChange={(e) => handleFilterChange("status", e.target.value)}
                  className="block w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">All Statuses</option>
                  {Object.keys(STATUS_COLORS).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="p-6">
            {loading ? (
              <div className="text-center py-12">
                <i className="fa-solid fa-spinner fa-spin text-4xl text-blue-600 mb-4"></i>
                <p className="text-gray-600">Loading assets...</p>
              </div>
            ) : assets.length === 0 ? (
              <div className="text-center py-12">
                <i className="fa-solid fa-box-open text-6xl text-gray-300 mb-4"></i>
                <p className="text-gray-600 text-lg">No assets found</p>
              </div>
            ) : (
              <div className="space-y-3">
                {assets.map((asset) => (
                  <div
                    key={asset._id}
                    onClick={() => handleViewAsset(asset._id)}
                    className="p-4 border border-gray-200 rounded-lg hover:border-blue-300 hover:shadow-md transition-all cursor-pointer bg-white"
                  >
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2 py-1 rounded">
                            {asset.assetTag}
                          </span>
                          <h3 className="text-base font-semibold text-gray-900">{asset.name}</h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                          <span className="flex items-center">
                            <i className="fa-solid fa-tag mr-1"></i>
                            {asset.category}
                          </span>
                          <span className="flex items-center">
                            <i className="fa-solid fa-location-dot mr-1"></i>
                            {asset.location?.building}
                            {asset.location?.floor && `, Floor ${asset.location.floor}`}
                          </span>
                          {asset.custodian && (
                            <span className="flex items-center">
                              <i className="fa-solid fa-user mr-1"></i>
                              {asset.custodian.firstName} {asset.custodian.lastName}
                            </span>
                          )}
                          {asset.warrantyExpiryDate && (
                            <span className="flex items-center">
                              <i className="fa-solid fa-shield mr-1"></i>
                              Warranty until {formatDate(asset.warrantyExpiryDate)}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium flex-shrink-0 ${
                          STATUS_COLORS[asset.status] || "bg-gray-100 text-gray-800"
                        }`}
                      >
                        {asset.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pagination.pages > 1 && (
              <div className="mt-6 flex items-center justify-between">
                <p className="text-sm text-gray-600">
                  Showing {(pagination.page - 1) * pagination.limit + 1} to{" "}
                  {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} assets
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPagination((prev) => ({ ...prev, page: prev.page - 1 }))}
                    disabled={pagination.page === 1}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => setPagination((prev) => ({ ...prev, page: prev.page + 1 }))}
                    disabled={pagination.page >= pagination.pages}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {showCreateModal && (
        <CreateAssetModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            fetchAssets();
          }}
        />
      )}

      {registrationToComplete && (
        <CompleteReceivedAssetModal
          key={registrationToComplete._id}
          registration={registrationToComplete}
          onClose={() => setRegistrationToComplete(null)}
          onSuccess={() => {
            setRegistrationToComplete(null);
            fetchAssets();
            fetchReceivedRegistrations();
          }}
        />
      )}

      {selectedAsset && (
        <AssetDetailModal
          asset={selectedAsset}
          onClose={() => setSelectedAsset(null)}
          onUpdate={() => {
            fetchAssets();
            handleViewAsset(selectedAsset._id);
          }}
        />
      )}
    </div>
  );
};

const CompleteReceivedAssetModal = ({ registration, onClose, onSuccess }) => {
  const { formatDate } = useDateFormatter();
  const { departments, loading: departmentsLoading } = useDepartments();
  const [formData, setFormData] = useState({
    name: registration.itemName || "",
    category: "",
    manufacturer: "",
    model: "",
    serialNumber: registration.serialNumber || "",
    location: { building: "", floor: "", room: "", specificLocation: "" },
    department: registration.department || "",
    warrantyExpiryDate: "",
    notes: "",
  });
  const [preventiveMaintenance, setPreventiveMaintenance] = useState({ frequency: "", customIntervalDays: 30 });
  const [submitting, setSubmitting] = useState(false);

  const updateLocation = (field, value) => setFormData((current) => ({
    ...current,
    location: { ...current.location, [field]: value },
  }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!formData.name.trim() || !formData.category || !formData.location.building.trim() || !formData.department || !preventiveMaintenance.frequency) {
      toast.error("Complete all required registration details");
      return;
    }
    if (preventiveMaintenance.frequency === "Custom" && Number(preventiveMaintenance.customIntervalDays) < 1) {
      toast.error("Custom maintenance interval must be at least 1 day");
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiService.post(
        `/api/maintenance/assets/received-registrations/${registration._id}/register`,
        {
          ...formData,
          preventiveMaintenance: {
            frequency: preventiveMaintenance.frequency,
            customIntervalDays: preventiveMaintenance.frequency === "Custom"
              ? Number(preventiveMaintenance.customIntervalDays)
              : undefined,
          },
        },
      );
      toast.success(`Asset registered${response?.asset?.assetTag ? ` as ${response.asset.assetTag}` : ""}`);
      onSuccess();
    } catch (error) {
      console.error("Error completing received asset registration:", error);
      toast.error(error?.serverData?.error || error?.response?.data?.error || "Failed to register received asset");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = "block w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-transparent focus:ring-2 focus:ring-blue-500";
  const labelClass = "mb-1.5 block text-sm font-medium text-gray-700";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4">
          <div>
            <h3 className="text-xl font-bold text-gray-900">Register received asset</h3>
            <p className="mt-1 text-sm text-gray-500">Procurement details are locked to the confirmed receipt.</p>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close">
            <i className="fa-solid fa-times text-xl"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div className="grid grid-cols-1 gap-4 rounded-xl bg-gray-50 p-4 text-sm md:grid-cols-3">
            <div><span className="block text-xs text-gray-500">Vendor</span><strong>{registration.vendorName || "—"}</strong></div>
            <div><span className="block text-xs text-gray-500">Purchase date</span><strong>{formatDate(registration.purchaseDate)}</strong></div>
            <div><span className="block text-xs text-gray-500">Purchase cost</span><strong>{Number(registration.purchaseCost || 0).toLocaleString()}</strong></div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div><label className={labelClass}>Asset name <span className="text-red-500">*</span></label><input required className={inputClass} value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} /></div>
            <div><label className={labelClass}>Category <span className="text-red-500">*</span></label><select required className={inputClass} value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })}><option value="">Select category</option>{CATEGORY_OPTIONS.map((category) => <option key={category} value={category}>{category}</option>)}</select></div>
            <div><label className={labelClass}>Manufacturer</label><input className={inputClass} value={formData.manufacturer} onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })} /></div>
            <div><label className={labelClass}>Model</label><input className={inputClass} value={formData.model} onChange={(e) => setFormData({ ...formData, model: e.target.value })} /></div>
            <div><label className={labelClass}>Serial number</label><input className={inputClass} value={formData.serialNumber} onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })} disabled={Boolean(registration.serialNumber)} /></div>
            <div><label className={labelClass}>Department <span className="text-red-500">*</span></label><select required className={inputClass} value={formData.department} onChange={(e) => setFormData({ ...formData, department: e.target.value })} disabled={departmentsLoading}><option value="">{departmentsLoading ? "Loading departments…" : "Select department"}</option>{formData.department && !departments.some((department) => department.name === formData.department) && <option value={formData.department}>{formData.department} (from request)</option>}{departments.map((department) => <option key={department._id || department.name} value={department.name}>{department.name}</option>)}</select></div>
            <div><label className={labelClass}>Building <span className="text-red-500">*</span></label><input required className={inputClass} value={formData.location.building} onChange={(e) => updateLocation("building", e.target.value)} /></div>
            <div><label className={labelClass}>Floor</label><input className={inputClass} value={formData.location.floor} onChange={(e) => updateLocation("floor", e.target.value)} /></div>
            <div><label className={labelClass}>Room</label><input className={inputClass} value={formData.location.room} onChange={(e) => updateLocation("room", e.target.value)} /></div>
            <div><label className={labelClass}>Specific location</label><input className={inputClass} value={formData.location.specificLocation} onChange={(e) => updateLocation("specificLocation", e.target.value)} /></div>
            <div><label className={labelClass}>Warranty expiry</label><input type="date" className={inputClass} value={formData.warrantyExpiryDate} onChange={(e) => setFormData({ ...formData, warrantyExpiryDate: e.target.value })} /></div>
            <div><label className={labelClass}>Preventive maintenance <span className="text-red-500">*</span></label><select required className={inputClass} value={preventiveMaintenance.frequency} onChange={(e) => setPreventiveMaintenance({ ...preventiveMaintenance, frequency: e.target.value })}><option value="">Select frequency</option><option value="Weekly">Weekly</option><option value="Monthly">Monthly</option><option value="Quarterly">Quarterly</option><option value="Semi-Annually">Every 6 months</option><option value="Yearly">Yearly</option><option value="Custom">Custom interval</option></select></div>
            {preventiveMaintenance.frequency === "Custom" && <div><label className={labelClass}>Repeat every (days) <span className="text-red-500">*</span></label><input type="number" min="1" required className={inputClass} value={preventiveMaintenance.customIntervalDays} onChange={(e) => setPreventiveMaintenance({ ...preventiveMaintenance, customIntervalDays: e.target.value })} /></div>}
          </div>
          <div><label className={labelClass}>Notes</label><textarea rows={3} className={inputClass} value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} /></div>
          <div className="flex justify-end gap-3 border-t border-gray-200 pt-4">
            <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2.5 font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{submitting ? "Saving…" : "Save and create asset ID"}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

const CreateAssetModal = ({ onClose, onSuccess }) => {
  const { departments, loading: departmentsLoading } = useDepartments();
  const [formData, setFormData] = useState({
    name: "",
    category: "",
    manufacturer: "",
    model: "",
    serialNumber: "",
    location: { building: "", floor: "", room: "", specificLocation: "" },
    purchaseDate: "",
    purchaseCost: "",
    vendor: "",
    warrantyExpiryDate: "",
    department: "",
    notes: "",
  });
  const [vendors, setVendors] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [preventiveMaintenance, setPreventiveMaintenance] = useState({
    frequency: "",
    customIntervalDays: 30,
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiService.get("/api/vendors?status=Active&limit=500")
      .then((response) => setVendors(response?.data?.vendors || []))
      .catch((error) => console.error("Error loading vendors for asset registration:", error));
  }, []);

  const handleAttachmentChange = (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;

    const oversized = files.find((file) => file.size > 5 * 1024 * 1024);
    if (oversized) {
      toast.error(`${oversized.name} exceeds the 5 MB limit`);
      event.target.value = "";
      return;
    }

    setAttachments((current) => {
      const combined = [...current, ...files];
      if (combined.length > 5) {
        toast.error("Maximum 5 documents can be uploaded");
        return combined.slice(0, 5);
      }
      if (combined.reduce((total, file) => total + file.size, 0) > 7 * 1024 * 1024) {
        toast.error("Total document size must be 7 MB or less");
        return current;
      }
      return combined;
    });
    event.target.value = "";
  };

  const removeAttachment = (index) => {
    setAttachments((current) => current.filter((_, attachmentIndex) => attachmentIndex !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.category || !formData.location.building.trim() || !formData.purchaseDate || !formData.department || !preventiveMaintenance.frequency) {
      toast.error("Complete the required asset information");
      return;
    }

    if (preventiveMaintenance.frequency === "Custom" && Number(preventiveMaintenance.customIntervalDays) < 1) {
      toast.error("Custom maintenance interval must be at least 1 day");
      return;
    }

    setSubmitting(true);
    try {
      const encodedAttachments = await Promise.all(
        attachments.map((file) => new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve({
            filename: file.name,
            name: file.name,
            url: reader.result,
            size: file.size,
            type: file.type,
          });
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        }))
      );

      const payload = {
        ...formData,
        name: formData.name.trim(),
        purchaseCost: formData.purchaseCost ? Number(formData.purchaseCost) : undefined,
        department: formData.department || undefined,
        attachments: encodedAttachments,
        preventiveMaintenance: {
          frequency: preventiveMaintenance.frequency,
          customIntervalDays: preventiveMaintenance.frequency === "Custom"
            ? Number(preventiveMaintenance.customIntervalDays)
            : undefined,
        },
      };

      const response = await apiService.post("/api/maintenance/assets", payload);
      toast.success(response?.preventiveSchedule
        ? "Asset and preventive maintenance schedule created"
        : "Asset created successfully!");
      onSuccess();
    } catch (error) {
      console.error("Error creating asset:", error);
      toast.error(error?.serverData?.error || error?.response?.data?.error || "Failed to create asset");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">Create Asset</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <i className="fa-solid fa-times text-xl"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Select category</option>
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Manufacturer</label>
              <input
                type="text"
                value={formData.manufacturer}
                onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Model</label>
              <input
                type="text"
                value={formData.model}
                onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Serial Number</label>
            <input
              type="text"
              value={formData.serialNumber}
              onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })}
              className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Building <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.location.building}
                onChange={(e) =>
                  setFormData({ ...formData, location: { ...formData.location, building: e.target.value } })
                }
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Floor</label>
              <input
                type="text"
                value={formData.location.floor}
                onChange={(e) =>
                  setFormData({ ...formData, location: { ...formData.location, floor: e.target.value } })
                }
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Purchase Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={formData.purchaseDate}
                onChange={(e) => setFormData({ ...formData, purchaseDate: e.target.value })}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Purchase Cost</label>
              <input
                type="number"
                min="0"
                value={formData.purchaseCost}
                onChange={(e) => setFormData({ ...formData, purchaseCost: e.target.value })}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Warranty Provider</label>
              <select
                value={formData.vendor}
                onChange={(e) => setFormData({ ...formData, vendor: e.target.value })}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Select vendor</option>
                {vendors.map((vendor) => (
                  <option key={vendor._id} value={vendor._id}>{vendor.companyName} · {vendor.vendorId}</option>
                ))}
              </select>
              {/* <p className="mt-1 text-xs text-gray-500">Linked to the vendor profile and saved as the warranty provider.</p> */}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Warranty Expiry</label>
              <input
                type="date"
                value={formData.warrantyExpiryDate}
                onChange={(e) => setFormData({ ...formData, warrantyExpiryDate: e.target.value })}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Department <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={formData.department}
              onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              disabled={departmentsLoading}
              className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100"
            >
              <option value="">
                {departmentsLoading ? "Loading departments..." : "Select department"}
              </option>
              {departments.map((department) => (
                <option key={department._id || department.name} value={department.name}>
                  {department.name}
                </option>
              ))}
            </select>
            {!departmentsLoading && departments.length === 0 && (
              <p className="mt-1 text-xs text-red-600">No departments are available from HRM.</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Notes</label>
            <textarea
              rows={3}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div className="border-t border-gray-200 pt-6">
            <h4 className="text-lg font-semibold text-gray-900 mb-4">Documents</h4>
            <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-5 text-center transition hover:border-blue-400 hover:bg-blue-50">
              <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                <i className="fa-solid fa-cloud-arrow-up text-lg"></i>
              </span>
              <span className="text-sm font-semibold text-gray-700">Upload documents</span>
              <span className="mt-1 text-xs text-gray-500">PDF, DOC, DOCX, JPG or PNG · Up to 5 MB each · Maximum 5 files</span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                onChange={handleAttachmentChange}
                className="sr-only"
                multiple
              />
            </label>
            <div className="mt-3">
              {attachments.length > 0 && (
                <ul className="list-disc list-inside space-y-1">
                  {attachments.map((file, index) => (
                    <li key={index} className="text-sm text-gray-700 flex items-center">
                      <i className="fa-solid fa-file mr-2"></i>
                      {file.name} ({(file.size / 1024 / 1024).toFixed(1)} MB)
                      <button
                        onClick={() => removeAttachment(index)}
                        className="ml-2 text-red-600 hover:text-red-800"
                        type="button"
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="border-t border-gray-200 pt-6">
            <h4 className="text-lg font-semibold text-gray-900">Preventive maintenance</h4>
            {/* <p className="mt-1 text-sm text-gray-600">A recurring maintenance schedule is created automatically. The purchase date anchors the first due date.</p> */}
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">Frequency <span className="text-red-500">*</span></label>
                <select
                  required
                  value={preventiveMaintenance.frequency}
                  onChange={(e) => setPreventiveMaintenance({ ...preventiveMaintenance, frequency: e.target.value })}
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-transparent focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select frequency</option>
                  <option value="Weekly">Weekly</option>
                  <option value="Monthly">Monthly</option>
                  <option value="Quarterly">Quarterly</option>
                  <option value="Semi-Annually">Every 6 months</option>
                  <option value="Yearly">Yearly</option>
                  <option value="Custom">Custom interval</option>
                </select>
              </div>
              {preventiveMaintenance.frequency === "Custom" && (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">Repeat every (days) <span className="text-red-500">*</span></label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={preventiveMaintenance.customIntervalDays}
                    onChange={(e) => setPreventiveMaintenance({ ...preventiveMaintenance, customIntervalDays: e.target.value })}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-transparent focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}
            </div>
            {/* <p className="mt-3 rounded-lg bg-blue-50 p-3 text-xs leading-relaxed text-blue-800">
              The selected department receives reminders 30, 21, 14 and 7 days before maintenance is due, daily for the final 6 days, and one overdue warning after 7 days if the maintenance ticket is still not completed.
            </p> */}
          </div>

          <div className="flex gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? "Creating..." : "Create Asset"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const AssetDetailModal = ({ asset, onClose, onUpdate }) => {
  const { formatDate } = useDateFormatter();
  const [history, setHistory] = useState(null);
  const [updatedAsset, setUpdatedAsset] = useState(asset);

  useEffect(() => {
    apiService
      .get(`/api/maintenance/assets/${asset._id}/history`)
      .then(setHistory)
      .catch((error) => console.error("Error fetching asset history:", error));
  }, [asset._id]);

  const handleStatusChange = async (status) => {
    try {
      const response = await apiService.put(`/api/maintenance/assets/${asset._id}`, { status });
      setUpdatedAsset(response.asset);
      toast.success("Status updated successfully");
      onUpdate();
    } catch (error) {
      console.error("Error updating asset status:", error);
      toast.error(error.serverData?.error || "Failed to update status");
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
          <div>
            <h3 className="text-xl font-bold text-gray-900">{updatedAsset.name}</h3>
            <p className="text-sm text-gray-500 mt-1">{updatedAsset.assetTag}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <i className="fa-solid fa-times text-xl"></i>
          </button>
        </div>

        <div className="p-6">
          <div className="flex gap-3 mb-6">
            <select
              value={updatedAsset.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm font-medium"
            >
              {Object.keys(STATUS_COLORS).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Category</label>
              <p className="text-gray-900">{updatedAsset.category}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Location</label>
              <p className="text-gray-900">
                {updatedAsset.location?.building}
                {updatedAsset.location?.floor && `, ${updatedAsset.location.floor}`}
              </p>
            </div>
            {updatedAsset.manufacturer && (
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Manufacturer / Model</label>
                <p className="text-gray-900">
                  {updatedAsset.manufacturer} {updatedAsset.model}
                </p>
              </div>
            )}
            {updatedAsset.serialNumber && (
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Serial Number</label>
                <p className="text-gray-900">{updatedAsset.serialNumber}</p>
              </div>
            )}
            {(updatedAsset.vendor || updatedAsset.warrantyProvider) && (
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Vendor / Warranty Provider</label>
                <p className="text-gray-900">{updatedAsset.vendor?.companyName || updatedAsset.warrantyProvider}</p>
                {updatedAsset.vendor?.vendorId && <p className="mt-0.5 text-xs text-gray-500">Vendor ID {updatedAsset.vendor.vendorId}</p>}
              </div>
            )}
            {updatedAsset.warrantyExpiryDate && (
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Warranty Expiry</label>
                <p className="text-gray-900">{formatDate(updatedAsset.warrantyExpiryDate)}</p>
              </div>
            )}
            {(updatedAsset.linkedPurchaseOrder || updatedAsset.linkedMaterialRequest || updatedAsset.linkedPOReceipt) && (
              <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 md:col-span-2">
                <label className="block text-sm font-semibold text-blue-900 mb-2">Procurement trail</label>
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-blue-800">
                  {updatedAsset.linkedMaterialRequest && <span><i className="fa-solid fa-file-lines mr-1.5"></i>Request {updatedAsset.linkedMaterialRequest.requestId}</span>}
                  {updatedAsset.linkedPurchaseOrder && <span><i className="fa-solid fa-cart-shopping mr-1.5"></i>PO {updatedAsset.linkedPurchaseOrder.poNumber}</span>}
                  {updatedAsset.linkedPOReceipt && <span><i className="fa-solid fa-box-open mr-1.5"></i>Receipt {updatedAsset.linkedPOReceipt.receiptNumber}</span>}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-gray-200 pt-6">
            <h4 className="text-lg font-semibold text-gray-900 mb-4">Maintenance History</h4>
            {!history ? (
              <p className="text-gray-500 text-sm">Loading history...</p>
            ) : history.tickets.length === 0 && history.schedules.length === 0 ? (
              <p className="text-gray-500 text-sm">No maintenance history recorded for this asset yet.</p>
            ) : (
              <div className="space-y-4">
                {history.schedules.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold text-gray-700 mb-2">Preventive Maintenance Schedules</p>
                    <ul className="space-y-1">
                      {history.schedules.map((s) => (
                        <li key={s._id} className="text-sm bg-gray-50 px-3 py-2 rounded-lg flex justify-between">
                          <span>{s.title}</span>
                          <span className="text-gray-500">
                            Next due {formatDate(s.nextDueDate)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {history.tickets.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold text-gray-700 mb-2">Tickets</p>
                    <ul className="space-y-1">
                      {history.tickets.map((t) => (
                        <li key={t._id} className="text-sm bg-gray-50 px-3 py-2 rounded-lg flex justify-between">
                          <span>
                            {t.ticketNumber} - {t.title}
                          </span>
                          <span className="text-gray-500">{t.status}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MaintenanceAssets;

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { apiService } from "../../services/api";
import { toast } from "react-hot-toast";

const emptyForm = { code: "", name: "", address: "", description: "" };

const StoreLocations = () => {
  const [locations, setLocations] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [searchQuery, setSearchQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyLocationId, setBusyLocationId] = useState(null);

  const generateLocationCode = () => {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `Ping-${code}`;
  };

  const fetchLocationsAndStock = useCallback(async () => {
    try {
      setLoading(true);
      const [locationsResponse, inventoryResponse] = await Promise.all([
        apiService.get(`/api/store-locations${showInactive ? "?includeInactive=true" : ""}`),
        apiService.get("/api/inventory?limit=500"),
      ]);
      setLocations(Array.isArray(locationsResponse) ? locationsResponse : locationsResponse?.locations || []);
      setInventoryItems(inventoryResponse?.items || inventoryResponse?.data?.items || []);
    } catch (error) {
      toast.error(error?.serverData?.message || "Failed to load locations data");
    } finally {
      setLoading(false);
    }
  }, [showInactive]);

  useEffect(() => {
    fetchLocationsAndStock();
  }, [fetchLocationsAndStock]);

  const getLocationStats = useCallback((location) => {
    const locationId = String(location?._id || "");
    let quantity = 0;
    let uniqueItems = 0;
    inventoryItems.forEach((item) => {
      const levels = Array.isArray(item.stockLevels) ? item.stockLevels : [];
      if (levels.length) {
        const level = levels.find((stock) => String(stock.locationId?._id || stock.locationId || "") === locationId);
        if (level) {
          const amount = Number(level.quantity) || 0;
          quantity += amount;
          if (amount > 0) uniqueItems += 1;
        }
        return;
      }
      const legacyLocationId = String(item.locationId?._id || item.locationId || "");
      if ((legacyLocationId && legacyLocationId === locationId) || item.location === location.name || item.location === location.code) {
        const amount = Number(item.quantity) || 0;
        quantity += amount;
        if (amount > 0) uniqueItems += 1;
      }
    });
    return { quantity, uniqueItems };
  }, [inventoryItems]);

  const visibleLocations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return locations.filter((location) => !query || [location.name, location.code, location.address, location.description]
      .some((value) => String(value || "").toLowerCase().includes(query)));
  }, [locations, searchQuery]);

  const summary = useMemo(() => {
    const activeCount = locations.filter((location) => location.isActive !== false).length;
    const stock = locations.reduce((totals, location) => {
      const stats = getLocationStats(location);
      totals.units += stats.quantity;
      totals.items += stats.uniqueItems;
      return totals;
    }, { units: 0, items: 0 });
    return { activeCount, ...stock };
  }, [locations, getLocationStats]);

  const openCreateModal = () => {
    setEditingLocation(null);
    setFormData({ ...emptyForm, code: generateLocationCode() });
    setIsModalOpen(true);
  };

  const openEditModal = (location) => {
    setEditingLocation(location);
    setFormData({
      code: location.code || "",
      name: location.name || "",
      address: location.address || "",
      description: location.description || "",
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (isSubmitting) return;
    setIsModalOpen(false);
    setEditingLocation(null);
    setFormData(emptyForm);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const payload = {
      name: formData.name.trim(),
      address: formData.address.trim(),
      description: formData.description.trim(),
    };
    if (!payload.name) return toast.error("Location name is required");
    try {
      setIsSubmitting(true);
      if (editingLocation) {
        await apiService.put(`/api/store-locations/${editingLocation._id}`, payload);
        toast.success("Location updated");
      } else {
        await apiService.post("/api/store-locations", { ...payload, code: formData.code.trim().toUpperCase() });
        toast.success("Location added");
      }
      setIsModalOpen(false);
      setEditingLocation(null);
      setFormData(emptyForm);
      await fetchLocationsAndStock();
    } catch (error) {
      toast.error(error?.serverData?.message || "Could not save this location");
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleLocationStatus = async (location) => {
    const nextActive = location.isActive === false;
    try {
      setBusyLocationId(location._id);
      await apiService.put(`/api/store-locations/${location._id}`, { isActive: nextActive });
      toast.success(`${location.name} ${nextActive ? "activated" : "paused"}`);
      await fetchLocationsAndStock();
    } catch (error) {
      toast.error(error?.serverData?.message || "Could not update location status");
    } finally {
      setBusyLocationId(null);
    }
  };

  const archiveLocation = async (location) => {
    if (!window.confirm(`Archive ${location.name}? Inventory records will remain, but this location will no longer appear in active location lists.`)) return;
    try {
      setBusyLocationId(location._id);
      await apiService.delete(`/api/store-locations/${location._id}`);
      toast.success("Location archived");
      await fetchLocationsAndStock();
    } catch (error) {
      toast.error(error?.serverData?.message || "Could not archive this location");
    } finally {
      setBusyLocationId(null);
    }
  };

  return (
    <section className="w-full min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-white px-5 py-5 sm:px-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><i className="fa-solid fa-warehouse" /></span>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900">Locations</h2>
              <p className="mt-1 text-sm text-slate-500">Manage sites and see the inventory assigned to each location.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={fetchLocationsAndStock} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50" title="Refresh locations and stock">
              <i className={`fa-solid fa-rotate-right ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
            <button type="button" onClick={openCreateModal} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-800">
              <i className="fa-solid fa-plus" /> Add location
            </button>
          </div>
        </div>
      </header>

      <div className="space-y-5 p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Active locations</span><i className="fa-solid fa-circle-check text-emerald-600" /></div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{summary.activeCount}</p>
            <p className="mt-1 text-xs text-slate-500">{locations.length} currently loaded</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Units across locations</span><i className="fa-solid fa-boxes-stacked text-blue-600" /></div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{summary.units.toLocaleString()}</p>
            <p className="mt-1 text-xs text-slate-500">From inventory records currently loaded</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Location-item pairs</span><i className="fa-solid fa-cubes text-violet-600" /></div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{summary.items.toLocaleString()}</p>
            <p className="mt-1 text-xs text-slate-500">Unique stocked items summed by location</p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative block w-full sm:max-w-md">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
            <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search name, code, address..." className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" />
          </label>
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-600">
            <input type="checkbox" checked={showInactive} onChange={(event) => setShowInactive(event.target.checked)} className="rounded border-slate-300 text-blue-700 focus:ring-blue-600" /> Include inactive locations
          </label>
        </div>

        {loading ? (
          <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 text-slate-500">
            <i className="fa-solid fa-spinner fa-spin text-2xl text-blue-600" /><p className="text-sm">Loading locations and stock…</p>
          </div>
        ) : visibleLocations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-12 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-sm"><i className="fa-solid fa-warehouse text-lg" /></span>
            <h3 className="mt-4 font-semibold text-slate-900">{searchQuery ? "No matching locations" : "No store locations yet"}</h3>
            <p className="mt-1 text-sm text-slate-500">{searchQuery ? "Try a different search or clear the search field." : "Create a location to start tracking stock across your sites."}</p>
            {!searchQuery && <button type="button" onClick={openCreateModal} className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"><i className="fa-solid fa-plus mr-2" />Create first location</button>}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {visibleLocations.map((location) => {
              const stats = getLocationStats(location);
              const active = location.isActive !== false;
              return (
                <article key={location._id} className={`group rounded-xl border bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${active ? "border-slate-200" : "border-slate-200 bg-slate-50/70"}`}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${active ? "bg-blue-50 text-blue-700" : "bg-slate-200 text-slate-500"}`}><i className="fa-solid fa-location-dot" /></span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-bold text-slate-900">{location.name}</h3>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${active ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>{active ? "Active" : "Inactive"}</span>
                        </div>
                        <p className="mt-1 font-mono text-xs font-semibold tracking-wide text-slate-500">{location.code}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1 opacity-100 transition sm:opacity-70 sm:group-hover:opacity-100">
                      <button type="button" onClick={() => openEditModal(location)} className="flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-blue-700" aria-label={`Edit ${location.name}`} title="Edit location"><i className="fa-solid fa-pen text-xs" /></button>
                      <button type="button" onClick={() => toggleLocationStatus(location)} disabled={busyLocationId === location._id} className="flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-amber-700 disabled:opacity-50" aria-label={`${active ? "Pause" : "Activate"} ${location.name}`} title={active ? "Pause location" : "Activate location"}><i className={`fa-solid ${busyLocationId === location._id ? "fa-spinner fa-spin" : active ? "fa-pause" : "fa-play"} text-xs`} /></button>
                      <button type="button" onClick={() => archiveLocation(location)} disabled={busyLocationId === location._id} className="flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-50" aria-label={`Archive ${location.name}`} title="Archive location"><i className="fa-solid fa-box-archive text-xs" /></button>
                    </div>
                  </div>
                  <div className="mt-4 min-h-10 space-y-1">
                    {location.address ? <p className="line-clamp-2 text-sm text-slate-600"><i className="fa-solid fa-map-pin mr-2 text-slate-400" />{location.address}</p> : <p className="text-sm italic text-slate-400">No address provided</p>}
                    {location.description && <p className="line-clamp-2 pl-5 text-xs text-slate-500">{location.description}</p>}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                    <div className="rounded-lg bg-blue-50/70 p-3"><p className="text-xl font-bold tabular-nums text-blue-800">{stats.quantity.toLocaleString()}</p><p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700">Units in stock</p></div>
                    <div className="rounded-lg bg-violet-50/70 p-3"><p className="text-xl font-bold tabular-nums text-violet-800">{stats.uniqueItems.toLocaleString()}</p><p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700">Unique stocked items</p></div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <p className="text-xs text-slate-400">Stock totals reflect the inventory records returned by the current list request. Newly added locations may show zero until stock is assigned.</p>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="location-modal-title" className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
              <div><h3 id="location-modal-title" className="font-bold text-slate-900">{editingLocation ? "Edit location" : "Add store location"}</h3><p className="mt-1 text-xs text-slate-500">{editingLocation ? "Update the location details." : "Set up a new stock-holding site."}</p></div>
              <button type="button" onClick={closeModal} disabled={isSubmitting} className="flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Close dialog"><i className="fa-solid fa-xmark" /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
              <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Location code <span className="text-red-500">*</span></span><input value={formData.code} readOnly className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm font-semibold text-slate-600" /><span className="mt-1 block text-xs text-slate-400">Automatically generated and unique</span></label>
              <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Location name <span className="text-red-500">*</span></span><input autoFocus required maxLength={100} value={formData.name} onChange={(event) => setFormData((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Central Distribution Centre" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-100" /></label>
              <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Street address</span><textarea rows={2} maxLength={300} value={formData.address} onChange={(event) => setFormData((current) => ({ ...current, address: event.target.value }))} placeholder="Street, city, region" className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-100" /></label>
              <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Description</span><textarea rows={3} maxLength={500} value={formData.description} onChange={(event) => setFormData((current) => ({ ...current, description: event.target.value }))} placeholder="Optional notes about this location" className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-100" /></label>
              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button type="button" onClick={closeModal} disabled={isSubmitting} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={isSubmitting} className="h-10 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? <><i className="fa-solid fa-spinner fa-spin mr-2" />Saving…</> : <><i className="fa-solid fa-check mr-2" />{editingLocation ? "Save changes" : "Create location"}</>}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

export default StoreLocations;

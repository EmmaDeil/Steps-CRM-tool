const express = require("express");
const router = express.Router();
const Asset = require("../models/Asset");
const MaintenanceTicket = require("../models/MaintenanceTicket");
const PreventiveMaintenanceSchedule = require("../models/PreventiveMaintenanceSchedule");
const ReceivedAssetRegistration = require("../models/ReceivedAssetRegistration");
const Vendor = require("../models/Vendor");
const { verifyToken } = require("../middleware/auth");
const { requireMaintenanceAction } = require("../middleware/maintenanceAccess");

// List procurement items that have passed approval, payment, and receipt gates.
router.get("/received-registrations", verifyToken, requireMaintenanceAction("canManageAssets"), async (req, res) => {
  try {
    const registrations = await ReceivedAssetRegistration.find({ status: "Pending Registration" })
      .populate("materialRequest", "requestId requestTitle")
      .populate("purchaseOrder", "poNumber")
      .populate("receipt", "receiptNumber receivedAt")
      .populate("vendor", "companyName vendorId")
      .sort({ createdAt: 1 })
      .lean();
    res.json({ registrations });
  } catch (error) {
    console.error("Error fetching received asset registrations:", error);
    res.status(500).json({ error: "Failed to load received asset registrations" });
  }
});

// Complete the asset record only after staff provide the remaining asset details.
router.post("/received-registrations/:id/register", verifyToken, requireMaintenanceAction("canManageAssets"), async (req, res) => {
  let assetId;
  let scheduleId;
  let registration;
  try {
    const registrationId = req.params.id;
    registration = await ReceivedAssetRegistration.findOneAndUpdate(
      { _id: registrationId, status: "Pending Registration" },
      { $set: { status: "Registering" } },
      { new: true },
    );
    if (!registration) {
      const current = await ReceivedAssetRegistration.findById(registrationId).select("status");
      return res.status(current?.status === "Registered" ? 409 : 404).json({
        error: current?.status === "Registered" ? "This received item is already registered" : "Pending registration not found",
      });
    }

    const {
      name, category, manufacturer, model, serialNumber, location = {}, department,
      warrantyExpiryDate, notes, preventiveMaintenance = {},
    } = req.body;
    const frequency = String(preventiveMaintenance.frequency || "");
    const customIntervalDays = frequency === "Custom" ? Number(preventiveMaintenance.customIntervalDays) : undefined;
    const allowedFrequencies = ["Weekly", "Monthly", "Quarterly", "Semi-Annually", "Yearly", "Custom"];

    if (!String(name || "").trim() || !category || !String(location.building || "").trim() || !String(department || "").trim()) {
      await ReceivedAssetRegistration.findByIdAndUpdate(registration._id, { $set: { status: "Pending Registration" } });
      return res.status(400).json({ error: "Name, category, building, and department are required" });
    }
    if (!allowedFrequencies.includes(frequency) || (frequency === "Custom" && (!Number.isInteger(customIntervalDays) || customIntervalDays < 1))) {
      await ReceivedAssetRegistration.findByIdAndUpdate(registration._id, { $set: { status: "Pending Registration" } });
      return res.status(400).json({ error: "Select a valid preventive maintenance frequency" });
    }

    const asset = new Asset({
      name: String(name).trim(),
      category,
      manufacturer,
      model,
      serialNumber: registration.serialNumber || serialNumber || "",
      location: {
        building: String(location.building).trim(),
        floor: location.floor || "",
        room: location.room || "",
        specificLocation: location.specificLocation || "",
      },
      status: "Operational",
      condition: ({ excellent: "Excellent", good: "Good", fair: "Fair", damaged: "Poor" })[registration.condition] || "Good",
      purchaseDate: registration.purchaseDate,
      purchaseCost: registration.purchaseCost,
      warrantyProvider: registration.vendorName,
      vendor: registration.vendor || null,
      warrantyExpiryDate: warrantyExpiryDate || undefined,
      department: String(department).trim(),
      notes: notes || `Received against ${registration.purchaseOrder} and queued for asset registration.`,
      linkedMaterialRequest: registration.materialRequest,
      linkedPurchaseOrder: registration.purchaseOrder,
      linkedPOReceipt: registration.receipt,
      sourceLineItemId: registration.sourceLineItemId,
      procurementAssetKey: registration.procurementAssetKey,
      createdBy: req.user?._id,
      isActive: true,
    });
    await asset.save();
    assetId = asset._id;

    const startDate = new Date(registration.purchaseDate);
    const schedule = new PreventiveMaintenanceSchedule({
      title: `Preventive maintenance - ${asset.name}`,
      description: `Scheduled preventive maintenance for ${asset.name} (${asset.assetTag}).`,
      asset: asset._id,
      frequency,
      customIntervalDays,
      assignedTeam: asset.department,
      startDate,
      nextDueDate: PreventiveMaintenanceSchedule.computeNextDueDate(startDate, frequency, customIntervalDays),
      leadTimeDays: 30,
      autoGenerateTicket: true,
      isActive: true,
      createdBy: req.user?._id,
    });
    await schedule.save();
    scheduleId = schedule._id;

    await asset.populate("vendor", "companyName vendorId");
    registration.registeredAsset = asset._id;
    registration.status = "Registered";
    await registration.save();
    res.status(201).json({
      message: "Asset registered and preventive maintenance scheduled",
      asset,
      preventiveSchedule: schedule,
    });
  } catch (error) {
    console.error("Error completing received asset registration:", error);
    if (scheduleId) await PreventiveMaintenanceSchedule.findByIdAndDelete(scheduleId).catch(() => {});
    if (assetId) await Asset.findByIdAndDelete(assetId).catch(() => {});
    if (registration?._id) {
      await ReceivedAssetRegistration.findByIdAndUpdate(registration._id, { $set: { status: "Pending Registration" } }).catch(() => {});
    }
    if (error?.name === "ValidationError" || error?.name === "CastError") {
      return res.status(400).json({ error: error.message || "Invalid asset registration data" });
    }
    res.status(500).json({ error: "Failed to complete asset registration" });
  }
});

// Get all assets with filtering and pagination
router.get("/", verifyToken, async (req, res) => {
  try {
    const {
      category,
      status,
      search,
      page = 1,
      limit = 20,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = req.query;

    const filter = { isActive: true };
    if (category) filter.category = category;
    if (status) filter.status = status;

    if (search) {
      filter.$or = [
        { assetTag: { $regex: search, $options: "i" } },
        { name: { $regex: search, $options: "i" } },
        { serialNumber: { $regex: search, $options: "i" } },
        { "location.building": { $regex: search, $options: "i" } },
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sort = { [sortBy]: sortOrder === "desc" ? -1 : 1 };

    const [assets, total] = await Promise.all([
      Asset.find(filter)
        .populate("custodian", "firstName lastName email")
        .populate("vendor", "companyName vendorId email")
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Asset.countDocuments(filter),
    ]);

    res.json({
      assets,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit)),
        limit: parseInt(limit),
      },
    });
  } catch (error) {
    console.error("Error fetching assets:", error);
    res.status(500).json({ error: "Failed to fetch assets" });
  }
});

// Get asset statistics
router.get("/stats", verifyToken, async (req, res) => {
  try {
    const [total, operational, underMaintenance, outOfService, categoryBreakdown] = await Promise.all([
      Asset.countDocuments({ isActive: true }),
      Asset.countDocuments({ isActive: true, status: "Operational" }),
      Asset.countDocuments({ isActive: true, status: "Under Maintenance" }),
      Asset.countDocuments({ isActive: true, status: "Out of Service" }),
      Asset.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
    ]);

    res.json({
      summary: { total, operational, underMaintenance, outOfService },
      breakdowns: { category: categoryBreakdown },
    });
  } catch (error) {
    console.error("Error fetching asset statistics:", error);
    res.status(500).json({ error: "Failed to fetch asset statistics" });
  }
});

// Get single asset by ID
router.get("/:id", verifyToken, async (req, res) => {
  try {
    const asset = await Asset.findById(req.params.id)
      .populate("custodian", "firstName lastName email department")
      .populate("vendor", "companyName vendorId email")
      .populate("linkedMaterialRequest", "requestId requestTitle")
      .populate("linkedPurchaseOrder", "poNumber status")
      .populate("linkedPOReceipt", "receiptNumber status");

    if (!asset) {
      return res.status(404).json({ error: "Asset not found" });
    }

    res.json(asset);
  } catch (error) {
    console.error("Error fetching asset:", error);
    res.status(500).json({ error: "Failed to fetch asset" });
  }
});

// Get asset maintenance history (tickets + preventive maintenance schedules)
router.get("/:id/history", verifyToken, async (req, res) => {
  try {
    const { id } = req.params;

    const [tickets, schedules] = await Promise.all([
      MaintenanceTicket.find({ relatedAsset: id })
        .select("ticketNumber title status priority category createdAt completedDate")
        .sort({ createdAt: -1 })
        .lean(),
      PreventiveMaintenanceSchedule.find({ asset: id })
        .select("scheduleNumber title frequency nextDueDate lastCompletedDate isActive")
        .sort({ nextDueDate: 1 })
        .lean(),
    ]);

    res.json({ tickets, schedules });
  } catch (error) {
    console.error("Error fetching asset history:", error);
    res.status(500).json({ error: "Failed to fetch asset history" });
  }
});

// Create new asset
router.post("/", verifyToken, requireMaintenanceAction("canManageAssets"), async (req, res) => {
  let assetId;
  try {
    const {
      preventiveMaintenance,
      attachments,
      ...assetFields
    } = req.body;

    const assetData = {
      ...assetFields,
      attachments: Array.isArray(attachments)
        ? attachments.map((attachment) => ({
            filename: String(attachment.filename || attachment.name || "document").slice(0, 255),
            url: typeof attachment.url === "string" ? attachment.url : "",
            uploadedAt: new Date(),
          })).filter((attachment) => attachment.url)
        : [],
      createdBy: req.user._id,
    };

    if (assetData.vendor) {
      const vendor = await Vendor.findById(assetData.vendor).select("companyName");
      if (!vendor) return res.status(400).json({ error: "Select a valid vendor" });
      assetData.vendor = vendor._id;
      assetData.warrantyProvider = vendor.companyName;
    }

    const asset = new Asset(assetData);
    await asset.save();
    assetId = asset._id;

    const frequency = String(preventiveMaintenance?.frequency || "");
    const customIntervalDays = frequency === "Custom"
      ? Number(preventiveMaintenance.customIntervalDays)
      : undefined;
    const startDate = asset.purchaseDate ? new Date(asset.purchaseDate) : null;

    if (!startDate || Number.isNaN(startDate.getTime())) {
      await Asset.findByIdAndDelete(asset._id);
      return res.status(400).json({ error: "A valid purchase date is required to schedule preventive maintenance" });
    }

    if (!frequency || !["Weekly", "Monthly", "Quarterly", "Semi-Annually", "Yearly", "Custom"].includes(frequency)) {
      await Asset.findByIdAndDelete(asset._id);
      return res.status(400).json({ error: "Select a valid preventive maintenance frequency" });
    }

    if (frequency === "Custom" && (!Number.isInteger(customIntervalDays) || customIntervalDays < 1)) {
      await Asset.findByIdAndDelete(asset._id);
      return res.status(400).json({ error: "Custom preventive maintenance interval must be at least 1 day" });
    }

    if (!asset.department) {
      await Asset.findByIdAndDelete(asset._id);
      return res.status(400).json({ error: "Select a department to receive maintenance reminders" });
    }

    const preventiveSchedule = new PreventiveMaintenanceSchedule({
      title: `Preventive maintenance - ${asset.name}`,
      description: `Scheduled preventive maintenance for ${asset.name} (${asset.assetTag}).`,
      asset: asset._id,
      frequency,
      customIntervalDays,
      assignedTeam: asset.department,
      startDate,
      nextDueDate: PreventiveMaintenanceSchedule.computeNextDueDate(startDate, frequency, customIntervalDays),
      leadTimeDays: 30,
      autoGenerateTicket: true,
      isActive: true,
      createdBy: req.user._id,
    });
    await preventiveSchedule.save();
    assetId = null;

    await asset.populate([
      { path: "custodian", select: "firstName lastName email" },
      { path: "vendor", select: "companyName vendorId email" },
    ]);

    res.status(201).json({
      message: "Asset and preventive maintenance schedule created successfully",
      asset,
      preventiveSchedule,
    });
  } catch (error) {
    console.error("Error creating asset:", error);
    if (assetId) await Asset.findByIdAndDelete(assetId).catch(() => {});
    if (error?.name === "ValidationError") {
      const details = Object.values(error.errors || {}).map((entry) => entry.message).join(", ");
      return res.status(400).json({ error: details || "Invalid asset or maintenance data" });
    }
    res.status(500).json({ error: "Failed to create asset" });
  }
});

// Update asset
router.put("/:id", verifyToken, requireMaintenanceAction("canManageAssets"), async (req, res) => {
  try {
    const asset = await Asset.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    })
      .populate("custodian", "firstName lastName email")
      .populate("vendor", "companyName vendorId email")
      .populate("linkedMaterialRequest", "requestId requestTitle")
      .populate("linkedPurchaseOrder", "poNumber status")
      .populate("linkedPOReceipt", "receiptNumber status");

    if (!asset) {
      return res.status(404).json({ error: "Asset not found" });
    }

    res.json({
      message: "Asset updated successfully",
      asset,
    });
  } catch (error) {
    console.error("Error updating asset:", error);
    res.status(500).json({ error: "Failed to update asset" });
  }
});

// Delete (deactivate) asset
router.delete("/:id", verifyToken, requireMaintenanceAction("canDeleteRecords"), async (req, res) => {
  try {
    const asset = await Asset.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    );

    if (!asset) {
      return res.status(404).json({ error: "Asset not found" });
    }

    res.json({ message: "Asset deleted successfully" });
  } catch (error) {
    console.error("Error deleting asset:", error);
    res.status(500).json({ error: "Failed to delete asset" });
  }
});

module.exports = router;

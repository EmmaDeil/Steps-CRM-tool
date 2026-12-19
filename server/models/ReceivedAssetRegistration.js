const mongoose = require('mongoose');

const receivedAssetRegistrationSchema = new mongoose.Schema({
  procurementAssetKey: { type: String, required: true, unique: true },
  itemName: { type: String, required: true, trim: true },
  serialNumber: { type: String, default: '', trim: true },
  condition: { type: String, default: 'good', enum: ['excellent', 'good', 'fair', 'damaged'] },
  purchaseDate: { type: Date, required: true },
  purchaseCost: { type: Number, min: 0, default: 0 },
  vendorName: { type: String, default: '' },
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', default: null },
  materialRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialRequest', required: true },
  purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true },
  receipt: { type: mongoose.Schema.Types.ObjectId, ref: 'POReceipt', required: true },
  sourceLineItemId: { type: mongoose.Schema.Types.ObjectId, default: null },
  department: { type: String, default: '' },
  receivedBy: { type: String, default: '' },
  registeredAsset: { type: mongoose.Schema.Types.ObjectId, ref: 'Asset', default: null },
  status: { type: String, enum: ['Pending Registration', 'Registering', 'Registered'], default: 'Pending Registration' },
}, { timestamps: true });

receivedAssetRegistrationSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('ReceivedAssetRegistration', receivedAssetRegistrationSchema);

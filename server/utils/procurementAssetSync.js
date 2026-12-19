const ReceivedAssetRegistration = require('../models/ReceivedAssetRegistration');
const MaterialRequest = require('../models/MaterialRequest');
const PurchaseOrder = require('../models/PurchaseOrder');
const POReceipt = require('../models/POReceipt');
const Vendor = require('../models/Vendor');

/**
 * Queue received Asset-request units for manual registration only after the
 * request and PO are approved, the PO is fully paid, and delivery is confirmed.
 * Asset identity and maintenance details are intentionally captured later in FM.
 */
async function syncReceivedAssetsForPurchaseOrder(poId) {
  const po = await PurchaseOrder.findById(poId).populate('vendorId', 'companyName');
  if (!po?.linkedMaterialRequestId) return { queued: 0, skipped: 'No linked material request' };

  const request = await MaterialRequest.findById(po.linkedMaterialRequestId).lean();
  if (request?.status !== 'approved' || String(request.requestType || '').trim().toLowerCase() !== 'asset') {
    return { queued: 0, skipped: 'Material request is not an approved Asset request' };
  }

  const approvedPoStatuses = ['approved', 'payment_pending', 'partly_paid', 'paid', 'received', 'closed'];
  if (!approvedPoStatuses.includes(po.status)) {
    return { queued: 0, skipped: 'Purchase order is not approved' };
  }
  const approvalChain = Array.isArray(po.approvalChain) ? po.approvalChain : [];
  const approvedByChain = approvalChain.length > 0 && approvalChain.every((step) => step.status === 'approved');
  const approvedByActivity = (po.activities || []).some((activity) =>
    activity.type === 'approval' && /approved|approval complete/i.test(activity.text || '')
  );
  if (!approvedByChain && !approvedByActivity) {
    return { queued: 0, skipped: 'Purchase order approval is not confirmed' };
  }

  const total = Number(po.totalAmountNgn || po.totalAmount || 0);
  if (total <= 0 || Number(po.paidAmount || 0) + 0.01 < total) {
    return { queued: 0, skipped: 'Purchase order is not fully paid' };
  }

  const receipts = await POReceipt.find({
    poId: po._id,
    status: { $in: ['received', 'inspected', 'accepted'] },
    'qualityInspection.passed': { $ne: false },
  }).sort({ receivedAt: 1 });
  if (!receipts.length) return { queued: 0, skipped: 'No confirmed delivery' };

  let vendor = po.vendorId;
  if (!vendor && po.vendor) vendor = await Vendor.findOne({ companyName: po.vendor }).select('_id companyName');
  const vendorName = vendor?.companyName || po.vendor || '';
  let queued = 0;

  for (const receipt of receipts) {
    for (const received of receipt.receivedItems || []) {
      const matchingLine = (po.lineItems || []).find((line) =>
        (received.poLineItemId && String(line._id) === String(received.poLineItemId)) ||
        (!received.poLineItemId && String(line.itemName).trim().toLowerCase() === String(received.itemName).trim().toLowerCase())
      );
      if (!matchingLine) continue;

      const quantity = Math.min(500, Math.max(0, Math.floor(Number(received.quantityReceived) || 0)));
      if (!quantity) continue;
      for (let unitIndex = 0; unitIndex < quantity; unitIndex += 1) {
        const procurementAssetKey = `${receipt._id}:${matchingLine._id}:${unitIndex}`;
        const registration = await ReceivedAssetRegistration.findOneAndUpdate(
          { procurementAssetKey },
          {
            $setOnInsert: {
              procurementAssetKey,
              itemName: received.itemName,
              serialNumber: received.serialNumbers?.[unitIndex] || '',
              condition: received.condition || 'good',
              purchaseDate: receipt.receivedAt || new Date(),
              purchaseCost: Number(received.unitPrice ?? matchingLine.amount ?? 0),
              vendorName,
              vendor: vendor?._id || null,
              materialRequest: request._id,
              purchaseOrder: po._id,
              receipt: receipt._id,
              sourceLineItemId: matchingLine._id,
              department: request.department || '',
              receivedBy: receipt.receivedBy?.userName || '',
              status: 'Pending Registration',
            },
          },
          { new: true, upsert: true, setDefaultsOnInsert: true },
        );
        if (registration.status === 'Pending Registration') queued += 1;
      }
    }
  }

  return { queued };
}

module.exports = { syncReceivedAssetsForPurchaseOrder };

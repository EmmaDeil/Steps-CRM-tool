const test = require('node:test');
const assert = require('node:assert/strict');
const UnitOfMeasure = require('../models/UnitOfMeasure');
const Payment = require('../models/Payment');
const Invoice = require('../models/Invoice');
const SecuritySettings = require('../models/SecuritySettings');
const mongoose = require('mongoose');

test('validation middleware runs without callbacks', async () => {
  const unit = new UnitOfMeasure({ name: '  Carton  ' });
  await unit.validate();
  assert.equal(unit.nameKey, 'carton');
  const payment = new Payment();
  await assert.rejects(payment.validate(), error => {
    assert.notEqual(error.message, 'next is not a function');
    assert.match(payment.paymentNumber, /^PAY-/);
    return true;
  });
});

test('save middleware calculates invoice totals and saves security settings', async (t) => {
  t.mock.method(Invoice.collection, 'insertOne', async () => ({ acknowledged: true }));
  t.mock.method(SecuritySettings.collection, 'insertOne', async () => ({ acknowledged: true }));
  const invoice = new Invoice({
    invoiceNumber: 'test-1', billTo: 'Example',
    lineItems: [{ description: 'Item', qty: 2, unitPrice: 10, totalPrice: 20 }],
    taxRate: 10,
  });
  await invoice.save();
  assert.equal(invoice.totalAmount, 22);
  await new SecuritySettings().save();
});

test('invoice numbering uses the document connection instead of the default database', async (t) => {
  const connection = mongoose.createConnection();
  t.after(() => connection.destroy());
  const TenantInvoice = connection.model('Invoice', Invoice.schema);
  let counted = false;
  t.mock.method(TenantInvoice, 'countDocuments', async () => {
    counted = true;
    return 7;
  });
  t.mock.method(Invoice, 'countDocuments', async () => {
    throw new Error('default database queried');
  });
  t.mock.method(TenantInvoice.collection, 'insertOne', async () => ({ acknowledged: true }));
  const invoice = new TenantInvoice({ billTo: 'Example' });
  await invoice.save();
  assert.equal(counted, true);
  assert.match(invoice.invoiceNumber, /^INV-\d{4}-00008$/);
});

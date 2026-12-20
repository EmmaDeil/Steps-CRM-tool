const mongoose = require('mongoose');

const systemSettingsSchema = new mongoose.Schema({
  companyName: { type: String, default: '' },
  contactEmail: { type: String, default: '' },
  timezone: { type: String, default: 'UTC' },
  dateFormat: { type: String, default: 'MM/DD/YYYY' },
  currency: { type: String, default: 'NGN' },
  materialRequestTypes: {
    type: [String],
    default: [
      'Internal Transfer',
      'RFQ',
      'Purchase Request',
      'Asset',
      'Emergency Purchase',
      'Stock Replenishment',
      'Service Request',
      'IT Equipment Request',
      'Maintenance Supplies',
      'Office Supplies',
      'Capital Expenditure',
    ],
  },
  primaryColor: { type: String, default: '#137fec' },
  logoUrl: { type: String, default: '' },
  slackEnabled: { type: Boolean, default: false },
  emailSmtp: { type: String, default: 'smtp.mailtrap.io' },
  attendanceApiKey: { type: String, default: '' },
  reverseGeocoderPath: { type: String, default: '' },
  attendanceSchedule: {
    startTime: { type: String, default: '09:00' },
    endTime: { type: String, default: '' },
    timezone: { type: String, default: 'Africa/Lagos' },
    graceMinutes: { type: Number, default: 20 },
    workdays: { type: [Number], default: [1, 2, 3, 4, 5] },
  },
  maintenanceMode: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('SystemSettings', systemSettingsSchema);

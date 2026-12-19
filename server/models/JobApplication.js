const mongoose = require('mongoose');

const jobApplicationSchema = new mongoose.Schema({
  requisition: { type: mongoose.Schema.Types.ObjectId, ref: 'JobRequisition', required: true },
  fullName: { type: String, required: true, trim: true, maxlength: 160 },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, trim: true, maxlength: 40 },
  coverLetter: { type: String, trim: true, maxlength: 5000 },
  linkedinUrl: { type: String, trim: true, maxlength: 2000 },
  cv: {
    fileName: { type: String, trim: true, maxlength: 255 },
    contentType: { type: String, trim: true, maxlength: 100 },
    fileSize: { type: Number, min: 0 },
    data: { type: String },
  },
  status: { type: String, enum: ['new', 'screening', 'interview', 'offer', 'hired', 'rejected'], default: 'new' },
  notes: { type: String, trim: true, maxlength: 5000 },
  statusHistory: [{ status: String, changedAt: { type: Date, default: Date.now }, changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' } }],
}, { timestamps: true });

jobApplicationSchema.index({ requisition: 1, createdAt: -1 });
jobApplicationSchema.index({ requisition: 1, email: 1 });

module.exports = mongoose.model('JobApplication', jobApplicationSchema);

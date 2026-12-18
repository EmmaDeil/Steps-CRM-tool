const mongoose = require('mongoose');

const leaveRequestSchema = new mongoose.Schema({
  employeeId: { type: String, required: true },
  employeeName: { type: String, required: true },
  userId: { type: String, required: true },
  attendanceEmployee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  authenticatedSubmission: { type: Boolean, default: false },
  adminApproved: { type: Boolean, default: false },
  department: { type: String },
  leaveType: {
    type: String,
    required: true,
    enum: ['annual', 'sick', 'personal', 'unpaid']
  },
  fromDate: { type: Date, required: true },
  toDate: { type: Date, required: true },
  days: { type: Number, required: true },
  reason: { type: String },
  managerId: { type: String, required: false }, // Made optional for rule-based approval
  managerName: { type: String, required: false },
  managerEmail: { type: String },
  // Reliever covers the employee's responsibilities while on leave
  relieverId: { type: String },
  relieverName: { type: String },
  relieverEmail: { type: String },
  relieverStatus: { type: String, enum: ['pending', 'reviewed'], default: 'pending' },
  relieverReviewedAt: { type: Date },
  relieverComments: { type: String },
  attachments: [{
    fileName: String,
    fileData: String,
    fileType: String,
    fileSize: Number,
  }],
  // Multi-level approval fields
  usesRuleBasedApproval: { type: Boolean, default: false },
  approvalRuleId: { type: mongoose.Schema.Types.ObjectId, ref: 'ApprovalRule' },
  currentApprovalLevel: { type: Number, default: 1 },
  approvalChain: [{
    level: Number,
    approverRole: String,
    approverId: String,
    approverName: String,
    approverEmail: String,
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'awaiting'], default: 'awaiting' },
    approvedAt: Date,
    comments: String
  }],
  status: {
    type: String,
    default: 'pending_manager',
    enum: ['pending_manager', 'approved_manager', 'rejected_manager', 'pending_hr', 'approved', 'rejected']
  },
  managerApprovedAt: { type: Date },
  managerRejectedAt: { type: Date },
  managerComments: { type: String },
  hrApprovedAt: { type: Date },
  hrRejectedAt: { type: Date },
  hrComments: { type: String },
  requestDate: { type: Date, default: Date.now },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
}, {
  collection: 'leave_requests'
});

// Indexes for efficient queries
leaveRequestSchema.index({ employeeId: 1, status: 1 });
leaveRequestSchema.index({ managerId: 1, status: 1 });
leaveRequestSchema.index({ userId: 1 });

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);

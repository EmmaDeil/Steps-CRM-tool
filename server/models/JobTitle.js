const mongoose = require('mongoose');

const jobTitleSchema = new mongoose.Schema({
  title: { type: String, required: true, unique: true, trim: true },
  reportsTo: { type: mongoose.Schema.Types.ObjectId, ref: 'JobTitle', default: null },
}, {
  timestamps: true,
});

module.exports = mongoose.model('JobTitle', jobTitleSchema);

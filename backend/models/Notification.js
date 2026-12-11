const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  type: { type: String, enum: ['info', 'success', 'warning', 'error', 'alert'], default: 'info' },
  isRead: { type: Boolean, default: false },
  relatedComplaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint' },
  relatedComplaintID: { type: String },
  icon: { type: String, default: 'bell' }
}, { timestamps: true });

module.exports = mongoose.model('Notification', notificationSchema);

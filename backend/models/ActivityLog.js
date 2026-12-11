const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema({
  activityID: { type: String, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  userName: String,
  userRole: String,
  action: { type: String, required: true },
  relatedID: { type: String },
  relatedType: { type: String, enum: ['complaint', 'streetlight', 'user', 'technician', 'system', 'auth'] },
  description: { type: String },
  ipAddress: { type: String },
  timestamp: { type: Date, default: Date.now }
}, { timestamps: false });

activityLogSchema.pre('save', function(next) {
  if (!this.activityID) {
    this.activityID = 'ACT' + Date.now().toString().slice(-10) + Math.floor(Math.random()*100);
  }
  next();
});

module.exports = mongoose.model('ActivityLog', activityLogSchema);

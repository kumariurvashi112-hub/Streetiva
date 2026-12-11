const mongoose = require('mongoose');

const maintenanceHistorySchema = new mongoose.Schema({
  date: { type: Date, default: Date.now },
  action: String,
  performedBy: String,
  remarks: String,
  complaintID: String
});

const streetlightSchema = new mongoose.Schema({
  streetlightID: { type: String, unique: true },
  location: { type: String, required: true },
  areaName: { type: String, required: true },
  city: { type: String, required: true },
  gpsCoords: {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true }
  },
  installDate: { type: Date },
  type: { type: String, enum: ['LED', 'Sodium Vapor', 'Mercury Vapor', 'Halogen', 'Other'], default: 'LED' },
  status: {
    type: String,
    enum: ['Working', 'Fault Detected', 'Under Maintenance', 'Temporarily Offline', 'Repaired'],
    default: 'Working'
  },
  lastInspection: { type: Date },
  totalComplaints: { type: Number, default: 0 },
  repairCount: { type: Number, default: 0 },
  maintenanceHistory: [maintenanceHistorySchema],
  assignedTechnician: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lastRepairDate: { type: Date },
  wattage: { type: Number },
  poleHeight: { type: Number },
  ward: { type: String },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

streetlightSchema.index({ gpsCoords: '2dsphere' });

streetlightSchema.pre('save', function(next) {
  if (!this.streetlightID) {
    this.streetlightID = 'SL' + Date.now().toString().slice(-8) + Math.floor(Math.random()*100);
  }
  next();
});

module.exports = mongoose.model('Streetlight', streetlightSchema);

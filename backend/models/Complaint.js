const mongoose = require('mongoose');

const statusHistorySchema = new mongoose.Schema({
  previousStatus: String,
  newStatus: String,
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedByName: String,
  updatedByRole: String,
  remarks: String,
  timestamp: { type: Date, default: Date.now }
});

const complaintSchema = new mongoose.Schema({
  complaintID: { type: String, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  streetlightID: { type: String, default: 'Unknown' },
  streetlight: { type: mongoose.Schema.Types.ObjectId, ref: 'Streetlight' },
  faultCategory: {
    type: String,
    required: true,
    enum: ['Streetlight Not Working', 'Flickering Light', 'Dim Light', 'Damaged Pole', 'Exposed Electrical Wires', 'Light Switching On and Off', 'Other']
  },
  areaName: { type: String, required: true },
  streetName: { type: String, required: true },
  landmark: { type: String },
  city: { type: String, required: true },
  description: { type: String, required: true },
  photo: { type: String },
  resolutionPhoto: { type: String },
  gpsCoords: {
    lat: { type: Number },
    lng: { type: Number }
  },
  contactNumber: { type: String },
  priority: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'], default: 'Medium' },
  status: {
    type: String,
    enum: ['Submitted', 'Received', 'Verified', 'Technician Assigned', 'Repair Started', 'Repair Completed', 'Admin Verified', 'Resolved'],
    default: 'Submitted'
  },
  assignedAdmin: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedTechnician: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  technicianAssignedDate: Date,
  repairStartTime: Date,
  repairCompletionTime: Date,
  adminRemarks: { type: String },
  technicianRemarks: { type: String },
  statusHistory: [statusHistorySchema],
  isDuplicate: { type: Boolean, default: false },
  duplicateOf: { type: String },
  feedback: {
    rating: { type: Number, min: 1, max: 5 },
    comment: String,
    submittedAt: Date
  },
  isDeleted: { type: Boolean, default: false }
}, { timestamps: true });

complaintSchema.pre('save', function(next) {
  if (!this.complaintID) {
    this.complaintID = 'CMP' + Date.now().toString().slice(-8) + Math.floor(Math.random()*100);
  }
  // Auto priority
  if (this.isNew) {
    if (this.faultCategory === 'Exposed Electrical Wires') this.priority = 'Critical';
    else if (this.faultCategory === 'Damaged Pole') this.priority = 'High';
    else if (this.faultCategory === 'Streetlight Not Working') this.priority = 'Medium';
    else this.priority = 'Low';
  }
  next();
});

module.exports = mongoose.model('Complaint', complaintSchema);

const express = require('express');
const router = express.Router();
const Complaint = require('../models/Complaint');
const Streetlight = require('../models/Streetlight');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { protect, adminOnly, technicianOrAdmin } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { logActivity, createNotification } = require('../utils/helpers');

// @GET /api/complaints/public/recent
router.get('/public/recent', async (req, res) => {
  try {
    const recent = await Complaint.find({ isDeleted: false })
      .sort({ createdAt: -1 }).limit(10)
      .populate('user', 'name')
      .select('complaintID faultCategory areaName city status priority createdAt');
    res.json({ success: true, complaints: recent });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @GET /api/complaints/stats/public
router.get('/stats/public', async (req, res) => {
  try {
    const total = await Complaint.countDocuments({ isDeleted: false });
    const resolved = await Complaint.countDocuments({ status: 'Resolved', isDeleted: false });
    const pending = await Complaint.countDocuments({ status: { $nin: ['Resolved'] }, isDeleted: false });
    const slTotal = await Streetlight.countDocuments({ isActive: true });
    const slWorking = await Streetlight.countDocuments({ status: 'Working', isActive: true });
    const slFaulty = await Streetlight.countDocuments({ status: { $in: ['Fault Detected', 'Under Maintenance'] }, isActive: true });
    res.json({ success: true, stats: { total, resolved, pending, slTotal, slWorking, slFaulty } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @GET /api/complaints - user gets own, admin gets all
router.get('/', protect, async (req, res) => {
  try {
    let query = { isDeleted: false };
    if (req.user.role === 'user') query.user = req.user._id;
    if (req.user.role === 'technician') query.assignedTechnician = req.user._id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;
    if (req.query.status) query.status = req.query.status;
    if (req.query.priority) query.priority = req.query.priority;
    const complaints = await Complaint.find(query)
      .populate('user', 'name email phone userID')
      .populate('assignedTechnician', 'name email phone userID')
      .populate('assignedAdmin', 'name')
      .sort({ createdAt: -1 }).skip(skip).limit(limit);
    const total = await Complaint.countDocuments(query);
    res.json({ success: true, complaints, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @POST /api/complaints - create complaint
router.post('/', protect, upload.single('photo'), async (req, res) => {
  try {
    const { streetlightID, faultCategory, areaName, streetName, landmark, city, description, lat, lng, contactNumber, streetlightDbId } = req.body;
    // Duplicate detection (same location + same category within 24 hours)
    const yesterday = new Date(Date.now() - 24*60*60*1000);
    const duplicate = await Complaint.findOne({
      faultCategory, areaName, city,
      createdAt: { $gte: yesterday },
      status: { $ne: 'Resolved' },
      isDeleted: false
    });
    const complaintData = {
      user: req.user._id,
      streetlightID: streetlightID || 'Unknown',
      faultCategory, areaName, streetName, landmark, city, description,
      gpsCoords: { lat: parseFloat(lat) || 0, lng: parseFloat(lng) || 0 },
      contactNumber: contactNumber || req.user.phone,
      photo: req.file ? `/uploads/${req.file.filename}` : '',
      isDuplicate: !!duplicate,
      duplicateOf: duplicate ? duplicate.complaintID : null
    };
    if (streetlightDbId) {
      complaintData.streetlight = streetlightDbId;
      await Streetlight.findByIdAndUpdate(streetlightDbId, { $inc: { totalComplaints: 1 }, status: 'Fault Detected' });
    }
    const complaint = await Complaint.create(complaintData);
    complaint.statusHistory.push({ previousStatus: null, newStatus: 'Submitted', updatedBy: req.user._id, updatedByName: req.user.name, updatedByRole: req.user.role, remarks: 'Complaint submitted by user', timestamp: new Date() });
    await complaint.save();

    // Notify all admins
    const admins = await User.find({ role: 'admin' });
    for (const admin of admins) {
      const notif = await createNotification({
        user: admin._id, title: 'New Complaint Submitted',
        message: `Complaint ${complaint.complaintID} submitted for ${faultCategory} in ${areaName}, ${city}`,
        type: complaint.priority === 'Critical' ? 'error' : 'info',
        relatedComplaint: complaint._id, relatedComplaintID: complaint.complaintID, icon: 'alert-triangle'
      });
      if (req.io) req.io.to(admin._id.toString()).emit('notification', notif);
    }
    // Notify user
    const userNotif = await createNotification({
      user: req.user._id, title: 'Complaint Submitted Successfully',
      message: `Your complaint ${complaint.complaintID} has been submitted. We will update you on progress.`,
      type: 'success', relatedComplaint: complaint._id, relatedComplaintID: complaint.complaintID, icon: 'check-circle'
    });
    if (req.io) req.io.to(req.user._id.toString()).emit('notification', userNotif);

    await logActivity({ user: req.user._id, userName: req.user.name, userRole: req.user.role, action: 'COMPLAINT_SUBMITTED', relatedID: complaint.complaintID, relatedType: 'complaint', description: `Complaint submitted: ${complaint.complaintID} - ${faultCategory} at ${areaName}` });
    res.status(201).json({ success: true, complaint });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @GET /api/complaints/track/:complaintID - public tracking
router.get('/track/:complaintID', async (req, res) => {
  try {
    const complaint = await Complaint.findOne({ complaintID: req.params.complaintID })
      .populate('user', 'name userID')
      .populate('assignedTechnician', 'name phone userID specialization')
      .populate('assignedAdmin', 'name');
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });
    res.json({ success: true, complaint });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @GET /api/complaints/:id - single complaint
router.get('/:id', protect, async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id)
      .populate('user', 'name email phone userID')
      .populate('assignedTechnician', 'name email phone userID specialization')
      .populate('assignedAdmin', 'name');
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });
    if (req.user.role === 'user' && complaint.user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    res.json({ success: true, complaint });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @PUT /api/complaints/:id/status - update status (admin/technician)
router.put('/:id/status', protect, technicianOrAdmin, upload.single('resolutionPhoto'), async (req, res) => {
  try {
    const { status, remarks, technicianId } = req.body;
    const complaint = await Complaint.findById(req.params.id).populate('user', 'name _id');
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });

    const prevStatus = complaint.status;
    complaint.status = status;
    if (req.user.role === 'admin') complaint.adminRemarks = remarks || complaint.adminRemarks;
    if (req.user.role === 'technician') complaint.technicianRemarks = remarks || complaint.technicianRemarks;
    if (status === 'Repair Started') complaint.repairStartTime = new Date();
    if (status === 'Repair Completed' || status === 'Resolved') complaint.repairCompletionTime = new Date();
    if (status === 'Technician Assigned' && technicianId) {
      complaint.assignedTechnician = technicianId;
      complaint.technicianAssignedDate = new Date();
      // Notify technician
      const tech = await User.findById(technicianId);
      if (tech) {
        const notif = await createNotification({ user: tech._id, title: 'New Assignment', message: `You have been assigned complaint ${complaint.complaintID} at ${complaint.areaName}.`, type: 'info', relatedComplaint: complaint._id, relatedComplaintID: complaint.complaintID, icon: 'wrench' });
        if (req.io) req.io.to(tech._id.toString()).emit('notification', notif);
      }
    }
    if (req.user.role === 'admin') complaint.assignedAdmin = req.user._id;
    if (req.file) complaint.resolutionPhoto = `/uploads/${req.file.filename}`;

    complaint.statusHistory.push({ previousStatus: prevStatus, newStatus: status, updatedBy: req.user._id, updatedByName: req.user.name, updatedByRole: req.user.role, remarks: remarks || '', timestamp: new Date() });
    await complaint.save();

    // Update streetlight status if resolved
    if (status === 'Resolved' && complaint.streetlight) {
      await Streetlight.findByIdAndUpdate(complaint.streetlight, { status: 'Repaired', lastRepairDate: new Date(), $inc: { repairCount: 1 } });
    }

    // Notify complaint owner
    const statusMessages = {
      'Received': 'Your complaint has been received by our team.',
      'Verified': 'Your complaint has been verified by an admin.',
      'Technician Assigned': 'A technician has been assigned to your complaint.',
      'Repair Started': 'Repair work has started on your reported streetlight.',
      'Repair Completed': 'Repair work has been completed. Admin verification in progress.',
      'Resolved': 'Your complaint has been resolved! The streetlight is now fixed.'
    };
    if (statusMessages[status] && complaint.user) {
      const notif = await createNotification({
        user: complaint.user._id, title: `Complaint ${status}`,
        message: `Complaint ${complaint.complaintID}: ${statusMessages[status]}`,
        type: status === 'Resolved' ? 'success' : 'info',
        relatedComplaint: complaint._id, relatedComplaintID: complaint.complaintID,
        icon: status === 'Resolved' ? 'check-circle' : 'info'
      });
      if (req.io) req.io.to(complaint.user._id.toString()).emit('notification', notif);
    }

    await logActivity({ user: req.user._id, userName: req.user.name, userRole: req.user.role, action: 'COMPLAINT_STATUS_UPDATED', relatedID: complaint.complaintID, relatedType: 'complaint', description: `Status changed from ${prevStatus} to ${status}` });
    res.json({ success: true, complaint });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @POST /api/complaints/:id/feedback
router.post('/:id/feedback', protect, async (req, res) => {
  try {
    const { rating, comment } = req.body;
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });
    if (complaint.user.toString() !== req.user._id.toString()) return res.status(403).json({ success: false, message: 'Not authorized' });
    complaint.feedback = { rating, comment, submittedAt: new Date() };
    await complaint.save();
    res.json({ success: true, message: 'Feedback submitted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

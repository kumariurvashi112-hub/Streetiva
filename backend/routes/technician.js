const express = require('express');
const router = express.Router();
const Complaint = require('../models/Complaint');
const { protect, technicianOrAdmin } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { logActivity, createNotification } = require('../utils/helpers');
const User = require('../models/User');

// GET technician's assigned complaints
router.get('/assignments', protect, technicianOrAdmin, async (req, res) => {
  try {
    const filter = { assignedTechnician: req.user._id, isDeleted: false };
    if (req.query.status) filter.status = req.query.status;
    const complaints = await Complaint.find(filter).populate('user', 'name phone').sort({ createdAt: -1 });
    res.json({ success: true, complaints });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT update repair status (technician)
router.put('/:id/repair', protect, technicianOrAdmin, upload.single('photo'), async (req, res) => {
  try {
    const { status, remarks } = req.body;
    const complaint = await Complaint.findById(req.params.id).populate('user', '_id name');
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });
    if (req.user.role === 'technician' && complaint.assignedTechnician.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not your assignment' });
    }
    const prevStatus = complaint.status;
    complaint.status = status;
    complaint.technicianRemarks = remarks || complaint.technicianRemarks;
    if (status === 'Repair Started') complaint.repairStartTime = new Date();
    if (status === 'Repair Completed') complaint.repairCompletionTime = new Date();
    if (req.file) complaint.resolutionPhoto = `/uploads/${req.file.filename}`;
    complaint.statusHistory.push({ previousStatus: prevStatus, newStatus: status, updatedBy: req.user._id, updatedByName: req.user.name, updatedByRole: req.user.role, remarks: remarks || '', timestamp: new Date() });
    await complaint.save();

    // Notify user
    if (complaint.user) {
      const msgMap = {
        'Repair Started': 'A technician has started repair work on your reported streetlight.',
        'Repair Completed': 'Repair work has been completed! Admin will verify and close the complaint.'
      };
      if (msgMap[status]) {
        const notif = await createNotification({ user: complaint.user._id, title: `Repair ${status}`, message: `Complaint ${complaint.complaintID}: ${msgMap[status]}`, type: status === 'Repair Completed' ? 'success' : 'info', relatedComplaint: complaint._id, relatedComplaintID: complaint.complaintID, icon: 'wrench' });
        if (req.io) req.io.to(complaint.user._id.toString()).emit('notification', notif);
      }
      // Notify admins
      const admins = await User.find({ role: 'admin' });
      for (const admin of admins) {
        await createNotification({ user: admin._id, title: `Technician Update: ${status}`, message: `Technician ${req.user.name} updated complaint ${complaint.complaintID} to ${status}`, type: 'info', relatedComplaint: complaint._id, relatedComplaintID: complaint.complaintID, icon: 'tool' });
      }
    }
    await logActivity({ user: req.user._id, userName: req.user.name, userRole: req.user.role, action: 'REPAIR_STATUS_UPDATED', relatedID: complaint.complaintID, relatedType: 'complaint', description: `Repair status updated: ${prevStatus} -> ${status}` });
    res.json({ success: true, complaint });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET technician stats
router.get('/stats', protect, technicianOrAdmin, async (req, res) => {
  try {
    const filter = { assignedTechnician: req.user._id };
    const total = await Complaint.countDocuments(filter);
    const inProgress = await Complaint.countDocuments({ ...filter, status: 'Repair Started' });
    const completed = await Complaint.countDocuments({ ...filter, status: { $in: ['Repair Completed', 'Resolved'] } });
    const pending = await Complaint.countDocuments({ ...filter, status: 'Technician Assigned' });
    res.json({ success: true, stats: { total, inProgress, completed, pending } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Complaint = require('../models/Complaint');
const ActivityLog = require('../models/ActivityLog');
const { protect, adminOnly } = require('../middleware/auth');
const { logActivity } = require('../utils/helpers');

// GET all users
router.get('/users', protect, adminOnly, async (req, res) => {
  try {
    const users = await User.find({ role: 'user' }).select('-password').sort({ createdAt: -1 });
    res.json({ success: true, users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET all technicians
router.get('/technicians', protect, adminOnly, async (req, res) => {
  try {
    const technicians = await User.find({ role: 'technician' }).select('-password').sort({ createdAt: -1 });
    res.json({ success: true, technicians });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST create technician account
router.post('/technicians', protect, adminOnly, async (req, res) => {
  try {
    const { name, email, phone, address, password, specialization, employeeID } = req.body;
    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ success: false, message: 'Email already registered' });
    const tech = await User.create({ name, email, phone, address, password, role: 'technician', specialization, employeeID });
    await logActivity({ user: req.user._id, userName: req.user.name, userRole: 'admin', action: 'TECHNICIAN_CREATED', relatedID: tech.userID, relatedType: 'technician', description: `Technician account created: ${tech.email}` });
    res.status(201).json({ success: true, technician: { _id: tech._id, name: tech.name, email: tech.email, userID: tech.userID, specialization: tech.specialization } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE technician
router.delete('/technicians/:id', protect, adminOnly, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ success: true, message: 'Technician deactivated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET activity logs
router.get('/activity-logs', protect, adminOnly, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;
    const filter = {};
    if (req.query.action) filter.action = new RegExp(req.query.action, 'i');
    if (req.query.role) filter.userRole = req.query.role;
    const logs = await ActivityLog.find(filter).sort({ timestamp: -1 }).skip(skip).limit(limit);
    const total = await ActivityLog.countDocuments(filter);
    res.json({ success: true, logs, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET admin dashboard stats
router.get('/stats', protect, adminOnly, async (req, res) => {
  try {
    const totalComplaints = await Complaint.countDocuments({ isDeleted: false });
    const resolved = await Complaint.countDocuments({ status: 'Resolved' });
    const pending = await Complaint.countDocuments({ status: { $nin: ['Resolved'] }, isDeleted: false });
    const critical = await Complaint.countDocuments({ priority: 'Critical', status: { $ne: 'Resolved' } });
    const totalUsers = await User.countDocuments({ role: 'user' });
    const totalTechs = await User.countDocuments({ role: 'technician' });
    res.json({ success: true, stats: { totalComplaints, resolved, pending, critical, totalUsers, totalTechs } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

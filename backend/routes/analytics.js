const express = require('express');
const router = express.Router();
const Complaint = require('../models/Complaint');
const Streetlight = require('../models/Streetlight');
const User = require('../models/User');
const { protect, adminOnly } = require('../middleware/auth');

// GET summary stats
router.get('/summary', protect, adminOnly, async (req, res) => {
  try {
    const totalComplaints = await Complaint.countDocuments({ isDeleted: false });
    const resolved = await Complaint.countDocuments({ status: 'Resolved' });
    const pending = await Complaint.countDocuments({ status: { $nin: ['Resolved'] }, isDeleted: false });
    const critical = await Complaint.countDocuments({ priority: 'Critical', status: { $ne: 'Resolved' } });
    const slTotal = await Streetlight.countDocuments({ isActive: true });
    const slWorking = await Streetlight.countDocuments({ status: 'Working', isActive: true });
    const slFaulty = await Streetlight.countDocuments({ status: { $in: ['Fault Detected', 'Under Maintenance'] }, isActive: true });
    const totalUsers = await User.countDocuments({ role: 'user' });
    const totalTechs = await User.countDocuments({ role: 'technician' });
    // Average resolution time
    const resolvedComplaints = await Complaint.find({ status: 'Resolved', repairCompletionTime: { $exists: true }, createdAt: { $exists: true } }).select('createdAt repairCompletionTime');
    let avgResolutionHours = 0;
    if (resolvedComplaints.length > 0) {
      const totalHours = resolvedComplaints.reduce((sum, c) => {
        return sum + (new Date(c.repairCompletionTime) - new Date(c.createdAt)) / (1000 * 60 * 60);
      }, 0);
      avgResolutionHours = Math.round(totalHours / resolvedComplaints.length);
    }
    res.json({ success: true, stats: { totalComplaints, resolved, pending, critical, slTotal, slWorking, slFaulty, totalUsers, totalTechs, avgResolutionHours } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET monthly trends (last 6 months)
router.get('/trends', protect, adminOnly, async (req, res) => {
  try {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const complaints = await Complaint.aggregate([
      { $match: { createdAt: { $gte: sixMonthsAgo }, isDeleted: false } },
      { $group: { _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);
    const resolved = await Complaint.aggregate([
      { $match: { status: 'Resolved', createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);
    res.json({ success: true, complaints, resolved });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET area-wise complaints
router.get('/area-wise', protect, adminOnly, async (req, res) => {
  try {
    const data = await Complaint.aggregate([
      { $match: { isDeleted: false } },
      { $group: { _id: '$areaName', count: { $sum: 1 }, resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET fault category distribution
router.get('/categories', protect, adminOnly, async (req, res) => {
  try {
    const data = await Complaint.aggregate([
      { $match: { isDeleted: false } },
      { $group: { _id: '$faultCategory', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET technician performance
router.get('/technician-performance', protect, adminOnly, async (req, res) => {
  try {
    const data = await Complaint.aggregate([
      { $match: { assignedTechnician: { $exists: true, $ne: null } } },
      { $group: { _id: '$assignedTechnician', total: { $sum: 1 }, resolved: { $sum: { $cond: [{ $in: ['$status', ['Repair Completed', 'Resolved']] }, 1, 0] } } } },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'tech' } },
      { $unwind: '$tech' },
      { $project: { name: '$tech.name', total: 1, resolved: 1 } },
      { $sort: { resolved: -1 } }
    ]);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

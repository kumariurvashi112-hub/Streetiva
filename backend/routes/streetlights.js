const express = require('express');
const router = express.Router();
const Streetlight = require('../models/Streetlight');
const { protect, adminOnly } = require('../middleware/auth');
const { logActivity } = require('../utils/helpers');

// GET all streetlights (public)
router.get('/', async (req, res) => {
  try {
    const filter = { isActive: true };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.city) filter.city = new RegExp(req.query.city, 'i');
    const streetlights = await Streetlight.find(filter).populate('assignedTechnician', 'name phone').sort({ createdAt: -1 });
    res.json({ success: true, streetlights });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET nearby streetlights (by lat/lng + radius in km)
router.get('/nearby', async (req, res) => {
  try {
    const { lat, lng, radius = 12 } = req.query;
    if (!lat || !lng) return res.status(400).json({ success: false, message: 'lat and lng are required' });
    const latN = parseFloat(lat);
    const lngN = parseFloat(lng);
    const radiusN = parseFloat(radius);
    // Use $geoWithin with $centerSphere (radius in radians)
    const streetlights = await Streetlight.find({
      isActive: true,
      'gpsCoords.lat': { $gte: latN - radiusN/111, $lte: latN + radiusN/111 },
      'gpsCoords.lng': { $gte: lngN - radiusN/111, $lte: lngN + radiusN/111 }
    }).limit(100);
    res.json({ success: true, streetlights });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET single streetlight
router.get('/:id', async (req, res) => {
  try {
    const sl = await Streetlight.findById(req.params.id).populate('assignedTechnician', 'name phone email');
    if (!sl) return res.status(404).json({ success: false, message: 'Streetlight not found' });
    res.json({ success: true, streetlight: sl });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST create streetlight (admin only)
router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const sl = await Streetlight.create(req.body);
    await logActivity({ user: req.user._id, userName: req.user.name, userRole: 'admin', action: 'STREETLIGHT_ADDED', relatedID: sl.streetlightID, relatedType: 'streetlight', description: `Streetlight ${sl.streetlightID} added at ${sl.location}` });
    res.status(201).json({ success: true, streetlight: sl });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT update streetlight (admin only)
router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const sl = await Streetlight.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!sl) return res.status(404).json({ success: false, message: 'Streetlight not found' });
    await logActivity({ user: req.user._id, userName: req.user.name, userRole: 'admin', action: 'STREETLIGHT_UPDATED', relatedID: sl.streetlightID, relatedType: 'streetlight', description: `Streetlight ${sl.streetlightID} updated` });
    res.json({ success: true, streetlight: sl });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE streetlight (soft delete)
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    await Streetlight.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ success: true, message: 'Streetlight deactivated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

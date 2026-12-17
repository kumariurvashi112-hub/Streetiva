const express = require('express');
const router = express.Router();

const { supabase } = require('../config/supabase');
const { protect, adminOnly } = require('../middleware/auth');
const { logActivity } = require('../utils/helpers');
const { haversineDistance } = require('../utils/helpers');

router.get('/', async (req, res) => {
  try {
    let query = supabase
      .from('streetlights')
      .select('*')
      .eq('is_active', true);

    if (req.query.status) query = query.eq('status', req.query.status);
    if (req.query.city) query = query.eq('city', req.query.city);

    const { data, error } = await query.order('created_at', {
      ascending: false
    });

    if (error) throw error;

    res.json({ success: true, streetlights: data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/nearby', async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const radius = Number(req.query.radius) || 12;

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({
        success: false,
        message: 'Valid latitude and longitude are required.'
      });
    }

    const { data, error } = await supabase
      .from('streetlights')
      .select('*')
      .eq('is_active', true)
      .not('latitude', 'is', null)
      .not('longitude', 'is', null);

    if (error) throw error;

    const nearby = data
      .map(light => ({
        ...light,
        distance: haversineDistance(
          lat, lng, light.latitude, light.longitude
        )
      }))
      .filter(light => light.distance <= radius)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 100);

    res.json({ success: true, streetlights: nearby });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('streetlights')
      .select('*')
      .eq('id', req.params.id)
      .eq('is_active', true)
      .single();

    if (error || !data) {
      return res.status(404).json({
        success: false,
        message: 'Streetlight not found.'
      });
    }

    res.json({ success: true, streetlight: data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const {
      location, areaName, city, lat, lng, installDate,
      type, status, wattage, poleHeight, ward
    } = req.body;

    const { data, error } = await supabase
      .from('streetlights')
      .insert({
        streetlight_id: 'SL' + Date.now(),
        location: location || null,
        area_name: areaName || null,
        city: city || null,
        latitude: lat ? Number(lat) : null,
        longitude: lng ? Number(lng) : null,
        install_date: installDate || null,
        type: type || 'LED',
        status: status || 'Working',
        wattage: wattage ? Number(wattage) : null,
        pole_height: poleHeight ? Number(poleHeight) : null,
        ward: ward || null
      })
      .select()
      .single();

    if (error) throw error;

    await logActivity({
      user: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'STREETLIGHT_CREATED',
      relatedID: data.streetlight_id,
      relatedType: 'streetlight',
      description: 'New streetlight added'
    });

    res.status(201).json({
      success: true,
      message: 'Streetlight created.',
      streetlight: data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const body = req.body;
    const updates = {};

    const fields = {
      location: 'location',
      areaName: 'area_name',
      city: 'city',
      lat: 'latitude',
      lng: 'longitude',
      installDate: 'install_date',
      type: 'type',
      status: 'status',
      wattage: 'wattage',
      poleHeight: 'pole_height',
      ward: 'ward',
      assignedTechnician: 'assigned_technician'
    };

    for (const [key, column] of Object.entries(fields)) {
      if (body[key] !== undefined) updates[column] = body[key];
    }

    updates.updated_at = new Date().toISOString();

    const { data, error } = await supabase
      .from('streetlights')
      .update(updates)
      .eq('id', req.params.id)
      .select()
      .single();

    if (error) throw error;

    res.json({
      success: true,
      message: 'Streetlight updated.',
      streetlight: data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('streetlights')
      .update({ is_active: false })
      .eq('id', req.params.id)
      .select()
      .single();

    if (error) throw error;

    res.json({
      success: true,
      message: 'Streetlight deactivated.',
      streetlight: data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

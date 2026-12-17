const express = require('express');
const router = express.Router();

const { supabase } = require('../config/supabase');
const { protect, adminOnly } = require('../middleware/auth');

router.use(protect, adminOnly);

// Overall analytics
router.get('/overview', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('complaints')
      .select('status,priority,fault_category,area_name,city,created_at')
      .eq('is_deleted', false);

    if (error) throw error;

    const complaints = data || [];
    const total = complaints.length;
    const resolved = complaints.filter(c => c.status === 'Resolved').length;

    res.json({
      success: true,
      analytics: {
        totalComplaints: total,
        resolvedComplaints: resolved,
        pendingComplaints: total - resolved,
        resolutionRate: total
          ? Number(((resolved / total) * 100).toFixed(2))
          : 0,
        criticalComplaints: complaints.filter(
          c => c.priority === 'Critical'
        ).length
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Complaints grouped by status
router.get('/by-status', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('complaints')
      .select('status')
      .eq('is_deleted', false);

    if (error) throw error;

    const result = {};
    (data || []).forEach(c => {
      const status = c.status || 'Unknown';
      result[status] = (result[status] || 0) + 1;
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Complaints grouped by fault category
router.get('/by-category', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('complaints')
      .select('fault_category')
      .eq('is_deleted', false);

    if (error) throw error;

    const result = {};
    (data || []).forEach(c => {
      const category = c.fault_category || 'Unknown';
      result[category] = (result[category] || 0) + 1;
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Complaints grouped by area
router.get('/by-area', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('complaints')
      .select('area_name,city')
      .eq('is_deleted', false);

    if (error) throw error;

    const result = {};
    (data || []).forEach(c => {
      const area = [c.area_name, c.city].filter(Boolean).join(', ') || 'Unknown';
      result[area] = (result[area] || 0) + 1;
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Monthly complaint statistics
router.get('/monthly', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('complaints')
      .select('created_at,status')
      .eq('is_deleted', false)
      .order('created_at', { ascending: true });

    if (error) throw error;

    const result = {};

    (data || []).forEach(c => {
      const month = new Date(c.created_at).toISOString().slice(0, 7);

      if (!result[month]) {
        result[month] = { total: 0, resolved: 0 };
      }

      result[month].total += 1;

      if (c.status === 'Resolved') {
        result[month].resolved += 1;
      }
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

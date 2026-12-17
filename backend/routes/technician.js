const express = require('express');
const router = express.Router();

const { supabase } = require('../config/supabase');
const { protect } = require('../middleware/auth');

router.use(protect);

// Allow technicians only
router.use((req, res, next) => {
  if (req.user.role !== 'technician') {
    return res.status(403).json({
      success: false,
      message: 'Technician access only.'
    });
  }
  next();
});

// Technician dashboard
router.get('/dashboard', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('complaints')
      .select('id,status,priority')
      .eq('assigned_technician', req.user.id)
      .eq('is_deleted', false);

    if (error) throw error;

    const complaints = data || [];

    res.json({
      success: true,
      stats: {
        totalAssigned: complaints.length,
        pending: complaints.filter(c =>
          !['Resolved', 'Repair Completed'].includes(c.status)
        ).length,
        completed: complaints.filter(c =>
          ['Resolved', 'Repair Completed'].includes(c.status)
        ).length,
        critical: complaints.filter(c => c.priority === 'Critical').length
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// View assigned complaints
router.get('/complaints', async (req, res) => {
  try {
    let query = supabase
      .from('complaints')
      .select('*')
      .eq('assigned_technician', req.user.id)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false });

    if (req.query.status) {
      query = query.eq('status', req.query.status);
    }

    const { data, error } = await query;

    if (error) throw error;

    res.json({ success: true, complaints: data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Technician profile
router.get('/profile', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id,user_id,name,email,phone,role,profile_pic,specialization,employee_id')
      .eq('id', req.user.id)
      .single();

    if (error) throw error;

    res.json({ success: true, technician: data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

const express = require('express');
const router = express.Router();

const { supabase } = require('../config/supabase');
const { protect, adminOnly } = require('../middleware/auth');
const { createNotification, logActivity } = require('../utils/helpers');

router.use(protect, adminOnly);

// Admin dashboard statistics
router.get('/dashboard', async (req, res) => {
  try {
    const [
      complaintsResult,
      streetlightsResult,
      usersResult,
      techniciansResult
    ] = await Promise.all([
      supabase.from('complaints').select('status,priority').eq('is_deleted', false),
      supabase.from('streetlights').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'user'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'technician')
    ]);

    if (complaintsResult.error) throw complaintsResult.error;
    if (streetlightsResult.error) throw streetlightsResult.error;
    if (usersResult.error) throw usersResult.error;
    if (techniciansResult.error) throw techniciansResult.error;

    const complaints = complaintsResult.data || [];

    res.json({
      success: true,
      stats: {
        totalComplaints: complaints.length,
        pendingComplaints: complaints.filter(c => c.status !== 'Resolved').length,
        resolvedComplaints: complaints.filter(c => c.status === 'Resolved').length,
        criticalComplaints: complaints.filter(c => c.priority === 'Critical').length,
        totalStreetlights: streetlightsResult.count || 0,
        totalUsers: usersResult.count || 0,
        totalTechnicians: techniciansResult.count || 0
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// View all users and technicians
router.get('/users', async (req, res) => {
  try {
    let query = supabase
      .from('profiles')
      .select('id,user_id,name,email,phone,role,is_active,created_at')
      .order('created_at', { ascending: false });

    if (req.query.role) query = query.eq('role', req.query.role);

    const { data, error } = await query;
    if (error) throw error;

    res.json({ success: true, users: data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// View all complaints
router.get('/complaints', async (req, res) => {
  try {
    let query = supabase
      .from('complaints')
      .select('*')
      .eq('is_deleted', false)
      .order('created_at', { ascending: false });

    if (req.query.status) query = query.eq('status', req.query.status);
    if (req.query.priority) query = query.eq('priority', req.query.priority);

    const { data, error } = await query;
    if (error) throw error;

    res.json({ success: true, complaints: data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Assign complaint to technician
router.put('/assign/:id', async (req, res) => {
  try {
    const { technicianId } = req.body;

    if (!technicianId) {
      return res.status(400).json({
        success: false,
        message: 'Technician ID is required.'
      });
    }

    const { data: technician, error: technicianError } = await supabase
      .from('profiles')
      .select('id,name,role')
      .eq('id', technicianId)
      .eq('role', 'technician')
      .eq('is_active', true)
      .single();

    if (technicianError || !technician) {
      return res.status(404).json({
        success: false,
        message: 'Active technician not found.'
      });
    }

    const { data: complaint, error } = await supabase
      .from('complaints')
      .update({
        assigned_technician: technician.id,
        assigned_admin: req.user.id,
        technician_assigned_date: new Date().toISOString(),
        status: 'Technician Assigned',
        updated_at: new Date().toISOString()
      })
      .eq('id', req.params.id)
      .eq('is_deleted', false)
      .select()
      .single();

    if (error) throw error;

    await createNotification({
      user: technician.id,
      title: 'New complaint assigned',
      message: 'Complaint ' + complaint.complaint_id + ' has been assigned to you.',
      type: 'info',
      relatedComplaint: complaint.id,
      relatedComplaintID: complaint.complaint_id
    });

    await createNotification({
      user: complaint.user_id,
      title: 'Technician assigned',
      message: 'A technician has been assigned to complaint ' + complaint.complaint_id + '.',
      type: 'success',
      relatedComplaint: complaint.id,
      relatedComplaintID: complaint.complaint_id
    });

    await logActivity({
      user: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'TECHNICIAN_ASSIGNED',
      relatedID: complaint.complaint_id,
      relatedType: 'complaint',
      description: 'Assigned to ' + technician.name
    });

    res.json({
      success: true,
      message: 'Technician assigned successfully.',
      complaint
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// View activity logs
router.get('/activity-logs', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .order('timestamp', { ascending: false })
      .limit(100);

    if (error) throw error;

    res.json({ success: true, activities: data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

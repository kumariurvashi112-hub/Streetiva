const express = require('express');
const router = express.Router();

const { supabase } = require('../config/supabase');
const { protect, technicianOrAdmin } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { uploadToSupabase } = require('../utils/storage');
const {
  logActivity,
  createNotification
} = require('../utils/helpers');

function priorityFor(category) {
  if (category === 'Exposed Electrical Wires') return 'Critical';
  if (category === 'Damaged Pole') return 'High';
  if (category === 'Streetlight Not Working') return 'Medium';
  return 'Low';
}

router.get('/public/recent', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('complaints')
      .select('complaint_id,fault_category,area_name,city,status,priority,created_at')
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) throw error;

    res.json({
      success: true,
      complaints: data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/stats/public', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('complaints')
      .select('status')
      .eq('is_deleted', false);

    if (error) throw error;

    const { count: streetlights } = await supabase
      .from('streetlights')
      .select('*', { count: 'exact', head: true })
      .eq('is_active', true);

    res.json({
      success: true,
      totalComplaints: data.length,
      resolvedComplaints: data.filter(c => c.status === 'Resolved').length,
      pendingComplaints: data.filter(c => c.status !== 'Resolved').length,
      totalStreetlights: streetlights || 0
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/', protect, async (req, res) => {
  try {
    let query = supabase
      .from('complaints')
      .select('*', { count: 'exact' })
      .eq('is_deleted', false);

    if (req.user.role === 'user') {
      query = query.eq('user_id', req.user.id);
    } else if (req.user.role === 'technician') {
      query = query.eq('assigned_technician', req.user.id);
    }

    if (req.query.status) query = query.eq('status', req.query.status);
    if (req.query.priority) query = query.eq('priority', req.query.priority);

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (error) throw error;

    res.json({
      success: true,
      complaints: data,
      total: count || 0,
      page,
      pages: Math.ceil((count || 0) / limit)
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', protect, upload.single('photo'), async (req, res) => {
  try {
    const {
      streetlightID, faultCategory, areaName, streetName,
      landmark, city, description, lat, lng, contactNumber,
      streetlightDbId
    } = req.body;

    if (!faultCategory || !areaName || !city || !description) {
      return res.status(400).json({
        success: false,
        message: 'Fault category, area, city and description are required.'
      });
    }

    const { data: duplicates, error: duplicateError } = await supabase
      .from('complaints')
      .select('id,complaint_id')
      .eq('fault_category', faultCategory)
      .eq('area_name', areaName)
      .eq('city', city)
      .eq('is_deleted', false)
      .neq('status', 'Resolved')
      .gte('created_at', new Date(Date.now() - 86400000).toISOString())
      .limit(1);

    if (duplicateError) throw duplicateError;

    const photo = await uploadToSupabase(req.file);

    const complaintID = 'CMP' + Date.now();

    const { data: complaint, error } = await supabase
      .from('complaints')
      .insert({
        complaint_id: complaintID,
        user_id: req.user.id,
        streetlight_id: streetlightID || null,
        streetlight_db_id: streetlightDbId || null,
        fault_category: faultCategory,
        area_name: areaName,
        street_name: streetName || null,
        landmark: landmark || null,
        city,
        description,
        photo,
        latitude: lat ? Number(lat) : null,
        longitude: lng ? Number(lng) : null,
        contact_number: contactNumber || req.user.phone,
        priority: priorityFor(faultCategory),
        status: 'Submitted',
        is_duplicate: duplicates.length > 0,
        duplicate_of: duplicates.length > 0 ? duplicates[0].id : null,
        status_history: [{
          previousStatus: null,
          newStatus: 'Submitted',
          updatedBy: req.user.id,
          updatedByName: req.user.name,
          updatedByRole: req.user.role,
          remarks: 'Complaint submitted',
          timestamp: new Date().toISOString()
        }]
      })
      .select()
      .single();

    if (error) throw error;

    if (streetlightDbId) {
      await supabase.from('streetlights')
        .update({
          total_complaints: 1
        })
        .eq('id', streetlightDbId);
    }

    await createNotification({
      user: req.user.id,
      title: 'Complaint submitted',
      message: 'Your complaint ' + complaintID + ' was submitted successfully.',
      type: 'success',
      relatedComplaint: complaint.id,
      relatedComplaintID: complaintID
    });

    await logActivity({
      user: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'COMPLAINT_CREATED',
      relatedID: complaintID,
      relatedType: 'complaint',
      description: 'New complaint submitted'
    });

    res.status(201).json({
      success: true,
      message: 'Complaint submitted successfully.',
      complaint
    });
  } catch (err) {
    console.error('Complaint creation error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/track/:complaintID', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('complaints')
      .select('*')
      .eq('complaint_id', req.params.complaintID)
      .eq('is_deleted', false)
      .single();

    if (error || !data) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.'
      });
    }

    res.json({ success: true, complaint: data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id', protect, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('complaints')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (error || !data) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.'
      });
    }

    if (
      req.user.role === 'user' &&
      data.user_id !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: 'You cannot access this complaint.'
      });
    }

    if (
      req.user.role === 'technician' &&
      data.assigned_technician !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: 'This complaint is not assigned to you.'
      });
    }

    res.json({ success: true, complaint: data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:id/status', protect, technicianOrAdmin, upload.single('resolutionPhoto'), async (req, res) => {
  try {
    const { status, remarks } = req.body;

    const { data: old, error: findError } = await supabase
      .from('complaints')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (findError || !old) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.'
      });
    }

    const allowed = [
      'Submitted', 'Received', 'Verified',
      'Technician Assigned', 'Repair Started',
      'Repair Completed', 'Admin Verified', 'Resolved'
    ];

    if (!allowed.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid complaint status.'
      });
    }

    const photo = req.file
      ? await uploadToSupabase(req.file, 'resolutions')
      : old.resolution_photo;

    const history = Array.isArray(old.status_history)
      ? old.status_history
      : [];

    history.push({
      previousStatus: old.status,
      newStatus: status,
      updatedBy: req.user.id,
      updatedByName: req.user.name,
      updatedByRole: req.user.role,
      remarks: remarks || '',
      timestamp: new Date().toISOString()
    });

    const updates = {
      status,
      status_history: history,
      updated_at: new Date().toISOString()
    };

    if (req.user.role === 'technician') {
      updates.technician_remarks = remarks || old.technician_remarks;
    } else {
      updates.admin_remarks = remarks || old.admin_remarks;
    }

    if (status === 'Technician Assigned') {
      updates.assigned_technician = req.body.technicianId || old.assigned_technician;
      updates.technician_assigned_date = new Date().toISOString();
    }

    if (status === 'Repair Started') {
      updates.repair_start_time = new Date().toISOString();
    }

    if (status === 'Repair Completed' || status === 'Resolved') {
      updates.repair_completion_time = new Date().toISOString();
      updates.resolution_photo = photo;
    }

    const { data: updated, error } = await supabase
      .from('complaints')
      .update(updates)
      .eq('id', old.id)
      .select()
      .single();

    if (error) throw error;

    await createNotification({
      user: old.user_id,
      title: 'Complaint updated',
      message: 'Your complaint ' + old.complaint_id + ' is now ' + status + '.',
      type: 'info',
      relatedComplaint: old.id,
      relatedComplaintID: old.complaint_id
    });

    await logActivity({
      user: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'COMPLAINT_STATUS_UPDATED',
      relatedID: old.complaint_id,
      relatedType: 'complaint',
      description: 'Status changed to ' + status
    });

    res.json({
      success: true,
      message: 'Complaint status updated.',
      complaint: updated
    });
  } catch (err) {
    console.error('Status update error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/:id/feedback', protect, async (req, res) => {
  try {
    const { rating, comment } = req.body;

    if (!Number.isInteger(Number(rating)) || rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        message: 'Rating must be between 1 and 5.'
      });
    }

    const { data: complaint, error: findError } = await supabase
      .from('complaints')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (findError || !complaint || complaint.user_id !== req.user.id) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.'
      });
    }

    if (complaint.status !== 'Resolved') {
      return res.status(400).json({
        success: false,
        message: 'Feedback is available after resolution.'
      });
    }

    const { data, error } = await supabase
      .from('complaints')
      .update({
        feedback_rating: Number(rating),
        feedback_comment: comment || null,
        feedback_submitted_at: new Date().toISOString()
      })
      .eq('id', complaint.id)
      .select()
      .single();

    if (error) throw error;

    res.json({
      success: true,
      message: 'Feedback submitted successfully.',
      complaint: data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

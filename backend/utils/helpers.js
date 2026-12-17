const { supabase } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');

async function logActivity(data) {
  try {
    const { error } = await supabase.from('activity_logs').insert({
      activity_id: 'ACT-' + uuidv4().slice(0, 8),
      user_id: data.user || null,
      user_name: data.userName || '',
      user_role: data.userRole || '',
      action: data.action,
      related_id: data.relatedID || null,
      related_type: data.relatedType || null,
      description: data.description || '',
      ip_address: data.ipAddress || null
    });

    if (error) console.error('Activity log error:', error.message);
  } catch (err) {
    console.error('Activity log error:', err.message);
  }
}

async function createNotification(data) {
  try {
    const { error } = await supabase.from('notifications').insert({
      user_id: data.user,
      title: data.title,
      message: data.message,
      type: data.type || 'info',
      related_complaint: data.relatedComplaint || null,
      related_complaint_id: data.relatedComplaintID || null,
      icon: data.icon || 'bell'
    });

    if (error) console.error('Notification error:', error.message);
  } catch (err) {
    console.error('Notification error:', err.message);
  }
}

async function createNotificationsForAll(userIds, data) {
  if (!userIds || userIds.length === 0) return;

  for (const userId of userIds) {
    await createNotification({ ...data, user: userId });
  }
}

function haversineDistance(lat1, lon1, lat2, lon2) {
  const toRad = value => value * Math.PI / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) ** 2;

  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

module.exports = {
  logActivity,
  createNotification,
  createNotificationsForAll,
  haversineDistance
};

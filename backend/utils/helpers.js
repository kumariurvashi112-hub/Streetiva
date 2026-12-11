const ActivityLog = require('../models/ActivityLog');
const Notification = require('../models/Notification');

const logActivity = async ({ user, userName, userRole, action, relatedID, relatedType, description, ipAddress }) => {
  try {
    await ActivityLog.create({ user, userName, userRole, action, relatedID, relatedType, description, ipAddress });
  } catch (err) {
    console.error('Activity log error:', err.message);
  }
};

const createNotification = async ({ user, title, message, type, relatedComplaint, relatedComplaintID, icon }) => {
  try {
    return await Notification.create({ user, title, message, type, relatedComplaint, relatedComplaintID, icon });
  } catch (err) {
    console.error('Notification error:', err.message);
  }
};

const createNotificationsForAll = async (userIds, notifData) => {
  try {
    const notifications = userIds.map(uid => ({ ...notifData, user: uid }));
    await Notification.insertMany(notifications);
  } catch (err) {
    console.error('Bulk notification error:', err.message);
  }
};

// Haversine distance in km
const haversineDistance = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
};

module.exports = { logActivity, createNotification, createNotificationsForAll, haversineDistance };

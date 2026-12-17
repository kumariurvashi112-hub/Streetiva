const { supabase } = require('../config/supabase');

async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized. Please login.'
      });
    }

    const token = authHeader.split(' ')[1];

    const { data: authData, error: authError } =
      await supabase.auth.getUser(token);

    if (authError || !authData.user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired login session.'
      });
    }

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authData.user.id)
      .single();

    if (error || !profile || !profile.is_active) {
      return res.status(401).json({
        success: false,
        message: 'User profile not found or inactive.'
      });
    }

    req.user = {
      ...profile,
      _id: profile.id,
      userID: profile.user_id
    };

    req.authUser = authData.user;
    next();
  } catch (err) {
    console.error('Authentication error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Authentication failed.'
    });
  }
}

function adminOnly(req, res, next) {
  if (req.user && req.user.role === 'admin') {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: 'Admin access required.'
  });
}

function technicianOrAdmin(req, res, next) {
  if (
    req.user &&
    ['technician', 'admin'].includes(req.user.role)
  ) {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: 'Technician or admin access required.'
  });
}

module.exports = {
  protect,
  adminOnly,
  technicianOrAdmin
};

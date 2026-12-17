const express = require('express');
const router = express.Router();
const { supabase, authClient } = require('../config/supabase');
const { protect } = require('../middleware/auth');
const { logActivity } = require('../utils/helpers');

function formatUser(profile) {
  return {
    _id: profile.id,
    userID: profile.user_id,
    name: profile.name,
    email: profile.email,
    phone: profile.phone,
    address: profile.address,
    role: profile.role,
    specialization: profile.specialization,
    employeeID: profile.employee_id,
    profilePic: profile.profile_pic
  };
}

async function login(req, res, requiredRole) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: 'Email and password are required.'
    });
  }

  const { data, error } = await authClient.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password
  });

  if (error || !data.user) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password.'
    });
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .single();

  if (profileError || !profile || !profile.is_active) {
    return res.status(401).json({
      success: false,
      message: 'User profile not found or inactive.'
    });
  }

  if (profile.role !== requiredRole) {
    return res.status(403).json({
      success: false,
      message: 'This account cannot use this login.'
    });
  }

  await supabase.from('profiles')
    .update({ last_login: new Date().toISOString() })
    .eq('id', profile.id);

  await logActivity({
    user: profile.id,
    userName: profile.name,
    userRole: profile.role,
    action: 'LOGIN',
    relatedType: 'auth',
    description: profile.name + ' logged in'
  });

  return res.json({
    success: true,
    message: 'Login successful.',
    token: data.session.access_token,
    user: formatUser(profile)
  });
}

router.post('/register', async (req, res) => {
  try {
    const {
      name, email, phone, address, password, confirmPassword
    } = req.body;

    if (!name || !email || !phone || !address || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please fill all required fields.'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must contain at least 6 characters.'
      });
    }

    if (confirmPassword && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match.'
      });
    }

    const { data: created, error: createError } =
      await supabase.auth.admin.createUser({
        email: email.trim().toLowerCase(),
        password,
        email_confirm: true,
        user_metadata: { name }
      });

    if (createError) {
      return res.status(400).json({
        success: false,
        message: createError.message
      });
    }

    const userID = 'USR' + Date.now();

    const { error: profileError } = await supabase
      .from('profiles')
      .insert({
        id: created.user.id,
        user_id: userID,
        name,
        email: email.trim().toLowerCase(),
        phone,
        address,
        role: 'user'
      });

    if (profileError) {
      await supabase.auth.admin.deleteUser(created.user.id);
      throw profileError;
    }

    await logActivity({
      user: created.user.id,
      userName: name,
      userRole: 'user',
      action: 'REGISTER',
      relatedType: 'auth',
      description: name + ' registered'
    });

    const { data: sessionData, error: loginError } =
      await authClient.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password
      });

    if (loginError) {
      return res.status(201).json({
        success: true,
        message: 'Registration successful. Please login.',
        user: {
          _id: created.user.id,
          userID,
          name,
          email,
          role: 'user'
        }
      });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', created.user.id)
      .single();

    return res.status(201).json({
      success: true,
      message: 'Registration successful.',
      token: sessionData.session.access_token,
      user: formatUser(profile)
    });
  } catch (err) {
    console.error('Registration error:', err.message);
    return res.status(500).json({
      success: false,
      message: err.message || 'Registration failed.'
    });
  }
});

router.post('/login', async (req, res) => {
  try {
    return await login(req, res, 'user');
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({
      success: false,
      message: 'Login failed.'
    });
  }
});

router.post('/admin-login', async (req, res) => {
  try {
    return await login(req, res, 'admin');
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({
      success: false,
      message: 'Admin login failed.'
    });
  }
});

router.post('/technician-login', async (req, res) => {
  try {
    return await login(req, res, 'technician');
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({
      success: false,
      message: 'Technician login failed.'
    });
  }
});

router.get('/me', protect, (req, res) => {
  res.json({
    success: true,
    user: formatUser(req.user)
  });
});

router.put('/profile', protect, async (req, res) => {
  try {
    const { name, phone, address } = req.body;

    const { data, error } = await supabase
      .from('profiles')
      .update({
        name: name ?? req.user.name,
        phone: phone ?? req.user.phone,
        address: address ?? req.user.address,
        updated_at: new Date().toISOString()
      })
      .eq('id', req.user.id)
      .select()
      .single();

    if (error) throw error;

    res.json({
      success: true,
      message: 'Profile updated.',
      user: formatUser(data)
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

router.put('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Enter your current password and a new password of at least 6 characters.'
      });
    }

    const { error: verifyError } =
      await authClient.auth.signInWithPassword({
        email: req.user.email,
        password: currentPassword
      });

    if (verifyError) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect.'
      });
    }

    const { error } = await supabase.auth.admin.updateUserById(
      req.user.id,
      { password: newPassword }
    );

    if (error) throw error;

    res.json({
      success: true,
      message: 'Password changed successfully.'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

module.exports = router;

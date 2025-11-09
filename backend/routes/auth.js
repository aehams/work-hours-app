const express = require('express');
const router = express.Router();
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { protect, adminOnly } = require('../middleware/authMiddleware');

// === פונקציה ליצירת JWT ===
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

// === הרשמה ===
router.post('/signup', async (req, res) => {
  try {
    const { username, email, password, fullName, department } = req.body;

    // בדיקה אם המשתמש כבר קיים
    const userExists = await User.findOne({ email });
    if (userExists) return res.status(400).json({ message: 'User already exists' });

    // יצירת המשתמש במסד
    const user = await User.create({
      username,
      email,
      password,
      fullName,
      department,
      isVerified: true, // לא צריך אימות
    });

    res.status(201).json({
      _id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      message: 'User created successfully',
    });

  } catch (err) {
    console.error('Signup unexpected error:', err);
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// === התחברות ===
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });

  if (user && (await user.matchPassword(password))) {
    res.json({
      _id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      token: generateToken(user.id),
    });
  } else {
    res.status(401).json({ message: 'Invalid email or password' });
  }
});

// === שחזור סיסמה ===
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  if (!user) return res.status(404).json({ message: 'User not found' });

  const resetToken = user.getResetPasswordToken();
  await user.save({ validateBeforeSave: false });

  const resetUrl = `${req.protocol}://${req.get('host')}/api/auth/reset-password/${resetToken}`;

  // כאן אין שליחת מייל, רק מחזירים את הקישור
  res.json({ message: 'Password reset link', resetUrl });
});

// === איפוס סיסמה ===
router.put('/reset-password/:token', async (req, res) => {
  const resetPasswordToken = require('crypto')
    .createHash('sha256')
    .update(req.params.token)
    .digest('hex');

  const user = await User.findOne({
    resetPasswordToken,
    resetPasswordExpire: { $gt: Date.now() }
  });

  if (!user) return res.status(400).json({ message: 'Invalid or expired token' });

  user.password = req.body.password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();

  res.json({ message: 'Password reset successful' });
});

// === פרופיל משתמש ===
router.get('/profile', protect, async (req, res) => {
  const user = await User.findById(req.user._id).select('-password');
  if (!user) return res.status(404).json({ message: 'User not found' });
  res.json(user);
});

// === עדכון פרופיל משתמש ===
router.put('/profile', protect, async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) return res.status(404).json({ message: 'User not found' });

  user.username = req.body.username || user.username;
  user.fullName = req.body.fullName || user.fullName;
  user.department = req.body.department || user.department;
  user.profilePicture = req.body.profilePicture || user.profilePicture;

  if (req.body.password) {
    user.password = req.body.password;
  }

  const updatedUser = await user.save();
  res.json({
    _id: updatedUser.id,
    username: updatedUser.username,
    email: updatedUser.email,
    fullName: updatedUser.fullName,
    department: updatedUser.department,
    profilePicture: updatedUser.profilePicture,
    role: updatedUser.role,
  });
});

// === רשימת כל המשתמשים (Admin בלבד) ===
router.get('/all', protect, adminOnly, async (req, res) => {
  const users = await User.find().select('-password');
  res.json(users);
});

// === עדכון role (Admin בלבד) ===
router.put('/role/:id', protect, adminOnly, async (req, res) => {
  const { role } = req.body;
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found' });

  user.role = role || user.role;
  await user.save();

  res.json({ message: `User role updated to ${user.role}` });
});

module.exports = router;

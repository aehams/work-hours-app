const express = require('express');
const router = express.Router();
const WorkEntry = require('../models/WorkEntry');
const { protect } = require('../middleware/authMiddleware');

// יצירת רשומה
router.post('/', protect, async (req, res) => {
  const { date, hours, project, notes } = req.body;
  const entry = new WorkEntry({ user: req.user._id, date, hours, project, notes });
  const createdEntry = await entry.save();
  res.status(201).json(createdEntry);
});

// קבלת כל הרשומות
router.get('/', protect, async (req, res) => {
  const entries = await WorkEntry.find({ user: req.user._id }).sort({ date: -1 });
  res.json(entries);
});

// קבלת רשומה בודדת
router.get('/:id', protect, async (req, res) => {
  const entry = await WorkEntry.findById(req.params.id);
  if (entry && entry.user.toString() === req.user._id.toString()) {
    res.json(entry);
  } else {
    res.status(404).json({ message: 'Entry not found' });
  }
});

// עדכון רשומה
router.put('/:id', protect, async (req, res) => {
  const { date, hours, project, notes } = req.body;
  const entry = await WorkEntry.findById(req.params.id);
  if (entry && entry.user.toString() === req.user._id.toString()) {
    entry.date = date || entry.date;
    entry.hours = hours || entry.hours;
    entry.project = project || entry.project;
    entry.notes = notes || entry.notes;
    const updated = await entry.save();
    res.json(updated);
  } else {
    res.status(404).json({ message: 'Entry not found or unauthorized' });
  }
});

// מחיקת רשומה
router.delete('/:id', protect, async (req, res) => {
  const entryId = req.params.id;

  try {
    const entry = await WorkEntry.findById(entryId);
    if (!entry || entry.user.toString() !== req.user._id.toString()) {
      return res.status(404).json({ message: 'Entry not found or unauthorized' });
    }

    // שימוש ב- findByIdAndDelete במקום remove
    await WorkEntry.findByIdAndDelete(entryId);  // או WorkEntry.deleteOne({ _id: entryId });

    res.json({ message: 'Entry removed successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error deleting entry' });
  }
});

// עדכון סטטוס (Admin)
router.put('/:id/status', protect, async (req, res) => {
  const { status } = req.body;
  const entry = await WorkEntry.findById(req.params.id);
  if (!entry) return res.status(404).json({ message: 'Entry not found' });
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Not authorized' });
  entry.status = status || entry.status;
  const updated = await entry.save();
  res.json(updated);
});

// דוח לפי משתמש
router.get('/report/:userId', protect, async (req, res) => {
  const { userId } = req.params;
  if (req.user.role !== 'admin' && req.user._id.toString() !== userId)
    return res.status(403).json({ message: 'Not authorized' });

  const entries = await WorkEntry.find({ user: userId, status: 'Approved' });
  const report = entries.reduce(
    (acc, e) => {
      acc.totalHours += e.hours;
      acc.regularHours += e.regularHours;
      acc.overtimeHours += e.overtimeHours;
      return acc;
    },
    { totalHours: 0, regularHours: 0, overtimeHours: 0 }
  );
  res.json({ entries, report });
});

// דוחות לפי חודש/שבוע/פרויקט
router.get('/stats', protect, async (req, res) => {
  const { period, project, userId } = req.query;
  const match = { user: req.user.role === 'admin' && userId ? userId : req.user._id, status: 'Approved' };
  if (project) match.project = project;

  try {
    let groupId;
    if (period === 'week')
      groupId = { year: { $isoWeekYear: '$date' }, week: { $isoWeek: '$date' } };
    else if (period === 'month')
      groupId = { year: { $year: '$date' }, month: { $month: '$date' } };
    else if (period === 'project') groupId = '$project';
    else groupId = null;

    const summary = await WorkEntry.aggregate([
      { $match: match },
      {
        $group: {
          _id: groupId,
          totalHours: { $sum: '$hours' },
          regularHours: { $sum: '$regularHours' },
          overtimeHours: { $sum: '$overtimeHours' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.week': 1 } },
    ]);

    res.json(summary);
  } catch (err) {
    res.status(500).json({ message: 'Error generating stats' });
  }
});

// --- Dashboard למנהלים ---
router.get('/admin/overview', protect, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Not authorized' });
  try {
    const summary = await WorkEntry.aggregate([
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'userData',
        },
      },
      { $unwind: '$userData' },
      {
        $group: {
          _id: '$user',
          name: { $first: '$userData.fullName' },
          email: { $first: '$userData.email' },
          department: { $first: '$userData.department' },
          totalHours: { $sum: '$hours' },
          regularHours: { $sum: '$regularHours' },
          overtimeHours: { $sum: '$overtimeHours' },
          approvedCount: { $sum: { $cond: [{ $eq: ['$status', 'Approved'] }, 1, 0] } },
          pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0] } },
          rejectedCount: { $sum: { $cond: [{ $eq: ['$status', 'Rejected'] }, 1, 0] } },
        },
      },
      { $sort: { name: 1 } },
    ]);

    res.json(summary);
  } catch (err) {
    res.status(500).json({ message: 'Error generating admin overview' });
  }
});

module.exports = router;

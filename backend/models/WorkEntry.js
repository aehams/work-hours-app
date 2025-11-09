const mongoose = require('mongoose');

const workEntrySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: Date, required: true },
  hours: { type: Number, required: true },
  project: { type: String, required: true },
  notes: { type: String },

  // שדות חדשים
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected'],
    default: 'Pending',
  },
  regularHours: { type: Number, default: 0 },   
  overtimeHours: { type: Number, default: 0 }, 
}, { timestamps: true });

workEntrySchema.pre('save', function(next) {
  const standardHours = 8; 
  if (this.hours <= standardHours) {
    this.regularHours = this.hours;
    this.overtimeHours = 0;
  } else {
    this.regularHours = standardHours;
    this.overtimeHours = this.hours - standardHours;
  }
  next();
});

module.exports = mongoose.model('WorkEntry', workEntrySchema);

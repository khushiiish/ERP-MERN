import mongoose from 'mongoose';

const attendanceSchema = new mongoose.Schema({
  // Keep live class compatibility optional
  liveClassId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'LiveClass'
  },
  courseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course'
  },
  joinedAt: {
    type: Date
  },
  leftAt: Date,
  durationMinutes: {
    type: Number,
    default: 0
  },

  // Daily Classroom Tracking
  classId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course'
  },
  studentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  date: {
    type: Date,
    set: (val) => {
      if (!val) return val;
      const d = new Date(val);
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
    }
  },
  status: {
    type: String,
    enum: ['Present', 'Absent', 'Late', 'Half-Day', 'present', 'absent'],
    default: 'Present'
  },
  warningFlag: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Compound unique index for daily classroom records
attendanceSchema.index(
  { date: 1, classId: 1, studentId: 1 },
  { 
    unique: true, 
    partialFilterExpression: { date: { $exists: true }, classId: { $exists: true } }
  }
);

// Compound unique index for live class compatibility
attendanceSchema.index(
  { liveClassId: 1, studentId: 1 },
  { 
    unique: true,
    partialFilterExpression: { liveClassId: { $exists: true } }
  }
);

// Pre-save hook to track student monthly attendance rate and alert if under 75%
attendanceSchema.pre('save', async function (next) {
  if (!this.date || !this.classId) {
    return next();
  }

  try {
    const Attendance = mongoose.model('Attendance');
    const startOfMonth = new Date(this.date);
    startOfMonth.setUTCDate(1);
    startOfMonth.setUTCHours(0, 0, 0, 0);

    const endOfMonth = new Date(this.date);
    endOfMonth.setUTCMonth(endOfMonth.getUTCMonth() + 1);
    endOfMonth.setUTCDate(0);
    endOfMonth.setUTCHours(23, 59, 59, 999);

    // Fetch existing records for current month, excluding self
    const records = await Attendance.find({
      studentId: this.studentId,
      classId: this.classId,
      date: { $gte: startOfMonth, $lte: endOfMonth },
      _id: { $ne: this._id }
    });

    const allStatuses = [...records.map(r => r.status), this.status];
    const totalDays = allStatuses.length;

    let presentWeight = 0;
    allStatuses.forEach(s => {
      const normalized = s.toLowerCase();
      if (normalized === 'present' || normalized === 'late') {
        presentWeight += 1;
      } else if (normalized === 'half-day') {
        presentWeight += 0.5;
      }
    });

    const rate = totalDays > 0 ? (presentWeight / totalDays) * 100 : 100;

    if (rate < 75) {
      this.warningFlag = true;

      // Create notification if none exists for today
      const Notification = mongoose.model('Notification');
      const Course = mongoose.model('Course');
      const course = await Course.findById(this.classId);

      const title = 'Low Attendance Warning ⚠️';
      const message = `Your monthly attendance for "${course?.title || 'Class'}" has dropped to ${rate.toFixed(1)}%, which is below the 75% requirement.`;

      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const existingNotif = await Notification.findOne({
        recipient: this.studentId,
        title,
        createdAt: { $gte: startOfToday }
      });

      if (!existingNotif) {
        await Notification.create({
          recipient: this.studentId,
          title,
          message,
          type: 'warning',
          section: 'course',
          priority: 'high',
          courseName: course?.title || 'Class'
        });
      }
    } else {
      this.warningFlag = false;
    }

    next();
  } catch (err) {
    console.error('Error in Mongoose pre-save attendance hook:', err.message);
    next();
  }
});

// Auto-migration to drop obsolete indexes
mongoose.connection.on('connected', async () => {
  try {
    const db = mongoose.connection.db;
    const collections = await db.listCollections({ name: 'attendances' }).toArray();
    if (collections.length > 0) {
      const indexes = await db.collection('attendances').indexes();
      const hasOldIndex = indexes.some(idx => idx.name === 'liveClassId_1_studentId_1');
      if (hasOldIndex) {
        await db.collection('attendances').dropIndex('liveClassId_1_studentId_1');
        console.log('✅ Dropped obsolete unique index: liveClassId_1_studentId_1');
      }
    }
  } catch (err) {
    console.error('Error handling obsolete index migration:', err.message);
  }
});

const Attendance = mongoose.model('Attendance', attendanceSchema);

export default Attendance;
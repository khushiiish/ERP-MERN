import mongoose from 'mongoose';

const enrollmentSchema = new mongoose.Schema({
  studentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  courseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course'
  },
  batchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Batch'
  },
  teacherId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  paymentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Payment'
  },
  enrollmentDate: {
    type: Date,
    default: Date.now
  },
  progress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  completedVideos: [{
    type: mongoose.Schema.Types.ObjectId
  }],
  lastAccessedDate: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['pending', 'active', 'completed', 'expired'],
    default: 'active'
  },
  expiryDate: {
    type: Date
  }
}, {
  timestamps: true
});

// Drop obsolete unique indices on server start if any exist
mongoose.connection.on('connected', async () => {
  try {
    const db = mongoose.connection.db;
    const collections = await db.listCollections({ name: 'enrollments' }).toArray();
    if (collections.length > 0) {
      const indexes = await db.collection('enrollments').indexes();
      const hasOldIndex = indexes.some(idx => idx.name === 'studentId_1_courseId_1');
      if (hasOldIndex) {
        await db.collection('enrollments').dropIndex('studentId_1_courseId_1');
        console.log('✅ Dropped obsolete unique index studentId_1_courseId_1');
      }
    }
  } catch (err) {
    console.error('Error handling obsolete enrollment index:', err.message);
  }
});

// Compound index to prevent duplicate course enrollments
enrollmentSchema.index(
  { studentId: 1, courseId: 1 },
  { 
    unique: true,
    partialFilterExpression: { courseId: { $exists: true } }
  }
);

// Compound index to prevent duplicate batch enrollments
enrollmentSchema.index(
  { studentId: 1, batchId: 1 },
  { 
    unique: true,
    partialFilterExpression: { batchId: { $exists: true } }
  }
);

const Enrollment = mongoose.model('Enrollment', enrollmentSchema);

export default Enrollment;

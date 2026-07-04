import mongoose from 'mongoose';

const batchSchema = new mongoose.Schema({
  batchName: {
    type: String,
    required: [true, 'Please provide a batch name'],
    unique: true,
    trim: true
  },
  name: {
    type: String,
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  teacherId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  enrolledStudents: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  pendingRequests: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  teachers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  students: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  courses: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course'
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

// Pre-save hook to maintain legacy support for name, teachers, and students
batchSchema.pre('save', function (next) {
  if (this.batchName) {
    this.name = this.batchName;
  }
  if (this.teacherId && (!this.teachers || !this.teachers.includes(this.teacherId))) {
    this.teachers = [this.teacherId];
  }
  if (this.enrolledStudents) {
    this.students = this.enrolledStudents;
  }
  next();
});

const Batch = mongoose.model('Batch', batchSchema);

export default Batch;

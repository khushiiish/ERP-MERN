import Batch from '../models/Batch.js';
import User from '../models/User.js';
import Course from '../models/Course.js';
import mongoose from 'mongoose';
import Enrollment from '../models/Enrollment.js';
import Assignment from '../models/Assignment.js';
import Submission from '../models/Submission.js';
import Quiz from '../models/Quiz.js';
import QuizAttempt from '../models/QuizAttempt.js';

// Helper to sync batch course enrollments for all students in the batch
const syncBatchEnrollments = async (batch) => {
  try {
    if (!batch.students || batch.students.length === 0 || !batch.courses || batch.courses.length === 0) {
      return;
    }
    
    // Create an enrollment for every student and course in the batch if it doesn't exist
    for (const studentId of batch.students) {
      for (const courseId of batch.courses) {
        await Enrollment.findOneAndUpdate(
          { studentId, courseId },
          { 
            $setOnInsert: { 
              studentId, 
              courseId,
              status: 'active',
              progress: 0,
              completedVideos: [],
              enrollmentDate: new Date()
            } 
          },
          { upsert: true, new: true }
        );
      }
    }
  } catch (error) {
    console.error('Error syncing batch enrollments:', error.message);
  }
};

// ==========================================
// ADMIN BATCH MANAGEMENT
// ==========================================

// @desc    Create a batch
// @route   POST /api/batches
// @access  Private (Admin)
export const createBatch = async (req, res) => {
  try {
    const { name, description, teachers, students, courses } = req.body;

    if (!name) {
      return res.status(400).json({
        status: 'error',
        message: 'Please provide a batch name'
      });
    }

    const existingBatch = await Batch.findOne({ name });
    if (existingBatch) {
      return res.status(400).json({
        status: 'error',
        message: 'A batch with this name already exists'
      });
    }

    const assignedTeachers = teachers || [];
    if (req.user.role === 'teacher' && assignedTeachers.length === 0) {
      assignedTeachers.push(req.user.id);
    }

    const batch = await Batch.create({
      name,
      description,
      teachers: assignedTeachers,
      students: students || [],
      courses: courses || [],
      teacherId: assignedTeachers[0] || req.user.id,
      createdBy: req.user.id
    });

    // Sync enrollments in the background
    await syncBatchEnrollments(batch);

    res.status(201).json({
      status: 'success',
      data: { batch }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get all batches
// @route   GET /api/batches
// @access  Private (Admin, Teacher)
export const getAllBatches = async (req, res) => {
  try {
    let query = {};
    
    // If teacher, only return their assigned batches
    if (req.user.role === 'teacher') {
      query.teachers = req.user.id;
    }

    const batches = await Batch.find(query)
      .populate('teachers', 'name email phone')
      .populate('students', 'name email phone')
      .populate('courses', 'title category instructor')
      .sort({ createdAt: -1 });

    res.status(200).json({
      status: 'success',
      results: batches.length,
      data: { batches }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get single batch details
// @route   GET /api/batches/:id
// @access  Private (Admin, Teacher, Student)
export const getBatchById = async (req, res) => {
  try {
    const batch = await Batch.findById(req.params.id)
      .populate('teachers', 'name email phone')
      .populate('students', 'name email phone')
      .populate('enrolledStudents', 'name email phone')
      .populate('pendingRequests', 'name email phone')
      .populate('courses', 'title description thumbnail duration instructor category');

    if (!batch) {
      return res.status(404).json({
        status: 'error',
        message: 'Batch not found'
      });
    }

    // Role check: Teachers and Students must belong to this batch
    if (req.user.role === 'teacher' && batch.teacherId?.toString() !== req.user.id && !batch.teachers.some(t => t._id.toString() === req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not authorized to view this batch'
      });
    }

    if (req.user.role === 'student' && !batch.enrolledStudents.some(s => s._id.toString() === req.user.id) && !batch.students.some(s => s._id.toString() === req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not authorized to view this batch'
      });
    }

    let pendingApprovals = [];
    if (req.user.role === 'teacher' || req.user.role === 'admin') {
      const enrollments = await Enrollment.find({
        batchId: batch._id,
        status: 'pending'
      });
      
      const enrollMap = {};
      enrollments.forEach(e => {
        enrollMap[e.studentId.toString()] = e._id;
      });

      pendingApprovals = (batch.pendingRequests || []).map(student => {
        if (!student) return null;
        return {
          enrollmentId: enrollMap[student._id.toString()] || student._id,
          studentId: student._id,
          name: student.name,
          email: student.email,
          phone: student.phone,
          requestedAt: student.createdAt || new Date()
        };
      }).filter(Boolean);
    }

    res.status(200).json({
      status: 'success',
      data: { 
        batch,
        pendingApprovals
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Update a batch
// @route   PUT /api/batches/:id
// @access  Private (Admin)
export const updateBatch = async (req, res) => {
  try {
    const { name, description, teachers, students, courses } = req.body;

    let batch = await Batch.findById(req.params.id);

    if (!batch) {
      return res.status(404).json({
        status: 'error',
        message: 'Batch not found'
      });
    }

    // Prevent name duplicates when changing batch name
    if (name && name !== batch.name) {
      const nameExists = await Batch.findOne({ name });
      if (nameExists) {
        return res.status(400).json({
          status: 'error',
          message: 'A batch with this name already exists'
        });
      }
    }

    batch.name = name || batch.name;
    batch.description = description !== undefined ? description : batch.description;
    batch.teachers = teachers || batch.teachers;
    batch.students = students || batch.students;
    batch.courses = courses || batch.courses;

    await batch.save();
    
    // Sync enrollments
    await syncBatchEnrollments(batch);

    // Populate returned data
    batch = await batch.populate([
      { path: 'teachers', select: 'name email phone' },
      { path: 'students', select: 'name email phone' },
      { path: 'courses', select: 'title category instructor' }
    ]);

    res.status(200).json({
      status: 'success',
      data: { batch }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Delete a batch
// @route   DELETE /api/batches/:id
// @access  Private (Admin)
export const deleteBatch = async (req, res) => {
  try {
    const batch = await Batch.findByIdAndDelete(req.params.id);

    if (!batch) {
      return res.status(404).json({
        status: 'error',
        message: 'Batch not found'
      });
    }

    res.status(200).json({
      status: 'success',
      message: 'Batch removed successfully'
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get user lists for select inputs (students & teachers)
// @route   GET /api/batches/users/list
// @access  Private (Admin)
export const getBatchUsersList = async (req, res) => {
  try {
    const teachers = await User.find({ role: 'teacher', approvalStatus: 'approved' }, 'name email');
    const students = await User.find({ role: 'student', approvalStatus: 'approved' }, 'name email');
    const courses = await Course.find({ isPublished: true }, 'title category');

    res.status(200).json({
      status: 'success',
      data: {
        teachers,
        students,
        courses
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};


// ==========================================
// COURSE MANAGEMENT INSIDE BATCH
// ==========================================

// @desc    Create a course inside a batch
// @route   POST /api/batches/:batchId/courses
// @access  Private (Teacher, Admin)
export const createCourseInBatch = async (req, res) => {
  try {
    const { batchId } = req.params;
    const { title, description, category, price, duration, level, language } = req.body;

    const batch = await Batch.findById(batchId);
    if (!batch) {
      return res.status(404).json({
        status: 'error',
        message: 'Batch not found'
      });
    }

    // Role check: Teachers must belong to the batch
    if (req.user.role === 'teacher' && !batch.teachers.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not assigned to this batch'
      });
    }

    // Create course
    const course = await Course.create({
      title,
      description,
      category,
      price: price || 0,
      duration: duration || '3 months',
      level: level || 'Beginner',
      language: language || 'English',
      instructor: req.user.role === 'teacher' ? req.user.name : 'Admin',
      thumbnail: {
        url: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=500&auto=format&fit=crop'
      },
      isPublished: true
    });

    // Add course to batch
    batch.courses.push(course._id);
    await batch.save();

    // Sync student enrollments for this new course
    await syncBatchEnrollments(batch);

    res.status(201).json({
      status: 'success',
      data: { course }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};


// ==========================================
// ASSIGNMENT FLOW
// ==========================================

// @desc    Create a batch/course assignment
// @route   POST /api/batches/assignments
// @access  Private (Teacher, Admin)
export const createAssignment = async (req, res) => {
  try {
    const { title, description, dueDate, courseId, batchId, attachments } = req.body;

    if (!title || !description || !dueDate || !courseId || !batchId) {
      return res.status(400).json({
        status: 'error',
        message: 'Please fill in all required fields'
      });
    }

    const batch = await Batch.findById(batchId);
    if (!batch) {
      return res.status(404).json({
        status: 'error',
        message: 'Batch not found'
      });
    }

    // Check if teacher is assigned to batch
    if (req.user.role === 'teacher' && !batch.teachers.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not authorized to create assignments for this batch'
      });
    }

    const assignment = await Assignment.create({
      title,
      description,
      dueDate,
      courseId,
      batchId,
      attachments: attachments || [],
      createdBy: req.user.id
    });

    res.status(201).json({
      status: 'success',
      data: { assignment }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get assignments for a batch
// @route   GET /api/batches/:batchId/assignments
// @access  Private (Teacher, Student, Admin)
export const getBatchAssignments = async (req, res) => {
  try {
    const { batchId } = req.params;
    const batch = await Batch.findById(batchId);
    
    if (!batch) {
      return res.status(404).json({
        status: 'error',
        message: 'Batch not found'
      });
    }

    // Check authorization
    if (req.user.role === 'teacher' && !batch.teachers.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not assigned to this batch'
      });
    }
    if (req.user.role === 'student' && !batch.students.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not assigned to this batch'
      });
    }

    const assignments = await Assignment.find({ batchId })
      .populate('courseId', 'title')
      .populate('createdBy', 'name')
      .sort({ dueDate: 1 });

    // If student, attach submission status for each assignment
    let result = assignments;
    if (req.user.role === 'student') {
      const submissions = await Submission.find({ studentId: req.user.id, assignmentId: { $in: assignments.map(a => a._id) } });
      
      result = assignments.map(a => {
        const sub = submissions.find(s => s.assignmentId.toString() === a._id.toString());
        const plainA = a.toObject();
        plainA.submission = sub || null;
        plainA.isOverdue = new Date() > new Date(a.dueDate) && !sub;
        return plainA;
      });
    }

    res.status(200).json({
      status: 'success',
      results: result.length,
      data: { assignments: result }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Submit an assignment
// @route   POST /api/batches/assignments/:assignmentId/submit
// @access  Private (Student)
export const submitAssignment = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    const { content, attachments } = req.body;

    const assignment = await Assignment.findById(assignmentId);
    if (!assignment) {
      return res.status(404).json({
        status: 'error',
        message: 'Assignment not found'
      });
    }

    // Verify student is in batch
    const batch = await Batch.findById(assignment.batchId);
    if (!batch || !batch.students.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not authorized to submit for this assignment'
      });
    }

    // Check due date
    if (new Date() > new Date(assignment.dueDate)) {
      return res.status(400).json({
        status: 'error',
        message: 'Assignment deadline has passed. Cannot submit.'
      });
    }

    // Check if already submitted
    const existingSubmission = await Submission.findOne({ assignmentId, studentId: req.user.id });
    if (existingSubmission) {
      return res.status(400).json({
        status: 'error',
        message: 'You have already submitted this assignment'
      });
    }

    const submission = await Submission.create({
      assignmentId,
      studentId: req.user.id,
      content: content || '',
      attachments: attachments || [],
      status: 'submitted'
    });

    res.status(201).json({
      status: 'success',
      data: { submission }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get submissions for an assignment
// @route   GET /api/batches/assignments/:assignmentId/submissions
// @access  Private (Teacher, Admin)
export const getAssignmentSubmissions = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    const assignment = await Assignment.findById(assignmentId);
    if (!assignment) {
      return res.status(404).json({
        status: 'error',
        message: 'Assignment not found'
      });
    }

    // Check role/batch matching
    const batch = await Batch.findById(assignment.batchId);
    if (req.user.role === 'teacher' && !batch.teachers.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not authorized to view submissions for this batch'
      });
    }

    const submissions = await Submission.find({ assignmentId })
      .populate('studentId', 'name email phone')
      .sort({ submittedAt: -1 });

    res.status(200).json({
      status: 'success',
      results: submissions.length,
      data: { submissions }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Grade submission
// @route   POST /api/batches/assignments/submissions/:submissionId/grade
// @access  Private (Teacher)
export const gradeSubmission = async (req, res) => {
  try {
    const { submissionId } = req.params;
    const { grade, feedback } = req.body;

    const submission = await Submission.findById(submissionId).populate('assignmentId');
    if (!submission) {
      return res.status(404).json({
        status: 'error',
        message: 'Submission not found'
      });
    }

    // Auth check
    const batch = await Batch.findById(submission.assignmentId.batchId);
    if (!batch.teachers.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not authorized to grade this submission'
      });
    }

    submission.grade = grade;
    submission.feedback = feedback || '';
    submission.status = 'graded';
    await submission.save();

    res.status(200).json({
      status: 'success',
      data: { submission }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};


// ==========================================
// QUIZ FLOW
// ==========================================

// @desc    Create a batch/course quiz
// @route   POST /api/batches/quizzes
// @access  Private (Teacher, Admin)
export const createQuiz = async (req, res) => {
  try {
    const { title, description, courseId, batchId, dueDate, duration, questions } = req.body;

    if (!title || !courseId || !batchId || !dueDate || !questions || questions.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Please fill in all required fields'
      });
    }

    const batch = await Batch.findById(batchId);
    if (!batch) {
      return res.status(404).json({
        status: 'error',
        message: 'Batch not found'
      });
    }

    // Auth check
    if (req.user.role === 'teacher' && !batch.teachers.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not authorized to create quizzes for this batch'
      });
    }

    const quiz = await Quiz.create({
      title,
      description: description || '',
      courseId,
      batchId,
      dueDate,
      duration: duration || 30,
      questions,
      createdBy: req.user.id
    });

    res.status(201).json({
      status: 'success',
      data: { quiz }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get quizzes for a batch
// @route   GET /api/batches/:batchId/quizzes
// @access  Private (Teacher, Student, Admin)
export const getBatchQuizzes = async (req, res) => {
  try {
    const { batchId } = req.params;
    const batch = await Batch.findById(batchId);
    if (!batch) {
      return res.status(404).json({
        status: 'error',
        message: 'Batch not found'
      });
    }

    // Auth check
    if (req.user.role === 'teacher' && !batch.teachers.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not assigned to this batch'
      });
    }
    if (req.user.role === 'student' && !batch.students.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not assigned to this batch'
      });
    }

    const quizzes = await Quiz.find({ batchId })
      .populate('courseId', 'title')
      .populate('createdBy', 'name')
      .sort({ dueDate: 1 });

    // If student, attach attempt status and score, and hide correct answers unless attempted or overdue
    let result = quizzes;
    if (req.user.role === 'student') {
      const attempts = await QuizAttempt.find({ studentId: req.user.id, quizId: { $in: quizzes.map(q => q._id) } });

      result = quizzes.map(q => {
        const attempt = attempts.find(att => att.quizId.toString() === q._id.toString());
        const plainQ = q.toObject();
        plainQ.attempt = attempt || null;
        plainQ.isOverdue = new Date() > new Date(q.dueDate) && !attempt;
        
        // Hide correct option index if not attempted yet and still before deadline
        if (!attempt && new Date() < new Date(q.dueDate)) {
          plainQ.questions = plainQ.questions.map(quest => {
            const { correctOptionIndex, ...rest } = quest;
            return rest;
          });
        }
        return plainQ;
      });
    }

    res.status(200).json({
      status: 'success',
      results: result.length,
      data: { quizzes: result }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Attempt/submit quiz responses
// @route   POST /api/batches/quizzes/:quizId/attempt
// @access  Private (Student)
export const attemptQuiz = async (req, res) => {
  try {
    const { quizId } = req.params;
    const { answers } = req.body; // Array of selected option indices corresponding to questions

    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return res.status(404).json({
        status: 'error',
        message: 'Quiz not found'
      });
    }

    // Verify student is in batch
    const batch = await Batch.findById(quiz.batchId);
    if (!batch || !batch.students.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not authorized to attempt this quiz'
      });
    }

    // Check if already attempted
    const existingAttempt = await QuizAttempt.findOne({ quizId, studentId: req.user.id });
    if (existingAttempt) {
      return res.status(400).json({
        status: 'error',
        message: 'You have already attempted this quiz'
      });
    }

    // Calculate score
    let score = 0;
    let totalPoints = 0;

    quiz.questions.forEach((question, idx) => {
      const studentAnswer = answers[idx];
      const correctOption = question.correctOptionIndex;
      totalPoints += question.points || 1;

      if (studentAnswer === correctOption) {
        score += question.points || 1;
      }
    });

    const attempt = await QuizAttempt.create({
      quizId,
      studentId: req.user.id,
      answers,
      score,
      totalPoints,
      status: 'completed'
    });

    res.status(201).json({
      status: 'success',
      data: { attempt, quiz }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get attempts for a quiz
// @route   GET /api/batches/quizzes/:quizId/attempts
// @access  Private (Teacher, Admin)
export const getQuizAttempts = async (req, res) => {
  try {
    const { quizId } = req.params;
    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return res.status(404).json({
        status: 'error',
        message: 'Quiz not found'
      });
    }

    // Check role/batch matching
    const batch = await Batch.findById(quiz.batchId);
    if (req.user.role === 'teacher' && !batch.teachers.includes(req.user.id)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not authorized to view attempts for this batch'
      });
    }

    const attempts = await QuizAttempt.find({ quizId })
      .populate('studentId', 'name email phone')
      .sort({ score: -1 });

    res.status(200).json({
      status: 'success',
      results: attempts.length,
      data: { attempts }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};


// ==========================================
// STUDENT BATCH INFO
// ==========================================

// @desc    Get student's active batch details
// @route   GET /api/batches/student/my-batch
// @access  Private (Student)
export const getStudentBatch = async (req, res) => {
  try {
    const batch = await Batch.findOne({ students: req.user.id })
      .populate('teachers', 'name email avatar')
      .populate('courses', 'title description instructor category duration level thumbnail');

    if (!batch) {
      return res.status(200).json({
        status: 'success',
        data: { batch: null }
      });
    }

    res.status(200).json({
      status: 'success',
      data: { batch }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};


// ==========================================
// PARENT BATCH & PROGRESS INFO
// ==========================================

// @desc    Get progress tracking of a child
// @route   GET /api/batches/parent/student-progress/:studentId
// @access  Private (Parent)
export const getParentStudentProgress = async (req, res) => {
  try {
    const { studentId } = req.params;

    // Verify parent is linked to this student
    if (req.user.role === 'parent' && req.user.parentInfo?.studentId?.toString() !== studentId) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not authorized to view this student\'s progress'
      });
    }

    const studentBatch = await Batch.findOne({ students: studentId })
      .populate('courses', 'title');

    const enrollments = await Enrollment.find({ studentId })
      .populate('courseId', 'title instructor category');

    const assignmentsCount = await Assignment.countDocuments({ batchId: studentBatch?._id });
    const submissions = await Submission.find({ studentId });
    const quizzesCount = await Quiz.countDocuments({ batchId: studentBatch?._id });
    const quizAttempts = await QuizAttempt.find({ studentId });

    res.status(200).json({
      status: 'success',
      data: {
        batch: studentBatch ? { _id: studentBatch._id, name: studentBatch.name } : null,
        enrollments,
        stats: {
          assignments: {
            total: assignmentsCount,
            submitted: submissions.length,
            graded: submissions.filter(s => s.status === 'graded').length
          },
          quizzes: {
            total: quizzesCount,
            attempted: quizAttempts.length,
            avgScore: quizAttempts.length > 0 ? (quizAttempts.reduce((acc, curr) => acc + (curr.score / curr.totalPoints), 0) / quizAttempts.length) * 100 : 0
          }
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Approve student enrollment request
// @route   PATCH /api/batches/enrollments/:id/approve
// @access  Private (Teacher/Admin)
export const approveEnrollment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const enrollment = await Enrollment.findById(req.params.id);
    if (!enrollment) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        status: 'error',
        message: 'Enrollment request not found'
      });
    }

    if (enrollment.status !== 'pending') {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        status: 'error',
        message: 'Enrollment is already processed'
      });
    }

    // Update enrollment status to active
    enrollment.status = 'active';
    await enrollment.save({ session });

    // Add student to the batch and update pendingRequests/enrolledStudents
    const batch = await Batch.findById(enrollment.batchId);
    if (batch) {
      // Remove student from pendingRequests
      batch.pendingRequests = (batch.pendingRequests || []).filter(
        id => id.toString() !== enrollment.studentId.toString()
      );
            // Add student to enrolledStudents
      if (!batch.enrolledStudents.some(id => id.toString() === enrollment.studentId.toString())) {
        batch.enrolledStudents.push(enrollment.studentId);
      }

      // Legacy support updates
      if (!batch.students.some(id => id.toString() === enrollment.studentId.toString())) {
        batch.students.push(enrollment.studentId);
      }

      await batch.save({ session });
      await syncBatchEnrollments(batch);
    }

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      success: true,
      status: 'success',
      message: 'Student enrollment approved and synced successfully.',
      data: enrollment
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Create a batch from teacher dashboard
// @route   POST /api/batches/create
// @access  Private (Teacher/Admin)
export const createBatchFromTeacher = async (req, res) => {
  try {
    const { batchName, description, courses } = req.body;

    if (!batchName) {
      return res.status(400).json({
        success: false,
        status: 'error',
        message: 'Please provide a batch name'
      });
    }

    const existingBatch = await Batch.findOne({ batchName });
    if (existingBatch) {
      return res.status(400).json({
        success: false,
        status: 'error',
        message: 'A batch with this name already exists'
      });
    }

    const batch = await Batch.create({
      batchName,
      name: batchName,
      description,
      teachers: [req.user.id],
      teacherId: req.user.id,
      students: [],
      enrolledStudents: [],
      pendingRequests: [],
      courses: courses || [],
      createdBy: req.user.id
    });

    res.status(201).json({
      success: true,
      status: 'success',
      data: { batch }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      status: 'error',
      message: error.message
    });
  }
};

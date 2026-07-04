import express from 'express';
import {
  createBatch,
  getAllBatches,
  getBatchById,
  updateBatch,
  deleteBatch,
  getBatchUsersList,
  createCourseInBatch,
  createAssignment,
  getBatchAssignments,
  submitAssignment,
  getAssignmentSubmissions,
  gradeSubmission,
  createQuiz,
  getBatchQuizzes,
  attemptQuiz,
  getQuizAttempts,
  getStudentBatch,
  getParentStudentProgress,
  approveEnrollment,
  createBatchFromTeacher
} from '../controllers/batchController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// All batch routes require authentication
router.use(protect);

router.post('/create', authorize('teacher', 'admin'), createBatchFromTeacher);

// Student batch routes (must be defined BEFORE /:id to prevent route shadowing)
router.get('/student/my-batch', authorize('student'), getStudentBatch);

// Parent batch routes
router.get('/parent/student-progress/:studentId', authorize('parent'), getParentStudentProgress);

// Common list endpoint for admin
router.get('/users/list', authorize('admin'), getBatchUsersList);

// Assignment routes
router.post('/assignments', authorize('teacher', 'admin'), createAssignment);
router.get('/:batchId/assignments', authorize('teacher', 'student', 'admin'), getBatchAssignments);
router.post('/assignments/:assignmentId/submit', authorize('student'), submitAssignment);
router.get('/assignments/:assignmentId/submissions', authorize('teacher', 'admin'), getAssignmentSubmissions);
router.post('/assignments/submissions/:submissionId/grade', authorize('teacher'), gradeSubmission);

// Quiz routes
router.post('/quizzes', authorize('teacher', 'admin'), createQuiz);
router.get('/:batchId/quizzes', authorize('teacher', 'student', 'admin'), getBatchQuizzes);
router.post('/quizzes/:quizId/attempt', authorize('student'), attemptQuiz);
router.get('/quizzes/:quizId/attempts', authorize('teacher', 'admin'), getQuizAttempts);

// Base Batch CRUD routes
router.post('/', authorize('admin', 'teacher'), createBatch);
router.get('/', authorize('admin', 'teacher'), getAllBatches);
router.get('/:id', authorize('admin', 'teacher', 'student'), getBatchById);
router.put('/:id', authorize('admin'), updateBatch);
router.delete('/:id', authorize('admin'), deleteBatch);

// Enrollment Approval route
router.patch('/enrollments/:id/approve', authorize('teacher', 'admin'), approveEnrollment);

// Course inside batch management
router.post('/:batchId/courses', authorize('teacher', 'admin'), createCourseInBatch);

export default router;

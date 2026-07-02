import express from 'express';
import {
  getTeacherDashboard,
  getTeacherCourses,
  getTeacherStudents,
  getStudentProgress,
  getTeacherBatches,
  getTeacherSchedule,
  getTeacherLiveClasses,
  createLiveClass,
  updateLiveClassStatus,
  deleteLiveClass,
  getPendingEnrollments,
  createTeacherBatch,
  getTeacherSubBatches,
  createTeacherSubBatch
} from '../controllers/teacherController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// Protect all routes
router.use(protect);
router.use(authorize('teacher'));

// Dashboard
router.get('/dashboard', getTeacherDashboard);

// Courses
router.get('/courses', getTeacherCourses);

// Students
router.get('/students', getTeacherStudents);
router.get('/student/:studentId/progress', getStudentProgress);

// Batches
router.get('/batches', getTeacherBatches);
router.post('/batches', createTeacherBatch);
router.get('/batches/:batchId/modules', getTeacherSubBatches);
router.post('/batches/:batchId/modules', createTeacherSubBatch);
router.get('/approvals', getPendingEnrollments);

// Schedule
router.get('/schedule', getTeacherSchedule);

// Live Classes
router.get('/live-classes', getTeacherLiveClasses);
router.post('/live-classes', createLiveClass);
router.patch('/live-classes/:id/status', updateLiveClassStatus);
router.delete('/live-classes/:id', deleteLiveClass);

export default router;

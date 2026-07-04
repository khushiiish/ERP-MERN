import express from 'express';
import { protect, authorize } from '../middleware/auth.js';
import {
  submitAttendance,
  updateAttendance,
  getClassDayAttendance,
  getMonthlySummary,
  getStudentLogs
} from '../controllers/attendanceController.js';

const router = express.Router();

// All routes under this router require authentication
router.use(protect);

// Read routes (accessible to all roles, with internal scoping logic)
router.get('/class-day', getClassDayAttendance);
router.get('/monthly-summary', getMonthlySummary);
router.get('/student-logs', getStudentLogs);

// Write routes (restricted to teachers and admins only)
router.post('/submit', authorize('teacher', 'admin'), submitAttendance);
router.put('/update', authorize('teacher', 'admin'), updateAttendance);

export default router;

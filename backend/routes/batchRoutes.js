import express from 'express';
import { protect, authorize } from '../middleware/auth.js';
import { getAvailableBatches, requestBatchEnrollment } from '../controllers/studentController.js';

const router = express.Router();

// Protect all routes under /api/batches
router.use(protect);
router.use(authorize('student'));

router.get('/', getAvailableBatches);
router.post('/:batchId/enroll', requestBatchEnrollment);

export default router;

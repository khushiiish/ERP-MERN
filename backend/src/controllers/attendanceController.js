import mongoose from 'mongoose';
import Attendance from '../models/Attendance.js';
import Enrollment from '../models/Enrollment.js';
import User from '../models/User.js';
import Batch from '../models/Batch.js';

// Helper to normalize date to YYYY-MM-DD UTC midnight
const normalizeDate = (val) => {
  if (!val) return val;
  const d = new Date(val);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
};

// @desc    Submit mass classroom attendance
// @route   POST /api/attendance/submit
// @access  Private (Teacher/Admin)
export const submitAttendance = async (req, res) => {
  try {
    const { classId, date, records } = req.body;

    if (!classId || !date || !Array.isArray(records)) {
      return res.status(400).json({
        status: 'error',
        message: 'Please provide classId, date, and student records array.'
      });
    }

    const normalizedDate = normalizeDate(date);

    // Save/upsert records concurrently to trigger pre-save validation/hooks
    const savePromises = records.map(async (rec) => {
      let attendance = await Attendance.findOne({
        date: normalizedDate,
        classId,
        studentId: rec.studentId
      });

      if (attendance) {
        attendance.status = rec.status;
      } else {
        attendance = new Attendance({
          date: normalizedDate,
          classId,
          studentId: rec.studentId,
          status: rec.status
        });
      }

      return attendance.save();
    });

    const results = await Promise.all(savePromises);

    res.status(201).json({
      status: 'success',
      message: 'Attendance submitted successfully.',
      count: results.length,
      data: results
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Update/override single student attendance record
// @route   PUT /api/attendance/update
// @access  Private (Teacher/Admin)
export const updateAttendance = async (req, res) => {
  try {
    const { classId, date, studentId, status } = req.body;

    if (!classId || !date || !studentId || !status) {
      return res.status(400).json({
        status: 'error',
        message: 'Please provide classId, date, studentId, and status.'
      });
    }

    const normalizedDate = normalizeDate(date);

    let attendance = await Attendance.findOne({
      date: normalizedDate,
      classId,
      studentId
    });

    if (attendance) {
      attendance.status = status;
    } else {
      attendance = new Attendance({
        date: normalizedDate,
        classId,
        studentId,
        status
      });
    }

    await attendance.save();

    res.status(200).json({
      status: 'success',
      message: 'Attendance record updated successfully.',
      data: attendance
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get day-wise attendance for a class
// @route   GET /api/attendance/class-day
// @access  Private (Student/Parent/Teacher/Admin)
export const getClassDayAttendance = async (req, res) => {
  try {
    const { classId, date } = req.query;

    if (!classId || !date) {
      return res.status(400).json({
        status: 'error',
        message: 'Please provide classId and date query parameters.'
      });
    }

    const normalizedDate = normalizeDate(date);

    // Fetch all student enrollments in the course or batch
    let students = [];
    const batch = await Batch.findById(classId).populate('enrolledStudents', 'name email');
    if (batch) {
      students = batch.enrolledStudents || [];
    } else {
      const enrollments = await Enrollment.find({ courseId: classId }).populate('studentId', 'name email');
      students = enrollments.map(e => e.studentId).filter(Boolean);
    }

    // Fetch existing attendance logs
    const logs = await Attendance.find({ classId, date: normalizedDate });
    const logMap = {};
    logs.forEach(log => {
      logMap[log.studentId.toString()] = {
        status: log.status,
        warningFlag: log.warningFlag
      };
    });

    // Merge students with their attendance status, enforcing parent-student scoping limits
    const records = students.map(student => {
      const studentStrId = student._id.toString();

      // Scoping check for student role
      if (req.user.role === 'student' && req.user.id !== studentStrId) {
        return null;
      }

      // Scoping check for parent role
      if (req.user.role === 'parent') {
        const childId = req.user.parentInfo?.studentId?.toString();
        if (childId !== studentStrId) {
          return null;
        }
      }

      const log = logMap[studentStrId] || { status: 'Absent', warningFlag: false };
      return {
        studentId: student._id,
        studentName: student.name,
        studentEmail: student.email,
        status: log.status,
        warningFlag: log.warningFlag
      };
    }).filter(Boolean);

    res.status(200).json({
      status: 'success',
      data: {
        date: normalizedDate,
        classId,
        records
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get aggregated monthly summary
// @route   GET /api/attendance/monthly-summary
// @access  Private (Student/Parent/Teacher/Admin)
export const getMonthlySummary = async (req, res) => {
  try {
    const { classId, month } = req.query; // month in format YYYY-MM

    if (!classId || !month) {
      return res.status(400).json({
        status: 'error',
        message: 'Please provide classId and month (YYYY-MM).'
      });
    }

    const [yearStr, monthStr] = month.split('-');
    const year = parseInt(yearStr);
    const m = parseInt(monthStr);

    const startOfMonth = new Date(Date.UTC(year, m - 1, 1));
    const endOfMonth = new Date(Date.UTC(year, m, 0, 23, 59, 59, 999));

    const matchQuery = {
      classId: new mongoose.Types.ObjectId(classId),
      date: { $gte: startOfMonth, $lte: endOfMonth }
    };

    // Scoping constraints for non-teachers/non-admins
    if (req.user.role === 'student') {
      matchQuery.studentId = new mongoose.Types.ObjectId(req.user.id);
    } else if (req.user.role === 'parent') {
      const childId = req.user.parentInfo?.studentId;
      if (!childId) {
        return res.status(404).json({
          status: 'error',
          message: 'No student linked to this parent account.'
        });
      }
      matchQuery.studentId = new mongoose.Types.ObjectId(childId);
    }

    // Run aggregation to calculate working days, presence, and rates
    const summary = await Attendance.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: '$studentId',
          totalDays: { $sum: 1 },
          presentCount: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $eq: ['$status', 'Present'] },
                    { $eq: ['$status', 'present'] },
                    { $eq: ['$status', 'Late'] }
                  ]
                },
                1,
                { $cond: [{ $eq: ['$status', 'Half-Day'] }, 0.5, 0] }
              ]
            }
          },
          absentCount: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $eq: ['$status', 'Absent'] },
                    { $eq: ['$status', 'absent'] }
                  ]
                },
                1,
                { $cond: [{ $eq: ['$status', 'Half-Day'] }, 0.5, 0] }
              ]
            }
          },
          lateCount: {
            $sum: { $cond: [{ $eq: ['$status', 'Late'] }, 1, 0] }
          },
          halfDayCount: {
            $sum: { $cond: [{ $eq: ['$status', 'Half-Day'] }, 1, 0] }
          }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'student'
        }
      },
      { $unwind: '$student' },
      {
        $project: {
          _id: 0,
          studentId: '$_id',
          studentName: '$student.name',
          studentEmail: '$student.email',
          totalWorkingDays: '$totalDays',
          daysPresent: '$presentCount',
          daysAbsent: '$absentCount',
          daysLate: '$lateCount',
          daysHalfDay: '$halfDayCount',
          attendancePercentage: {
            $cond: [
              { $eq: ['$totalDays', 0] },
              100,
              { $round: [{ $multiply: [{ $divide: ['$presentCount', '$totalDays'] }, 100] }, 1] }
            ]
          }
        }
      }
    ]);

    // If student/parent is requesting but has no logs yet, return empty summary structure
    if (summary.length === 0 && (req.user.role === 'student' || req.user.role === 'parent')) {
      const targetStudentId = req.user.role === 'student' ? req.user.id : req.user.parentInfo.studentId;
      const studentUser = await User.findById(targetStudentId);
      if (studentUser) {
        return res.status(200).json({
          status: 'success',
          data: [{
            studentId: studentUser._id,
            studentName: studentUser.name,
            studentEmail: studentUser.email,
            totalWorkingDays: 0,
            daysPresent: 0,
            daysAbsent: 0,
            daysLate: 0,
            daysHalfDay: 0,
            attendancePercentage: 100
          }]
        });
      }
    }

    res.status(200).json({
      status: 'success',
      data: summary
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get student daily logs for a class and month
// @route   GET /api/attendance/student-logs
// @access  Private (Student/Parent/Teacher/Admin)
export const getStudentLogs = async (req, res) => {
  try {
    const { classId, month } = req.query;

    if (!classId || !month) {
      return res.status(400).json({
        status: 'error',
        message: 'Please provide classId and month (YYYY-MM).'
      });
    }

    const [yearStr, monthStr] = month.split('-');
    const year = parseInt(yearStr);
    const m = parseInt(monthStr);

    const startOfMonth = new Date(Date.UTC(year, m - 1, 1));
    const endOfMonth = new Date(Date.UTC(year, m, 0, 23, 59, 59, 999));

    let targetStudentId;
    if (req.user.role === 'student') {
      targetStudentId = req.user.id;
    } else if (req.user.role === 'parent') {
      targetStudentId = req.user.parentInfo?.studentId;
      if (!targetStudentId) {
        return res.status(404).json({
          status: 'error',
          message: 'No student linked to this parent account.'
        });
      }
    } else {
      // Teachers/admins can pass a specific studentId in query
      targetStudentId = req.query.studentId;
      if (!targetStudentId) {
        return res.status(400).json({
          status: 'error',
          message: 'Please provide studentId query parameter.'
        });
      }
    }

    const logs = await Attendance.find({
      studentId: targetStudentId,
      classId,
      date: { $gte: startOfMonth, $lte: endOfMonth }
    }).sort({ date: 1 });

    res.status(200).json({
      status: 'success',
      results: logs.length,
      data: logs
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

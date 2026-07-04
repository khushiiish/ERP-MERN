import Enrollment from '../models/Enrollment.js';
import Course from '../models/Course.js';
import Module from '../models/Module.js';
import User from '../models/User.js';
import Batch from '../models/Batch.js';
import mongoose from 'mongoose';
import Payment from '../models/Payment.js';
import LiveClass from '../models/LiveClass.js';
import Attendance from '../models/Attendance.js';
import Notification from '../models/Notification.js';
import { meetingManager } from '../utils/meetingProvider.js';


// @desc    Get student dashboard
// @route   GET /api/student/dashboard
// @access  Private (Student)
export const getStudentDashboard = async (req, res) => {
  try {
    const enrollments = await Enrollment.find({ studentId: req.user.id })
      .populate('courseId', 'title thumbnail instructor category')
      .sort({ enrollmentDate: -1 });

    const stats = {
      totalEnrolled: enrollments.length,
      inProgress: enrollments.filter(e => e.status === 'active' && e.progress < 100).length,
      completed: enrollments.filter(e => e.status === 'completed' || e.progress === 100).length
    };

    res.status(200).json({
      status: 'success',
      data: {
        stats,
        recentCourses: enrollments.slice(0, 4)
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get enrolled courses
// @route   GET /api/student/my-courses
// @access  Private (Student)
export const getMyCourses = async (req, res) => {
  try {
    const enrollments = await Enrollment.find({ studentId: req.user.id })
      .populate('courseId')
      .sort({ lastAccessedDate: -1 });

    res.status(200).json({
      status: 'success',
      results: enrollments.length,
      data: { enrollments }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get course content
// @route   GET /api/student/course/:id/content
// @access  Private (Student)
export const getCourseContent = async (req, res) => {
  try {
    // Check if student is enrolled
    const enrollment = await Enrollment.findOne({
      studentId: req.user.id,
      courseId: req.params.id
    });

    if (!enrollment) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not enrolled in this course'
      });
    }

    // Get course details
    const course = await Course.findById(req.params.id);

    // Get all modules with videos
    const modules = await Module.find({ courseId: req.params.id, isPublished: true })
      .sort({ order: 1 });

    // Update last accessed date
    enrollment.lastAccessedDate = Date.now();
    await enrollment.save();

    res.status(200).json({
      status: 'success',
      data: {
        course,
        modules,
        progress: enrollment.progress,
        completedVideos: enrollment.completedVideos
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Mark video as completed
// @route   POST /api/student/video/:videoId/complete
// @access  Private (Student)
export const markVideoComplete = async (req, res) => {
  try {
    const { courseId } = req.body;
    const { videoId } = req.params;

    const enrollment = await Enrollment.findOne({
      studentId: req.user.id,
      courseId
    });

    if (!enrollment) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not enrolled in this course'
      });
    }

    // Add video to completed list if not already there
    if (!enrollment.completedVideos.includes(videoId)) {
      enrollment.completedVideos.push(videoId);

      // Calculate progress
      const modules = await Module.find({ courseId });
      const totalVideos = modules.reduce((acc, module) => acc + module.videos.length, 0);
      enrollment.progress = Math.round((enrollment.completedVideos.length / totalVideos) * 100);

      // Check if course is completed
      if (enrollment.progress === 100) {
        enrollment.status = 'completed';
      }

      await enrollment.save();
    }

    res.status(200).json({
      status: 'success',
      data: {
        progress: enrollment.progress,
        completedVideos: enrollment.completedVideos
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Check enrollment status
// @route   GET /api/student/enrollment-status/:courseId
// @access  Private (Student)
export const checkEnrollmentStatus = async (req, res) => {
  try {
    const enrollment = await Enrollment.findOne({
      studentId: req.user.id,
      courseId: req.params.courseId
    });

    if (enrollment) {
        return res.status(200).json({
            status: 'success',
            data: {
              isEnrolled: true,
              enrollment
            }
        });
    }

    // Check for pending payment
    const pendingPayment = await Payment.findOne({
        studentId: req.user.id,
        courseId: req.params.courseId,
        status: 'pending'
    });

    res.status(200).json({
      status: 'success',
      data: {
        isEnrolled: false,
        hasPendingPayment: !!pendingPayment
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get student notifications
// @route   GET /api/student/notifications
// @access  Private (Student)
export const getStudentNotifications = async (req, res) => {
  try {
    const dbNotifs = await Notification.find({ recipient: req.user.id }).sort({ createdAt: -1 });
    const formattedDbNotifs = dbNotifs.map(n => ({
      id: n._id.toString(),
      title: n.title,
      message: n.message,
      type: n.type,
      section: n.section,
      priority: n.priority || 'normal',
      courseName: n.courseName,
      createdAt: n.createdAt.toISOString()
    }));

    const enrollments = await Enrollment.find({ studentId: req.user.id }).populate('courseId');

    const generalNotifications = [
      {
        id: 'g1',
        title: 'Upcoming Academy Holiday',
        message: 'The academy will remain closed on 15th August in observance of Independence Day. Online sessions will resume from 16th August.',
        type: 'info',
        section: 'general',
        createdAt: new Date(Date.now() - 3600000 * 2).toISOString() // 2 hours ago
      },
      {
        id: 'g2',
        title: 'Final Exam Notice',
        message: 'The upcoming CA Foundation and Intermediate examination schedules have been published. Please check the notices tab or contact your mentor for registration details.',
        type: 'warning',
        section: 'general',
        createdAt: new Date(Date.now() - 3600000 * 24).toISOString() // 1 day ago
      },
      {
        id: 'g3',
        title: 'System Update Completed',
        message: 'The student portal system upgrade has completed successfully. You will experience faster load times and the new EduBot helper interface.',
        type: 'success',
        section: 'general',
        createdAt: new Date(Date.now() - 3600000 * 48).toISOString() // 2 days ago
      }
    ];

    const courseNotifications = [];
    if (enrollments && enrollments.length > 0) {
      enrollments.forEach((enrollment, index) => {
        const courseTitle = enrollment.courseId?.title || 'Course';

        // Notification 1: Assignment due
        courseNotifications.push({
          id: `c1-${index}`,
          title: `Assignment Due: ${courseTitle}`,
          message: `A new assignment on course topics has been posted in "${courseTitle}". Please complete and submit it before the weekly deadline.`,
          type: 'info',
          section: 'course',
          courseName: courseTitle,
          createdAt: new Date(Date.now() - 3600000 * 4).toISOString() // 4 hours ago
        });

        // Notification 2: Live class reminder
        courseNotifications.push({
          id: `c2-${index}`,
          title: `Live Class Scheduled: ${courseTitle}`,
          message: `A live interactive class for "${courseTitle}" is scheduled tomorrow. Please click on the Live Classes tab to join.`,
          type: 'success',
          section: 'course',
          courseName: courseTitle,
          createdAt: new Date(Date.now() - 3600000 * 12).toISOString() // 12 hours ago
        });

        // Notification 3: Progress milestone
        if (enrollment.progress > 0) {
          courseNotifications.push({
            id: `c3-${index}`,
            title: `Progress Milestone: ${courseTitle}`,
            message: `Congratulations! You have completed ${enrollment.progress}% of the syllabus for "${courseTitle}". Keep up the great work!`,
            type: 'success',
            section: 'course',
            courseName: courseTitle,
            createdAt: new Date(Date.now() - 3600000 * 36).toISOString() // 1.5 days ago
          });
        }

        // Notification 4: Low attendance warning
        if (enrollment.progress < 25) {
          courseNotifications.push({
            id: `c4-${index}`,
            title: `Attendance Alert: ${courseTitle}`,
            message: `Your class attendance/activity log in "${courseTitle}" has dropped below the recommended threshold of 75%. Please ensure you participate in live sessions.`,
            type: 'warning',
            section: 'course',
            courseName: courseTitle,
            createdAt: new Date(Date.now() - 3600000 * 72).toISOString() // 3 days ago
          });
        }
      });
    } else {
      courseNotifications.push({
        id: 'c-fallback-1',
        title: 'Select Your Courses to Get Started',
        message: 'Welcome to Shri Education! Please enroll in our masterclasses to access teacher updates, assignments, and live lectures.',
        type: 'info',
        section: 'course',
        courseName: 'General Academic',
        createdAt: new Date(Date.now() - 3600000).toISOString()
      });
    }

    const allNotifications = [...formattedDbNotifs, ...generalNotifications, ...courseNotifications];

    res.status(200).json({
      status: 'success',
      data: allNotifications
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get student's live classes
// @route   GET /api/student/live-classes
// @access  Private (Student)
export const getStudentLiveClasses = async (req, res) => {
  try {
    const studentId = req.user.id;

    // Find active enrollments
    const enrollments = await Enrollment.find({ studentId, status: 'active' });
    const courseIds = enrollments.map(e => e.courseId);

    if (courseIds.length === 0) {
      return res.status(200).json({
        status: 'success',
        results: 0,
        data: []
      });
    }

    const liveClasses = await LiveClass.find({ courseId: { $in: courseIds } })
      .populate('courseId', 'title')
      .populate('teacherId', 'name avatar')
      .sort({ startTime: 1 });

    // Format meeting links to full URLs dynamically
    const formattedClasses = liveClasses.map(lc => {
      const lcObj = lc.toObject();
      const rawRoomId = lc.meetingLink;
      if (lcObj.meetingLink && !lcObj.meetingLink.startsWith('http')) {
        lcObj.meetingLink = meetingManager.getUrl(lcObj.meetingLink);
      }
      // Generate Jitsi JWT token for student as participant
      lcObj.jwt = meetingManager.generateToken(rawRoomId, req.user, false);
      return lcObj;
    });

    res.status(200).json({
      status: 'success',
      results: formattedClasses.length,
      data: formattedClasses
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Record student joining live class
// @route   POST /api/student/live-classes/:id/join
// @access  Private (Student)
export const recordLiveClassJoin = async (req, res) => {
  try {
    const { id } = req.params;
    const studentId = req.user.id;

    const liveClass = await LiveClass.findById(id);
    if (!liveClass) {
      return res.status(404).json({
        status: 'error',
        message: 'Live class not found'
      });
    }

    // Check if class is already cancelled or ended
    if (liveClass.status === 'cancelled') {
      return res.status(400).json({
        status: 'error',
        message: 'This class has been cancelled'
      });
    }

    // Verify student is enrolled in this course
    const enrollment = await Enrollment.findOne({
      studentId,
      courseId: liveClass.courseId,
      status: 'active'
    });

    if (!enrollment) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not enrolled in the course for this live class'
      });
    }

    // Check if attendance already exists (handles reconnects)
    let attendance = await Attendance.findOne({ liveClassId: id, studentId });

    if (attendance) {
      // Reconnect: clear leftAt to resume session
      attendance.leftAt = undefined;
      await attendance.save();
    } else {
      // New join
      attendance = await Attendance.create({
        liveClassId: id,
        studentId,
        courseId: liveClass.courseId,
        joinedAt: new Date(),
        status: 'present'
      });
    }

    res.status(200).json({
      status: 'success',
      data: attendance
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Record student leaving live class
// @route   POST /api/student/live-classes/:id/leave
// @access  Private (Student)
export const recordLiveClassLeave = async (req, res) => {
  try {
    const { id } = req.params;
    const studentId = req.user.id;

    const attendance = await Attendance.findOne({ liveClassId: id, studentId });
    if (!attendance) {
      return res.status(404).json({
        status: 'error',
        message: 'Attendance record not found for this class'
      });
    }

    const leftAt = new Date();
    const durationMs = leftAt.getTime() - new Date(attendance.joinedAt).getTime();
    const durationMinutes = Math.max(1, Math.round(durationMs / 1000 / 60)); // at least 1 minute if left quickly

    attendance.leftAt = leftAt;
    attendance.durationMinutes = (attendance.durationMinutes || 0) + durationMinutes;
    await attendance.save();

    // Recalculate unique attendance count for the live class
    const attendanceCount = await Attendance.countDocuments({ liveClassId: id });
    await LiveClass.findByIdAndUpdate(id, { attendanceCount });

    res.status(200).json({
      status: 'success',
      data: attendance
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get course catalog with student enrollment status
// @route   GET /api/student/courses/catalog
// @access  Private (Student)
export const getCourseCatalog = async (req, res) => {
  try {
    const studentId = req.user.id;

    // Fetch all active batches from the same collection the teacher writes to
    const batches = await Batch.find({ isActive: true }).populate('teacherId', 'name email') || [];

    // Fetch all enrollments for this student to determine their status
    const enrollments = await Enrollment.find({ studentId }) || [];

    // Map batch data directly to the format expected by the student browse layout
    const formattedBatches = batches.map((batch) => {
      // Find batch-level enrollment
      const batchEnrollment = enrollments.find(e => e.batchId?.toString() === batch._id.toString());
      let status = 'none';
      if (batchEnrollment) {
        status = batchEnrollment.status; // 'pending' or 'active'
      }

      // Dynamic category mapping based on title keywords
      let category = 'Development';
      const nameLower = (batch.batchName || batch.name || '').toLowerCase();
      if (nameLower.includes('gate') || nameLower.includes('computer') || nameLower.includes('code') || nameLower.includes('web') || nameLower.includes('science')) {
        category = 'Development';
      } else if (nameLower.includes('ca') || nameLower.includes('intermediate') || nameLower.includes('finance') || nameLower.includes('account') || nameLower.includes('economics')) {
        category = 'Finance & Accounts';
      } else {
        category = 'General Education';
      }

      // Dynamic Unsplash image selection based on title keywords
      let thumbnail = 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?q=80&w=600&auto=format&fit=crop'; // general study
      if (nameLower.includes('gate') || nameLower.includes('computer') || nameLower.includes('science') || nameLower.includes('code') || nameLower.includes('programming')) {
        thumbnail = 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?q=80&w=600&auto=format&fit=crop'; // laptop / code
      } else if (nameLower.includes('ca') || nameLower.includes('intermediate') || nameLower.includes('finance') || nameLower.includes('accounting') || nameLower.includes('tax')) {
        thumbnail = 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?q=80&w=600&auto=format&fit=crop'; // office workspace / calculator
      }

      return {
        _id: batch._id,
        title: batch.batchName || batch.name || 'Batch Group',
        description: batch.description || '',
        category: category,
        instructor: {
          name: batch.teacherId?.name || 'Teacher User',
          email: batch.teacherId?.email || ''
        },
        price: 0,
        discount: 0,
        thumbnail: thumbnail,
        duration: '12 Weeks',
        level: 'Beginner',
        language: 'English',
        enrolledStudents: batch.enrolledStudents?.length || 0,
        rating: 4.5,
        reviews: 0,
        status: status, // 'none', 'pending', 'active'
        batchId: batch._id
      };
    });

    res.status(200).json({
      success: true,
      status: 'success',
      data: { courses: formattedBatches }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      status: 'error',
      message: error.message || 'Failed to load course catalog'
    });
  }
};

// @desc    Request enrollment in a batch
// @route   POST /api/student/enrollments/request
// @access  Private (Student)
export const requestEnrollment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { batchId } = req.body;
    const studentId = req.user.id;

    if (!batchId) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        status: 'error',
        message: 'Please provide a batchId'
      });
    }

    const batch = await Batch.findById(batchId);
    if (!batch) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        status: 'error',
        message: 'Batch not found'
      });
    }

    const teacherId = batch.teacherId || batch.teachers[0] || batch.createdBy;

    // Check if enrollment already exists
    const existing = await Enrollment.findOne({
      studentId,
      batchId
    });

    if (existing) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        status: 'error',
        message: 'Enrollment request already exists for this batch'
      });
    }

    // Push studentId to batch.pendingRequests
    if (!batch.pendingRequests.some(id => id.toString() === studentId.toString())) {
      batch.pendingRequests.push(studentId);
      await batch.save({ session });
    }

    // Create pending enrollment record
    const enrollment = await Enrollment.create([{
      studentId,
      batchId,
      teacherId,
      status: 'pending',
      progress: 0,
      completedVideos: []
    }], { session });

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      success: true,
      status: 'success',
      message: 'Enrollment request submitted, pending verification.',
      data: enrollment[0]
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(500).json({
      success: false,
      status: 'error',
      message: error.message
    });
  }
};



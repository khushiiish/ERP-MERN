import ApprovalRequest from '../models/ApprovalRequest.js';
import Permission from '../models/Permission.js';
import User from '../models/User.js';
import jwt from 'jsonwebtoken';
import notificationService from '../services/notificationService.js';
import mongoose from 'mongoose';
import Enrollment from '../models/Enrollment.js';
import Course from '../models/Course.js';

// @desc    Submit teacher or parent approval request
// @route   POST /api/approvals/request
// @access  Public
export const submitApprovalRequest = async (req, res) => {
  try {
    const { name, email, phone, password, requestedRole, parentInfo, teacherInfo } = req.body;

    // Validate role
    if (!['teacher', 'parent'].includes(requestedRole)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid role. Must be teacher or parent'
      });
    }

    // Check if user already exists
    let user = await User.findOne({ email });
    if (!user) {
      // Create new user
      user = await User.create({
        name,
        email,
        phone,
        password,
        role: requestedRole,
        approvalStatus: 'pending'
      });
    }

    // Check if there's already a pending request
    const existingRequest = await ApprovalRequest.findOne({
      userId: user._id,
      status: 'pending'
    });

    if (existingRequest) {
      return res.status(400).json({
        status: 'error',
        message: 'You already have a pending approval request'
      });
    }

    // Create approval request
    const approvalRequest = await ApprovalRequest.create({
      userId: user._id,
      email,
      name,
      phone,
      requestedRole,
      parentInfo: requestedRole === 'parent' ? parentInfo : undefined,
      teacherInfo: requestedRole === 'teacher' ? teacherInfo : undefined,
      status: 'pending'
    });

    // Link approval request to user
    user.approvalRequest = approvalRequest._id;
    user.approvalStatus = 'pending';
    await user.save();

    res.status(201).json({
      status: 'success',
      message: 'Approval request submitted successfully',
      data: {
        approvalRequest
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get all approval requests (admin only)
// @route   GET /api/approvals/requests
// @access  Private/Admin
export const getAllApprovalRequests = async (req, res) => {
  try {
    const { status = 'all' } = req.query;

    let query = {};
    if (status !== 'all') {
      query.status = status;
    }

    const requests = await ApprovalRequest.find(query)
      .populate('userId', 'name email phone')
      .sort('-requestedAt');

    res.status(200).json({
      status: 'success',
      data: {
        count: requests.length,
        requests
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Approve or reject approval request (admin/teacher)
// @route   PUT /api/approvals/:requestId
// @access  Private (Admin or Teacher)
export const updateApprovalRequest = async (req, res) => {
  try {
    const { requestId } = req.params;
    const { action, rejectionReason } = req.body;

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({
        status: 'error',
        message: 'Action must be approve or reject'
      });
    }

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid request ID'
      });
    }

    // 1. Try to find in ApprovalRequest first (User role registration request)
    const roleRequest = await ApprovalRequest.findById(requestId).populate('userId');

    if (roleRequest) {
      // Role registration approval is ADMIN ONLY
      if (req.user.role !== 'admin') {
        return res.status(403).json({
          status: 'error',
          message: 'Only administrators can approve user role registration requests'
        });
      }

      if (roleRequest.status !== 'pending') {
        return res.status(400).json({
          status: 'error',
          message: 'This request has already been processed'
        });
      }

      const user = roleRequest.userId;

      if (action === 'approve') {
        if (roleRequest.requestedRole === 'parent') {
          if (!roleRequest.parentInfo?.studentEmail) {
            return res.status(400).json({
              status: 'error',
              message: 'Parent request is missing student information'
            });
          }

          const student = await User.findOne({
            email: roleRequest.parentInfo.studentEmail,
            role: 'student',
            isActive: true
          });

          if (!student) {
            return res.status(400).json({
              status: 'error',
              message: `Student account with email ${roleRequest.parentInfo.studentEmail} not found`
            });
          }

          roleRequest.parentInfo.studentId = student._id;
          user.parentInfo = {
            studentId: student._id,
            studentName: student.name,
            relationship: roleRequest.parentInfo.relationship || 'guardian'
          };
        }

        roleRequest.status = 'approved';
        roleRequest.approvedBy = req.user && req.user.id ? req.user.id : null;
        roleRequest.approvedAt = Date.now();
        await roleRequest.save();

        user.approvalStatus = 'approved';
        user.role = roleRequest.requestedRole;

        const permissions = await Permission.findOne({ role: roleRequest.requestedRole });
        if (permissions) {
          user.permissions = permissions._id;
        }

        await user.save();

        const newToken = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE });

        try {
          await notificationService.notify(user, 'account_approved', { role: roleRequest.requestedRole });
        } catch (emailErr) {
          console.error('⚠️ Approval notification failed:', emailErr.message);
        }

        return res.status(200).json({
          status: 'success',
          message: 'Approval request approved successfully',
          data: { approvalRequest: roleRequest, token: newToken }
        });
      } else {
        // reject
        roleRequest.status = 'rejected';
        roleRequest.rejectionReason = rejectionReason || 'Not specified';
        roleRequest.approvedBy = req.user && req.user.id ? req.user.id : null;
        await roleRequest.save();

        user.approvalStatus = 'rejected';
        await user.save();

        try {
          await notificationService.notify(user, 'custom', { 
            title: `Access Request Rejected`,
            message: `Unfortunately, your ${roleRequest.requestedRole} access request has been rejected. Reason: ${roleRequest.rejectionReason}`
          });
        } catch (emailErr) {
          console.error('⚠️ Rejection notification failed:', emailErr.message);
        }

        return res.status(200).json({
          status: 'success',
          message: 'Approval request rejected successfully',
          data: { approvalRequest: roleRequest }
        });
      }
    }

    // 2. Try to find in Enrollment (Student batch enrollment request)
    const enrollment = await Enrollment.findById(requestId);

    if (enrollment) {
      const course = await Course.findById(enrollment.courseId);
      if (!course) {
        return res.status(404).json({
          status: 'error',
          message: 'Course/Batch associated with this enrollment not found'
        });
      }

      // Check if user is Admin or the Teacher assigned to this course
      const isAssignedTeacher = 
        req.user.role === 'teacher' && 
        (course.instructor.toString() === req.user.id.toString() || 
         course.instructor === req.user.name || 
         (req.user.teacherInfo?.assignedCourses && req.user.teacherInfo.assignedCourses.some(id => id.toString() === course._id.toString())));

      if (req.user.role !== 'admin' && !isAssignedTeacher) {
        return res.status(403).json({
          status: 'error',
          message: 'You are not authorized to process enrollment requests for this batch'
        });
      }

      if (enrollment.status !== 'pending') {
        return res.status(400).json({
          status: 'error',
          message: 'This enrollment request has already been processed'
        });
      }

      if (action === 'approve') {
        enrollment.status = 'approved';
        await enrollment.save();

        // Increment enrolled student count on course
        course.enrolledStudents = (course.enrolledStudents || 0) + 1;
        await course.save();

        // Add to student's enrolledCourses
        await User.findByIdAndUpdate(enrollment.studentId, {
          $addToSet: { enrolledCourses: enrollment.courseId }
        });

        // Notify student
        try {
          const student = await User.findById(enrollment.studentId);
          await notificationService.notify(student, 'custom', {
            title: 'Enrollment Approved! 🎉',
            message: `Congratulations! Your enrollment request for batch "${course.title}" has been approved.`
          });
        } catch (err) {
          console.error('⚠️ Enrollment notification failed:', err.message);
        }

        return res.status(200).json({
          status: 'success',
          message: 'Enrollment request approved successfully',
          data: { enrollment }
        });
      } else {
        // reject
        enrollment.status = 'rejected';
        await enrollment.save();

        // Notify student
        try {
          const student = await User.findById(enrollment.studentId);
          await notificationService.notify(student, 'custom', {
            title: 'Enrollment Rejected',
            message: `Unfortunately, your enrollment request for batch "${course.title}" has been rejected. Reason: ${rejectionReason || 'No reason specified'}`
          });
        } catch (err) {
          console.error('⚠️ Enrollment rejection notification failed:', err.message);
        }

        return res.status(200).json({
          status: 'success',
          message: 'Enrollment request rejected successfully',
          data: { enrollment }
        });
      }
    }

    // If request is neither a role request nor an enrollment request
    return res.status(404).json({
      status: 'error',
      message: 'Request not found'
    });

  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get all permissions
// @route   GET /api/permissions
// @access  Private/Admin
export const getAllPermissions = async (req, res) => {
  try {
    const permissions = await Permission.find().sort('role');

    res.status(200).json({
      status: 'success',
      data: {
        count: permissions.length,
        permissions
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Update permissions for a role (admin only)
// @route   PUT /api/permissions/:role
// @access  Private/Admin
export const updatePermissions = async (req, res) => {
  try {
    const { role } = req.params;
    const { permissions } = req.body;

    let permissionDoc = await Permission.findOne({ role });

    if (!permissionDoc) {
      permissionDoc = new Permission({
        role,
        permissions
      });
    } else {
      // Deep merge permissions
      permissionDoc.permissions = {
        ...permissionDoc.permissions.toObject(),
        ...permissions
      };
    }

    await permissionDoc.save();

    res.status(200).json({
      status: 'success',
      message: 'Permissions updated successfully',
      data: { permissions: permissionDoc }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// @desc    Get user permissions
// @route   GET /api/permissions/user/:userId
// @access  Private
export const getUserPermissions = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).populate('permissions');

    if (!user) {
      return res.status(404).json({
        status: 'error',
        message: 'User not found'
      });
    }

    res.status(200).json({
      status: 'success',
      data: {
        permissions: user.permissions
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

// Import sendEmail
import { sendEmail } from '../utils/sendEmail.js';

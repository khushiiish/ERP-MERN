import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Enrollment from '../models/Enrollment.js';
import mongoose from 'mongoose';

export const protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        status: 'error',
        message: 'Not authorized to access this route'
      });
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = await User.findById(decoded.id).select('-password');
      
      if (!req.user) {
        return res.status(401).json({
          status: 'error',
          message: 'User not found'
        });
      }

      next();
    } catch (error) {
      return res.status(401).json({
        status: 'error',
        message: 'Token is invalid or expired'
      });
    }
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Server error in authentication'
    });
  }
};

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        message: `User role '${req.user.role}' is not authorized to access this route`
      });
    }
    next();
  };
};

export const checkBatchAccess = async (req, res, next) => {
  try {
    // Admins and teachers bypass enrollment check
    if (req.user.role === 'admin' || req.user.role === 'teacher') {
      return next();
    }

    let batchId = req.params.batchId || req.params.courseId || req.body.batchId || req.body.courseId;
    
    if (!batchId && req.params.id) {
      if (req.originalUrl.includes('live-classes') || req.originalUrl.includes('live-class')) {
        const LiveClass = mongoose.model('LiveClass');
        const liveClass = await LiveClass.findById(req.params.id);
        if (liveClass) {
          batchId = liveClass.courseId;
        }
      } else if (req.originalUrl.includes('study-materials')) {
        const StudyMaterial = mongoose.model('StudyMaterial');
        const material = await StudyMaterial.findById(req.params.id);
        if (material) {
          batchId = material.course;
        }
      } else {
        batchId = req.params.id;
      }
    }

    if (!batchId) {
      return next();
    }

    const enrollment = await Enrollment.findOne({
      studentId: req.user.id,
      courseId: batchId
    });

    if (!enrollment || !['active', 'approved'].includes(enrollment.status)) {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied. You do not have an approved enrollment for this batch.'
      });
    }

    next();
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Server error in content access check: ' + error.message
    });
  }
};

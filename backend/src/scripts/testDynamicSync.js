import mongoose from 'mongoose';
import dotenv from 'dotenv';
import connectDB from '../config/database.js';
import User from '../models/User.js';
import Course from '../models/Course.js';
import Batch from '../models/Batch.js';
import Enrollment from '../models/Enrollment.js';
import { createBatchFromTeacher, getBatchById, approveEnrollment } from '../controllers/batchController.js';
import { requestEnrollment, getCourseCatalog } from '../controllers/studentController.js';
import { getClassDayAttendance } from '../controllers/attendanceController.js';
import { getParentCourses } from '../controllers/parentController.js';

dotenv.config();

const runTests = async () => {
  try {
    await connectDB();
    console.log('🔌 Connected to database. Running Dynamic Linkage tests...\n');

    // Cleanup
    await Enrollment.deleteMany({ studentId: { $in: ['6b1fd9d7f063b6d54006fb8a', '6b1fd9d7f063b6d54006fb8b'] } });
    await Batch.deleteMany({ $or: [{ _id: '6b6d54006fb1e6a1fd9d7f89' }, { batchName: 'Dynamic Batch 101' }, { name: 'Dynamic Batch 101' }] });
    await Course.deleteMany({ _id: '6b6d54006fb1e6a1fd9d7f88' });
    await User.deleteMany({ _id: { $in: ['6b1fd9d7f063b6d54006fb8a', '6b1fd9d7f063b6d54006fb8b', '6b1fd9d7f063b6d54006fb8c'] } });
    console.log('🧹 Cleaned database records.');

    // 1. Create Teacher, Student, and Parent accounts
    const teacher = await User.create({
      _id: '6b1fd9d7f063b6d54006fb8b',
      name: 'Dynamic Teacher',
      email: 'dyn_teacher@test.com',
      phone: '8888888888',
      password: 'Password@123',
      role: 'teacher',
      isActive: true
    });

    const student = await User.create({
      _id: '6b1fd9d7f063b6d54006fb8a',
      name: 'Dynamic Student',
      email: 'dyn_student@test.com',
      phone: '9999999999',
      password: 'Password@123',
      role: 'student',
      isActive: true
    });

    const parent = await User.create({
      _id: '6b1fd9d7f063b6d54006fb8c',
      name: 'Dynamic Parent',
      email: 'dyn_parent@test.com',
      phone: '7777777777',
      password: 'Password@123',
      role: 'parent',
      parentInfo: {
        studentId: student._id
      },
      isActive: true
    });

    const course = await Course.create({
      _id: '6b6d54006fb1e6a1fd9d7f88',
      title: 'Dynamic Subject',
      description: 'Dynamic Course',
      category: 'CA Foundation',
      instructor: 'Dynamic Teacher',
      price: 2000,
      duration: '6 Weeks',
      thumbnail: { url: 'https://example.com/dyn.jpg' },
      isPublished: true
    });

    console.log('✅ Created mock user profiles.');

    // 2. Teacher Creates Batch
    console.log('\n📝 Testing createBatchFromTeacher...');
    let createRes;
    const mockCreateReq = {
      user: { id: teacher._id.toString(), role: 'teacher' },
      body: {
        batchName: 'Dynamic Batch 101',
        description: 'Testing isolated database linkages',
        courses: [course._id.toString()]
      }
    };
    const mockCreateRes = {
      status(code) { return this; },
      json(payload) { createRes = payload; return this; }
    };
    await createBatchFromTeacher(mockCreateReq, mockCreateRes);

    const createdBatch = await Batch.findOne({ batchName: 'Dynamic Batch 101' });
    if (!createdBatch) throw new Error('Batch was not created.');
    console.log(`- Batch Name: "${createdBatch.batchName}" (Expected: Dynamic Batch 101)`);
    console.log(`- teacherId set: "${createdBatch.teacherId.toString() === teacher._id.toString()}"`);
    console.log(`- name field auto-sync (pre-save): "${createdBatch.name}"`);

    // 3. Student submits enrollment request
    console.log('\n📝 Testing student enrollment request pipeline...');
    let reqRes;
    const mockReqReq = {
      user: { id: student._id.toString(), role: 'student' },
      body: { batchId: createdBatch._id.toString() }
    };
    const mockReqRes = {
      status(code) { return this; },
      json(payload) { reqRes = payload; return this; }
    };
    await requestEnrollment(mockReqReq, mockReqRes);

    const batchAfterRequest = await Batch.findById(createdBatch._id);
    console.log('reqRes:', reqRes);
    console.log('batchAfterRequest:', batchAfterRequest);
    const inRequests = batchAfterRequest.pendingRequests.some(id => id.toString() === student._id.toString());
    console.log(`- Student present in pendingRequests array: ${inRequests}`);
    if (!inRequests) {
      throw new Error('Student was not pushed into pendingRequests.');
    }

    // 4. Retrieve Roster (Teacher View / pendingApprovals)
    console.log('\n🔍 Testing getBatchById populates...');
    let getRes;
    const mockGetReq = {
      user: { id: teacher._id.toString(), role: 'teacher' },
      params: { id: createdBatch._id.toString() }
    };
    const mockGetRes = {
      status(code) { return this; },
      json(payload) { getRes = payload; return this; }
    };
    await getBatchById(mockGetReq, mockGetRes);
    console.log(`- Pending approval items: ${getRes.data.pendingApprovals?.length}`);
    if (getRes.data.pendingApprovals?.length !== 1) {
      throw new Error('Teacher should see exactly 1 pending request.');
    }

    // 5. Approve Student (Moving requests to enrolledStudents roster)
    console.log('\n🚀 Testing approveEnrollment execution...');
    let approveRes;
    const pendingEnrollment = await Enrollment.findOne({
      studentId: student._id,
      batchId: createdBatch._id,
      status: 'pending'
    });
    const mockApproveReq = {
      user: { id: teacher._id.toString(), role: 'teacher' },
      params: { id: pendingEnrollment._id.toString() }
    };
    const mockApproveRes = {
      status(code) { return this; },
      json(payload) { approveRes = payload; return this; }
    };
    await approveEnrollment(mockApproveReq, mockApproveRes);

    const batchAfterApproval = await Batch.findById(createdBatch._id);
    const inRequestsApp = batchAfterApproval.pendingRequests.some(id => id.toString() === student._id.toString());
    const inEnrolled = batchAfterApproval.enrolledStudents.some(id => id.toString() === student._id.toString());
    console.log(`- Student removed from pendingRequests: ${!inRequestsApp}`);
    console.log(`- Student added to enrolledStudents: ${inEnrolled}`);
    if (inRequestsApp || !inEnrolled) {
      throw new Error('Roster transitions failed.');
    }

    // 6. Test Daily Attendance Roster Sync
    console.log('\n📊 Testing getClassDayAttendance live roster sync...');
    let rosterRes;
    const mockRosterReq = {
      user: { id: teacher._id.toString(), role: 'teacher' },
      query: { classId: createdBatch._id.toString(), date: '2026-07-05' }
    };
    const mockRosterRes = {
      status(code) { return this; },
      json(payload) { rosterRes = payload; return this; }
    };
    await getClassDayAttendance(mockRosterReq, mockRosterRes);
    
    console.log('rosterRes:', rosterRes);
    const records = rosterRes?.data?.records || [];
    console.log(`- Students returned in roster: ${records.length}`);
    const studentInRoster = records.find(r => r && r.studentId.toString() === student._id.toString());
    console.log(`- Newly approved student present in roster: ${!!studentInRoster}`);
    if (!studentInRoster) {
      throw new Error('Approved student did not sync to the attendance roster.');
    }

    // 7. Parent Dashboard Batches Fetch
    console.log('\n👨👩👦 Testing getParentCourses approved batches fetch...');
    let parentRes;
    const mockParentReq = {
      user: { id: parent._id.toString(), role: 'parent', parentInfo: { studentId: student._id } }
    };
    const mockParentRes = {
      status(code) { return this; },
      json(payload) { parentRes = payload; return this; }
    };
    await getParentCourses(mockParentReq, mockParentRes);
    
    console.log(`- Batches returned to parent: ${parentRes.data?.length || 0}`);
    const targetBatchForParent = parentRes.data?.find(b => b._id.toString() === createdBatch._id.toString());
    console.log(`- Target Batch name returned to parent: "${targetBatchForParent?.batchName}"`);
    console.log(`- Teacher profile returned: "${targetBatchForParent?.teacher?.name}"`);
    if (!targetBatchForParent || targetBatchForParent.teacher?.name !== 'Dynamic Teacher') {
      throw new Error('Parent failed to fetch correct child approved batch and teacher details.');
    }

    // Cleanup
    await Enrollment.deleteMany({ batchId: createdBatch._id });
    await Batch.deleteMany({ _id: createdBatch._id });
    await Course.deleteMany({ _id: course._id });
    await User.deleteMany({ _id: { $in: [student._id, teacher._id, parent._id] } });
    console.log('\n🎉 ALL DYNAMIC BATCH & ATTENDANCE LINKAGE TESTS PASSED!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Integration tests failed:', error);
    process.exit(1);
  }
};

runTests();

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import connectDB from '../config/database.js';
import User from '../models/User.js';
import Course from '../models/Course.js';
import Batch from '../models/Batch.js';
import Enrollment from '../models/Enrollment.js';
import { getCourseCatalog, requestEnrollment } from '../controllers/studentController.js';
import { getBatchById, approveEnrollment } from '../controllers/batchController.js';

dotenv.config();

const runTests = async () => {
  try {
    await connectDB();
    console.log('🔌 Connected to database. Running Enrollment Sync tests...\n');

    // Clean up previous test runs
    await Enrollment.deleteMany({ batchId: '6b6d54006fb1e6a1fd9d7f99' });
    await Batch.deleteMany({ _id: '6b6d54006fb1e6a1fd9d7f99' });
    await Course.deleteMany({ _id: '6b6d54006fb1e6a1fd9d7f98' });
    await User.deleteMany({ _id: { $in: ['6b1fd9d7f063b6d54006fb9a', '6b1fd9d7f063b6d54006fb9b'] } });

    console.log('🧹 Cleaned up old test database records.');

    // 1. Create Test Course, Batch, Student, and Teacher
    const testCourse = await Course.create({
      _id: '6b6d54006fb1e6a1fd9d7f98',
      title: 'Sync Integration Subject',
      description: 'Course for enrollment testing',
      category: 'Web Development',
      instructor: 'Sync Teacher',
      price: 1500,
      duration: '8 Weeks',
      thumbnail: { url: 'https://example.com/thumb.jpg' },
      isPublished: true
    });

    const teacher = await User.create({
      _id: '6b1fd9d7f063b6d54006fb9b',
      name: 'Sync Teacher',
      email: 'sync_teacher@test.com',
      phone: '8888888888',
      password: 'Password@123',
      role: 'teacher',
      isActive: true
    });

    const student = await User.create({
      _id: '6b1fd9d7f063b6d54006fb9a',
      name: 'Sync Student',
      email: 'sync_student@test.com',
      phone: '9999999999',
      password: 'Password@123',
      role: 'student',
      isActive: true
    });

    const testBatch = await Batch.create({
      _id: '6b6d54006fb1e6a1fd9d7f99',
      batchName: 'Sync Integration Batch',
      name: 'Sync Integration Batch',
      description: 'Batch for enrollment testing',
      teachers: [teacher._id],
      students: [],
      courses: [testCourse._id],
      teacherId: teacher._id,
      createdBy: teacher._id,
      isActive: true
    });

    console.log('✅ Created test entities.');

    // Mock Req/Res for catalog fetch (Initial State)
    console.log('\n🔍 Testing getCourseCatalog (Initial State)...');
    let catalogResData;
    const mockCatalogReq = { user: { id: student._id.toString() } };
    const mockCatalogRes = {
      status(code) {
        return this;
      },
      json(payload) {
        catalogResData = payload;
        return this;
      }
    };
    await getCourseCatalog(mockCatalogReq, mockCatalogRes);
    
    let targetCourseInCatalog = catalogResData.data.courses.find(c => c._id.toString() === testBatch._id.toString());
    console.log(`- Course found in catalog: ${targetCourseInCatalog.title}`);
    console.log(`- Enrollment status: ${targetCourseInCatalog.status} (Expected: none)`);
    if (targetCourseInCatalog.status !== 'none') {
      throw new Error(`Enrollment status should be 'none', got ${targetCourseInCatalog.status}`);
    }

    // 2. Submit Enrollment Request
    console.log('\n📝 Submitting Enrollment Request...');
    let requestResData;
    const mockReqReq = {
      user: { id: student._id.toString() },
      body: { batchId: testBatch._id.toString() }
    };
    const mockReqRes = {
      status(code) {
        return this;
      },
      json(payload) {
        requestResData = payload;
        return this;
      }
    };
    await requestEnrollment(mockReqReq, mockReqRes);

    const pendingRequest = await Enrollment.findOne({
      studentId: student._id,
      batchId: testBatch._id,
      status: 'pending'
    });
    if (!pendingRequest) {
      throw new Error('Pending enrollment record not found in database.');
    }
    console.log('✅ Pending enrollment request created successfully.');

    // 3. Testing getCourseCatalog (Pending State)
    console.log('\n🔍 Testing getCourseCatalog (Pending State)...');
    await getCourseCatalog(mockCatalogReq, mockCatalogRes);
    targetCourseInCatalog = catalogResData.data.courses.find(c => c._id.toString() === testBatch._id.toString());
    console.log(`- Enrollment status: ${targetCourseInCatalog.status} (Expected: pending)`);
    if (targetCourseInCatalog.status !== 'pending') {
      throw new Error(`Enrollment status should be 'pending', got ${targetCourseInCatalog.status}`);
    }

    // 4. Testing getBatchById (Teacher View / Reflection)
    console.log('\n👥 Testing getBatchById (Teacher View / Reflection)...');
    let batchResData;
    const mockBatchReq = {
      user: { id: teacher._id.toString(), role: 'teacher' },
      params: { id: testBatch._id.toString() }
    };
    const mockBatchRes = {
      status(code) {
        return this;
      },
      json(payload) {
        batchResData = payload;
        return this;
      }
    };
    await getBatchById(mockBatchReq, mockBatchRes);
    
    console.log(`- Pending Approvals found: ${batchResData.data.pendingApprovals?.length || 0}`);
    if (batchResData.data.pendingApprovals?.length !== 1) {
      throw new Error('Teacher should see exactly 1 pending approval request.');
    }
    const reqDetails = batchResData.data.pendingApprovals[0];
    console.log(`- Requested Student: ${reqDetails.name} (${reqDetails.email})`);

    // 5. Approve Student Request
    console.log('\n🚀 Approving Student Enrollment request...');
    let approveResData;
    const mockApproveReq = {
      user: { id: teacher._id.toString(), role: 'teacher' },
      params: { id: pendingRequest._id.toString() }
    };
    const mockApproveRes = {
      status(code) {
        return this;
      },
      json(payload) {
        approveResData = payload;
        return this;
      }
    };
    await approveEnrollment(mockApproveReq, mockApproveRes);
    console.log(`- Server message: "${approveResData.message}"`);

    // Assert active states in MongoDB
    const updatedBatchEnroll = await Enrollment.findOne({
      studentId: student._id,
      batchId: testBatch._id
    });
    console.log(`- Batch enrollment status: ${updatedBatchEnroll.status} (Expected: active)`);
    if (updatedBatchEnroll.status !== 'active') {
      throw new Error('Batch enrollment is not active.');
    }

    const updatedBatch = await Batch.findById(testBatch._id);
    console.log(`- Student present in Batch student roster: ${updatedBatch.students.includes(student._id)} (Expected: true)`);
    if (!updatedBatch.students.includes(student._id)) {
      throw new Error('Student not pushed into the active batch student list.');
    }

    const activeCourseEnroll = await Enrollment.findOne({
      studentId: student._id,
      courseId: testCourse._id
    });
    console.log(`- Course enrollment synced: ${activeCourseEnroll ? 'Yes' : 'No'} (status=${activeCourseEnroll?.status})`);
    if (!activeCourseEnroll || activeCourseEnroll.status !== 'active') {
      throw new Error('Active course-level enrollment was not synced.');
    }

    // 6. Testing getCourseCatalog (Approved State)
    console.log('\n🔍 Testing getCourseCatalog (Approved State)...');
    await getCourseCatalog(mockCatalogReq, mockCatalogRes);
    targetCourseInCatalog = catalogResData.data.courses.find(c => c._id.toString() === testBatch._id.toString());
    console.log(`- Enrollment status: ${targetCourseInCatalog.status} (Expected: active)`);
    if (targetCourseInCatalog.status !== 'active') {
      throw new Error(`Enrollment status should be 'active', got ${targetCourseInCatalog.status}`);
    }

    // Clean up test data
    await Enrollment.deleteMany({ batchId: '6b6d54006fb1e6a1fd9d7f99' });
    await Batch.deleteMany({ _id: '6b6d54006fb1e6a1fd9d7f99' });
    await Course.deleteMany({ _id: '6b6d54006fb1e6a1fd9d7f98' });
    await User.deleteMany({ _id: { $in: ['6b1fd9d7f063b6d54006fb9a', '6b1fd9d7f063b6d54006fb9b'] } });

    console.log('\n🎉 ALL ENROLLMENT SYNC TESTS PASSED SUCCESSFULLY!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Integration tests failed:', error);
    process.exit(1);
  }
};

runTests();

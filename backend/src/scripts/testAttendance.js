import mongoose from 'mongoose';
import dotenv from 'dotenv';
import connectDB from '../config/database.js';
import User from '../models/User.js';
import Course from '../models/Course.js';
import Enrollment from '../models/Enrollment.js';
import Attendance from '../models/Attendance.js';
import Notification from '../models/Notification.js';

dotenv.config();

const runTests = async () => {
  try {
    await connectDB();
    console.log('🔌 Connected to database. Running Attendance System tests...\n');

    // Drop old index explicitly to make sure test runs instantly
    try {
      await mongoose.connection.db.collection('attendances').dropIndex('liveClassId_1_studentId_1');
      console.log('✅ Dropped obsolete unique index liveClassId_1_studentId_1.');
    } catch (err) {
      // Index might not exist, ignore
    }

    // Clean up previous test runs
    await Attendance.deleteMany({ classId: '6b6d54006fb1e6a1fd9d7f06' });
    await Notification.deleteMany({ recipient: '6b1fd9d7f063b6d54006fb1a' });
    await Enrollment.deleteMany({ courseId: '6b6d54006fb1e6a1fd9d7f06' });
    await Course.deleteMany({ _id: '6b6d54006fb1e6a1fd9d7f06' });
    await User.deleteMany({ _id: { $in: ['6b1fd9d7f063b6d54006fb1a', '6b1fd9d7f063b6d54006fb1b'] } });

    console.log('🧹 Cleaned up old test database records.');

    // 1. Create Test Course, Student, and Parent
    const testCourse = await Course.create({
      _id: '6b6d54006fb1e6a1fd9d7f06',
      title: 'Test Integration Class',
      description: 'Course for attendance testing',
      category: 'Programming',
      instructor: 'Test Teacher',
      price: 1000,
      duration: '4 Weeks',
      thumbnail: { url: 'https://example.com/thumb.jpg' }
    });

    const student = await User.create({
      _id: '6b1fd9d7f063b6d54006fb1a',
      name: 'Attendance Student',
      email: 'attendance_student@test.com',
      phone: '1111111111',
      password: 'Password@123',
      role: 'student',
      isActive: true
    });

    const parent = await User.create({
      _id: '6b1fd9d7f063b6d54006fb1b',
      name: 'Attendance Parent',
      email: 'attendance_parent@test.com',
      phone: '2222222222',
      password: 'Password@123',
      role: 'parent',
      parentInfo: {
        studentId: student._id,
        relationship: 'mother'
      },
      isActive: true
    });

    await Enrollment.create({
      studentId: student._id,
      courseId: testCourse._id,
      status: 'active'
    });

    console.log('✅ Created test course, student, parent, and enrollment.');

    // 2. Test Unique Compound Index
    console.log('\n📝 Test Unique Compound Index...');
    const testDate = new Date('2026-07-04');
    
    // First record: save Present
    const log1 = await Attendance.create({
      date: testDate,
      classId: testCourse._id,
      studentId: student._id,
      status: 'Present'
    });
    console.log(`- Created record 1: Date=${log1.date.toISOString()}, status=${log1.status}`);

    // Second record: try to create duplicate record for same day, class, student
    try {
      await Attendance.create({
        date: testDate,
        classId: testCourse._id,
        studentId: student._id,
        status: 'Absent'
      });
      console.log('❌ Error: Unique compound index failed! Allowed duplicate record.');
      process.exit(1);
    } catch (err) {
      console.log('✅ Unique compound index successfully prevented duplicate record!');
    }

    // 3. Test Rolling Monthly Attendance Calculation & Pre-save Warning Hook
    console.log('\n📈 Test Rolling Monthly Attendance Pre-save Alerts...');
    
    // Day 2: Present
    await Attendance.create({
      date: new Date('2026-07-05'),
      classId: testCourse._id,
      studentId: student._id,
      status: 'Present'
    });

    // Day 3: Present
    await Attendance.create({
      date: new Date('2026-07-06'),
      classId: testCourse._id,
      studentId: student._id,
      status: 'Present'
    });

    // Day 4: Absent
    // Total: 3 Presents, 1 Absent = 75% rate (Borderline)
    const log4 = await Attendance.create({
      date: new Date('2026-07-07'),
      classId: testCourse._id,
      studentId: student._id,
      status: 'Absent'
    });
    console.log(`- Saved day 4: warningFlag=${log4.warningFlag} (Expected: false)`);

    // Day 5: Absent
    // Total: 3 Presents, 2 Absents = 60% rate (<75% threshold)
    const log5 = await Attendance.create({
      date: new Date('2026-07-08'),
      classId: testCourse._id,
      studentId: student._id,
      status: 'Absent'
    });
    console.log(`- Saved day 5: warningFlag=${log5.warningFlag} (Expected: true)`);

    if (log5.warningFlag !== true) {
      console.log('❌ Error: Pre-save hook failed to set warningFlag below 75%');
      process.exit(1);
    }

    // Check if warning notification was created
    const notif = await Notification.findOne({
      recipient: student._id,
      type: 'warning'
    });

    if (!notif) {
      console.log('❌ Error: Warning notification was not created in the database.');
      process.exit(1);
    }
    console.log(`- Found notification: "${notif.title}" - message: "${notif.message}"`);
    console.log('✅ Pre-save warning alert notification successfully validated!');

    // Clean up test data
    await Attendance.deleteMany({ classId: '6b6d54006fb1e6a1fd9d7f06' });
    await Notification.deleteMany({ recipient: '6b1fd9d7f063b6d54006fb1a' });
    await Enrollment.deleteMany({ courseId: '6b6d54006fb1e6a1fd9d7f06' });
    await Course.deleteMany({ _id: '6b6d54006fb1e6a1fd9d7f06' });
    await User.deleteMany({ _id: { $in: ['6b1fd9d7f063b6d54006fb1a', '6b1fd9d7f063b6d54006fb1b'] } });

    console.log('\n🎉 ALL INTEGRATION TESTS PASSED SUCCESSFULLY!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Integration tests failed:', error);
    process.exit(1);
  }
};

runTests();

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Course from '../models/Course.js';
import connectDB from '../config/database.js';

dotenv.config();

const categoryImages = {
  'CA Foundation': 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?q=80&w=600&auto=format&fit=crop',
  'Web Development': 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?q=80&w=600&auto=format&fit=crop',
  'Programming': 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?q=80&w=600&auto=format&fit=crop',
  'AI & ML': 'https://images.unsplash.com/photo-1677442136019-21780efad99a?q=80&w=600&auto=format&fit=crop',
  'Data Science': 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?q=80&w=600&auto=format&fit=crop'
};

const specificCourseImages = {
  'Python Programming Bootcamp': 'https://images.unsplash.com/photo-1526379095098-d400fd0bf935?q=80&w=600&auto=format&fit=crop',
  'Data Structures & Algorithms Deep Dive': 'https://images.unsplash.com/photo-1607799279861-4dd421887fb3?q=80&w=600&auto=format&fit=crop'
};

const updateThumbnails = async () => {
  try {
    await connectDB();
    console.log('Connected to MongoDB. Scanning courses...');

    const courses = await Course.find();
    console.log(`Found ${courses.length} courses to inspect.\n`);

    for (const course of courses) {
      // Determine the best image URL based on specific course title or general category
      const newUrl = specificCourseImages[course.title] || categoryImages[course.category] || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?q=80&w=600&auto=format&fit=crop';
      
      console.log(`Course: "${course.title}"`);
      console.log(`Category: "${course.category}"`);
      console.log(`Old Image: "${course.thumbnail?.url}"`);
      console.log(`New Image: "${newUrl}"`);
      
      course.thumbnail = {
        url: newUrl,
        publicId: `${course.category.toLowerCase().replace(/[^a-z0-9]/g, '_')}_thumb`
      };
      
      await course.save();
      console.log('✅ Updated successfully!\n');
    }

    console.log('🎉 All courses successfully updated with context-relevant images!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error updating course thumbnails:', error);
    process.exit(1);
  }
};

updateThumbnails();

import { useState, useEffect } from 'react';
import { batchAPI, teacherAPI } from '../../services/api';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { 
  School, Users, BookOpen, ClipboardList, Award, Plus, 
  ChevronRight, Calendar, ExternalLink, CheckCircle, FileText, Send, Trash, Edit 
} from 'lucide-react';

const TeacherBatches = () => {
  const navigate = useNavigate();
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [activeTab, setActiveTab] = useState('students'); // 'students', 'courses', 'assignments', 'quizzes'
  const [pendingApprovals, setPendingApprovals] = useState([]);

  // Modals
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [showAssignmentModal, setShowAssignmentModal] = useState(false);
  const [showQuizModal, setShowQuizModal] = useState(false);
  const [showSubmissionsModal, setShowSubmissionsModal] = useState(false);
  const [showAttemptsModal, setShowAttemptsModal] = useState(false);
  const [showCreateBatchModal, setShowCreateBatchModal] = useState(false);
  const [newBatchForm, setNewBatchForm] = useState({
    batchName: '',
    description: ''
  });

  // Forms
  const [courseForm, setCourseForm] = useState({
    title: '',
    description: '',
    category: 'CA Intermediate',
    price: 0,
    duration: '3 months',
    level: 'Intermediate',
    language: 'English'
  });

  const [assignmentForm, setAssignmentForm] = useState({
    title: '',
    description: '',
    dueDate: '',
    courseId: '',
    batchId: ''
  });

  const [quizForm, setQuizForm] = useState({
    title: '',
    description: '',
    courseId: '',
    batchId: '',
    dueDate: '',
    duration: 30,
    questions: [
      { questionText: '', options: ['', '', '', ''], correctOptionIndex: 0, points: 1 }
    ]
  });

  // Dynamic Data Lists
  const [assignments, setAssignments] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [selectedQuiz, setSelectedQuiz] = useState(null);
  const [attempts, setAttempts] = useState([]);

  // Grading State
  const [gradingForm, setGradingForm] = useState({
    submissionId: '',
    grade: '',
    feedback: ''
  });

  useEffect(() => {
    fetchTeacherBatches();
  }, []);

  const fetchTeacherBatches = async () => {
    try {
      setLoading(true);
      const response = await batchAPI.getAll();
      setBatches(response.data.data.batches);
    } catch (error) {
      console.error('Error fetching teacher batches:', error);
      toast.error('Failed to load assigned batches');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectBatch = async (batch) => {
    try {
      setLoading(true);
      const response = await batchAPI.getById(batch._id);
      setSelectedBatch(response.data.data.batch);
      setPendingApprovals(response.data.data.pendingApprovals || []);
      setActiveTab('students');
      
      // Fetch assignments & quizzes
      fetchAssignments(batch._id);
      fetchQuizzes(batch._id);
    } catch (error) {
      console.error('Error loading batch details:', error);
      toast.error('Failed to load batch details');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (enrollmentId) => {
    try {
      setLoading(true);
      const response = await batchAPI.approveEnrollment(enrollmentId);
      toast.success(response.data?.message || 'Student enrollment approved!');
      
      // Refresh batch details
      const batchRes = await batchAPI.getById(selectedBatch._id);
      setSelectedBatch(batchRes.data.data.batch);
      setPendingApprovals(batchRes.data.data.pendingApprovals || []);
    } catch (error) {
      console.error('Error approving enrollment:', error);
      toast.error(error.response?.data?.message || 'Failed to approve enrollment');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    if (!newBatchForm.batchName) {
      toast.error('Please provide a batch name');
      return;
    }
    try {
      setLoading(true);
      const res = await batchAPI.createBatch(newBatchForm);
      toast.success(res.data?.message || 'Batch created successfully!');
      setShowCreateBatchModal(false);
      setNewBatchForm({ batchName: '', description: '' });
      fetchTeacherBatches();
    } catch (error) {
      console.error('Error creating batch:', error);
      toast.error(error.response?.data?.message || 'Failed to create batch');
    } finally {
      setLoading(false);
    }
  };

  const fetchAssignments = async (batchId) => {
    try {
      const response = await batchAPI.getAssignments(batchId);
      setAssignments(response.data.data.assignments);
    } catch (error) {
      console.error('Error loading assignments:', error);
    }
  };

  const fetchQuizzes = async (batchId) => {
    try {
      const response = await batchAPI.getQuizzes(batchId);
      setQuizzes(response.data.data.quizzes);
    } catch (error) {
      console.error('Error loading quizzes:', error);
    }
  };

  // Course Actions
  const handleCreateCourse = async (e) => {
    e.preventDefault();
    try {
      await batchAPI.createCourseInBatch(selectedBatch._id, courseForm);
      toast.success('Course created inside batch!');
      setShowCourseModal(false);
      // Reload batch details
      handleSelectBatch(selectedBatch);
    } catch (error) {
      console.error('Error creating course:', error);
      toast.error(error.response?.data?.message || 'Failed to create course');
    }
  };

  // Assignment Actions
  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...assignmentForm,
        batchId: selectedBatch._id
      };
      await batchAPI.createAssignment(payload);
      toast.success('Assignment published successfully!');
      setShowAssignmentModal(false);
      setAssignmentForm({ title: '', description: '', dueDate: '', courseId: '', batchId: '' });
      fetchAssignments(selectedBatch._id);
    } catch (error) {
      console.error('Error publishing assignment:', error);
      toast.error(error.response?.data?.message || 'Failed to create assignment');
    }
  };

  const handleViewSubmissions = async (assignment) => {
    try {
      setSelectedAssignment(assignment);
      const response = await batchAPI.getSubmissions(assignment._id);
      setSubmissions(response.data.data.submissions);
      setShowSubmissionsModal(true);
    } catch (error) {
      console.error('Error loading submissions:', error);
      toast.error('Failed to load submissions');
    }
  };

  const handleGradeSubmission = async (e) => {
    e.preventDefault();
    try {
      await batchAPI.gradeSubmission(gradingForm.submissionId, {
        grade: gradingForm.grade,
        feedback: gradingForm.feedback
      });
      toast.success('Grade submitted successfully!');
      // Refresh submissions
      const response = await batchAPI.getSubmissions(selectedAssignment._id);
      setSubmissions(response.data.data.submissions);
      setGradingForm({ submissionId: '', grade: '', feedback: '' });
    } catch (error) {
      console.error('Error grading submission:', error);
      toast.error('Failed to submit grade');
    }
  };

  // Quiz Actions
  const handleAddQuestion = () => {
    setQuizForm(prev => ({
      ...prev,
      questions: [...prev.questions, { questionText: '', options: ['', '', '', ''], correctOptionIndex: 0, points: 1 }]
    }));
  };

  const handleRemoveQuestion = (idx) => {
    if (quizForm.questions.length === 1) return;
    setQuizForm(prev => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== idx)
    }));
  };

  const handleQuestionChange = (idx, field, value) => {
    setQuizForm(prev => {
      const questions = [...prev.questions];
      questions[idx][field] = value;
      return { ...prev, questions };
    });
  };

  const handleOptionChange = (qIdx, optIdx, val) => {
    setQuizForm(prev => {
      const questions = [...prev.questions];
      questions[qIdx].options[optIdx] = val;
      return { ...prev, questions };
    });
  };

  const handleCreateQuiz = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...quizForm,
        batchId: selectedBatch._id
      };
      await batchAPI.createQuiz(payload);
      toast.success('Quiz created successfully!');
      setShowQuizModal(false);
      setQuizForm({
        title: '',
        description: '',
        courseId: '',
        batchId: '',
        dueDate: '',
        duration: 30,
        questions: [{ questionText: '', options: ['', '', '', ''], correctOptionIndex: 0, points: 1 }]
      });
      fetchQuizzes(selectedBatch._id);
    } catch (error) {
      console.error('Error creating quiz:', error);
      toast.error(error.response?.data?.message || 'Failed to create quiz');
    }
  };

  const handleViewAttempts = async (quiz) => {
    try {
      setSelectedQuiz(quiz);
      const response = await batchAPI.getAttempts(quiz._id);
      setAttempts(response.data.data.attempts);
      setShowAttemptsModal(true);
    } catch (error) {
      console.error('Error loading attempts:', error);
      toast.error('Failed to load attempts');
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold font-display text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <School className="w-7 h-7 text-primary" />
            My Batches
          </h1>
          <p className="text-sm text-slate-500">Manage learning groups, create curriculum, publish assignments, and grade quizzes.</p>
        </div>
        {selectedBatch ? (
          <button
            onClick={() => setSelectedBatch(null)}
            className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            Back to Batches
          </button>
        ) : (
          <button
            onClick={() => setShowCreateBatchModal(true)}
            className="px-4 py-2.5 bg-primary text-white rounded-xl font-bold text-sm hover:bg-primary/95 flex items-center gap-1.5 shadow-sm shadow-primary/10 transition-all"
          >
            <Plus className="w-4 h-4" /> Create Batch
          </button>
        )}
      </div>

      {!selectedBatch ? (
        /* Batches List */
        loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2].map(i => (
              <div key={i} className="animate-pulse bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl h-44"></div>
            ))}
          </div>
        ) : batches.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
            <School className="w-16 h-16 text-slate-300 dark:text-slate-700 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300">No batches assigned</h3>
            <p className="text-slate-500 text-sm mt-1">You are not currently assigned to any active batch groups. Contact Admin.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {batches.map((batch) => (
              <div 
                key={batch._id}
                className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-slate-100 font-display text-lg mb-2">{batch.name}</h3>
                  {batch.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mb-4 leading-relaxed">{batch.description}</p>
                  )}
                </div>

                <div className="space-y-4 pt-4 border-t border-slate-50 dark:border-slate-800/50">
                  <div className="flex gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5 text-emerald-500" /> {batch.students?.length || 0} Students</span>
                    <span className="flex items-center gap-1"><BookOpen className="w-3.5 h-3.5 text-blue-500" /> {batch.courses?.length || 0} Courses</span>
                  </div>

                  <button
                    onClick={() => handleSelectBatch(batch)}
                    className="w-full py-2 bg-primary/10 hover:bg-primary text-primary hover:text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1"
                  >
                    Manage Batch <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* Batch Dashboard View */
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar Tabs */}
          <div className="lg:col-span-1 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-2xl shadow-sm h-fit space-y-1">
            <div className="pb-3 mb-2 border-b border-slate-100 dark:border-slate-800/60">
              <h3 className="font-bold text-slate-800 dark:text-slate-100 font-display text-md truncate">{selectedBatch.name}</h3>
              <p className="text-[10px] text-slate-400 uppercase mt-0.5">Teacher Controls</p>
            </div>
            
            <button
              onClick={() => setActiveTab('students')}
              className={`w-full px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-2.5 transition-all ${
                activeTab === 'students' ? 'bg-primary text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Users className="w-4 h-4" /> Enrolled Students
            </button>
            <button
              onClick={() => setActiveTab('approvals')}
              className={`w-full px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-2.5 transition-all ${
                activeTab === 'approvals' ? 'bg-primary text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Users className="w-4 h-4 text-amber-500" /> Pending Approvals ({pendingApprovals.length})
            </button>
            <button
              onClick={() => setActiveTab('courses')}
              className={`w-full px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-2.5 transition-all ${
                activeTab === 'courses' ? 'bg-primary text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <BookOpen className="w-4 h-4" /> Batch Courses
            </button>
            <button
              onClick={() => setActiveTab('assignments')}
              className={`w-full px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-2.5 transition-all ${
                activeTab === 'assignments' ? 'bg-primary text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <ClipboardList className="w-4 h-4" /> Assignments
            </button>
            <button
              onClick={() => setActiveTab('quizzes')}
              className={`w-full px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-2.5 transition-all ${
                activeTab === 'quizzes' ? 'bg-primary text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Award className="w-4 h-4" /> Quizzes & Tests
            </button>
          </div>

          {/* Main Dashboard Panel */}
          <div className="lg:col-span-3 space-y-6">
            {/* STUDENTS TAB */}
            {activeTab === 'students' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                <h3 className="font-bold text-slate-800 dark:text-slate-100 text-base mb-4">Enrolled Students ({selectedBatch.students?.length || 0})</h3>
                {selectedBatch.students?.length === 0 ? (
                  <p className="text-slate-500 text-xs py-8 text-center">No students currently enrolled in this batch.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {selectedBatch.students.map(student => (
                      <div key={student._id} className="p-3 border border-slate-100 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-800/30 flex justify-between items-center">
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{student.name}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">{student.email}</p>
                        </div>
                        <span className="text-[10px] text-slate-400">{student.phone || 'N/A'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* PENDING APPROVALS TAB */}
            {activeTab === 'approvals' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                <h3 className="font-bold text-slate-800 dark:text-slate-100 text-base mb-4">Pending Approvals ({pendingApprovals.length})</h3>
                {pendingApprovals.length === 0 ? (
                  <p className="text-slate-500 text-xs py-8 text-center">No pending enrollment requests for this batch.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 uppercase font-semibold">
                          <th className="py-3">Student Name</th>
                          <th className="py-3">Email</th>
                          <th className="py-3">Phone</th>
                          <th className="py-3">Requested At</th>
                          <th className="py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendingApprovals.map(req => (
                          <tr key={req.enrollmentId} className="border-b border-slate-50 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-800/10">
                            <td className="py-3 font-semibold text-slate-800 dark:text-slate-200">{req.name}</td>
                            <td className="py-3 text-slate-500 dark:text-slate-400">{req.email}</td>
                            <td className="py-3 text-slate-500 dark:text-slate-400">{req.phone || 'N/A'}</td>
                            <td className="py-3 text-slate-400">
                              {new Date(req.requestedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                            </td>
                            <td className="py-3 text-right">
                              <button
                                onClick={() => handleApprove(req.enrollmentId)}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition-all"
                              >
                                Approve Student
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* COURSES TAB */}
            {activeTab === 'courses' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-6">
                <div className="flex justify-between items-center">
                  <h3 className="font-bold text-slate-800 dark:text-slate-100 text-base">Batch Courses ({selectedBatch.courses?.length || 0})</h3>
                  <button
                    onClick={() => setShowCourseModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create Course inside Batch
                  </button>
                </div>

                {selectedBatch.courses?.length === 0 ? (
                  <p className="text-slate-500 text-xs py-8 text-center">No courses currently associated with this batch.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {selectedBatch.courses.map(course => (
                      <div key={course._id} className="p-4 border border-slate-100 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-800/30 flex flex-col justify-between h-40">
                        <div className="flex gap-3">
                          <img 
                            src={course.thumbnail?.url || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=500&auto=format&fit=crop'} 
                            alt={course.title}
                            className="w-14 h-14 object-cover rounded-lg bg-slate-200"
                          />
                          <div className="overflow-hidden">
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-snug line-clamp-2">{course.title}</p>
                            <p className="text-[10px] text-slate-400 mt-1">{course.category} • {course.level}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => navigate(`/admin/courses/${course._id}/content`)} // Reuse the existing curriculum content editor
                          className="w-full py-1.5 mt-4 bg-slate-100 hover:bg-primary hover:text-white dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-lg transition-all flex items-center justify-center gap-1 border border-slate-200 dark:border-slate-700"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Manage Content (Modules, Lectures)
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ASSIGNMENTS TAB */}
            {activeTab === 'assignments' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-6">
                <div className="flex justify-between items-center">
                  <h3 className="font-bold text-slate-800 dark:text-slate-100 text-base">Assignments ({assignments.length})</h3>
                  {selectedBatch.courses?.length > 0 && (
                    <button
                      onClick={() => {
                        setAssignmentForm(prev => ({ ...prev, courseId: selectedBatch.courses[0]._id }));
                        setShowAssignmentModal(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" /> Create Assignment
                    </button>
                  )}
                </div>

                {assignments.length === 0 ? (
                  <p className="text-slate-500 text-xs py-8 text-center">No assignments published for this batch.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {assignments.map(assignment => (
                      <div key={assignment._id} className="py-4 flex justify-between items-center gap-4">
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{assignment.title}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">Course: {assignment.courseId?.title}</p>
                          <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-red-400" /> Due: {new Date(assignment.dueDate).toLocaleDateString()} {new Date(assignment.dueDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                        <button
                          onClick={() => handleViewSubmissions(assignment)}
                          className="px-3.5 py-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-lg transition-all border border-slate-200 dark:border-slate-700 flex items-center gap-1"
                        >
                          Submissions
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* QUIZZES TAB */}
            {activeTab === 'quizzes' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-6">
                <div className="flex justify-between items-center">
                  <h3 className="font-bold text-slate-800 dark:text-slate-100 text-base">Quizzes & Tests ({quizzes.length})</h3>
                  {selectedBatch.courses?.length > 0 && (
                    <button
                      onClick={() => {
                        setQuizForm(prev => ({ ...prev, courseId: selectedBatch.courses[0]._id }));
                        setShowQuizModal(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" /> Create Quiz
                    </button>
                  )}
                </div>

                {quizzes.length === 0 ? (
                  <p className="text-slate-500 text-xs py-8 text-center">No quizzes published for this batch.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {quizzes.map(quiz => (
                      <div key={quiz._id} className="py-4 flex justify-between items-center gap-4">
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{quiz.title}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">Course: {quiz.courseId?.title} • Questions: {quiz.questions?.length}</p>
                          <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-red-400" /> Deadline: {new Date(quiz.dueDate).toLocaleDateString()}
                          </p>
                        </div>
                        <button
                          onClick={() => handleViewAttempts(quiz)}
                          className="px-3.5 py-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-lg transition-all border border-slate-200 dark:border-slate-700 flex items-center gap-1"
                        >
                          View Results
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Course Modal */}
      {showCourseModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex justify-center items-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 w-full max-w-lg rounded-2xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex justify-between items-center">
              <h3 className="font-bold font-display text-slate-800 dark:text-slate-100 text-sm">Create Course inside Batch</h3>
              <button onClick={() => setShowCourseModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateCourse} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Course Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Accounts Chapter 4 Mastery"
                  value={courseForm.title}
                  onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                  className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Description</label>
                <textarea
                  required
                  placeholder="Course concepts covered, expectations..."
                  value={courseForm.description}
                  onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                  className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs h-20"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Category</label>
                  <select
                    value={courseForm.category}
                    onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                    className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                  >
                    <option value="CA Foundation">CA Foundation</option>
                    <option value="CA Intermediate">CA Intermediate</option>
                    <option value="CA Final">CA Final</option>
                    <option value="Programming">Programming</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Duration</label>
                  <input
                    type="text"
                    value={courseForm.duration}
                    onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
                    className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                  />
                </div>
              </div>

              <div className="flex gap-3 justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCourseModal(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 font-semibold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-white font-semibold text-xs rounded-xl"
                >
                  Create Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assignment Modal */}
      {showAssignmentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex justify-center items-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 w-full max-w-lg rounded-2xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex justify-between items-center">
              <h3 className="font-bold font-display text-slate-800 dark:text-slate-100 text-sm">Publish Assignment</h3>
              <button onClick={() => setShowAssignmentModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateAssignment} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Select Course</label>
                <select
                  required
                  value={assignmentForm.courseId}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, courseId: e.target.value })}
                  className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                >
                  {selectedBatch.courses.map(c => (
                    <option key={c._id} value={c._id}>{c.title}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Assignment Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Chapter 4 Practice Homework"
                  value={assignmentForm.title}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, title: e.target.value })}
                  className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Instructions</label>
                <textarea
                  required
                  placeholder="Explain submission instructions, files to upload, etc."
                  value={assignmentForm.description}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, description: e.target.value })}
                  className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs h-24"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Due Date & Time</label>
                <input
                  type="datetime-local"
                  required
                  value={assignmentForm.dueDate}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, dueDate: e.target.value })}
                  className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                />
              </div>

              <div className="flex gap-3 justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAssignmentModal(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 font-semibold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-white font-semibold text-xs rounded-xl"
                >
                  Publish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Submissions Modal */}
      {showSubmissionsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex justify-center items-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 w-full max-w-3xl rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex justify-between items-center">
              <div>
                <h3 className="font-bold font-display text-slate-800 dark:text-slate-100 text-sm">Submissions: {selectedAssignment?.title}</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Grade student homework submissions</p>
              </div>
              <button onClick={() => setShowSubmissionsModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Column: Submissions List */}
              <div className="space-y-4">
                <h4 className="font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider">Submissions ({submissions.length})</h4>
                {submissions.length === 0 ? (
                  <p className="text-slate-500 text-xs py-8 text-center">No submissions yet.</p>
                ) : (
                  <div className="space-y-2">
                    {submissions.map(sub => (
                      <div 
                        key={sub._id}
                        onClick={() => setGradingForm({ submissionId: sub._id, grade: sub.grade || '', feedback: sub.feedback || '' })}
                        className={`p-3 border rounded-xl cursor-pointer transition-all ${
                          gradingForm.submissionId === sub._id 
                            ? 'border-primary bg-primary/5' 
                            : 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20'
                        }`}
                      >
                        <div className="flex justify-between items-center">
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{sub.studentId?.name}</p>
                          <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${
                            sub.status === 'graded' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'
                          }`}>{sub.status}</span>
                        </div>
                        {sub.content && (
                          <p className="text-[11px] text-slate-500 mt-2 line-clamp-2 italic">"{sub.content}"</p>
                        )}
                        <p className="text-[9px] text-slate-400 mt-2">Submitted: {new Date(sub.submittedAt).toLocaleDateString()}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Grading Form */}
              <div className="border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-800 p-4 space-y-4">
                <h4 className="font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider">Grade Submission</h4>
                {!gradingForm.submissionId ? (
                  <p className="text-slate-500 text-xs py-12 text-center">Select a submission from the list to start grading.</p>
                ) : (
                  <form onSubmit={handleGradeSubmission} className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Grade / Score *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. A+, 95/100, Excellent"
                        value={gradingForm.grade}
                        onChange={(e) => setGradingForm({ ...gradingForm, grade: e.target.value })}
                        className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Feedback comments</label>
                      <textarea
                        placeholder="Provide student feedback on where they can improve..."
                        value={gradingForm.feedback}
                        onChange={(e) => setGradingForm({ ...gradingForm, feedback: e.target.value })}
                        className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs h-24"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center justify-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" /> Submit Grade
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quiz Modal */}
      {showQuizModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex justify-center items-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex justify-between items-center">
              <h3 className="font-bold font-display text-slate-800 dark:text-slate-100 text-sm">Create New Quiz</h3>
              <button onClick={() => setShowQuizModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            
            <form onSubmit={handleCreateQuiz} className="p-6 overflow-y-auto flex-1 space-y-6">
              {/* Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Select Course</label>
                  <select
                    required
                    value={quizForm.courseId}
                    onChange={(e) => setQuizForm({ ...quizForm, courseId: e.target.value })}
                    className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                  >
                    {selectedBatch.courses.map(c => (
                      <option key={c._id} value={c._id}>{c.title}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Quiz Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Accounts Chapter 4 Quick Test"
                    value={quizForm.title}
                    onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })}
                    className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Duration (minutes)</label>
                  <input
                    type="number"
                    required
                    value={quizForm.duration}
                    onChange={(e) => setQuizForm({ ...quizForm, duration: parseInt(e.target.value) })}
                    className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Deadline</label>
                  <input
                    type="datetime-local"
                    required
                    value={quizForm.dueDate}
                    onChange={(e) => setQuizForm({ ...quizForm, dueDate: e.target.value })}
                    className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                  />
                </div>
              </div>

              {/* Dynamic Questions List */}
              <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex justify-between items-center">
                  <h4 className="font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider">Questions</h4>
                  <button
                    type="button"
                    onClick={handleAddQuestion}
                    className="px-3 py-1 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[10px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Question
                  </button>
                </div>

                {quizForm.questions.map((quest, qIdx) => (
                  <div key={qIdx} className="p-4 border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 rounded-2xl space-y-3 relative">
                    {quizForm.questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveQuestion(qIdx)}
                        className="absolute right-3 top-3 text-red-500 hover:bg-red-500/10 p-1.5 rounded-lg"
                      >
                        <Trash className="w-4 h-4" />
                      </button>
                    )}

                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Question {qIdx + 1}</span>
                      <input
                        type="text"
                        required
                        placeholder="e.g. What is the basic rule of Debit and Credit?"
                        value={quest.questionText}
                        onChange={(e) => handleQuestionChange(qIdx, 'questionText', e.target.value)}
                        className="w-full px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {quest.options.map((opt, optIdx) => (
                        <div key={optIdx} className="space-y-1">
                          <label className="text-[9px] font-semibold text-slate-400">Option {optIdx + 1}</label>
                          <input
                            type="text"
                            required
                            placeholder={`Option ${optIdx + 1}`}
                            value={opt}
                            onChange={(e) => handleOptionChange(qIdx, optIdx, e.target.value)}
                            className="w-full px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-2">
                      <div className="space-y-1">
                        <label className="text-[9px] font-bold text-slate-400 uppercase">Correct Option Index</label>
                        <select
                          value={quest.correctOptionIndex}
                          onChange={(e) => handleQuestionChange(qIdx, 'correctOptionIndex', parseInt(e.target.value))}
                          className="w-full px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                        >
                          <option value={0}>Option 1</option>
                          <option value={1}>Option 2</option>
                          <option value={2}>Option 3</option>
                          <option value={3}>Option 4</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[9px] font-bold text-slate-400 uppercase">Points / Weight</label>
                        <input
                          type="number"
                          value={quest.points}
                          onChange={(e) => handleQuestionChange(qIdx, 'points', parseInt(e.target.value))}
                          className="w-full px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Form Actions */}
              <div className="flex gap-3 justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowQuizModal(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 font-semibold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-white font-semibold text-xs rounded-xl"
                >
                  Publish Quiz
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attempts Modal */}
      {showAttemptsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex justify-center items-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex justify-between items-center">
              <div>
                <h3 className="font-bold font-display text-slate-800 dark:text-slate-100 text-sm">Quiz Results: {selectedQuiz?.title}</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">View scores and completion statuses</p>
              </div>
              <button onClick={() => setShowAttemptsModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1">
              {attempts.length === 0 ? (
                <p className="text-slate-500 text-xs py-8 text-center">No student has attempted this quiz yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 uppercase text-[10px] font-bold">
                        <th className="py-2.5">Student Name</th>
                        <th className="py-2.5">Email</th>
                        <th className="py-2.5">Score</th>
                        <th className="py-2.5">Percentage</th>
                        <th className="py-2.5">Date Attempted</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50 dark:divide-slate-800/60 font-semibold text-slate-700 dark:text-slate-300">
                      {attempts.map(att => {
                        const pct = Math.round((att.score / att.totalPoints) * 100);
                        return (
                          <tr key={att._id}>
                            <td className="py-3 font-bold text-slate-800 dark:text-slate-200">{att.studentId?.name}</td>
                            <td className="py-3 text-slate-500">{att.studentId?.email}</td>
                            <td className="py-3">{att.score} / {att.totalPoints}</td>
                            <td className="py-3">
                              <span className={`px-2 py-0.5 rounded-full font-extrabold ${
                                pct >= 80 ? 'bg-emerald-500/10 text-emerald-600' : pct >= 50 ? 'bg-amber-500/10 text-amber-600' : 'bg-red-500/10 text-red-500'
                              }`}>{pct}%</span>
                            </td>
                            <td className="py-3 text-slate-400">{new Date(att.submittedAt).toLocaleDateString()}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Create Batch Modal */}
      {showCreateBatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-scale-up">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/30">
              <h3 className="font-bold font-display text-slate-800 dark:text-slate-100 text-sm">Create New Batch</h3>
              <button 
                onClick={() => setShowCreateBatchModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-semibold"
              >
                Close
              </button>
            </div>
            
            <form onSubmit={handleCreateBatch} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-400 uppercase">Batch Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CA Intermediate Nov 2026"
                  value={newBatchForm.batchName}
                  onChange={(e) => setNewBatchForm(prev => ({ ...prev, batchName: e.target.value }))}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-400 uppercase">Description</label>
                <textarea
                  placeholder="Provide batch details..."
                  value={newBatchForm.description}
                  onChange={(e) => setNewBatchForm(prev => ({ ...prev, description: e.target.value }))}
                  rows={3}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-md shadow-primary/10 hover:bg-primary/95 transition-all flex items-center justify-center gap-1.5"
              >
                {loading ? 'Creating...' : 'Create Batch'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherBatches;

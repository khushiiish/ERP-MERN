import { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { Avatar } from '../../components/ui/Avatar';
import { teacherAPI } from '../../services/api';
import toast from 'react-hot-toast';
import { 
  School, Users, Check, X, ShieldAlert, BookOpen, Clock, Phone, Mail, 
  Plus, ArrowLeft, Layers, FileText, ChevronRight, Sparkles 
} from 'lucide-react';
import { cn, formatDate } from '../../lib/utils';

export default function TeacherBatches() {
  const [activeTab, setActiveTab] = useState('batches');
  const [batches, setBatches] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Selection / Sub-batch view state
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [subBatches, setSubBatches] = useState([]);
  const [loadingSubBatches, setLoadingSubBatches] = useState(false);

  // Modals state
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [showSubBatchModal, setShowSubBatchModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [processingId, setProcessingId] = useState(null);

  // Batch Form State
  const [batchForm, setBatchForm] = useState({
    title: '',
    description: '',
    category: 'Development',
    duration: '',
    level: 'Beginner',
    thumbnailUrl: ''
  });

  // Sub-batch Form State
  const [subBatchForm, setSubBatchForm] = useState({
    title: '',
    description: '',
    order: 1
  });

  // Rejection state
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [batchesRes, requestsRes] = await Promise.all([
        teacherAPI.getCourses(),
        teacherAPI.getPendingEnrollments()
      ]);
      setBatches(batchesRes.data?.data?.courses || []);
      setRequests(requestsRes.data?.data?.requests || []);
    } catch (err) {
      console.error('Error fetching teacher data:', err);
      toast.error('Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  const loadSubBatches = async (batchId) => {
    try {
      setLoadingSubBatches(true);
      const res = await teacherAPI.getSubBatches(batchId);
      setSubBatches(res.data?.data?.modules || []);
    } catch (err) {
      console.error('Error loading sub-batches:', err);
      toast.error('Failed to load sub-batches.');
    } finally {
      setLoadingSubBatches(false);
    }
  };

  const handleBatchClick = (batch) => {
    setSelectedBatch(batch);
    loadSubBatches(batch._id);
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      const res = await teacherAPI.createBatch(batchForm);
      toast.success(res.data?.message || 'Batch created successfully!');
      setShowBatchModal(false);
      setBatchForm({
        title: '',
        description: '',
        category: 'Development',
        duration: '',
        level: 'Beginner',
        thumbnailUrl: ''
      });
      // Refresh list
      const batchesRes = await teacherAPI.getCourses();
      setBatches(batchesRes.data?.data?.courses || []);
    } catch (err) {
      console.error('Error creating batch:', err);
      toast.error(err.response?.data?.message || 'Failed to create batch.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSubBatch = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;
    try {
      setLoadingSubBatches(true);
      const res = await teacherAPI.createSubBatch(selectedBatch._id, subBatchForm);
      toast.success(res.data?.message || 'Sub-batch created successfully!');
      setShowSubBatchModal(false);
      setSubBatchForm({
        title: '',
        description: '',
        order: subBatches.length + 1
      });
      // Reload sub-batches list
      await loadSubBatches(selectedBatch._id);
    } catch (err) {
      console.error('Error creating sub-batch:', err);
      toast.error(err.response?.data?.message || 'Failed to create sub-batch.');
    } finally {
      setLoadingSubBatches(false);
    }
  };

  const handleApprove = async (requestId) => {
    try {
      setProcessingId(requestId);
      const res = await teacherAPI.processEnrollment(requestId, 'approve');
      toast.success(res.data?.message || 'Enrollment request approved!');
      
      // Update local state instantly
      setRequests(prev => prev.filter(r => r._id !== requestId));
      // Re-fetch batches to update count
      const batchesRes = await teacherAPI.getCourses();
      setBatches(batchesRes.data?.data?.courses || []);
    } catch (err) {
      console.error('Error approving enrollment:', err);
      toast.error(err.response?.data?.message || 'Failed to approve enrollment.');
    } finally {
      setProcessingId(null);
    }
  };

  const openRejectModal = (requestId) => {
    setSelectedRequestId(requestId);
    setRejectionReason('');
    setShowRejectModal(true);
  };

  const handleReject = async () => {
    if (!selectedRequestId) return;
    try {
      setProcessingId(selectedRequestId);
      setShowRejectModal(false);
      const res = await teacherAPI.processEnrollment(selectedRequestId, 'reject', rejectionReason);
      toast.success(res.data?.message || 'Enrollment request rejected.');
      
      // Update local state instantly
      setRequests(prev => prev.filter(r => r._id !== selectedRequestId));
    } catch (err) {
      console.error('Error rejecting enrollment:', err);
      toast.error(err.response?.data?.message || 'Failed to reject enrollment.');
    } finally {
      setProcessingId(null);
      setSelectedRequestId(null);
    }
  };

  if (loading && batches.length === 0 && requests.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-emerald-500"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      {/* Welcome Banner */}
      <div className="page-header">
        <div className="bg-gradient-to-r from-emerald-600 to-emerald-400 rounded-2xl p-6 text-white shadow-lg shadow-emerald-500/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold font-display">Batch Management & Approvals 👨‍🏫</h1>
            <p className="text-emerald-100 mt-1 text-sm">
              Manage your student batches, course modules, and verify enrollment requests.
            </p>
          </div>
          <Button 
            onClick={() => setShowBatchModal(true)}
            className="bg-white text-emerald-700 hover:bg-emerald-50 font-bold shadow-md gap-2"
          >
            <Plus className="w-4 h-4" /> Create Batch
          </Button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex border-b border-border">
        <button
          onClick={() => {
            setActiveTab('batches');
            setSelectedBatch(null);
          }}
          className={cn(
            "px-6 py-3 font-semibold text-sm transition-all border-b-2 -mb-px flex items-center gap-2",
            activeTab === 'batches' 
              ? "border-emerald-500 text-emerald-600 dark:text-emerald-400" 
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <School className="w-4 h-4" />
          My Batches ({batches.length})
        </button>
        <button
          onClick={() => setActiveTab('approvals')}
          className={cn(
            "px-6 py-3 font-semibold text-sm transition-all border-b-2 -mb-px flex items-center gap-2 relative",
            activeTab === 'approvals' 
              ? "border-emerald-500 text-emerald-600 dark:text-emerald-400" 
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Users className="w-4 h-4" />
          Enrollment Requests
          {requests.length > 0 && (
            <span className="bg-amber-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold ml-1 animate-pulse">
              {requests.length}
            </span>
          )}
        </button>
      </div>

      {/* Content Area */}
      {activeTab === 'batches' ? (
        selectedBatch ? (
          /* Detailed Sub-Batches / Modules View */
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <button 
                onClick={() => setSelectedBatch(null)}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground font-semibold transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Batches
              </button>
              <Button
                onClick={() => {
                  setSubBatchForm(prev => ({ ...prev, order: subBatches.length + 1 }));
                  setShowSubBatchModal(true);
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 text-xs font-bold"
              >
                <Plus className="w-4 h-4" /> Add Sub-batch
              </Button>
            </div>

            <Card className="overflow-hidden border-emerald-500/10">
              <div className="p-6 bg-gradient-to-r from-emerald-50 to-teal-50/30 dark:from-emerald-950/20 dark:to-teal-950/5 border-b border-border">
                <div className="flex items-center gap-2.5 mb-2">
                  <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {selectedBatch.category}
                  </Badge>
                  <Badge variant="outline">
                    {selectedBatch.level}
                  </Badge>
                </div>
                <h2 className="text-xl font-bold text-foreground">{selectedBatch.title}</h2>
                <p className="text-sm text-muted-foreground mt-2 max-w-3xl leading-relaxed">
                  {selectedBatch.description}
                </p>
              </div>

              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-sm flex items-center gap-2 text-foreground">
                    <Layers className="w-4 h-4 text-emerald-500" />
                    Sub-Batches / Course Modules ({subBatches.length})
                  </h3>
                </div>

                {loadingSubBatches && subBatches.length === 0 ? (
                  <div className="flex justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-emerald-500"></div>
                  </div>
                ) : subBatches.length === 0 ? (
                  <div className="text-center py-12 border-2 border-dashed border-border rounded-xl">
                    <Layers className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                    <h4 className="font-semibold text-sm mb-1">No Sub-batches Created Yet</h4>
                    <p className="text-xs text-muted-foreground mb-4">Add sub-batches like HTML, CSS, JavaScript, or Backend to organize this batch.</p>
                    <Button
                      onClick={() => setShowSubBatchModal(true)}
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      Create First Sub-batch
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {subBatches.map((sub, idx) => (
                      <div 
                        key={sub._id} 
                        className="p-4 rounded-xl border border-border bg-card hover:border-emerald-500/20 transition-all flex items-start gap-4 group hover:shadow-sm"
                      >
                        <div className="h-10 w-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-bold text-sm flex items-center justify-center shrink-0 border border-emerald-100 dark:border-emerald-950">
                          {idx + 1}
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-bold text-sm text-foreground group-hover:text-emerald-500 transition-colors">{sub.title}</h4>
                          <p className="text-xs text-muted-foreground leading-relaxed">{sub.description}</p>
                          <div className="flex items-center gap-1.5 pt-2 text-[10px] text-muted-foreground font-semibold">
                            <Badge variant="secondary" className="px-1.5 py-0">
                              Order: {sub.order}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          /* Grid View of Batches */
          <div>
            {batches.length === 0 ? (
              <Card>
                <CardContent className="py-20 text-center max-w-md mx-auto space-y-4">
                  <BookOpen className="w-12 h-12 text-emerald-500 mx-auto bg-emerald-500/10 p-2.5 rounded-full" />
                  <h3 className="text-lg font-bold">No Batches Found</h3>
                  <p className="text-muted-foreground text-sm">
                    You have not assigned or created any student batches yet. Let's create your first batch now!
                  </p>
                  <Button 
                    onClick={() => setShowBatchModal(true)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    Create First Batch
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {batches.map(batch => (
                  <Card 
                    key={batch._id} 
                    onClick={() => handleBatchClick(batch)}
                    className="overflow-hidden hover:shadow-card hover:border-emerald-500/30 transition-all group duration-300 cursor-pointer"
                  >
                    <div className="h-32 bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center relative">
                      {batch.thumbnail?.url ? (
                        <img src={batch.thumbnail.url} alt={batch.title} className="w-full h-full object-cover" />
                      ) : (
                        <School className="w-10 h-10 text-white/50" />
                      )}
                      <Badge className="absolute top-3 right-3 bg-white/20 backdrop-blur-md border border-white/10 text-white hover:bg-white/30">
                        {batch.category}
                      </Badge>
                    </div>
                    <CardContent className="p-5">
                      <h3 className="font-semibold text-foreground mb-1 line-clamp-1 group-hover:text-emerald-500 transition-colors">{batch.title}</h3>
                      <p className="text-xs text-muted-foreground mb-4 line-clamp-2">{batch.description}</p>
                      
                      <div className="flex items-center justify-between text-xs text-muted-foreground pt-3 border-t border-border mb-3">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-emerald-500" /> {batch.duration || '10 Weeks'}
                        </span>
                        <span className="flex items-center gap-1 font-semibold text-foreground bg-accent/50 px-2 py-1 rounded-lg">
                          <Users className="w-3.5 h-3.5 text-blue-500" /> {batch.enrolledStudents || 0} Students
                        </span>
                      </div>

                      <div className="flex gap-2 pt-1">
                        <Button 
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBatch(batch);
                            setSubBatchForm(prev => ({ ...prev, order: 1 }));
                            setShowSubBatchModal(true);
                          }}
                          className="flex-1 h-8 text-xs font-bold border-emerald-200 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-950 dark:hover:bg-emerald-950/20"
                        >
                          <Plus className="w-3.5 h-3.5 mr-1" /> Add Sub-batch
                        </Button>
                        <Button 
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBatchClick(batch);
                          }}
                          className="flex-1 h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          View Modules
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )
      ) : (
        /* Enrollment Requests list view */
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle className="text-lg">Pending student enrollments waiting for verification</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {requests.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <Check className="w-12 h-12 text-emerald-500 mx-auto bg-emerald-500/10 p-2.5 rounded-full" />
                <h3 className="text-lg font-semibold">All Caught Up!</h3>
                <p className="text-muted-foreground text-sm max-w-sm mx-auto">There are no pending student enrollment requests for your courses.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student Info</TableHead>
                      <TableHead>Requested Batch</TableHead>
                      <TableHead>Requested On</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {requests.map(req => (
                      <TableRow key={req._id} className="hover:bg-accent/20">
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar name={req.studentId?.name || 'Student'} className="h-9 w-9 bg-emerald-500/10 text-emerald-600 font-bold" />
                            <div>
                              <p className="font-semibold text-sm text-foreground">{req.studentId?.name || 'Unknown student'}</p>
                              <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                                <span className="flex items-center gap-1"><Mail className="w-3 h-3" /> {req.studentId?.email}</span>
                                <span className="flex items-center gap-1"><Phone className="w-3 h-3" /> {req.studentId?.phone}</span>
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium text-sm text-foreground">{req.courseId?.title || 'Unknown Batch'}</p>
                            <Badge variant="outline" className="mt-1 text-[10px] px-1.5 py-0">
                              {req.courseId?.category}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatDate(req.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              disabled={processingId !== null}
                              onClick={() => handleApprove(req._id)}
                              className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1 px-3"
                            >
                              {processingId === req._id ? (
                                <div className="h-3 w-3 animate-spin rounded-full border border-white border-t-transparent" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={processingId !== null}
                              onClick={() => openRejectModal(req._id)}
                              className="h-8 border-red-200 text-red-600 hover:bg-red-50 dark:border-red-950 dark:hover:bg-red-950/20 text-xs font-bold gap-1 px-3"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create Batch Modal */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl animate-scale-in">
            <div className="flex items-center justify-between pb-4 border-b border-border mb-4">
              <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                <School className="w-5 h-5 text-emerald-500" /> Create New Batch
              </h3>
              <button onClick={() => setShowBatchModal(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBatch} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Batch (Course) Title *</label>
                <input
                  type="text"
                  required
                  value={batchForm.title}
                  onChange={(e) => setBatchForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Web Development Masterclass"
                  className="w-full p-2.5 rounded-xl border border-border bg-accent/20 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Description *</label>
                <textarea
                  required
                  value={batchForm.description}
                  onChange={(e) => setBatchForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Provide a description detailing what student will learn in this batch."
                  className="w-full h-24 p-2.5 rounded-xl border border-border bg-accent/20 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm text-foreground resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Category *</label>
                  <select
                    value={batchForm.category}
                    onChange={(e) => setBatchForm(prev => ({ ...prev, category: e.target.value }))}
                    className="w-full p-2.5 rounded-xl border border-border bg-card focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm text-foreground"
                  >
                    <option value="Development">Development</option>
                    <option value="AI & ML">AI & ML</option>
                    <option value="Data Science">Data Science</option>
                    <option value="Programming">Programming</option>
                    <option value="CA Foundation">CA Foundation</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Duration *</label>
                  <input
                    type="text"
                    required
                    value={batchForm.duration}
                    onChange={(e) => setBatchForm(prev => ({ ...prev, duration: e.target.value }))}
                    placeholder="e.g. 12 Weeks or 120 hours"
                    className="w-full p-2.5 rounded-xl border border-border bg-accent/20 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Thumbnail Image URL (Optional)</label>
                <input
                  type="url"
                  value={batchForm.thumbnailUrl}
                  onChange={(e) => setBatchForm(prev => ({ ...prev, thumbnailUrl: e.target.value }))}
                  placeholder="e.g. https://images.unsplash.com/photo-..."
                  className="w-full p-2.5 rounded-xl border border-border bg-accent/20 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Difficulty Level</label>
                <div className="flex gap-4">
                  {['Beginner', 'Intermediate', 'Advanced'].map(lvl => (
                    <label key={lvl} className="flex items-center gap-2 cursor-pointer text-sm text-foreground">
                      <input
                        type="radio"
                        name="level"
                        checked={batchForm.level === lvl}
                        onChange={() => setBatchForm(prev => ({ ...prev, level: lvl }))}
                        className="accent-emerald-600"
                      />
                      {lvl}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-border mt-6">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowBatchModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6"
                >
                  Create Batch
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Sub-Batch Modal */}
      {showSubBatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl animate-scale-in">
            <div className="flex items-center justify-between pb-4 border-b border-border mb-4">
              <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Layers className="w-5 h-5 text-emerald-500" /> Add New Sub-Batch
              </h3>
              <button onClick={() => setShowSubBatchModal(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubBatch} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Sub-Batch (Module) Title *</label>
                <input
                  type="text"
                  required
                  value={subBatchForm.title}
                  onChange={(e) => setSubBatchForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. HTML & CSS Basics"
                  className="w-full p-2.5 rounded-xl border border-border bg-accent/20 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Description *</label>
                <textarea
                  required
                  value={subBatchForm.description}
                  onChange={(e) => setSubBatchForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe the topics and content covered in this sub-batch module."
                  className="w-full h-24 p-2.5 rounded-xl border border-border bg-accent/20 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm text-foreground resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Sorting Order</label>
                <input
                  type="number"
                  required
                  value={subBatchForm.order}
                  onChange={(e) => setSubBatchForm(prev => ({ ...prev, order: Number(e.target.value) }))}
                  className="w-full p-2.5 rounded-xl border border-border bg-accent/20 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm text-foreground"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-border mt-6">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowSubBatchModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6"
                >
                  Add Sub-batch
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rejection Reason Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl animate-scale-in">
            <div className="flex items-center gap-3 text-red-600 mb-4">
              <ShieldAlert className="w-6 h-6" />
              <h3 className="text-lg font-bold text-foreground">Reject Enrollment Request</h3>
            </div>
            
            <p className="text-sm text-muted-foreground mb-4">
              Are you sure you want to reject this student's enrollment request? Please provide a reason to help them understand.
            </p>

            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="e.g. Please complete your registration details or contact administration."
              className="w-full h-24 p-3 rounded-xl border border-border bg-accent/30 text-sm focus:outline-none focus:ring-1 focus:ring-emerald-500 mb-6 text-foreground resize-none"
            />

            <div className="flex justify-end gap-3">
              <Button
                variant="ghost"
                onClick={() => {
                  setShowRejectModal(false);
                  setSelectedRequestId(null);
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleReject}
                className="bg-red-600 hover:bg-red-700 text-white font-bold"
              >
                Reject Request
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

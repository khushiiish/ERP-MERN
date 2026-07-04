import { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { teacherAPI, attendanceAPI, batchAPI } from '../../services/api';
import toast from 'react-hot-toast';
import { 
  Calendar, Users, Check, AlertTriangle, Layers, Save, Edit, RefreshCw 
} from 'lucide-react';
import { cn } from '../../lib/utils';

export default function TeacherAttendance() {
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [activeTab, setActiveTab] = useState('daily');
  
  const [roster, setRoster] = useState([]);
  const [monthlySummary, setMonthlySummary] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [saving, setSaving] = useState(false);

  // Fetch teacher's courses/batches on load
  useEffect(() => {
    const fetchCourses = async () => {
      try {
        const res = await batchAPI.getAll();
        const batchData = res.data?.data?.batches || [];
        const mapped = batchData.map(b => ({
          _id: b._id,
          title: b.batchName || b.name
        }));
        setCourses(mapped);
        if (mapped.length > 0) {
          setSelectedCourse(mapped[0]._id);
        }
      } catch (err) {
        console.error('Error fetching batches:', err);
        toast.error('Failed to load batches.');
      }
    };
    fetchCourses();
  }, []);

  // Fetch daily roster or monthly summary when course/date changes
  useEffect(() => {
    if (selectedCourse) {
      if (activeTab === 'daily') {
        fetchDailyRoster();
      } else {
        fetchMonthlySummary();
      }
    }
  }, [selectedCourse, selectedDate, activeTab]);

  const fetchDailyRoster = async () => {
    if (!selectedCourse || !selectedDate) return;
    try {
      setLoading(true);
      const res = await attendanceAPI.getClassDay({
        classId: selectedCourse,
        date: selectedDate
      });
      const records = res.data?.data?.records || [];
      setRoster(records);
      
      // Determine if there are already saved records for this day
      // (If at least one student status is not 'Absent' or warningFlag is present, or logs exist)
      // Actually, we can check if the API fetched saved logs or defaulted
      const hasLogs = records.some(r => r.status !== 'Absent' || r.warningFlag);
      setIsEditMode(hasLogs);
    } catch (err) {
      console.error('Error fetching daily roster:', err);
      toast.error('Failed to load daily attendance roster.');
    } finally {
      setLoading(false);
    }
  };

  const fetchMonthlySummary = async () => {
    if (!selectedCourse || !selectedDate) return;
    try {
      setLoading(true);
      const yearMonth = selectedDate.substring(0, 7); // YYYY-MM
      const res = await attendanceAPI.getMonthlySummary({
        classId: selectedCourse,
        month: yearMonth
      });
      setMonthlySummary(res.data?.data || []);
    } catch (err) {
      console.error('Error fetching monthly summary:', err);
      toast.error('Failed to load monthly attendance summary.');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = (studentId, newStatus) => {
    setRoster(prev => prev.map(student => 
      student.studentId === studentId 
        ? { ...student, status: newStatus } 
        : student
    ));
  };

  const handleSave = async () => {
    if (!selectedCourse || !selectedDate) return;
    try {
      setSaving(true);
      const formattedRecords = roster.map(r => ({
        studentId: r.studentId,
        status: r.status
      }));

      const payload = {
        classId: selectedCourse,
        date: selectedDate,
        records: formattedRecords
      };

      if (isEditMode) {
        // When editing existing records, we can call update or submit (submit performs upserts)
        await attendanceAPI.submit(payload);
        toast.success('Attendance records updated successfully!');
      } else {
        await attendanceAPI.submit(payload);
        toast.success('Attendance submitted successfully!');
        setIsEditMode(true);
      }
      fetchDailyRoster();
    } catch (err) {
      console.error('Error saving attendance:', err);
      toast.error(err.response?.data?.message || 'Failed to save attendance records.');
    } finally {
      setSaving(false);
    }
  };

  const triggerMarkAll = (status) => {
    setRoster(prev => prev.map(student => ({ ...student, status })));
    toast.success(`Marked all as ${status}`);
  };

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      {/* Banner */}
      <div className="page-header">
        <div className="bg-gradient-to-r from-emerald-600 to-emerald-400 rounded-2xl p-6 text-white shadow-lg shadow-emerald-500/10">
          <h1 className="text-2xl font-bold font-display">Class Attendance Roster 📅</h1>
          <p className="text-emerald-100 mt-1 text-sm">
            Mark daily presents/absents or overview aggregated monthly metrics for your classes.
          </p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-card border border-border p-4 rounded-xl">
        <div className="space-y-1">
          <label className="block text-xs font-bold text-muted-foreground uppercase">Class / Batch</label>
          <div className="relative">
            <select
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm font-semibold"
            >
              {courses.map(course => (
                <option key={course._id} value={course._id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-muted-foreground uppercase">Date Selection</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full p-2.5 rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm font-semibold"
          />
        </div>

        <div className="flex items-end justify-start md:justify-end">
          <Button 
            onClick={activeTab === 'daily' ? fetchDailyRoster : fetchMonthlySummary}
            variant="outline" 
            className="w-full md:w-auto gap-2 border-emerald-500/30 text-emerald-600 hover:bg-emerald-50 font-bold"
          >
            <RefreshCw className="w-4 h-4" /> Refresh Data
          </Button>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="flex border-b border-border">
        <button
          onClick={() => setActiveTab('daily')}
          className={cn(
            "px-6 py-3 font-semibold text-sm transition-all border-b-2 -mb-px flex items-center gap-2",
            activeTab === 'daily' 
              ? "border-emerald-500 text-emerald-600 dark:text-emerald-400" 
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Users className="w-4 h-4" />
          Day-wise Grid
        </button>
        <button
          onClick={() => setActiveTab('monthly')}
          className={cn(
            "px-6 py-3 font-semibold text-sm transition-all border-b-2 -mb-px flex items-center gap-2",
            activeTab === 'monthly' 
              ? "border-emerald-500 text-emerald-600 dark:text-emerald-400" 
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Layers className="w-4 h-4" />
          Monthly Aggregation Matrix
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'daily' ? (
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                Daily Attendance Spreadsheet
                <Badge variant={isEditMode ? "secondary" : "default"} className={cn(isEditMode ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800")}>
                  {isEditMode ? "Edit Mode" : "New Entry"}
                </Badge>
              </CardTitle>
            </div>
            
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => triggerMarkAll('Present')}
                className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold"
              >
                Mark All Present
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => triggerMarkAll('Absent')}
                className="text-xs text-red-600 hover:text-red-700 font-semibold"
              >
                Mark All Absent
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {loading ? (
              <div className="flex justify-center items-center py-16">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-emerald-500"></div>
              </div>
            ) : roster.length === 0 ? (
              <div className="text-center py-16">
                <Users className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <h3 className="font-semibold text-lg">No Enrolled Students</h3>
                <p className="text-muted-foreground text-sm">There are no students enrolled in this course/batch.</p>
              </div>
            ) : (
              <div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Student Name</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead className="text-center">Status Toggle</TableHead>
                        <TableHead className="text-center">Status Code</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {roster.map(student => (
                        <TableRow key={student.studentId} className="hover:bg-accent/20">
                          <TableCell className="font-semibold text-foreground">
                            {student.studentName}
                            {student.warningFlag && (
                              <Badge className="ml-2 bg-red-100 text-red-800 border-none font-bold animate-pulse text-[10px]">
                                Low Attendance!
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">{student.studentEmail}</TableCell>
                          <TableCell>
                            <div className="flex items-center justify-center gap-1 sm:gap-2">
                              {['Present', 'Absent', 'Late', 'Half-Day'].map(st => (
                                <button
                                  key={st}
                                  onClick={() => handleStatusChange(student.studentId, st)}
                                  className={cn(
                                    "px-3 py-1.5 rounded-lg text-xs font-bold transition-all border",
                                    student.status === st 
                                      ? st === 'Present' 
                                        ? "bg-emerald-600 border-emerald-600 text-white shadow-sm shadow-emerald-500/10"
                                        : st === 'Absent'
                                          ? "bg-red-600 border-red-600 text-white shadow-sm shadow-red-500/10"
                                          : st === 'Late'
                                            ? "bg-amber-500 border-amber-500 text-white shadow-sm shadow-amber-500/10"
                                            : "bg-blue-600 border-blue-600 text-white shadow-sm shadow-blue-500/10"
                                      : "bg-card border-border hover:bg-accent text-muted-foreground"
                                  )}
                                >
                                  {st}
                                </button>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <span className={cn(
                              "inline-flex items-center justify-center h-6 w-16 rounded-full text-[10px] font-bold uppercase",
                              student.status === 'Present' || student.status === 'present'
                                ? "bg-emerald-100 text-emerald-800"
                                : student.status === 'Absent' || student.status === 'absent'
                                  ? "bg-red-100 text-red-800"
                                  : student.status === 'Late'
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-blue-100 text-blue-800"
                            )}>
                              {student.status || 'Absent'}
                            </span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="p-4 border-t border-border flex justify-end">
                  <Button
                    onClick={handleSave}
                    disabled={saving}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2"
                  >
                    {saving ? (
                      <div className="h-4 w-4 animate-spin rounded-full border border-white border-t-transparent" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    {isEditMode ? "Save Changes" : "Submit Attendance"}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        /* Monthly Aggregation Matrix */
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-border">
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              Monthly Aggregation Matrix ({selectedDate.substring(0, 7)})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="flex justify-center items-center py-16">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-emerald-500"></div>
              </div>
            ) : monthlySummary.length === 0 ? (
              <div className="text-center py-16">
                <Layers className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <h3 className="font-semibold text-lg">No Monthly Summary Records</h3>
                <p className="text-muted-foreground text-sm">No attendance records have been registered for this month yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student Name</TableHead>
                      <TableHead>Total Working Days</TableHead>
                      <TableHead>Days Present</TableHead>
                      <TableHead>Days Absent</TableHead>
                      <TableHead>Lates / Half-days</TableHead>
                      <TableHead className="text-center">Attendance %</TableHead>
                      <TableHead className="text-center">Risk Assessment</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {monthlySummary.map(row => (
                      <TableRow key={row.studentId} className="hover:bg-accent/20">
                        <TableCell className="font-semibold text-foreground">{row.studentName}</TableCell>
                        <TableCell className="text-sm font-medium text-foreground">{row.totalWorkingDays}</TableCell>
                        <TableCell className="text-sm font-medium text-emerald-600">{row.daysPresent}</TableCell>
                        <TableCell className="text-sm font-medium text-red-500">{row.daysAbsent}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {row.daysLate} L / {row.daysHalfDay} H
                        </TableCell>
                        <TableCell className="text-center font-bold text-foreground">
                          {row.attendancePercentage}%
                        </TableCell>
                        <TableCell className="text-center">
                          {row.attendancePercentage < 75 ? (
                            <Badge className="bg-red-100 text-red-800 hover:bg-red-100/80 border-none font-bold gap-1">
                              <AlertTriangle className="w-3 h-3 text-red-600" /> At Risk (&lt;75%)
                            </Badge>
                          ) : (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100/80 border-none font-bold gap-1">
                              <Check className="w-3 h-3 text-emerald-600" /> Healthy
                            </Badge>
                          )}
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
    </div>
  );
}

import { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { parentAPI, attendanceAPI } from '../../services/api';
import toast from 'react-hot-toast';
import { 
  Calendar, Check, AlertTriangle, Activity, Clock, HelpCircle, User 
} from 'lucide-react';
import { cn } from '../../lib/utils';

export default function ParentAttendance() {
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().substring(0, 7)); // YYYY-MM
  
  const [studentInfo, setStudentInfo] = useState(null);
  const [summary, setSummary] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  // Fetch parent child linked courses and info
  useEffect(() => {
    const fetchChildData = async () => {
      try {
        setLoading(true);
        // Fetch dashboard to get child user details
        const dashRes = await parentAPI.getDashboard();
        setStudentInfo(dashRes.data?.data?.student || null);

        // Fetch child batches list
        const batchesRes = await parentAPI.getCourses();
        const batchItems = batchesRes.data?.data || [];
        const formattedList = batchItems.map(b => ({
          _id: b._id,
          title: b.batchName || b.name || 'Batch Group'
        }));
        setCourses(formattedList);

        if (formattedList.length > 0) {
          setSelectedCourse(formattedList[0]._id);
        }
      } catch (err) {
        console.error('Error loading parent child profile:', err);
        toast.error('Failed to load child profile data.');
      } finally {
        setLoading(false);
      }
    };
    fetchChildData();
  }, []);

  // Fetch summary and logs when course/month changes
  useEffect(() => {
    if (selectedCourse) {
      fetchAttendanceData();
    }
  }, [selectedCourse, selectedMonth]);

  const fetchAttendanceData = async () => {
    try {
      setLoading(true);
      
      // Fetch child monthly summary (scopes to child automatically on the backend)
      const summaryRes = await attendanceAPI.getMonthlySummary({
        classId: selectedCourse,
        month: selectedMonth
      });
      const summaryData = summaryRes.data?.data?.[0] || null;
      setSummary(summaryData);

      // Fetch child daily logs
      const logsRes = await attendanceAPI.getStudentLogs({
        classId: selectedCourse,
        month: selectedMonth
      });
      setLogs(logsRes.data?.data || []);

    } catch (err) {
      console.error('Error fetching child attendance:', err);
      toast.error('Failed to load child attendance data.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      {/* Header */}
      <div className="page-header flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="page-title text-3xl font-bold">Child Attendance Tracking 📅</h1>
          <p className="text-muted-foreground mt-1">
            Monitor classroom attendance, working days, and monthly progress logs for your child.
          </p>
        </div>
        {studentInfo && (
          <div className="flex items-center gap-2 bg-accent/60 px-3 py-1.5 rounded-lg border border-border">
            <User className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">
              Student: {studentInfo.name}
            </span>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-card border border-border p-4 rounded-xl">
        <div className="space-y-1">
          <label className="block text-xs font-bold text-muted-foreground uppercase">Child Batch</label>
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

        <div className="space-y-1">
          <label className="block text-xs font-bold text-muted-foreground uppercase">Select Month</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-full p-2.5 rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm font-semibold"
          />
        </div>
      </div>

      {loading && !summary ? (
        <div className="flex justify-center items-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <Card className="border-border">
              <CardContent className="p-5 flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-muted-foreground uppercase">Attendance Rate</p>
                  <p className="text-2xl font-black text-foreground">
                    {summary ? `${summary.attendancePercentage}%` : 'N/A'}
                  </p>
                </div>
                <div className={cn(
                  "p-2.5 rounded-xl",
                  summary && summary.attendancePercentage >= 75 
                    ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400" 
                    : "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400"
                )}>
                  <Activity className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardContent className="p-5 flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-muted-foreground uppercase">Presents Count</p>
                  <p className="text-2xl font-black text-emerald-600">
                    {summary ? summary.daysPresent : 0}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                  <Check className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardContent className="p-5 flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-muted-foreground uppercase">Absents Count</p>
                  <p className="text-2xl font-black text-red-500">
                    {summary ? summary.daysAbsent : 0}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardContent className="p-5 flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-muted-foreground uppercase">Lates / Half-days</p>
                  <p className="text-xl font-bold text-foreground">
                    {summary ? `${summary.daysLate} L / ${summary.daysHalfDay} H` : '0 L / 0 H'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">
                  <Clock className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Risk Alert Warning */}
          {summary && summary.attendancePercentage < 75 && (
            <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5 animate-bounce" />
              <div className="space-y-1 text-sm">
                <h4 className="font-bold">Low Attendance Notice!</h4>
                <p>Your child's attendance rate ({summary.attendancePercentage}%) in this course has fallen below the 75% threshold. Regular attendance is highly recommended for academic success.</p>
              </div>
            </div>
          )}

          {/* Calendar Logs Table */}
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary" /> Monthly Log Overview
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex justify-center items-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
                </div>
              ) : logs.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground text-sm space-y-1">
                  <HelpCircle className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                  <p className="font-semibold text-foreground">No classroom logs recorded</p>
                  <p>No attendance details have been recorded for your child this month yet.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Day of Week</TableHead>
                        <TableHead className="text-center">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {logs.map(log => {
                        const dateObj = new Date(log.date);
                        return (
                          <TableRow key={log._id}>
                            <TableCell className="font-semibold text-foreground">
                              {dateObj.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-sm">
                              {dateObj.toLocaleDateString(undefined, { weekday: 'long' })}
                            </TableCell>
                            <TableCell className="text-center">
                              <span className={cn(
                                "inline-flex items-center justify-center h-6 w-20 rounded-full text-[10px] font-bold uppercase",
                                log.status === 'Present' || log.status === 'present'
                                  ? "bg-emerald-100 text-emerald-800"
                                  : log.status === 'Absent' || log.status === 'absent'
                                    ? "bg-red-100 text-red-800"
                                    : log.status === 'Late'
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-blue-100 text-blue-800"
                              )}>
                                {log.status}
                              </span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
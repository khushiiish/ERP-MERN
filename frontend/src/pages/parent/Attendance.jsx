import { useEffect, useState } from 'react';
import { parentAPI } from '../../services/api';

import {
  Card,
  CardHeader,
  CardTitle,
  CardContent
} from '../../components/ui/Card';

import { CalendarDays } from 'lucide-react';

export default function ParentAttendance() {
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadAttendance = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await parentAPI.getAttendance();
        setAttendance(res?.data?.data || []);
      } catch (err) {
        console.error(err);
        setError(err?.response?.data?.message || 'Failed to load attendance records. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    loadAttendance();
  }, []);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="page-header">
        <h1 className="page-title text-3xl font-bold">Attendance Overview</h1>

        <p className="text-muted-foreground mt-1">
          Track your child's attendance and activity.
        </p>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-xl border border-destructive/20 text-sm">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Course Attendance</CardTitle>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex flex-col justify-center items-center py-12 gap-3">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              <p className="text-sm text-muted-foreground font-medium">Loading attendance records...</p>
            </div>
          ) : attendance.length === 0 ? (
            <p className="text-muted-foreground text-center py-6">
              No attendance records found.
            </p>
          ) : (
            <div className="space-y-4">
              {attendance.map((item, index) => (
                <div
                  key={index}
                  className="border rounded-xl p-4 flex justify-between items-center transition hover:shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <CalendarDays className="w-5 h-5 text-primary" />

                    <div>
                      <h3 className="font-semibold text-foreground">
                        {item?.course}
                      </h3>

                      <p className="text-sm text-muted-foreground">
                        Last Access:{' '}
                        {item?.lastAccessedDate
                          ? new Date(item.lastAccessedDate).toLocaleDateString(undefined, {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric'
                            })
                          : 'N/A'}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-medium text-sm">
                      {item?.progress || 0}%
                    </div>

                    <div
                      className={`text-xs capitalize ${
                        item?.status === 'completed'
                          ? 'text-green-600 font-medium'
                          : 'text-blue-600 font-medium'
                      }`}
                    >
                      {item?.status || 'active'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
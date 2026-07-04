import { useEffect, useState } from 'react';
import { parentAPI } from '../../services/api';

import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { BookOpen } from 'lucide-react';

export default function ParentCourses() {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadBatches = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await parentAPI.getCourses();
        setBatches(res?.data?.data || []);
      } catch (err) {
        console.error(err);
        setError(err?.response?.data?.message || 'Failed to load enrolled batches. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    loadBatches();
  }, []);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="page-header">
        <h1 className="page-title text-3xl font-bold">Child's Batches</h1>
        <p className="text-muted-foreground mt-1">
          View all enrolled learning groups and batches of your child.
        </p>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-xl border border-destructive/20 text-sm">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Enrolled Batches</CardTitle>
        </CardHeader>

        <CardContent> 
          {loading ? (
            <div className="flex flex-col justify-center items-center py-12 gap-3">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              <p className="text-sm text-muted-foreground font-medium">Loading batches...</p>
            </div>
          ) : batches.length === 0 ? (
            <p className="text-muted-foreground text-center py-6">
              No enrolled batches found.
            </p>
          ) : (
            <div className="space-y-4">
              {batches.map((item) => (
                <div
                  key={item?._id}
                  className="border rounded-xl p-4 flex items-center justify-between transition hover:shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <BookOpen className="w-5 h-5 text-primary" />

                    <div>
                      <h3 className="font-semibold text-foreground">
                        {item?.batchName}
                      </h3>

                      <p className="text-xs text-muted-foreground">
                        Instructor: {item?.teacher?.name || 'N/A'} ({item?.teacher?.email || 'N/A'})
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs capitalize font-bold ${
                      item?.isActive
                        ? 'bg-green-100 text-green-700'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {item?.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Spinner';
import { analyticsApi } from '../../lib/api';

const COLORS = ['#4F46E5', '#7C3AED', '#2563EB', '#0891B2', '#059669', '#D97706'];

export const AnalyticsPage: React.FC = () => {
  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: () => analyticsApi.overview().then((r) => r.data as {
      hiringFunnelData: Array<{ stage: string; count: number }>;
      topSources: Array<{ source: string; count: number }>;
    }),
    staleTime: 60_000,
  });

  const { data: timeData, isLoading: timeLoading } = useQuery({
    queryKey: ['analytics', 'time'],
    queryFn: () => analyticsApi.applicationsOverTime(90).then((r) => r.data as { data: Array<{ date: string; count: number }> }),
    staleTime: 60_000,
  });

  const { data: biasData, isLoading: biasLoading } = useQuery({
    queryKey: ['analytics', 'bias'],
    queryFn: () => analyticsApi.bias().then((r) => r.data as {
      biasReports: Array<{
        jobId: string;
        jobTitle: string;
        requires_review: boolean;
        disparity_flags: Array<{ group: string; disparity_ratio: number; severity: string }>;
        overall_pass_rate: number;
      }>;
    }),
    staleTime: 60_000,
  });

  return (
    <PageLayout title="Analytics">
      <div className="space-y-6">
        {/* Hiring Funnel */}
        <Card>
          <CardHeader>
            <h2 className="font-semibold text-gray-900">Hiring Funnel</h2>
          </CardHeader>
          <CardContent>
            {overviewLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={overview?.hiringFunnelData ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="stage" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-6">
          {/* Applications Over Time */}
          <Card>
            <CardHeader>
              <h2 className="font-semibold text-gray-900">Applications (Last 90 Days)</h2>
            </CardHeader>
            <CardContent>
              {timeLoading ? (
                <Skeleton className="h-48 w-full" />
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={timeData?.data ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10 }}
                      tickFormatter={(v) => v.slice(5)}
                    />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="count"
                      stroke="#4F46E5"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Top Sources */}
          <Card>
            <CardHeader>
              <h2 className="font-semibold text-gray-900">Candidate Sources</h2>
            </CardHeader>
            <CardContent>
              {overviewLoading ? (
                <Skeleton className="h-48 w-full" />
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={overview?.topSources ?? []}
                      dataKey="count"
                      nameKey="source"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label={({ source, percent }) =>
                        `${source} ${(percent * 100).toFixed(0)}%`
                      }
                    >
                      {(overview?.topSources ?? []).map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Bias Monitoring */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Bias & Fairness Monitoring</h2>
              <Badge variant="info">EEOC 4/5ths Rule</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {biasLoading ? (
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
              </div>
            ) : biasData?.biasReports.length === 0 ? (
              <p className="text-sm text-gray-500">No bias data available yet.</p>
            ) : (
              <div className="space-y-4">
                {biasData?.biasReports.map((report) => (
                  <div key={report.jobId} className="rounded-lg border border-border p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-medium text-gray-900">{report.jobTitle}</h3>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-500">
                          Pass rate: {((report.overall_pass_rate ?? 0) * 100).toFixed(0)}%
                        </span>
                        {report.requires_review ? (
                          <Badge variant="danger">⚠️ Review Required</Badge>
                        ) : (
                          <Badge variant="success">✓ No Issues</Badge>
                        )}
                      </div>
                    </div>
                    {report.disparity_flags && report.disparity_flags.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {report.disparity_flags.map((flag, i) => (
                          <div key={i} className="flex items-center gap-2 text-sm">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                flag.severity === 'high' ? 'bg-red-500' : 'bg-amber-500'
                              }`}
                            />
                            <span className="text-gray-700">
                              Source "{flag.group}": {(flag.disparity_ratio * 100).toFixed(0)}% of highest group rate
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PageLayout>
  );
};

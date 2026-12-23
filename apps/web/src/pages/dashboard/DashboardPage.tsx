import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Spinner';
import { analyticsApi } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import type { Application } from '../../types';

interface OverviewData {
  totalJobs: number;
  totalApplications: number;
  avgMatchScore: number;
  offerAcceptanceRate: number;
  hiringFunnelData: Array<{ stage: string; count: number }>;
  recentActivity: Application[];
}

const StatCard: React.FC<{
  label: string;
  value: string | number;
  trend?: string;
  trendUp?: boolean;
  loading?: boolean;
}> = ({ label, value, trend, trendUp, loading }) => (
  <Card>
    <CardContent className="py-5">
      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-16" />
        </div>
      ) : (
        <>
          <p className="text-sm text-gray-500">{label}</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">{value}</p>
          {trend && (
            <p className={`mt-1 text-xs ${trendUp ? 'text-green-600' : 'text-red-600'}`}>
              {trendUp ? '↑' : '↓'} {trend}
            </p>
          )}
        </>
      )}
    </CardContent>
  </Card>
);

const statusBadgeVariant = (status: string) => {
  const map: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'default'> = {
    APPLIED: 'default',
    SCREENED: 'info',
    SHORTLISTED: 'purple' as 'info',
    INTERVIEWING: 'warning',
    OFFER: 'success',
    HIRED: 'success',
    REJECTED: 'danger',
    WITHDRAWN: 'default',
  };
  return map[status] ?? 'default';
};

export const DashboardPage: React.FC = () => {
  const { user } = useAuthStore();
  const { data, isLoading } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: () => analyticsApi.overview().then((r) => r.data as OverviewData),
    staleTime: 60_000,
  });

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <PageLayout title="Dashboard">
      <div className="space-y-6">
        {/* Greeting */}
        <div>
          <h2 className="text-2xl font-semibold text-gray-900">
            {greeting()}, {user?.fullName?.split(' ')[0]} 👋
          </h2>
          <p className="mt-1 text-sm text-gray-500">Here's what's happening with your hiring pipeline.</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Open Jobs" value={data?.totalJobs ?? 0} loading={isLoading} />
          <StatCard label="Total Applicants" value={data?.totalApplications ?? 0} loading={isLoading} />
          <StatCard
            label="Avg Match Score"
            value={data ? `${Math.round(data.avgMatchScore * 100)}%` : '—'}
            loading={isLoading}
          />
          <StatCard
            label="Offer Acceptance"
            value={data ? `${data.offerAcceptanceRate}%` : '—'}
            loading={isLoading}
          />
        </div>

        {/* Hiring Funnel */}
        <Card>
          <CardContent>
            <h3 className="mb-4 font-semibold text-gray-900">Hiring Funnel</h3>
            {isLoading ? (
              <div className="space-y-2">
                {[...Array(6)].map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {data?.hiringFunnelData.map((stage) => {
                  const max = Math.max(...(data.hiringFunnelData.map((s) => s.count) ?? [1]));
                  const pct = max > 0 ? (stage.count / max) * 100 : 0;
                  return (
                    <div key={stage.stage} className="flex items-center gap-3">
                      <span className="w-28 text-sm text-gray-600">{stage.stage}</span>
                      <div className="flex-1 overflow-hidden rounded-full bg-gray-100">
                        <div
                          className="h-6 rounded-full bg-brand-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-sm font-medium text-gray-700">
                        {stage.count}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardContent>
            <h3 className="mb-4 font-semibold text-gray-900">Recent Activity</h3>
            {isLoading ? (
              <div className="space-y-3">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="flex-1 space-y-1">
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-3 w-32" />
                    </div>
                  </div>
                ))}
              </div>
            ) : data?.recentActivity.length === 0 ? (
              <p className="text-sm text-gray-500">No recent activity</p>
            ) : (
              <ul className="divide-y divide-border">
                {data?.recentActivity.map((app) => (
                  <li key={app.id} className="flex items-center gap-3 py-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
                      {app.candidate?.user?.fullName?.slice(0, 2).toUpperCase() ?? '??'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm font-medium text-gray-900">
                        {app.candidate?.user?.fullName ?? 'Unknown'}
                      </p>
                      <p className="truncate text-xs text-gray-500">
                        Applied for {app.job?.title ?? 'Unknown Job'}
                      </p>
                    </div>
                    <Badge variant={statusBadgeVariant(app.status)}>{app.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </PageLayout>
  );
};

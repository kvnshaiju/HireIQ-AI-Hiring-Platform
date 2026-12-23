import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';
import { Skeleton } from '../../components/ui/Spinner';
import { useAuthStore } from '../../stores/authStore';
import { jobsApi } from '../../lib/api';
import type { Job } from '../../types';

export const CandidatePortalPage: React.FC = () => {
  const { user } = useAuthStore();

  const { data: jobsData, isLoading: jobsLoading } = useQuery({
    queryKey: ['open-jobs-portal'],
    queryFn: () => jobsApi.listPublic({ limit: 5 }).then((r) => r.data),
    staleTime: 60_000,
  });

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <PageLayout title="My Portal">
      <div className="space-y-6">
        {/* Welcome */}
        <div className="rounded-2xl bg-gradient-to-r from-brand-500 to-brand-700 p-6 text-white">
          <h2 className="text-2xl font-bold">
            {greeting()}, {user?.fullName?.split(' ')[0]} 👋
          </h2>
          <p className="mt-1 text-brand-100">
            Your AI-powered job search assistant is ready.
          </p>
          <div className="mt-4 flex gap-3">
            <Link
              to="/portal/jobs"
              className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 transition-colors"
            >
              Browse Jobs
            </Link>
            <Link
              to="/portal/applications"
              className="rounded-lg border border-white/40 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
            >
              My Applications
            </Link>
          </div>
        </div>

        {/* Quick stats */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Jobs Available', value: jobsData?.total ?? '—', icon: '💼' },
            { label: 'Profile Complete', value: '80%', icon: '✅' },
            { label: 'AI Match Ready', value: 'Yes', icon: '🤖' },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="py-4 text-center">
                <div className="text-2xl mb-1">{stat.icon}</div>
                <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                <p className="text-xs text-gray-500 mt-0.5">{stat.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Latest open jobs */}
        <Card>
          <CardContent>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900">Latest Openings</h3>
              <Link to="/portal/jobs" className="text-sm text-brand-600 hover:text-brand-700 font-medium">
                View all →
              </Link>
            </div>
            {jobsLoading ? (
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {jobsData?.jobs.slice(0, 5).map((job) => (
                  <li key={job.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{job.title}</p>
                      <p className="text-xs text-gray-500">
                        {job.location ?? 'Remote'} · {job.remoteType ?? 'flexible'}
                        {job.salaryMin && ` · $${(job.salaryMin / 1000).toFixed(0)}k+`}
                      </p>
                    </div>
                    <Link
                      to={`/portal/jobs`}
                      className="text-xs font-medium text-brand-600 hover:text-brand-700"
                    >
                      Apply →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Tips */}
        <Card>
          <CardContent>
            <h3 className="font-semibold text-gray-900 mb-3">💡 Tips to improve your chances</h3>
            <ul className="space-y-2 text-sm text-gray-600">
              <li className="flex items-start gap-2">
                <span className="text-green-500 mt-0.5">✓</span>
                Upload an updated resume to get AI-powered match scores
              </li>
              <li className="flex items-start gap-2">
                <span className="text-green-500 mt-0.5">✓</span>
                Complete your profile with all your skills and experience
              </li>
              <li className="flex items-start gap-2">
                <span className="text-amber-500 mt-0.5">→</span>
                Practice with the AI interview simulator before your real interview
              </li>
              <li className="flex items-start gap-2">
                <span className="text-amber-500 mt-0.5">→</span>
                Apply to jobs where your skills match 70%+ for best results
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </PageLayout>
  );
};

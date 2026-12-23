import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Skeleton } from '../../components/ui/Spinner';
import { CreateJobModal } from './CreateJobModal';
import { EditJobModal } from './EditJobModal';
import { jobsApi } from '../../lib/api';
import type { Job, JobStatus } from '../../types';

const statusVariant = (status: JobStatus) => {
  const map: Record<JobStatus, 'success' | 'warning' | 'danger' | 'default'> = {
    OPEN: 'success',
    DRAFT: 'default',
    PAUSED: 'warning',
    CLOSED: 'danger',
  };
  return map[status];
};

export const JobsPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editJob, setEditJob] = useState<Job | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['jobs', search, statusFilter],
    queryFn: () =>
      jobsApi
        .list({ search: search || undefined, status: statusFilter || undefined })
        .then((r) => r.data),
    staleTime: 30_000,
  });

  return (
    <PageLayout
      title="Jobs"
      actions={
        <Button onClick={() => setShowCreate(true)}>
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Create Job
        </Button>
      }
    >
      {/* Filters */}
      <div className="mb-6 flex gap-3">
        <div className="flex-1 max-w-sm">
          <Input
            placeholder="Search jobs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-gray-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        >
          <option value="">All statuses</option>
          <option value="OPEN">Open</option>
          <option value="DRAFT">Draft</option>
          <option value="PAUSED">Paused</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>

      {/* Jobs list */}
      {isLoading ? (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <Card key={i}>
              <CardContent className="py-4">
                <div className="flex items-center gap-4">
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-4 w-32" />
                  </div>
                  <Skeleton className="h-6 w-16 rounded-full" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : data?.jobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100">
            <svg className="h-8 w-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900">No jobs found</h3>
          <p className="mt-1 text-sm text-gray-500">Create your first job posting to get started.</p>
          <Button className="mt-4" onClick={() => setShowCreate(true)}>
            Create Job
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {data?.jobs.map((job: Job) => (
            <Card key={job.id} className="transition-shadow hover:shadow-md">
              <CardContent className="py-4">
                <div className="flex items-center gap-4">
                  <Link to={`/jobs/${job.id}`} className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900">{job.title}</h3>
                      <Badge variant={statusVariant(job.status)}>{job.status}</Badge>
                    </div>
                    <div className="mt-1 flex items-center gap-4 text-sm text-gray-500">
                      {job.location && <span>📍 {job.location}</span>}
                      {job.remoteType && <span>🏠 {job.remoteType}</span>}
                      {job.salaryMin && job.salaryMax && (
                        <span>
                          💰 ${(job.salaryMin / 1000).toFixed(0)}k–${(job.salaryMax / 1000).toFixed(0)}k
                        </span>
                      )}
                      <span>
                        👥 {job._count?.applications ?? 0} applicant{job._count?.applications !== 1 ? 's' : ''}
                      </span>
                    </div>
                    {job.jobSkills.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {job.jobSkills.slice(0, 4).map((js) => (
                          <span key={js.skillId} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                            {js.skill.name}
                          </span>
                        ))}
                        {job.jobSkills.length > 4 && (
                          <span className="text-xs text-gray-400">+{job.jobSkills.length - 4} more</span>
                        )}
                      </div>
                    )}
                  </Link>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs text-gray-400">{new Date(job.createdAt).toLocaleDateString()}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => { e.preventDefault(); setEditJob(job); }}
                      className="text-gray-500 hover:text-brand-600"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                      Edit
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <CreateJobModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={() => { setShowCreate(false); refetch(); }}
      />

      {editJob && (
        <EditJobModal
          job={editJob}
          open={!!editJob}
          onClose={() => { setEditJob(null); refetch(); }}
        />
      )}
    </PageLayout>
  );
};

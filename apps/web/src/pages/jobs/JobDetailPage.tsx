import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Avatar } from '../../components/ui/Avatar';
import { Skeleton } from '../../components/ui/Spinner';
import { CandidateDetailPanel } from '../../components/candidates/CandidateDetailPanel';
import { EditJobModal } from './EditJobModal';
import { jobsApi } from '../../lib/api';
import type { Application, ApplicationStatus } from '../../types';

const PIPELINE_STAGES: ApplicationStatus[] = [
  'APPLIED',
  'SCREENED',
  'SHORTLISTED',
  'INTERVIEWING',
  'OFFER',
];

const scoreColor = (score?: number | null) => {
  if (!score) return 'bg-gray-100 text-gray-600';
  if (score >= 0.75) return 'bg-green-100 text-green-700';
  if (score >= 0.5) return 'bg-amber-100 text-amber-700';
  return 'bg-red-100 text-red-700';
};

export const JobDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [selectedApp, setSelectedApp] = useState<Application | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const queryClient = useQueryClient();

  const { data: job, isLoading: jobLoading } = useQuery({
    queryKey: ['job', id],
    queryFn: () => jobsApi.get(id!).then((r) => r.data),
    enabled: !!id,
  });

  const { data: candidatesData, isLoading: candidatesLoading } = useQuery({
    queryKey: ['job-candidates', id],
    queryFn: () => jobsApi.getCandidates(id!, { limit: 100 }).then((r) => r.data),
    enabled: !!id,
    refetchInterval: 30_000,
  });

  const handleOptimize = async () => {
    if (!id) return;
    setOptimizing(true);
    try {
      await jobsApi.optimize(id);
      queryClient.invalidateQueries({ queryKey: ['job', id] });
    } finally {
      setOptimizing(false);
    }
  };

  const applications = candidatesData?.applications ?? [];
  const jobSkills = job?.jobSkills.map((js) => js.skill.name) ?? [];

  const getStageApps = (stage: ApplicationStatus) =>
    applications.filter((a) => a.status === stage);

  if (jobLoading) {
    return (
      <PageLayout>
        <div className="space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-48" />
          <div className="grid grid-cols-5 gap-4 mt-6">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-64 rounded-xl" />
            ))}
          </div>
        </div>
      </PageLayout>
    );
  }

  if (!job) return <PageLayout><p>Job not found</p></PageLayout>;

  return (
    <PageLayout title={job.title} actions={
      <Button variant="secondary" size="sm" onClick={() => setShowEdit(true)}>
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
        </svg>
        Edit Job
      </Button>
    }>
      <div className="flex gap-6 h-full">
        {/* Left: Job Info */}
        <div className="w-72 flex-shrink-0 space-y-4">
          <Card>
            <CardContent className="py-4 space-y-3">
              <div className="flex items-center gap-2">
                <Badge variant={job.status === 'OPEN' ? 'success' : 'default'}>{job.status}</Badge>
                {job.remoteType && <Badge variant="info">{job.remoteType}</Badge>}
              </div>
              {job.location && <p className="text-sm text-gray-600">📍 {job.location}</p>}
              {job.salaryMin && (
                <p className="text-sm text-gray-600">
                  💰 ${(job.salaryMin / 1000).toFixed(0)}k – ${((job.salaryMax ?? 0) / 1000).toFixed(0)}k
                </p>
              )}
              <div>
                <p className="text-xs font-semibold text-gray-500 mb-1">REQUIRED SKILLS</p>
                <div className="flex flex-wrap gap-1">
                  {job.jobSkills.map((js) => (
                    <span key={js.skillId} className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700">
                      {js.skill.name}
                    </span>
                  ))}
                </div>
              </div>

              {/* JD Optimizer */}
              <div className="border-t border-border pt-3">
                <Button variant="secondary" size="sm" className="w-full" onClick={handleOptimize} loading={optimizing}>
                  ✨ Optimize JD with AI
                </Button>
                {job.biasScore !== null && job.biasScore !== undefined && (
                  <div className="mt-2 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Bias Score</span>
                      <span className={job.biasScore >= 70 ? 'text-green-600' : 'text-amber-600'}>
                        {job.biasScore}/100
                      </span>
                    </div>
                    {job.effectivenessScore !== null && job.effectivenessScore !== undefined && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Effectiveness</span>
                        <span className="text-blue-600">{job.effectivenessScore}/100</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="py-4">
              <p className="text-xs font-semibold text-gray-500 mb-2">DESCRIPTION</p>
              <p className="text-sm text-gray-700 line-clamp-6">
                {job.optimizedDescription ?? job.description}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Center: Kanban Pipeline */}
        <div className="flex-1 overflow-x-auto">
          <div className="flex gap-4 min-w-max pb-4">
            {PIPELINE_STAGES.map((stage) => {
              const stageApps = getStageApps(stage);
              return (
                <div key={stage} className="w-56 flex-shrink-0">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-700">{stage}</h3>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                      {stageApps.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {candidatesLoading
                      ? [...Array(2)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
                      : stageApps.map((app) => (
                          <Card
                            key={app.id}
                            className="cursor-pointer hover:shadow-md"
                            onClick={() => setSelectedApp(app)}
                          >
                            <CardContent className="py-3 px-4">
                              <div className="flex items-center gap-2 mb-2">
                                <Avatar name={app.candidate.user.fullName} size="sm" />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-medium text-gray-900">
                                    {app.candidate.user.fullName}
                                  </p>
                                </div>
                                {app.matchScore !== null && app.matchScore !== undefined && (
                                  <span
                                    className={`rounded-full px-1.5 py-0.5 text-xs font-bold ${scoreColor(app.matchScore)}`}
                                  >
                                    {Math.round(app.matchScore * 100)}%
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {(app.candidate.skills as string[]).slice(0, 3).map((s) => (
                                  <span key={s} className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600">
                                    {s}
                                  </span>
                                ))}
                              </div>
                              {app.shortlistReason && (
                                <div className="mt-2 flex items-center gap-1">
                                  <span className="text-xs text-purple-600" title={app.shortlistReason}>
                                    🤖 AI recommended
                                  </span>
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Candidate Detail Panel */}
        {selectedApp && (
          <div className="w-96 flex-shrink-0 border-l border-border bg-white overflow-hidden">
            <CandidateDetailPanel
              application={selectedApp}
              jobSkills={jobSkills}
              onClose={() => setSelectedApp(null)}
              onStatusChange={() => {
                queryClient.invalidateQueries({ queryKey: ['job-candidates', id] });
                setSelectedApp(null);
              }}
            />
          </div>
        )}
      </div>

      {job && (
        <EditJobModal
          job={job}
          open={showEdit}
          onClose={() => setShowEdit(false)}
        />
      )}
    </PageLayout>
  );
};

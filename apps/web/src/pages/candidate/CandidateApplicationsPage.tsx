import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { ScoreBar } from '../../components/ui/ScoreBar';
import { Skeleton } from '../../components/ui/Spinner';
import { applicationsApi } from '../../lib/api';
import type { Application, ApplicationStatus } from '../../types';

const statusVariant = (s: ApplicationStatus): 'default' | 'info' | 'success' | 'warning' | 'danger' => {
  const map: Record<ApplicationStatus, 'default' | 'info' | 'success' | 'warning' | 'danger'> = {
    APPLIED: 'default', SCREENED: 'info', SHORTLISTED: 'success',
    INTERVIEWING: 'warning', OFFER: 'success', HIRED: 'success',
    REJECTED: 'danger', WITHDRAWN: 'default',
  };
  return map[s] ?? 'default';
};

const statusLabel: Record<ApplicationStatus, string> = {
  APPLIED: 'Under Review',
  SCREENED: 'AI Screened',
  SHORTLISTED: '🎉 Shortlisted!',
  INTERVIEWING: '📅 Interview Scheduled',
  OFFER: '🎊 Offer Received!',
  HIRED: '✅ Hired!',
  REJECTED: 'Not Selected',
  WITHDRAWN: 'Withdrawn',
};

const DIMENSION_LABELS: Record<string, string> = {
  skill_match: 'Skill Match',
  experience_relevance: 'Experience',
  seniority_fit: 'Seniority Fit',
  education_match: 'Education',
  achievement_quality: 'Achievements',
};

export const CandidateApplicationsPage: React.FC = () => {
  // Fetch candidate's own applications via a dedicated endpoint
  const { data, isLoading } = useQuery({
    queryKey: ['my-applications'],
    queryFn: () => applicationsApi.myApplications().then((r) => r.data as { applications: Application[]; total: number }),
    staleTime: 30_000,
  });

  return (
    <PageLayout title="My Applications">
      {isLoading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-40 w-full rounded-xl" />)}
        </div>
      ) : !data?.applications.length ? (
        <div className="flex flex-col items-center py-16 text-center">
          <span className="text-5xl mb-4">📋</span>
          <h3 className="text-lg font-medium text-gray-900">No applications yet</h3>
          <p className="text-sm text-gray-500 mt-1">Browse open jobs and apply to get started</p>
        </div>
      ) : (
        <div className="space-y-4">
          {data.applications.map((app) => {
            const evaluation = app.evaluations?.[0];
            return (
              <Card key={app.id}>
                <CardContent className="py-5 space-y-4">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-gray-900 text-base">{app.job?.title}</h3>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Applied {new Date(app.appliedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    </div>
                    <Badge variant={statusVariant(app.status)}>
                      {statusLabel[app.status] ?? app.status}
                    </Badge>
                  </div>

                  {/* Match score */}
                  {app.matchScore !== null && app.matchScore !== undefined && (
                    <div className="flex items-center gap-3 rounded-lg bg-gray-50 px-4 py-3">
                      <div className="text-center">
                        <p className="text-2xl font-bold text-brand-600">
                          {Math.round(app.matchScore * 100)}%
                        </p>
                        <p className="text-xs text-gray-500">AI Match</p>
                      </div>
                      <div className="flex-1">
                        <p className="text-xs text-gray-600 mb-1">
                          {app.matchScore >= 0.75
                            ? '🟢 Strong match — you have most required skills'
                            : app.matchScore >= 0.5
                            ? '🟡 Good match — a few skill gaps to address'
                            : '🔴 Partial match — consider upskilling before applying'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* AI Evaluation scores — shown only if screened */}
                  {evaluation && Object.keys(evaluation.scores).length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-2">AI Evaluation Breakdown</p>
                      <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                        {Object.entries(evaluation.scores).map(([dim, score]) => (
                          <ScoreBar
                            key={dim}
                            label={DIMENSION_LABELS[dim] ?? dim}
                            score={typeof score === 'number' ? score : 0}
                          />
                        ))}
                      </div>
                      {evaluation.reasoning?.overall && (
                        <p className="mt-3 text-xs text-gray-600 italic bg-gray-50 rounded-lg p-3">
                          💬 {evaluation.reasoning.overall}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Candidate feedback (rejection message) */}
                  {app.candidateFeedback && app.status === 'REJECTED' && (
                    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                      <p className="text-xs font-semibold text-blue-700 mb-1">📧 Feedback from Recruiter</p>
                      <p className="text-sm text-blue-900">{app.candidateFeedback}</p>
                    </div>
                  )}

                  {/* Shortlisted message */}
                  {app.status === 'SHORTLISTED' && (
                    <div className="rounded-lg border border-green-200 bg-green-50 p-4">
                      <p className="text-sm text-green-800">
                        🎉 Congratulations! You've been shortlisted. The recruiter will reach out soon to schedule next steps.
                      </p>
                    </div>
                  )}

                  {/* Offer message */}
                  {app.status === 'OFFER' && (
                    <div className="rounded-lg border border-purple-200 bg-purple-50 p-4">
                      <p className="text-sm text-purple-800">
                        🎊 You have received an offer! Please check your email for details.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </PageLayout>
  );
};

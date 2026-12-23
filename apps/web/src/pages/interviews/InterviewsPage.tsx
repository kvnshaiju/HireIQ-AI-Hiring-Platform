import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Avatar } from '../../components/ui/Avatar';
import { Skeleton } from '../../components/ui/Spinner';
import { Modal } from '../../components/ui/Modal';
import { ScoreBar } from '../../components/ui/ScoreBar';
import { interviewsApi } from '../../lib/api';
import type { InterviewStatus } from '../../types';

interface InterviewRecord {
  id: string;
  type: string;
  status: InterviewStatus;
  scheduledAt?: string;
  completedAt?: string;
  durationSecs?: number;
  createdAt: string;
  application: {
    job: { id: string; title: string };
    candidate: {
      user: { id: string; fullName: string; email: string };
      experienceYears: number;
    };
    evaluations: Array<{
      scores: Record<string, number>;
      reasoning: Record<string, string>;
      confidence?: number;
      flags: string[];
    }>;
  };
}

const statusVariant = (s: InterviewStatus): 'default' | 'info' | 'success' | 'warning' | 'danger' => {
  const map: Record<InterviewStatus, 'default' | 'info' | 'success' | 'warning' | 'danger'> = {
    SCHEDULED: 'info',
    IN_PROGRESS: 'warning',
    COMPLETED: 'success',
    CANCELLED: 'danger',
  };
  return map[s] ?? 'default';
};

const DIMENSION_LABELS: Record<string, string> = {
  technical_knowledge: 'Technical',
  problem_solving: 'Problem Solving',
  communication: 'Communication',
  cultural_fit: 'Culture Fit',
  leadership_potential: 'Leadership',
};

const formatDuration = (secs?: number) => {
  if (!secs) return '—';
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}m ${s}s`;
};

export const InterviewsPage: React.FC = () => {
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<InterviewRecord | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['interviews', statusFilter],
    queryFn: () =>
      interviewsApi.list({ status: statusFilter || undefined, limit: 50 })
        .then((r) => r.data as { interviews: InterviewRecord[]; total: number }),
    staleTime: 30_000,
    refetchInterval: 15_000,
  });

  const evaluation = selected?.application.evaluations?.[0];

  return (
    <PageLayout title="Interviews">
      {/* Filters + stats */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex gap-2">
          {(['', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === s
                  ? 'bg-brand-500 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {s === '' ? 'All' : s.replace('_', ' ')}
            </button>
          ))}
        </div>
        <p className="text-sm text-gray-500">{data?.total ?? 0} interviews</p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        </div>
      ) : data?.interviews.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <span className="text-5xl mb-4">🎤</span>
          <h3 className="text-lg font-medium text-gray-900">No interviews yet</h3>
          <p className="text-sm text-gray-500 mt-1 max-w-sm">
            Schedule an AI interview from a job's candidate pipeline — click a candidate card and hit "Schedule Interview"
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {data?.interviews.map((iv) => {
            const eval_ = iv.application.evaluations?.[0];
            const overallScore = eval_
              ? Object.values(eval_.scores).reduce((a, b) => a + b, 0) / Object.values(eval_.scores).length
              : null;

            return (
              <Card
                key={iv.id}
                className="cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => setSelected(iv)}
              >
                <CardContent className="py-4">
                  <div className="flex items-center gap-4">
                    <Avatar name={iv.application.candidate.user.fullName} size="md" />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-gray-900">
                          {iv.application.candidate.user.fullName}
                        </p>
                        <Badge variant={statusVariant(iv.status)}>
                          {iv.status.replace('_', ' ')}
                        </Badge>
                        <span className="text-xs text-gray-400">{iv.type.replace('_', ' ')}</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {iv.application.job.title}
                        {iv.scheduledAt && ` · Scheduled ${new Date(iv.scheduledAt).toLocaleDateString()}`}
                        {iv.completedAt && ` · Completed ${new Date(iv.completedAt).toLocaleDateString()}`}
                        {iv.durationSecs && ` · ${formatDuration(iv.durationSecs)}`}
                      </p>
                    </div>

                    {overallScore !== null && (
                      <div className="text-right">
                        <p className={`text-xl font-bold ${
                          overallScore >= 0.75 ? 'text-green-600' : overallScore >= 0.5 ? 'text-amber-600' : 'text-red-600'
                        }`}>
                          {Math.round(overallScore * 100)}%
                        </p>
                        <p className="text-xs text-gray-400">AI Score</p>
                      </div>
                    )}

                    <svg className="h-4 w-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Interview Detail Modal */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Interview Details"
        size="lg"
      >
        {selected && (
          <div className="space-y-5 mt-2">
            {/* Candidate info */}
            <div className="flex items-center gap-3">
              <Avatar name={selected.application.candidate.user.fullName} size="lg" />
              <div>
                <p className="font-semibold text-gray-900 text-lg">
                  {selected.application.candidate.user.fullName}
                </p>
                <p className="text-sm text-gray-500">{selected.application.candidate.user.email}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {selected.application.job.title} · {selected.type.replace('_', ' ')}
                </p>
              </div>
              <div className="ml-auto">
                <Badge variant={statusVariant(selected.status)}>
                  {selected.status.replace('_', ' ')}
                </Badge>
              </div>
            </div>

            {/* Timing */}
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                { label: 'Scheduled', value: selected.scheduledAt ? new Date(selected.scheduledAt).toLocaleDateString() : '—' },
                { label: 'Completed', value: selected.completedAt ? new Date(selected.completedAt).toLocaleDateString() : '—' },
                { label: 'Duration', value: formatDuration(selected.durationSecs) },
              ].map((item) => (
                <div key={item.label} className="rounded-lg bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{item.label}</p>
                  <p className="text-sm font-semibold text-gray-900 mt-0.5">{item.value}</p>
                </div>
              ))}
            </div>

            {/* AI Evaluation */}
            {evaluation ? (
              <div>
                <p className="text-sm font-semibold text-gray-700 mb-3">🤖 AI Evaluation</p>
                <div className="space-y-2">
                  {Object.entries(evaluation.scores).map(([dim, score]) => (
                    <ScoreBar
                      key={dim}
                      label={DIMENSION_LABELS[dim] ?? dim}
                      score={typeof score === 'number' ? score : 0}
                    />
                  ))}
                </div>
                {evaluation.reasoning?.summary && (
                  <div className="mt-3 rounded-lg bg-purple-50 border border-purple-200 p-4">
                    <p className="text-xs font-semibold text-purple-700 mb-1">AI Summary</p>
                    <p className="text-sm text-purple-900">{evaluation.reasoning.summary as string}</p>
                  </div>
                )}
                {evaluation.flags && evaluation.flags.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold text-amber-700 mb-1">⚠️ Concerns</p>
                    <ul className="space-y-1">
                      {evaluation.flags.map((f, i) => (
                        <li key={i} className="text-xs text-amber-800 bg-amber-50 rounded px-2 py-1">{f}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : selected.status === 'COMPLETED' ? (
              <div className="rounded-lg bg-gray-50 p-4 text-center text-sm text-gray-500">
                Evaluation is being processed...
              </div>
            ) : (
              <div className="rounded-lg bg-blue-50 border border-blue-200 p-4 text-center">
                <p className="text-sm text-blue-700">
                  {selected.status === 'SCHEDULED'
                    ? '📅 Interview is scheduled — waiting for candidate to start'
                    : '🔴 Interview is currently in progress'}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </PageLayout>
  );
};

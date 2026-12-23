import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';
import { Avatar } from '../../components/ui/Avatar';
import { Input } from '../../components/ui/Input';
import { Skeleton } from '../../components/ui/Spinner';
import { ScoreBar } from '../../components/ui/ScoreBar';
import { SkillTag } from '../../components/ui/SkillTag';
import { Modal } from '../../components/ui/Modal';
import { axiosInstance } from '../../lib/api';

interface CandidateSummary {
  id: string;
  experienceYears: number;
  skills: string[];
  user: { id: string; fullName: string; email: string };
  candidateSkills: Array<{ skill: { name: string } }>;
  applications: Array<{
    id: string;
    matchScore?: number;
    status: string;
    job: { id: string; title: string };
    evaluations?: Array<{ scores: Record<string, number>; reasoning: Record<string, string> }>;
  }>;
}

const DIMENSION_LABELS: Record<string, string> = {
  skill_match: 'Skill Match',
  experience_relevance: 'Experience',
  seniority_fit: 'Seniority',
  education_match: 'Education',
  achievement_quality: 'Achievements',
};

const scoreColor = (score?: number | null) => {
  if (!score) return 'bg-gray-100 text-gray-600';
  if (score >= 0.75) return 'bg-green-100 text-green-700';
  if (score >= 0.5) return 'bg-amber-100 text-amber-700';
  return 'bg-red-100 text-red-700';
};

export const CandidatesPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CandidateSummary | null>(null);
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['candidates', search],
    queryFn: () =>
      axiosInstance
        .get<{ candidates: CandidateSummary[]; total: number }>('/candidates', {
          params: { search: search || undefined, limit: 50 },
        })
        .then((r) => r.data),
    staleTime: 30_000,
  });

  return (
    <PageLayout title="Candidates">
      <div className="mb-6 max-w-sm">
        <Input
          placeholder="Search by name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {!isLoading && (
        <p className="mb-4 text-sm text-gray-500">
          {data?.total ?? 0} candidate{data?.total !== 1 ? 's' : ''} in your pipeline
        </p>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <Card key={i}>
              <CardContent className="py-4">
                <div className="flex items-center gap-4">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : data?.candidates.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <span className="text-5xl mb-4">👥</span>
          <h3 className="text-lg font-medium text-gray-900">No candidates yet</h3>
          <p className="text-sm text-gray-500 mt-1">
            Candidates will appear here once they apply to your jobs
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {data?.candidates.map((c) => {
            const topApp = c.applications[0];
            const skills = c.candidateSkills.map((cs) => cs.skill.name);
            return (
              <Card
                key={c.id}
                className="cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => setSelected(c)}
              >
                <CardContent className="py-4">
                  <div className="flex items-center gap-4">
                    <Avatar name={c.user.fullName} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-gray-900">{c.user.fullName}</p>
                        {topApp?.matchScore !== undefined && topApp.matchScore !== null && (
                          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${scoreColor(topApp.matchScore)}`}>
                            {Math.round(topApp.matchScore * 100)}% match
                          </span>
                        )}
                        {topApp && (
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                            topApp.status === 'SHORTLISTED' ? 'bg-green-100 text-green-700' :
                            topApp.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                            'bg-gray-100 text-gray-600'
                          }`}>
                            {topApp.status}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {c.user.email} · {c.experienceYears} yrs exp
                        {topApp && ` · Applied for ${topApp.job.title}`}
                      </p>
                      {skills.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {skills.slice(0, 5).map((s) => (
                            <span key={s} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                              {s}
                            </span>
                          ))}
                          {skills.length > 5 && (
                            <span className="text-xs text-gray-400">+{skills.length - 5}</span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex-shrink-0 text-xs text-gray-400">
                      {topApp && (
                        <button
                          className="text-brand-600 hover:text-brand-700 font-medium text-xs"
                          onClick={(e) => { e.stopPropagation(); navigate(`/jobs/${topApp.job.id}`); }}
                        >
                          View Job →
                        </button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Candidate Detail Modal */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.user.fullName ?? ''}
        size="md"
      >
        {selected && (
          <div className="space-y-4 mt-2">
            {/* Basic info */}
            <div className="flex items-center gap-3">
              <Avatar name={selected.user.fullName} size="lg" />
              <div>
                <p className="font-semibold text-gray-900">{selected.user.fullName}</p>
                <p className="text-sm text-gray-500">{selected.user.email}</p>
                <p className="text-xs text-gray-400">{selected.experienceYears} years experience</p>
              </div>
            </div>

            {/* Skills */}
            {selected.candidateSkills.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {selected.candidateSkills.map((cs) => (
                    <SkillTag key={cs.skill.name} name={cs.skill.name} variant="neutral" />
                  ))}
                </div>
              </div>
            )}

            {/* Applications */}
            {selected.applications.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Applications</p>
                <div className="space-y-2">
                  {selected.applications.map((app) => {
                    const eval_ = app.evaluations?.[0];
                    return (
                      <div key={app.id} className="rounded-lg border border-border p-3">
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-sm font-medium text-gray-900">{app.job.title}</p>
                          <div className="flex items-center gap-2">
                            {app.matchScore !== undefined && app.matchScore !== null && (
                              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${scoreColor(app.matchScore)}`}>
                                {Math.round(app.matchScore * 100)}%
                              </span>
                            )}
                            <span className="text-xs text-gray-500">{app.status}</span>
                          </div>
                        </div>
                        {eval_ && Object.keys(eval_.scores).length > 0 && (
                          <div className="space-y-1.5">
                            {Object.entries(eval_.scores).slice(0, 3).map(([dim, score]) => (
                              <ScoreBar
                                key={dim}
                                label={DIMENSION_LABELS[dim] ?? dim}
                                score={typeof score === 'number' ? score : 0}
                              />
                            ))}
                          </div>
                        )}
                        <button
                          className="mt-2 text-xs text-brand-600 hover:text-brand-700 font-medium"
                          onClick={() => { setSelected(null); navigate(`/jobs/${app.job.id}`); }}
                        >
                          View in Job Pipeline →
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </PageLayout>
  );
};

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { ScoreBar } from '../ui/ScoreBar';
import { SkillTag } from '../ui/SkillTag';
import { applicationsApi, interviewsApi } from '../../lib/api';
import type { Application, ApplicationStatus } from '../../types';

interface Props {
  application: Application;
  jobSkills: string[];
  onClose: () => void;
  onStatusChange: () => void;
}

const DIMENSION_LABELS: Record<string, string> = {
  skill_match: 'Skill Match',
  experience_relevance: 'Experience',
  seniority_fit: 'Seniority Fit',
  education_match: 'Education',
  achievement_quality: 'Achievements',
};

export const CandidateDetailPanel: React.FC<Props> = ({
  application,
  jobSkills,
  onClose,
  onStatusChange,
}) => {
  const [showConfirmReject, setShowConfirmReject] = useState(false);
  const [showScheduleInterview, setShowScheduleInterview] = useState(false);
  const [interviewScheduled, setInterviewScheduled] = useState<{ url: string; email: string } | null>(null);
  const queryClient = useQueryClient();

  const evaluation = application.evaluations?.[0];
  const candidate = application.candidate;
  const candidateSkills = candidate.skills as string[];

  const matchedSkills = jobSkills.filter((s) =>
    candidateSkills.some((cs) => cs.toLowerCase() === s.toLowerCase())
  );
  const missingSkills = jobSkills.filter(
    (s) => !candidateSkills.some((cs) => cs.toLowerCase() === s.toLowerCase())
  );

  const statusMutation = useMutation({
    mutationFn: (status: ApplicationStatus) =>
      applicationsApi.updateStatus(application.id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      onStatusChange();
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: () => applicationsApi.generateFeedback(application.id),
  });

  const scheduleMutation = useMutation({
    mutationFn: () =>
      interviewsApi.create({ applicationId: application.id, type: 'AI_SCREENING' }),
    onSuccess: (res) => {
      setInterviewScheduled({
        url: res.data.interviewUrl as string,
        email: res.data.emailSentTo as string,
      });
      queryClient.invalidateQueries({ queryKey: ['interviews'] });
      onStatusChange();
    },
  });

  const handleReject = async () => {
    await feedbackMutation.mutateAsync();
    await statusMutation.mutateAsync('REJECTED');
    setShowConfirmReject(false);
  };

  const scoreColor = (score: number) => {
    if (score >= 0.75) return 'text-green-700 bg-green-100';
    if (score >= 0.5) return 'text-amber-700 bg-amber-100';
    return 'text-red-700 bg-red-100';
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-start justify-between border-b border-border p-6">
        <div className="flex items-center gap-3">
          <Avatar name={candidate.user.fullName} size="lg" />
          <div>
            <h2 className="font-semibold text-gray-900">{candidate.user.fullName}</h2>
            <p className="text-sm text-gray-500">{candidate.user.email}</p>
            <p className="text-xs text-gray-400">{candidate.experienceYears} years experience</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"
          aria-label="Close panel"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Match Score */}
        {application.matchScore !== null && application.matchScore !== undefined && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-700">Overall Match</h3>
              <span
                className={`rounded-full px-3 py-1 text-sm font-bold ${scoreColor(application.matchScore)}`}
              >
                {Math.round(application.matchScore * 100)}%
              </span>
            </div>
          </div>
        )}

        {/* AI Evaluation Scores */}
        {evaluation && Object.keys(evaluation.scores).length > 0 && (
          <div>
            <h3 className="mb-3 text-sm font-semibold text-gray-700">AI Evaluation</h3>
            <div className="space-y-2">
              {Object.entries(evaluation.scores).map(([dim, score]) => (
                <ScoreBar
                  key={dim}
                  label={DIMENSION_LABELS[dim] ?? dim}
                  score={typeof score === 'number' ? score : 0}
                />
              ))}
            </div>
            {evaluation.reasoning?.overall && (
              <p className="mt-3 text-xs text-gray-600 italic">{evaluation.reasoning.overall}</p>
            )}
          </div>
        )}

        {/* Skills */}
        <div>
          <h3 className="mb-2 text-sm font-semibold text-gray-700">Skills</h3>
          <div className="flex flex-wrap gap-1.5">
            {matchedSkills.map((s) => (
              <SkillTag key={s} name={s} variant="matched" />
            ))}
            {missingSkills.map((s) => (
              <SkillTag key={s} name={s} variant="missing" />
            ))}
            {candidateSkills
              .filter((s) => !jobSkills.some((js) => js.toLowerCase() === s.toLowerCase()))
              .slice(0, 5)
              .map((s) => (
                <SkillTag key={s} name={s} variant="neutral" />
              ))}
          </div>
        </div>

        {/* Shortlist Reason / AI Copilot */}
        {application.shortlistReason && (
          <div className="rounded-lg bg-purple-50 border border-purple-200 p-4">
            <p className="mb-1 text-xs font-semibold text-purple-700">🤖 AI Recruiter Copilot</p>
            <p className="text-sm text-purple-900 italic">{application.shortlistReason}</p>
          </div>
        )}

        {/* Candidate Feedback */}
        {application.candidateFeedback && (
          <div className="rounded-lg bg-blue-50 border border-blue-200 p-4">
            <p className="mb-1 text-xs font-semibold text-blue-700">📧 Candidate Feedback</p>
            <p className="text-sm text-blue-900">{application.candidateFeedback}</p>
          </div>
        )}

        {/* Flags */}
        {evaluation?.flags && evaluation.flags.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-gray-700">⚠️ Flags</h3>
            <ul className="space-y-1">
              {evaluation.flags.map((flag, i) => (
                <li key={i} className="text-xs text-amber-700 bg-amber-50 rounded px-2 py-1">
                  {flag}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="border-t border-border p-4 space-y-2">
        {!showConfirmReject ? (
          <>
            <Button
              className="w-full"
              onClick={() => statusMutation.mutate('SHORTLISTED')}
              loading={statusMutation.isPending}
              disabled={application.status === 'SHORTLISTED'}
            >
              ✓ Move to Shortlisted
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowScheduleInterview(true)}
                disabled={application.status === 'INTERVIEWING'}
              >
                🎤 Schedule Interview
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => setShowConfirmReject(true)}
              >
                Reject
              </Button>
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-gray-700">
              Reject and send AI-generated feedback to candidate?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="danger"
                size="sm"
                onClick={handleReject}
                loading={feedbackMutation.isPending || statusMutation.isPending}
              >
                Yes, Reject
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowConfirmReject(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Schedule Interview Modal */}
      <Modal
        open={showScheduleInterview}
        onClose={() => { setShowScheduleInterview(false); setInterviewScheduled(null); }}
        title="Schedule AI Interview"
        size="sm"
      >
        {interviewScheduled ? (
          <div className="text-center py-2 space-y-3">
            <div className="text-4xl">🎉</div>
            <p className="font-semibold text-gray-900">Interview Scheduled!</p>
            <p className="text-sm text-gray-600">
              An email with the interview link has been sent to:
            </p>
            <p className="text-sm font-medium text-brand-700 bg-brand-50 rounded-lg px-3 py-2">
              {interviewScheduled.email}
            </p>
            <div className="rounded-lg bg-gray-50 p-3 text-left">
              <p className="text-xs text-gray-500 mb-1">Interview link:</p>
              <p className="text-xs font-mono text-gray-700 break-all">{interviewScheduled.url}</p>
            </div>
            <Button
              className="w-full"
              onClick={() => { setShowScheduleInterview(false); setInterviewScheduled(null); }}
            >
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-4 mt-2">
            <div className="rounded-lg bg-brand-50 p-4">
              <p className="text-sm font-medium text-brand-900">{candidate.user.fullName}</p>
              <p className="text-xs text-brand-700 mt-0.5">AI Screening Interview</p>
            </div>
            <p className="text-sm text-gray-600">
              This will:
            </p>
            <ul className="text-sm text-gray-600 space-y-1.5">
              <li className="flex items-center gap-2">
                <span className="text-green-500">✓</span> Create an AI interview session
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">✓</span> Send an email invite to the candidate
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">✓</span> Move candidate to "Interviewing" stage
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">✓</span> Auto-evaluate responses with AI
              </li>
            </ul>
            <div className="flex gap-3 pt-2">
              <Button
                className="flex-1"
                onClick={() => scheduleMutation.mutate()}
                loading={scheduleMutation.isPending}
              >
                Send Interview Invite
              </Button>
              <Button variant="ghost" onClick={() => setShowScheduleInterview(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

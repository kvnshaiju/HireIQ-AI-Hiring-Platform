import React, { useState, useRef } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Spinner';
import { jobsApi, applicationsApi } from '../../lib/api';
import type { Job } from '../../types';

export const CandidateJobsPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [applyJob, setApplyJob] = useState<Job | null>(null);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [applySuccess, setApplySuccess] = useState(false);
  const [applyError, setApplyError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['open-jobs', search],
    queryFn: () => jobsApi.listPublic({ search: search || undefined, limit: 50 }).then((r) => r.data),
    staleTime: 30_000,
  });

  const applyMutation = useMutation({
    mutationFn: ({ jobId, file }: { jobId: string; file: File }) =>
      applicationsApi.submit(jobId, file),
    onSuccess: () => {
      setApplySuccess(true);
      setApplyError('');
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Application failed';
      setApplyError(msg);
    },
  });

  const handleApply = () => {
    if (!applyJob || !resumeFile) return;
    applyMutation.mutate({ jobId: applyJob.id, file: resumeFile });
  };

  const closeModal = () => {
    setApplyJob(null);
    setResumeFile(null);
    setApplySuccess(false);
    setApplyError('');
  };

  return (
    <PageLayout title="Browse Jobs">
      {/* Search */}
      <div className="mb-6 max-w-md">
        <Input
          placeholder="Search by title, skill, or location..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Results count */}
      {!isLoading && (
        <p className="mb-4 text-sm text-gray-500">
          {data?.total ?? 0} open position{data?.total !== 1 ? 's' : ''} found
        </p>
      )}

      {/* Job cards */}
      {isLoading ? (
        <div className="space-y-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-36 w-full rounded-xl" />)}
        </div>
      ) : data?.jobs.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <span className="text-5xl mb-4">🔍</span>
          <h3 className="text-lg font-medium text-gray-900">No jobs found</h3>
          <p className="text-sm text-gray-500 mt-1">Try a different search term</p>
        </div>
      ) : (
        <div className="space-y-4">
          {data?.jobs.map((job: Job) => (
            <Card key={job.id}>
              <CardContent className="py-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-gray-900 text-lg">{job.title}</h3>
                      <Badge variant="success">Open</Badge>
                      {job.remoteType && (
                        <Badge variant="info">{job.remoteType}</Badge>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap gap-3 text-sm text-gray-500">
                      {job.location && <span>📍 {job.location}</span>}
                      {job.salaryMin && job.salaryMax && (
                        <span>💰 ${(job.salaryMin / 1000).toFixed(0)}k – ${(job.salaryMax / 1000).toFixed(0)}k</span>
                      )}
                    </div>

                    <p className="mt-2 text-sm text-gray-600 line-clamp-2">{job.description}</p>

                    {job.jobSkills.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {job.jobSkills.slice(0, 6).map((js) => (
                          <span key={js.skillId} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700">
                            {js.skill.name}
                          </span>
                        ))}
                        {job.jobSkills.length > 6 && (
                          <span className="text-xs text-gray-400">+{job.jobSkills.length - 6} more</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex-shrink-0">
                    <Button size="sm" onClick={() => setApplyJob(job)}>
                      Apply Now
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Apply Modal */}
      <Modal
        open={!!applyJob}
        onClose={closeModal}
        title={applySuccess ? '🎉 Application Submitted!' : `Apply for ${applyJob?.title}`}
        size="md"
      >
        {applySuccess ? (
          <div className="text-center py-4">
            <div className="text-5xl mb-3">🎉</div>
            <p className="text-gray-700 mb-2">Your application has been submitted successfully!</p>
            <p className="text-sm text-gray-500 mb-6">
              Our AI is now screening your resume. You'll be notified of the result.
            </p>
            <Button onClick={closeModal} className="w-full">Done</Button>
          </div>
        ) : (
          <div className="space-y-4 mt-2">
            <div className="rounded-lg bg-brand-50 p-4">
              <p className="text-sm font-medium text-brand-900">{applyJob?.title}</p>
              {applyJob?.location && (
                <p className="text-xs text-brand-700 mt-0.5">📍 {applyJob.location}</p>
              )}
            </div>

            {/* Resume upload */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Upload Resume <span className="text-red-500">*</span>
              </label>
              <div
                className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border p-6 cursor-pointer hover:border-brand-400 hover:bg-brand-50 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                {resumeFile ? (
                  <div className="text-center">
                    <p className="text-2xl mb-1">📄</p>
                    <p className="text-sm font-medium text-gray-900">{resumeFile.name}</p>
                    <p className="text-xs text-gray-500">{(resumeFile.size / 1024).toFixed(0)} KB</p>
                    <button
                      className="mt-2 text-xs text-brand-600 hover:underline"
                      onClick={(e) => { e.stopPropagation(); setResumeFile(null); }}
                    >
                      Change file
                    </button>
                  </div>
                ) : (
                  <div className="text-center">
                    <p className="text-3xl mb-2">📎</p>
                    <p className="text-sm font-medium text-gray-700">Click to upload resume</p>
                    <p className="text-xs text-gray-400 mt-1">PDF or DOCX, max 10MB</p>
                  </div>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
              />
            </div>

            {applyError && (
              <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{applyError}</p>
            )}

            <div className="flex gap-3 pt-2">
              <Button
                className="flex-1"
                onClick={handleApply}
                disabled={!resumeFile}
                loading={applyMutation.isPending}
              >
                Submit Application
              </Button>
              <Button variant="ghost" onClick={closeModal}>Cancel</Button>
            </div>
          </div>
        )}
      </Modal>
    </PageLayout>
  );
};

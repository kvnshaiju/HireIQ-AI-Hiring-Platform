import React, { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Avatar } from '../../components/ui/Avatar';
import { SkillTag } from '../../components/ui/SkillTag';
import { Skeleton } from '../../components/ui/Spinner';
import { useAuthStore } from '../../stores/authStore';
import { candidatesApi } from '../../lib/api';

export const CandidateProfilePage: React.FC = () => {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [newSkill, setNewSkill] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState(false);

  const { data: profile, isLoading } = useQuery({
    queryKey: ['my-profile'],
    queryFn: () => candidatesApi.me().then((r) => r.data as {
      id: string;
      skills: string[];
      experienceYears: number;
      resumeUrl?: string;
      parsedResume?: Record<string, unknown>;
    }),
    staleTime: 60_000,
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => candidatesApi.uploadResume(file),
    onSuccess: () => {
      setUploadSuccess(true);
      queryClient.invalidateQueries({ queryKey: ['my-profile'] });
      setTimeout(() => setUploadSuccess(false), 3000);
    },
  });

  const addSkillMutation = useMutation({
    mutationFn: (skill: string) => candidatesApi.addSkill(skill),
    onSuccess: () => {
      setNewSkill('');
      queryClient.invalidateQueries({ queryKey: ['my-profile'] });
    },
  });

  const skills = (profile?.skills as string[]) ?? [];
  const parsedResume = profile?.parsedResume as Record<string, unknown> | undefined;

  return (
    <PageLayout title="My Profile">
      <div className="max-w-2xl space-y-6">
        {/* Identity card */}
        <Card>
          <CardContent className="py-6">
            <div className="flex items-center gap-4">
              <Avatar name={user?.fullName ?? 'User'} size="xl" />
              <div>
                <h2 className="text-xl font-bold text-gray-900">{user?.fullName}</h2>
                <p className="text-sm text-gray-500">{user?.email}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {profile?.experienceYears ?? 0} years experience
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Resume */}
        <Card>
          <CardContent className="py-5">
            <h3 className="font-semibold text-gray-900 mb-3">Resume</h3>
            {isLoading ? (
              <Skeleton className="h-20 w-full rounded-lg" />
            ) : (
              <div>
                {profile?.resumeUrl ? (
                  <div className="flex items-center gap-3 rounded-lg bg-green-50 border border-green-200 p-4 mb-3">
                    <span className="text-2xl">📄</span>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-green-800">Resume uploaded</p>
                      <p className="text-xs text-green-600">AI has processed your resume</p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                      Update
                    </Button>
                  </div>
                ) : (
                  <div
                    className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border p-8 cursor-pointer hover:border-brand-400 hover:bg-brand-50 transition-colors mb-3"
                    onClick={() => fileRef.current?.click()}
                  >
                    <span className="text-3xl mb-2">📎</span>
                    <p className="text-sm font-medium text-gray-700">Upload your resume</p>
                    <p className="text-xs text-gray-400 mt-1">PDF or DOCX, max 10MB</p>
                  </div>
                )}

                {uploadSuccess && (
                  <p className="text-sm text-green-600 bg-green-50 rounded-lg px-3 py-2 mb-3">
                    ✅ Resume uploaded and being processed by AI!
                  </p>
                )}

                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.docx"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadMutation.mutate(f);
                  }}
                />

                {/* Parsed resume preview */}
                {parsedResume && (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs font-semibold text-gray-500 uppercase">AI Extracted Info</p>
                    {parsedResume.total_years_experience !== undefined && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Experience</span>
                        <span className="font-medium">{String(parsedResume.total_years_experience)} years</span>
                      </div>
                    )}
                    {Array.isArray(parsedResume.skills) && parsedResume.skills.length > 0 && (
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Detected Skills</p>
                        <div className="flex flex-wrap gap-1">
                          {(parsedResume.skills as string[]).slice(0, 10).map((s) => (
                            <SkillTag key={s} name={s} variant="neutral" />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Skills */}
        <Card>
          <CardContent className="py-5">
            <h3 className="font-semibold text-gray-900 mb-3">My Skills</h3>
            {isLoading ? (
              <Skeleton className="h-16 w-full rounded-lg" />
            ) : (
              <>
                <div className="flex flex-wrap gap-2 mb-4 min-h-[2rem]">
                  {skills.length === 0 ? (
                    <p className="text-sm text-gray-400">No skills added yet</p>
                  ) : (
                    skills.map((s) => <SkillTag key={s} name={s} variant="neutral" />)
                  )}
                </div>
                <div className="flex gap-2">
                  <Input
                    placeholder="Add a skill (e.g. Python)"
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && newSkill.trim() && addSkillMutation.mutate(newSkill.trim())}
                  />
                  <Button
                    variant="secondary"
                    onClick={() => newSkill.trim() && addSkillMutation.mutate(newSkill.trim())}
                    loading={addSkillMutation.isPending}
                    disabled={!newSkill.trim()}
                  >
                    Add
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Tips */}
        <Card>
          <CardContent className="py-5">
            <h3 className="font-semibold text-gray-900 mb-3">🤖 AI Matching Tips</h3>
            <ul className="space-y-2 text-sm text-gray-600">
              <li>• Upload your resume so AI can extract your skills automatically</li>
              <li>• Add all your skills manually for better match scores</li>
              <li>• Keep your experience years up to date</li>
              <li>• The more complete your profile, the higher your match scores</li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </PageLayout>
  );
};

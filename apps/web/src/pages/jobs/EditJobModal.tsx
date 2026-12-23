import React, { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { jobsApi } from '../../lib/api';
import type { Job, JobStatus } from '../../types';

interface Props {
  job: Job;
  open: boolean;
  onClose: () => void;
}

interface SkillEntry { name: string; required: boolean; weight: number; }

export const EditJobModal: React.FC<Props> = ({ job, open, onClose }) => {
  const queryClient = useQueryClient();
  const [optimizing, setOptimizing] = useState(false);
  const [error, setError] = useState('');
  const [optimizeResult, setOptimizeResult] = useState<{
    optimized_jd?: string;
    bias_score?: number;
    effectiveness_score?: number;
    issues?: Array<{ type: string; text: string; suggestion: string; severity: string }>;
  } | null>(null);
  const [useOptimized, setUseOptimized] = useState(false);

  const [form, setForm] = useState({
    title: job.title,
    location: job.location ?? '',
    remoteType: job.remoteType ?? 'hybrid',
    salaryMin: job.salaryMin?.toString() ?? '',
    salaryMax: job.salaryMax?.toString() ?? '',
    description: job.description,
    requirements: (job.requirements as { notes?: string })?.notes ?? '',
    status: job.status,
    skills: job.jobSkills.map(js => ({ name: js.skill.name, required: js.required, weight: js.weight })),
    newSkill: '',
  });

  // Reset form when job changes
  useEffect(() => {
    setForm({
      title: job.title,
      location: job.location ?? '',
      remoteType: job.remoteType ?? 'hybrid',
      salaryMin: job.salaryMin?.toString() ?? '',
      salaryMax: job.salaryMax?.toString() ?? '',
      description: job.description,
      requirements: (job.requirements as { notes?: string })?.notes ?? '',
      status: job.status,
      skills: job.jobSkills.map(js => ({ name: js.skill.name, required: js.required, weight: js.weight })),
      newSkill: '',
    });
    setOptimizeResult(null);
    setUseOptimized(false);
    setError('');
  }, [job.id]);

  const set = (field: keyof typeof form) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => setForm(prev => ({ ...prev, [field]: e.target.value }));

  const addSkill = () => {
    if (!form.newSkill.trim()) return;
    setForm(prev => ({
      ...prev,
      skills: [...prev.skills, { name: prev.newSkill.trim(), required: true, weight: 1.0 }],
      newSkill: '',
    }));
  };

  const removeSkill = (idx: number) =>
    setForm(prev => ({ ...prev, skills: prev.skills.filter((_, i) => i !== idx) }));

  const handleOptimize = async () => {
    if (form.description.trim().length < 20) {
      setError('Description must be at least 20 characters to optimize.');
      return;
    }
    setError('');
    setOptimizing(true);
    try {
    const { data } = await jobsApi.analyzeJd(form.description);
      setOptimizeResult(data as typeof optimizeResult);
      setUseOptimized(true);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data;
      const raw = detail?.error ?? detail?.message ?? '';
      if (raw.includes('insufficient_quota') || raw.includes('exceeded your current quota')) {
        setError('⚠️ OpenAI quota exceeded. Add billing at platform.openai.com → Billing.');
      } else if (raw.includes('429') || raw.includes('rate_limit')) {
        setError('⏳ Rate limit hit. Wait 30 seconds and try again.');
      } else {
        setError('AI optimization failed. Make sure the AI service is running on port 8001.');
      }
    } finally {
      setOptimizing(false);
    }
  };

  const updateMutation = useMutation({
    mutationFn: () =>
      jobsApi.update(job.id, {
        title: form.title,
        description: useOptimized && optimizeResult?.optimized_jd ? optimizeResult.optimized_jd : form.description,
        location: form.location || undefined,
        remoteType: form.remoteType as 'remote' | 'hybrid' | 'onsite',
        salaryMin: form.salaryMin ? parseInt(form.salaryMin) : undefined,
        salaryMax: form.salaryMax ? parseInt(form.salaryMax) : undefined,
        requirements: form.requirements ? { notes: form.requirements } : {},
        status: form.status as JobStatus,
      } as Parameters<typeof jobsApi.update>[1]),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['job', job.id] });
      onClose();
    },
    onError: () => setError('Failed to update job. Please try again.'),
  });

  const scoreColor = (score: number) =>
    score >= 70 ? 'text-green-600' : score >= 50 ? 'text-amber-600' : 'text-red-600';

  return (
    <Modal open={open} onClose={onClose} title={`Edit: ${job.title}`} size="lg">
      <div className="space-y-5 max-h-[70vh] overflow-y-auto pr-1">

        {/* Basic Info */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Basic Info</h3>
          <Input label="Job Title" value={form.title} onChange={set('title')} required />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Location" value={form.location} onChange={set('location')} placeholder="City, Country" />
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Work Type</label>
              <select value={form.remoteType} onChange={set('remoteType')} className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20">
                <option value="remote">🌍 Remote</option>
                <option value="hybrid">🏢 Hybrid</option>
                <option value="onsite">🏠 On-site</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Min Salary ($)" type="number" value={form.salaryMin} onChange={set('salaryMin')} placeholder="120000" />
            <Input label="Max Salary ($)" type="number" value={form.salaryMax} onChange={set('salaryMax')} placeholder="160000" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
            <select value={form.status} onChange={set('status')} className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20">
              <option value="DRAFT">Draft</option>
              <option value="OPEN">Open</option>
              <option value="PAUSED">Paused</option>
              <option value="CLOSED">Closed</option>
            </select>
          </div>
        </div>

        {/* Description + AI */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Description</h3>
          <textarea
            value={form.description}
            onChange={set('description')}
            rows={5}
            className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 resize-none"
          />
          <Button variant="secondary" size="sm" onClick={handleOptimize} loading={optimizing} disabled={form.description.trim().length < 20}>
            ✨ Optimize with AI
          </Button>

          {optimizeResult && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                {optimizeResult.bias_score !== undefined && (
                  <div className="rounded-lg bg-gray-50 p-3 text-center">
                    <p className="text-xs text-gray-500">Bias Score</p>
                    <p className={`text-xl font-bold ${scoreColor(optimizeResult.bias_score)}`}>{optimizeResult.bias_score}/100</p>
                  </div>
                )}
                {optimizeResult.effectiveness_score !== undefined && (
                  <div className="rounded-lg bg-gray-50 p-3 text-center">
                    <p className="text-xs text-gray-500">Effectiveness</p>
                    <p className={`text-xl font-bold ${scoreColor(optimizeResult.effectiveness_score)}`}>{optimizeResult.effectiveness_score}/100</p>
                  </div>
                )}
              </div>

              {optimizeResult.issues && optimizeResult.issues.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <p className="text-xs font-semibold text-amber-800 mb-1">⚠️ Issues found:</p>
                  {optimizeResult.issues.slice(0, 3).map((issue, i) => (
                    <p key={i} className="text-xs text-amber-700">• "{issue.text}" → {issue.suggestion}</p>
                  ))}
                </div>
              )}

              <div className="rounded-lg border border-green-200 bg-green-50 p-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-green-700">✨ AI-Optimized Version</p>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500">Use this?</span>
                    <button
                      onClick={() => setUseOptimized(!useOptimized)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${useOptimized ? 'bg-green-500' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${useOptimized ? 'translate-x-5' : 'translate-x-1'}`} />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-gray-600 line-clamp-3">{optimizeResult.optimized_jd}</p>
              </div>
            </div>
          )}
        </div>

        {/* Skills */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Skills</h3>
          <div className="flex gap-2">
            <Input
              placeholder="Add skill..."
              value={form.newSkill}
              onChange={set('newSkill')}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
            />
            <Button variant="secondary" size="sm" onClick={addSkill} disabled={!form.newSkill.trim()}>Add</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {form.skills.map((skill, idx) => (
              <span key={idx} className="flex items-center gap-1 rounded-full bg-brand-100 px-3 py-1 text-sm text-brand-700">
                {skill.name}
                <button onClick={() => removeSkill(idx)} className="ml-1 text-brand-400 hover:text-brand-700">×</button>
              </span>
            ))}
          </div>
        </div>

        {/* Requirements */}
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Additional Requirements</label>
          <textarea
            value={form.requirements}
            onChange={set('requirements')}
            rows={2}
            className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 resize-none"
            placeholder="e.g. 3+ years experience..."
          />
        </div>

        {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
      </div>

      <div className="mt-5 flex justify-between border-t border-border pt-4">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={() => updateMutation.mutate()} loading={updateMutation.isPending}>
          Save Changes
        </Button>
      </div>
    </Modal>
  );
};

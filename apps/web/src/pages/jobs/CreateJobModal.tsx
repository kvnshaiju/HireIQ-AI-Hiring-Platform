import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { jobsApi } from '../../lib/api';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

interface SkillEntry {
  name: string;
  required: boolean;
  weight: number;
}

const emptyForm = {
  title: '',
  location: '',
  remoteType: 'hybrid',
  salaryMin: '',
  salaryMax: '',
  description: '',
  optimizedDescription: '',
  biasScore: null as number | null,
  effectivenessScore: null as number | null,
  optimizeIssues: [] as Array<{ type: string; text: string; suggestion: string; severity: string }>,
  requirements: '',
  skills: [] as SkillEntry[],
  newSkill: '',
};

export const CreateJobModal: React.FC<Props> = ({ open, onClose, onCreated }) => {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [error, setError] = useState('');
  const [useOptimized, setUseOptimized] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const set = (field: keyof typeof form) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const addSkill = () => {
    if (!form.newSkill.trim()) return;
    setForm((prev) => ({
      ...prev,
      skills: [...prev.skills, { name: prev.newSkill.trim(), required: true, weight: 1.0 }],
      newSkill: '',
    }));
  };

  const removeSkill = (idx: number) =>
    setForm((prev) => ({ ...prev, skills: prev.skills.filter((_, i) => i !== idx) }));

  // ── AI Optimize: calls AI service directly, no ghost job created ──────────
  const handleOptimize = async () => {
    if (!form.description.trim() || form.description.trim().length < 20) {
      setError('Please write at least 20 characters of description before optimizing.');
      return;
    }
    setError('');
    setOptimizing(true);
    try {
      const { data } = await jobsApi.analyzeJd(form.description) as {
        data: {
          optimized_jd?: string;
          bias_score?: number;
          effectiveness_score?: number;
          issues?: Array<{ type: string; text: string; suggestion: string; severity: string }>;
          summary?: string;
        }
      };

      setForm((prev) => ({
        ...prev,
        optimizedDescription: data.optimized_jd ?? prev.description,
        biasScore: data.bias_score ?? null,
        effectivenessScore: data.effectiveness_score ?? null,
        optimizeIssues: data.issues ?? [],
      }));
      setUseOptimized(true);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data;
      const raw = detail?.error ?? detail?.message ?? '';
      if (raw.includes('insufficient_quota') || raw.includes('exceeded your current quota')) {
        setError('⚠️ OpenAI quota exceeded. Your API key has run out of credits. Add billing at platform.openai.com → Billing.');
      } else if (raw.includes('429') || raw.includes('rate_limit')) {
        setError('⏳ OpenAI rate limit hit. Wait 30 seconds and try again.');
      } else if (raw.includes('ECONNREFUSED') || raw.includes('AI service')) {
        setError('AI service not running. Start it: cd hireiq/apps/ai → venv\\Scripts\\activate → uvicorn main:app --reload --port 8001');
      } else {
        setError(raw || 'AI optimization failed. Check the AI service is running on port 8001.');
      }
    } finally {
      setOptimizing(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.title.trim() || !form.description.trim()) {
      setError('Title and description are required.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await jobsApi.create({
        title: form.title,
        description: useOptimized && form.optimizedDescription ? form.optimizedDescription : form.description,
        location: form.location || undefined,
        remoteType: form.remoteType as 'remote' | 'hybrid' | 'onsite',
        salaryMin: form.salaryMin ? parseInt(form.salaryMin) : undefined,
        salaryMax: form.salaryMax ? parseInt(form.salaryMax) : undefined,
        requirements: form.requirements ? { notes: form.requirements } : {},
        skills: form.skills,
        status: 'OPEN' as never,
      });
      onCreated();
      // Reset
      setStep(1);
      setForm(emptyForm);
      setUseOptimized(false);
      setError('');
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { error?: string; message?: string; code?: string; details?: unknown } } })?.response?.data;
      const code = detail?.code;
      const msg = detail?.error ?? detail?.message ?? 'Failed to create job. Please try again.';
      console.error('Job creation error:', err);

      if (code === 'NO_ORG') {
        setError('Your account is not linked to an organization. Please log out and log back in.');
      } else {
        setError(String(msg));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep(1);
    setForm(emptyForm);
    setUseOptimized(false);
    setError('');
    onClose();
  };

  const scoreColor = (score: number) =>
    score >= 70 ? 'text-green-600' : score >= 50 ? 'text-amber-600' : 'text-red-600';

  return (
    <Modal open={open} onClose={handleClose} title="Create New Job" size="lg">
      {/* Step indicator */}
      <div className="mb-6 flex items-center gap-2">
        {['Basic Info', 'Description', 'Skills', 'Review'].map((label, i) => {
          const s = i + 1;
          return (
            <React.Fragment key={s}>
              <div className="flex flex-col items-center gap-1">
                <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                  s === step ? 'bg-brand-500 text-white' : s < step ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-500'
                }`}>
                  {s < step ? '✓' : s}
                </div>
                <span className="text-xs text-gray-400 hidden sm:block">{label}</span>
              </div>
              {s < 4 && <div className={`h-0.5 flex-1 mb-4 transition-colors ${s < step ? 'bg-green-500' : 'bg-gray-200'}`} />}
            </React.Fragment>
          );
        })}
      </div>

      {/* ── Step 1: Basic Info ─────────────────────────────────────────── */}
      {step === 1 && (
        <div className="space-y-4">
          <Input
            label="Job Title"
            value={form.title}
            onChange={set('title')}
            placeholder="e.g. Senior Software Engineer"
            required
          />
          <Input
            label="Location"
            value={form.location}
            onChange={set('location')}
            placeholder="e.g. San Francisco, CA (or leave blank for remote)"
          />
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Work Type</label>
            <select
              value={form.remoteType}
              onChange={set('remoteType')}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="remote">🌍 Remote</option>
              <option value="hybrid">🏢 Hybrid</option>
              <option value="onsite">🏠 On-site</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Min Salary ($)" type="number" value={form.salaryMin} onChange={set('salaryMin')} placeholder="120000" />
            <Input label="Max Salary ($)" type="number" value={form.salaryMax} onChange={set('salaryMax')} placeholder="160000" />
          </div>
        </div>
      )}

      {/* ── Step 2: Description + AI Optimize ─────────────────────────── */}
      {step === 2 && (
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Job Description <span className="text-red-500">*</span>
            </label>
            <textarea
              value={form.description}
              onChange={set('description')}
              rows={6}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 resize-none"
              placeholder="Describe the role, responsibilities, team culture, and what makes this opportunity exciting..."
            />
            <p className="mt-1 text-xs text-gray-400">{form.description.length} characters</p>
          </div>

          {/* AI Optimize button */}
          <Button
            variant="secondary"
            onClick={handleOptimize}
            loading={optimizing}
            disabled={form.description.trim().length < 20}
            size="sm"
          >
            ✨ Optimize with AI
          </Button>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>
          )}

          {/* AI Results */}
          {form.optimizedDescription && (
            <div className="space-y-3">
              {/* Scores */}
              <div className="grid grid-cols-2 gap-3">
                {form.biasScore !== null && (
                  <div className="rounded-lg bg-gray-50 p-3 text-center">
                    <p className="text-xs text-gray-500">Bias Score</p>
                    <p className={`text-xl font-bold ${scoreColor(form.biasScore)}`}>{form.biasScore}/100</p>
                    <p className="text-xs text-gray-400">{form.biasScore >= 70 ? 'Low bias ✓' : 'Needs improvement'}</p>
                  </div>
                )}
                {form.effectivenessScore !== null && (
                  <div className="rounded-lg bg-gray-50 p-3 text-center">
                    <p className="text-xs text-gray-500">Effectiveness</p>
                    <p className={`text-xl font-bold ${scoreColor(form.effectivenessScore)}`}>{form.effectivenessScore}/100</p>
                    <p className="text-xs text-gray-400">{form.effectivenessScore >= 70 ? 'Effective ✓' : 'Can improve'}</p>
                  </div>
                )}
              </div>

              {/* Issues found */}
              {form.optimizeIssues.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <p className="text-xs font-semibold text-amber-800 mb-2">⚠️ {form.optimizeIssues.length} issue{form.optimizeIssues.length > 1 ? 's' : ''} found:</p>
                  <ul className="space-y-1">
                    {form.optimizeIssues.slice(0, 3).map((issue, i) => (
                      <li key={i} className="text-xs text-amber-700">
                        <span className={`font-medium ${issue.severity === 'high' ? 'text-red-600' : 'text-amber-600'}`}>
                          [{issue.severity}]
                        </span>{' '}
                        "{issue.text}" → {issue.suggestion}
                      </li>
                    ))}
                    {form.optimizeIssues.length > 3 && (
                      <li className="text-xs text-amber-500">+{form.optimizeIssues.length - 3} more issues</li>
                    )}
                  </ul>
                </div>
              )}

              {/* Toggle between original and optimized */}
              <div className="rounded-lg border border-green-200 bg-green-50 p-4">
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
                <p className="text-sm text-gray-700 whitespace-pre-wrap line-clamp-4">{form.optimizedDescription}</p>
                {useOptimized && (
                  <p className="mt-2 text-xs text-green-600 font-medium">✓ Optimized version will be used</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Step 3: Skills ─────────────────────────────────────────────── */}
      {step === 3 && (
        <div className="space-y-4">
          <h3 className="font-medium text-gray-900">Required Skills</h3>
          <div className="flex gap-2">
            <Input
              placeholder="Add a skill (e.g. Python, React, Docker)"
              value={form.newSkill}
              onChange={set('newSkill')}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
            />
            <Button variant="secondary" onClick={addSkill} disabled={!form.newSkill.trim()}>Add</Button>
          </div>
          {form.skills.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {form.skills.map((skill, idx) => (
                <span key={idx} className="flex items-center gap-1 rounded-full bg-brand-100 px-3 py-1 text-sm text-brand-700">
                  {skill.name}
                  <button
                    onClick={() => removeSkill(idx)}
                    className="ml-1 text-brand-400 hover:text-brand-700 text-base leading-none"
                    aria-label={`Remove ${skill.name}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400 italic">No skills added yet — add some for better AI matching</p>
          )}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Additional Requirements</label>
            <textarea
              value={form.requirements}
              onChange={set('requirements')}
              rows={3}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 resize-none"
              placeholder="e.g. 3+ years experience, Bachelor's degree preferred..."
            />
          </div>
        </div>
      )}

      {/* ── Step 4: Review ─────────────────────────────────────────────── */}
      {step === 4 && (
        <div className="space-y-4">
          <h3 className="font-medium text-gray-900">Review & Publish</h3>
          <div className="rounded-xl border border-border divide-y divide-border text-sm overflow-hidden">
            <div className="flex gap-3 px-4 py-3">
              <span className="font-medium text-gray-500 w-28 flex-shrink-0">Title</span>
              <span className="text-gray-900">{form.title}</span>
            </div>
            {form.location && (
              <div className="flex gap-3 px-4 py-3">
                <span className="font-medium text-gray-500 w-28 flex-shrink-0">Location</span>
                <span className="text-gray-900">{form.location} · {form.remoteType}</span>
              </div>
            )}
            {form.salaryMin && (
              <div className="flex gap-3 px-4 py-3">
                <span className="font-medium text-gray-500 w-28 flex-shrink-0">Salary</span>
                <span className="text-gray-900">${parseInt(form.salaryMin).toLocaleString()} – ${parseInt(form.salaryMax || '0').toLocaleString()}</span>
              </div>
            )}
            <div className="flex gap-3 px-4 py-3">
              <span className="font-medium text-gray-500 w-28 flex-shrink-0">Skills</span>
              <span className="text-gray-900">{form.skills.length > 0 ? form.skills.map(s => s.name).join(', ') : 'None'}</span>
            </div>
            <div className="flex gap-3 px-4 py-3">
              <span className="font-medium text-gray-500 w-28 flex-shrink-0">Description</span>
              <span className="text-gray-600 line-clamp-2">
                {useOptimized && form.optimizedDescription ? '✨ AI-optimized version' : 'Original version'}
              </span>
            </div>
            {form.biasScore !== null && (
              <div className="flex gap-3 px-4 py-3">
                <span className="font-medium text-gray-500 w-28 flex-shrink-0">AI Scores</span>
                <span className="text-gray-900">
                  Bias: <span className={scoreColor(form.biasScore)}>{form.biasScore}/100</span>
                  {form.effectivenessScore !== null && (
                    <> · Effectiveness: <span className={scoreColor(form.effectivenessScore)}>{form.effectivenessScore}/100</span></>
                  )}
                </span>
              </div>
            )}
          </div>
          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
        </div>
      )}

      {/* Navigation */}
      <div className="mt-6 flex justify-between">
        <Button variant="ghost" onClick={step === 1 ? handleClose : () => { setError(''); setStep(s => s - 1); }}>
          {step === 1 ? 'Cancel' : '← Back'}
        </Button>
        {step < 4 ? (
          <Button
            onClick={() => { setError(''); setStep(s => s + 1); }}
            disabled={
              (step === 1 && !form.title.trim()) ||
              (step === 2 && !form.description.trim())
            }
          >
            Next →
          </Button>
        ) : (
          <Button onClick={handleSubmit} loading={loading}>
            🚀 Publish Job
          </Button>
        )}
      </div>
    </Modal>
  );
};

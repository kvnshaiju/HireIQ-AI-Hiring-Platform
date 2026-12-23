import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

type Role = 'RECRUITER' | 'CANDIDATE';

export const RegisterPage: React.FC = () => {
  const [form, setForm] = useState({
    email: '',
    password: '',
    fullName: '',
    role: 'RECRUITER' as Role,
    orgName: '',
  });
  const [errors, setErrors] = useState<Partial<typeof form>>({});
  const { register, isLoading, error } = useAuthStore();
  const navigate = useNavigate();

  const set = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const validate = () => {
    const newErrors: Partial<typeof form> = {};
    if (!form.fullName.trim()) newErrors.fullName = 'Full name is required';
    if (!form.email) newErrors.email = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(form.email)) newErrors.email = 'Enter a valid email';
    if (!form.password || form.password.length < 8) newErrors.password = 'Password must be at least 8 characters';
    if (form.role === 'RECRUITER' && !form.orgName.trim()) newErrors.orgName = 'Organization name is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      await register({
        email: form.email,
        password: form.password,
        fullName: form.fullName,
        role: form.role,
        orgName: form.role === 'RECRUITER' ? form.orgName : undefined,
      });
      const { user } = useAuthStore.getState();
      if (user?.role === 'CANDIDATE') {
        navigate('/portal');
      } else {
        navigate('/dashboard');
      }
    } catch {
      // Error handled in store
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-500">
            <span className="text-xl font-bold text-white">H</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Create your account</h1>
          <p className="mt-1 text-sm text-gray-500">Start hiring smarter with AI</p>
        </div>

        <div className="rounded-2xl border border-border bg-white p-8 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Full name"
              value={form.fullName}
              onChange={set('fullName')}
              error={errors.fullName}
              placeholder="Jane Smith"
              required
            />
            <Input
              label="Email address"
              type="email"
              value={form.email}
              onChange={set('email')}
              error={errors.email}
              placeholder="you@company.com"
              required
            />
            <Input
              label="Password"
              type="password"
              value={form.password}
              onChange={set('password')}
              error={errors.password}
              placeholder="Min. 8 characters"
              required
            />

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">
                I am a <span className="text-red-500">*</span>
              </label>
              <select
                value={form.role}
                onChange={set('role')}
                className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="RECRUITER">Recruiter / Hiring Manager</option>
                <option value="CANDIDATE">Job Seeker / Candidate</option>
              </select>
            </div>

            {form.role === 'RECRUITER' && (
              <Input
                label="Organization name"
                value={form.orgName}
                onChange={set('orgName')}
                error={errors.orgName}
                placeholder="Acme Corp"
                required
              />
            )}

            {error && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" loading={isLoading} size="lg">
              Create account
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-500">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

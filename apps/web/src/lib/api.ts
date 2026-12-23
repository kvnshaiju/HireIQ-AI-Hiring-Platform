import axios from 'axios';
import type {
  User,
  Job,
  Application,
  Interview,
  AIEvaluation,
} from '../types';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export const axiosInstance = axios.create({
  baseURL: `${BASE_URL}/api/v1`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

// Attach Bearer token on every request
axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem('hireiq_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 globally
axiosInstance.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('hireiq_token');
      localStorage.removeItem('hireiq_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const authApi = {
  login: (email: string, password: string) =>
    axiosInstance.post<{ token: string; user: User }>('/auth/login', { email, password }),

  register: (data: {
    email: string; password: string; fullName: string; role: string; orgName?: string;
  }) => axiosInstance.post<{ token: string; user: User }>('/auth/register', data),

  me: () => axiosInstance.get<User>('/auth/me'),

  verifyEmail: (token: string) =>
    axiosInstance.post<{ message: string }>('/auth/verify-email', { token }),

  resendVerification: (email: string) =>
    axiosInstance.post<{ message: string }>('/auth/resend-verification', { email }),

  forgotPassword: (email: string) =>
    axiosInstance.post<{ message: string }>('/auth/forgot-password', { email }),

  resetPassword: (token: string, password: string) =>
    axiosInstance.post<{ message: string }>('/auth/reset-password', { token, password }),
};

// ─── Jobs ─────────────────────────────────────────────────────────────────────

export const jobsApi = {
  // Recruiter: org-scoped list
  list: (params?: { status?: string; search?: string; page?: number; limit?: number }) =>
    axiosInstance.get<{ jobs: Job[]; total: number; page: number; limit: number }>('/jobs', { params }),

  // Candidate: all open jobs across all orgs
  listPublic: (params?: { search?: string; page?: number; limit?: number }) =>
    axiosInstance.get<{ jobs: Job[]; total: number }>('/jobs/public', { params }),

  get: (id: string) => axiosInstance.get<Job>(`/jobs/${id}`),

  create: (data: Partial<Job> & { skills?: Array<{ name: string; required: boolean; weight: number }> }) =>
    axiosInstance.post<Job>('/jobs', data),

  update: (id: string, data: Partial<Job>) => axiosInstance.patch<Job>(`/jobs/${id}`, data),

  delete: (id: string) => axiosInstance.delete(`/jobs/${id}`),

  optimize: (id: string) => axiosInstance.post(`/jobs/${id}/optimize`),

  analyzeJd: (jdText: string) =>
    axiosInstance.post('/jobs/analyze-jd', { jd_text: jdText }),

  getCandidates: (id: string, params?: { page?: number; limit?: number; minScore?: number; status?: string }) =>
    axiosInstance.get<{ applications: Application[]; total: number }>(`/jobs/${id}/candidates`, { params }),

  shortlist: (id: string, candidateIds: string[]) =>
    axiosInstance.post(`/jobs/${id}/shortlist`, { candidateIds }),

  getBiasReport: (id: string) => axiosInstance.get(`/jobs/${id}/bias-report`),
};

// ─── Applications ─────────────────────────────────────────────────────────────

export const applicationsApi = {
  // Candidate submits application with resume
  submit: (jobId: string, resumeFile: File) => {
    const formData = new FormData();
    formData.append('jobId', jobId);
    formData.append('resume', resumeFile);
    return axiosInstance.post<{ applicationId: string; message: string }>('/applications', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Candidate: get their own applications
  myApplications: () =>
    axiosInstance.get<{ applications: Application[]; total: number }>('/applications/my'),

  get: (id: string) => axiosInstance.get<Application>(`/applications/${id}`),

  updateStatus: (id: string, status: string) =>
    axiosInstance.patch(`/applications/${id}/status`, { status }),

  getEvaluation: (id: string) =>
    axiosInstance.get<{ evaluations: AIEvaluation[] }>(`/applications/${id}/evaluation`),

  generateFeedback: (id: string) =>
    axiosInstance.post<{ feedback: string }>(`/applications/${id}/feedback`),
};

// ─── Candidates ───────────────────────────────────────────────────────────────

export const candidatesApi = {
  // Recruiter: list all candidates in their org's pipeline
  list: (params?: { search?: string; page?: number; limit?: number }) =>
    axiosInstance.get<{ candidates: unknown[]; total: number }>('/candidates', { params }),

  // Candidate: get own profile
  me: () => axiosInstance.get('/candidates/me'),

  // Candidate: upload resume
  uploadResume: (file: File) => {
    const fd = new FormData();
    fd.append('resume', file);
    return axiosInstance.post('/candidates/me/resume', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Candidate: add a skill
  addSkill: (skill: string) =>
    axiosInstance.post('/candidates/me/skills', { skill }),
};

// ─── Interviews ───────────────────────────────────────────────────────────────

export const interviewsApi = {
  // Recruiter: list all interviews for their org
  list: (params?: { status?: string; page?: number; limit?: number }) =>
    axiosInstance.get('/interviews', { params }),

  // Recruiter: schedule an interview
  create: (data: { applicationId: string; type: string; scheduledAt?: string }) =>
    axiosInstance.post<{
      interview: Interview;
      questions: unknown[];
      interviewUrl: string;
      emailSentTo: string;
    }>('/interviews', data),

  get: (id: string) => axiosInstance.get<Interview>(`/interviews/${id}`),

  // Candidate: get their own interviews
  myInterviews: () => axiosInstance.get('/interviews/my'),
};

// ─── Analytics ────────────────────────────────────────────────────────────────

export const analyticsApi = {
  overview: () => axiosInstance.get('/analytics/overview'),
  bias: () => axiosInstance.get('/analytics/bias'),
  predictions: (jobId: string) => axiosInstance.get(`/analytics/predictions/${jobId}`),
  applicationsOverTime: (days?: number) =>
    axiosInstance.get('/analytics/applications-over-time', { params: { days } }),
};

import React from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';

// Auth pages
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';

// Recruiter pages
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { JobsPage } from './pages/jobs/JobsPage';
import { JobDetailPage } from './pages/jobs/JobDetailPage';
import { CandidatesPage } from './pages/candidates/CandidatesPage';
import { InterviewsPage } from './pages/interviews/InterviewsPage';
import { AnalyticsPage } from './pages/analytics/AnalyticsPage';
import { SettingsPage } from './pages/settings/SettingsPage';

// Candidate pages
import { CandidatePortalPage } from './pages/candidate/CandidatePortalPage';
import { CandidateJobsPage } from './pages/candidate/CandidateJobsPage';
import { CandidateApplicationsPage } from './pages/candidate/CandidateApplicationsPage';
import { CandidateInterviewPage } from './pages/candidate/CandidateInterviewPage';
import { CandidateProfilePage } from './pages/candidate/CandidateProfilePage';

type UserRole = 'RECRUITER' | 'HIRING_MANAGER' | 'CANDIDATE' | 'ADMIN';

const RECRUITER_ROLES: UserRole[] = ['RECRUITER', 'HIRING_MANAGER', 'ADMIN'];

// Generic auth guard
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

// Recruiter-only guard — redirects candidates to their portal
const RecruiterRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user && !RECRUITER_ROLES.includes(user.role as UserRole)) {
    return <Navigate to="/portal" replace />;
  }
  return <>{children}</>;
};

// Candidate-only guard — redirects recruiters to their dashboard
const CandidateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user && RECRUITER_ROLES.includes(user.role as UserRole)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

// Smart root redirect based on role
const RootRedirect: React.FC = () => {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role === 'CANDIDATE') return <Navigate to="/portal" replace />;
  return <Navigate to="/dashboard" replace />;
};

export const router = createBrowserRouter([
  // ─── Public ──────────────────────────────────────────────────────────────
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },

  // ─── Smart root ──────────────────────────────────────────────────────────
  { path: '/', element: <RootRedirect /> },

  // ─── Recruiter / Hiring Manager / Admin routes ───────────────────────────
  {
    path: '/dashboard',
    element: <RecruiterRoute><DashboardPage /></RecruiterRoute>,
  },
  {
    path: '/jobs',
    element: <RecruiterRoute><JobsPage /></RecruiterRoute>,
  },
  {
    path: '/jobs/:id',
    element: <RecruiterRoute><JobDetailPage /></RecruiterRoute>,
  },
  {
    path: '/candidates',
    element: <RecruiterRoute><CandidatesPage /></RecruiterRoute>,
  },
  {
    path: '/interviews',
    element: <RecruiterRoute><InterviewsPage /></RecruiterRoute>,
  },
  {
    path: '/analytics',
    element: <RecruiterRoute><AnalyticsPage /></RecruiterRoute>,
  },
  {
    path: '/settings',
    element: <RecruiterRoute><SettingsPage /></RecruiterRoute>,
  },

  // ─── Candidate portal routes ─────────────────────────────────────────────
  {
    path: '/portal',
    element: <CandidateRoute><CandidatePortalPage /></CandidateRoute>,
  },
  {
    path: '/portal/jobs',
    element: <CandidateRoute><CandidateJobsPage /></CandidateRoute>,
  },
  {
    path: '/portal/applications',
    element: <CandidateRoute><CandidateApplicationsPage /></CandidateRoute>,
  },
  {
    path: '/portal/interview/:id',
    element: <CandidateRoute><CandidateInterviewPage /></CandidateRoute>,
  },
  {
    path: '/portal/profile',
    element: <CandidateRoute><CandidateProfilePage /></CandidateRoute>,
  },

  // ─── Fallback ─────────────────────────────────────────────────────────────
  { path: '*', element: <RootRedirect /> },
]);

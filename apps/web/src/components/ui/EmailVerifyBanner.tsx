import React, { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { axiosInstance } from '../../lib/api';

export const EmailVerifyBanner: React.FC = () => {
  const { user } = useAuthStore();
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // Only show for unverified users
  if (!user || user.isEmailVerified || dismissed) return null;

  const handleResend = async () => {
    setLoading(true);
    try {
      await axiosInstance.post('/auth/resend-verification', { email: user.email });
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-3">
      <div className="flex items-center justify-between gap-4 max-w-7xl mx-auto">
        <div className="flex items-center gap-2 text-sm text-amber-800">
          <span>⚠️</span>
          <span>
            <strong>Verify your email</strong> — Check your inbox for a verification link from HireIQ.
          </span>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          {sent ? (
            <span className="text-xs text-green-700 font-medium">✅ Email sent!</span>
          ) : (
            <button
              onClick={handleResend}
              disabled={loading}
              className="text-xs font-semibold text-amber-700 underline hover:text-amber-900 disabled:opacity-50"
            >
              {loading ? 'Sending...' : 'Resend email'}
            </button>
          )}
          <button
            onClick={() => setDismissed(true)}
            className="text-amber-500 hover:text-amber-700"
            aria-label="Dismiss"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

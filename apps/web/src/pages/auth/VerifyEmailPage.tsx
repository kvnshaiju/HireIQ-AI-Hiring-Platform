import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { authApi } from '../../lib/api';
import { Spinner } from '../../components/ui/Spinner';
import { Button } from '../../components/ui/Button';

type State = 'loading' | 'success' | 'error' | 'expired';

export const VerifyEmailPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState<State>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setState('error');
      setMessage('No verification token found in the link.');
      return;
    }

    authApi
      .verifyEmail(token)
      .then((res) => {
        setState('success');
        setMessage(res.data.message);
      })
      .catch((err) => {
        const code = err.response?.data?.code;
        if (code === 'TOKEN_EXPIRED') {
          setState('expired');
          setMessage(err.response?.data?.error ?? 'Link expired.');
        } else {
          setState('error');
          setMessage(err.response?.data?.error ?? 'Verification failed.');
        }
      });
  }, [token]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4">
      <div className="w-full max-w-md text-center">
        <div className="rounded-2xl border border-border bg-white p-10 shadow-sm">
          {state === 'loading' && (
            <>
              <Spinner size="lg" className="mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-gray-900">Verifying your email...</h2>
              <p className="mt-2 text-sm text-gray-500">Just a moment</p>
            </>
          )}

          {state === 'success' && (
            <>
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                <svg className="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900">Email Verified! 🎉</h2>
              <p className="mt-2 text-sm text-gray-500">{message}</p>
              <p className="mt-1 text-sm text-gray-500">Check your inbox for a welcome email.</p>
              <Link to="/login">
                <Button className="mt-6 w-full">Go to Login</Button>
              </Link>
            </>
          )}

          {state === 'expired' && (
            <>
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                <svg className="h-8 w-8 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900">Link Expired</h2>
              <p className="mt-2 text-sm text-gray-500">{message}</p>
              <ResendVerification />
            </>
          )}

          {state === 'error' && (
            <>
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
                <svg className="h-8 w-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900">Verification Failed</h2>
              <p className="mt-2 text-sm text-gray-500">{message}</p>
              <Link to="/login">
                <Button variant="secondary" className="mt-6 w-full">Back to Login</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const ResendVerification: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleResend = async () => {
    if (!email) return;
    setLoading(true);
    try {
      await authApi.resendVerification(email);
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return <p className="mt-4 text-sm text-green-600">✅ New verification email sent! Check your inbox.</p>;
  }

  return (
    <div className="mt-6 space-y-3">
      <p className="text-sm text-gray-600">Enter your email to get a new verification link:</p>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="your@email.com"
        className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      />
      <Button className="w-full" onClick={handleResend} loading={loading} disabled={!email}>
        Resend Verification Email
      </Button>
    </div>
  );
};

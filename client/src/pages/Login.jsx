import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { Button, Card, Input, useToast } from '../components/ui';

export default function Login() {
  const { login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === 'register';

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (isRegister) {
        await register({ name, email, password });
        showToast('Account created.', 'success');
      } else {
        await login(email, password);
        showToast('Signed in.', 'success');
      }
      navigate('/', { replace: true });
    } catch (err) {
      const message =
        err.response?.data?.error || 'Could not reach the server. Please try again.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-md mx-auto space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-[28px] font-semibold text-[var(--text)]">TeachHub</h1>
          <p className="text-[15px] text-[var(--muted)]">
            Collaborative lesson playbooks with teacher-controlled AI drafts.
          </p>
        </div>

        <Card>
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-2 p-1 bg-[var(--bg)] border border-[var(--border)] rounded-[8px] mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              onClick={() => switchMode('login')}
              className={`min-h-[44px] rounded-[6px] text-sm font-medium transition-colors cursor-pointer ${
                !isRegister
                  ? 'bg-[var(--card)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              onClick={() => switchMode('register')}
              className={`min-h-[44px] rounded-[6px] text-sm font-medium transition-colors cursor-pointer ${
                isRegister
                  ? 'bg-[var(--card)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <Input
                label="Full name"
                type="text"
                required
                autoComplete="name"
                placeholder="e.g. Elena Alvarez"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            )}

            <Input
              label="Email"
              type="email"
              required
              autoComplete="email"
              placeholder="name@school.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <Input
              label="Password"
              type="password"
              required
              minLength={isRegister ? 12 : undefined}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              placeholder={isRegister ? 'At least 12 characters' : 'Enter your password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 text-sm text-[var(--error)] bg-[var(--error-bg)] border border-[var(--error-border)] rounded-[8px]"
              >
                {error}
              </div>
            )}

            <Button type="submit" variant="primary" loading={submitting} className="w-full mt-2">
              {isRegister ? 'Create account' : 'Sign in'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}

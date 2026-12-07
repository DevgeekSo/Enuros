import { useState } from 'react';
import { supabase } from '../supabaseClient';

function AuthScreen() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setSuccess(''); setLoading(true);
    try {
      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({ email, password });
        if (signUpError) setError(signUpError.message);
        else if (data?.session) setSuccess('Registration successful! Logging in...');
        else setSuccess('Please check your email for confirmation link.');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) setError(signInError.message);
      }
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError(''); setSuccess(''); setLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email);
      if (resetError) setError(resetError.message);
      else setSuccess('Password reset link sent! Check your inbox.');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const handleGoogleSignIn = async () => {
    setError(''); setSuccess('');
    try {
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin }
      });
      if (oauthError) setError(oauthError.message);
      else if (data?.url) window.location.href = data.url;
    } catch (err) { setError(err.message); }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-logo-section">
          <div className="auth-logo-icon">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="2" y1="12" x2="22" y2="12" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
          </div>
          <div className="auth-logo-text">
            {isForgotPassword ? 'Reset Password' : isSignUp ? 'Create Account' : 'Welcome Back'}
          </div>
          <div className="auth-logo-sub">
            {isForgotPassword ? 'Enter your email for recovery' : isSignUp ? 'Sign up to sync your data' : 'Sign in to your browser'}
          </div>
        </div>

        {!isForgotPassword && (
          <div className="auth-tabs">
            <div className={`auth-tab-indicator ${isSignUp ? 'signup-active' : ''}`} />
            <button className={`auth-tab-btn ${!isSignUp ? 'active' : ''}`} onClick={() => { setIsSignUp(false); setError(''); setSuccess(''); }}>Sign In</button>
            <button className={`auth-tab-btn ${isSignUp ? 'active' : ''}`} onClick={() => { setIsSignUp(true); setError(''); setSuccess(''); }}>Sign Up</button>
          </div>
        )}

        {error && <div className="auth-error"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>{error}</div>}
        {success && <div className="auth-success"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>{success}</div>}

        {isForgotPassword ? (
          <form onSubmit={handleForgotPassword} className="auth-form">
            <div className="auth-input-group">
              <label className="auth-label">Email</label>
              <input className="auth-input" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={loading} />
            </div>
            <button type="submit" className="auth-submit-btn" disabled={loading}>
              {loading ? <div className="auth-spinner" /> : 'Send Recovery Email'}
            </button>
            <button type="button" className="auth-link" onClick={() => { setIsForgotPassword(false); setError(''); setSuccess(''); }}>Back to Sign In</button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            <div className="auth-input-group">
              <label className="auth-label">Email</label>
              <input className="auth-input" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={loading} />
            </div>
            <div className="auth-input-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="auth-label">Password</label>
                {!isSignUp && <button type="button" className="auth-link" style={{ fontSize: '11px' }} onClick={() => { setIsForgotPassword(true); setError(''); setSuccess(''); }}>Forgot?</button>}
              </div>
              <input className="auth-input" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} disabled={loading} />
            </div>
            <button type="submit" className="auth-submit-btn" disabled={loading}>
              {loading ? <div className="auth-spinner" /> : isSignUp ? 'Sign Up' : 'Sign In'}
            </button>
            <div className="auth-divider">or</div>
            <button type="button" className="auth-oauth-btn" onClick={handleGoogleSignIn} disabled={loading}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Google
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default AuthScreen;

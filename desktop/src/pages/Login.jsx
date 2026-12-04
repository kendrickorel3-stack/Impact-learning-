import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { siteUrl } from '../lib/data';
import { Brand } from '../components/Shell';

const friendly = (m = '') => (/invalid login/i.test(m) ? 'Wrong email or password. Please try again.' : m);

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  async function submit(e) {
    e.preventDefault(); setMsg(null);
    if (!email.trim() || !password) return setMsg('Enter your email and password.');
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setMsg(friendly(error.message));
  }
  return (
    <div className="login">
      <div className="art">
        <div style={{ filter: 'brightness(0) invert(1)' }}><Brand /></div>
        <div>
          <h1 style={{ fontSize: 40, marginBottom: 12 }}>Your study desk.</h1>
          <p style={{ color: 'var(--muted-dark)', maxWidth: 440, fontSize: 16 }}>Lessons with notes beside the video, a weekly planner, and speaking practice with your AI tutor, all on one screen.</p>
        </div>
        <span className="small" style={{ color: 'var(--muted-dark)' }}>Languages · Data Analytics · Technology · Laboratory · Agriculture</span>
      </div>
      <form onSubmit={submit} noValidate>
        <h2 style={{ fontSize: 30 }}>Welcome back</h2>
        <p className="muted" style={{ marginTop: 0, marginBottom: 20 }}>Log in with your IMPACT account.</p>
        {msg && <div className="err" role="alert" style={{ marginBottom: 14 }}>{msg}</div>}
        <label className="lbl" htmlFor="em">Email</label>
        <div className="field"><input id="em" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="between"><label className="lbl" htmlFor="pw">Password</label><a className="small" style={{ color: 'var(--blue)', fontWeight: 700 }} href={siteUrl('/forgot-password.html')} target="_blank" rel="noopener">Forgot password?</a></div>
        <div className="field"><input id="pw" type="password" autoComplete="current-password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <button className="btn block" disabled={busy} style={{ minHeight: 50, fontSize: 16 }}>{busy ? 'Please wait…' : 'Log in'}</button>
        <p className="muted" style={{ textAlign: 'center' }}>New here? <a style={{ color: 'var(--blue)', fontWeight: 700 }} href={siteUrl('/register.html')} target="_blank" rel="noopener">Create an account</a></p>
      </form>
    </div>
  );
}

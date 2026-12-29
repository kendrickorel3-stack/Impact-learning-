import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { siteUrl, openWeb } from '../lib/data';
import Icon from './Icon';

const MARK = ['#3454D1', '#1855D6', '#0E8A7D', '#4C8C1F'];
const NAV = [['home', 'Home', '/'], ['book', 'My courses', '/courses'], ['globe', 'Languages', '/languages'], ['mic', 'Speak studio', '/speak'], ['video', 'Live classes', '/live']];
// Website pages the PC app links out to (until they are rebuilt here).
const WEB = [['pen', 'Workspace', '/workspace.html'], ['lib', 'Library', '/library.html'], ['cert', 'Certificates', '/certificates.html'], ['chat', 'Community', '/community.html']];

export function Brand() {
  return (
    <div className="brand">
      <div className="mark" aria-hidden="true">{MARK.map((c) => <span key={c} style={{ background: c }} />)}</div>
      <div><b>IMPACT</b><small>Learning World</small></div>
    </div>
  );
}

export default function Shell({ title, sub, children, search, onSearch }) {
  const { profile, firstName } = useAuth();
  const role = profile?.role;
  return (
    <div className="shell">
      <aside className="side">
        <Brand />
        <nav className="nav" aria-label="Main">
          {NAV.map(([ic, l, to]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}><Icon name={ic} />{l}</NavLink>)}
          {WEB.map(([ic, l, p]) => <a key={p} href={siteUrl(p)} onClick={(e) => { e.preventDefault(); openWeb(p); }}><Icon name={ic} />{l}<span style={{ marginLeft: 'auto', opacity: 0.5 }}><Icon name="ext" size={14} /></span></a>)}
        </nav>
        {(role === 'instructor' || role === 'admin') && (
          <div className="group nav">
            <div className="eyebrow">For staff</div>
            {role === 'instructor' && <a href={siteUrl('/instructor/dashboard.html')} onClick={(e) => { e.preventDefault(); openWeb('/instructor/dashboard.html'); }}><Icon name="studio" />Tutor studio</a>}
            {role === 'admin' && <a href={siteUrl('/admin/dashboard.html')} onClick={(e) => { e.preventDefault(); openWeb('/admin/dashboard.html'); }}><Icon name="shield" />Admin panel</a>}
          </div>
        )}
        <div className="nav" style={{ marginTop: 'auto', paddingTop: 16 }}>
          <a href="#" onClick={(e) => { e.preventDefault(); supabase.auth.signOut(); }}><Icon name="out" />Sign out</a>
        </div>
      </aside>
      <div className="main">
        <header className="top">
          <div><h1>{title}</h1>{sub && <div className="muted">{sub}</div>}</div>
          <div className="tools">
            {onSearch && (
              <label className="search"><Icon name="search" size={18} color="#4A5578" />
                <input aria-label="Search my courses" placeholder="Search my courses" value={search} onChange={(e) => onSearch(e.target.value)} />
              </label>
            )}
            <button className="me" onClick={() => openWeb('/profile.html')} aria-label="My account">
              <span className="avatar">{(firstName || 'A')[0].toUpperCase()}</span>{firstName || 'Account'}
            </button>
          </div>
        </header>
        <UpdateBar />
        {children}
      </div>
    </div>
  );
}

export const Loading = () => <div className="center"><div className="spin" role="status" aria-label="Loading" /></div>;
export const Tile = ({ course, size = 64, font = 30, style }) => (
  <div className="tile" style={{ width: size, height: size, borderRadius: 'var(--r)', background: course.tint, fontSize: font, flexShrink: 0, ...style }}>{(course.title || '?')[0]}</div>
);

// Windows app only: tells the learner a new version is downloaded and can be installed now.
function UpdateBar() {
  const [u, setU] = useState(null);
  useEffect(() => {
    const api = window.impact;
    if (!api) return undefined;
    api.updateStatus().then(setU).catch(() => {});
    return api.onUpdate(setU);
  }, []);
  if (u?.state !== 'ready') return null;
  return (
    <div className="card row" role="status" style={{ margin: '0 0 16px', padding: '10px 14px', gap: 12, alignItems: 'center' }}>
      <b>Version {u.version} is ready.</b><span className="muted">It installs when you close the app.</span>
      <button className="btn" style={{ marginLeft: 'auto' }} onClick={() => window.impact.installUpdate()}>Restart now</button>
    </div>
  );
}

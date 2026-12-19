import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import legacyMarkup from './legacy-ui.html?raw';
import '../style.css';
import './app.css';

function AccountSwitcher() {
  const [vault, setVault] = useState({ accounts: [], activeAccountId: null, addingAccount: false, busy: false });
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('ghpm-theme') || 'system'; } catch { return 'system'; } });
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { root.dataset.theme = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme; };
    apply();
    media.addEventListener?.('change', apply);
    return () => media.removeEventListener?.('change', apply);
  }, [theme]);
  const toggleTheme = () => {
    const next = (document.documentElement.dataset.theme || 'light') === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try { localStorage.setItem('ghpm-theme', next); } catch {}
  };
  useEffect(() => {
    const update = (event) => setVault(event?.detail || window.GHPMAccounts?.snapshot?.() || { accounts: [], activeAccountId: null, addingAccount: false });
    window.addEventListener('ghpm:accounts', update);
    import('../script.js').then(() => update()).catch((error) => console.error('App initialization failed:', error));
    return () => window.removeEventListener('ghpm:accounts', update);
  }, []);
  const accounts = vault.accounts || [];
  const bridge = window.GHPMAccounts;
  return (
    <>
    <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={`Switch to ${document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${document.documentElement.dataset.theme === 'dark' ? 'Light appearance' : 'Dark appearance'}`}><span aria-hidden="true">{document.documentElement.dataset.theme === 'dark' ? '☼' : '☾'}</span></button>
    <div className="account-switcher" aria-label="GitHub accounts">
      <span className="account-label">ACCOUNT</span>
      <select
        className="account-select"
        aria-label="Switch GitHub account"
        value={vault.activeAccountId || ''}
        disabled={!accounts.length || vault.addingAccount || vault.busy}
        onChange={(event) => bridge?.switchAccount(event.target.value)}
      >
        {!accounts.length && <option value="">No saved accounts</option>}
        {accounts.map((account) => <option key={account.id} value={account.id}>{account.username}{account.selectedRepo ? ` · ${account.selectedRepo}` : ''}</option>)}
      </select>
      <button
        className={`account-add ${vault.addingAccount ? 'is-cancel' : ''}`}
        type="button"
        disabled={vault.busy}
        onClick={() => vault.addingAccount ? bridge?.cancelAddAccount() : bridge?.addAccount()}
      >
        <span aria-hidden="true">{vault.addingAccount ? '×' : '+'}</span>{vault.addingAccount ? 'Cancel' : 'Add account'}
      </button>
    </div>
    </>
  );
}


function UploadQueue() {
  const [jobs, setJobs] = useState([]);
  const [open, setOpen] = useState(false);
  const hadActive = useRef(false);
  useEffect(() => {
    const update = (event) => {
      const next = event.detail || [];
      const active = next.some(job => job.status === 'queued' || job.status === 'running');
      if (active && !hadActive.current) setOpen(true);
      hadActive.current = active;
      setJobs(next);
    };
    window.addEventListener('ghpm:upload-jobs', update);
    return () => window.removeEventListener('ghpm:upload-jobs', update);
  }, []);
  if (!jobs.length) return null;
  const activeCount = jobs.filter(job => job.status === 'queued' || job.status === 'running').length;
  const hasFinished = jobs.some(job => job.status === 'complete' || job.status === 'failed');
  const retry = (id) => window.GHPMUploads?.retry(id);
  const clear = () => window.GHPMUploads?.clearCompleted();
  return (
    <section className={`upload-queue ${open ? 'is-open' : ''}`} aria-label="Background upload queue">
      {!open ? (
        <button className="queue-launcher" type="button" onClick={() => setOpen(true)}>
          <span className="queue-launcher-icon" aria-hidden="true">↑</span>
          <span>Uploads</span><b>{activeCount || jobs.length}</b>
          {activeCount > 0 && <i className="queue-pulse" aria-hidden="true" />}
        </button>
      ) : (
        <>
          <header className="queue-header">
            <div><span className="queue-kicker">BACKGROUND TASKS</span><h2>Upload queue <small>{activeCount ? `${activeCount} active` : 'All done'}</small></h2></div>
            <div className="queue-header-actions">
              {hasFinished && <button type="button" className="queue-text-button" onClick={clear}>Clear finished</button>}
              <button type="button" className="queue-close" aria-label="Minimize upload queue" onClick={() => setOpen(false)}>−</button>
            </div>
          </header>
          <div className="queue-list">
            {jobs.map(job => (
              <article className={`queue-job status-${job.status}`} key={job.id}>
                <div className="queue-job-top"><span className="queue-job-name" title={job.projectName}>{job.projectName}</span><span className="queue-job-state">{job.status === 'queued' ? 'Waiting' : job.status === 'running' ? `${job.progress}%` : job.status === 'complete' ? 'Done' : 'Failed'}</span></div>
                <div className="queue-job-repo">{job.mode} · {job.repo} · {job.account}</div>
                <div className="queue-track"><span style={{ width: `${job.progress}%` }} /></div>
                <div className="queue-job-bottom"><span>{job.status === 'failed' ? (job.error || 'Upload failed') : job.message}</span>{job.status === 'failed' && <button type="button" className="queue-retry" onClick={() => retry(job.id)}>Retry</button>}</div>
              </article>
            ))}
          </div>
          {activeCount > 0 && <p className="queue-footnote">Runs one project at a time to prevent commit conflicts. You can keep setting up the next upload.</p>}
        </>
      )}
    </section>
  );
}

function App() {
  const [accountTarget, setAccountTarget] = useState(null);
  useEffect(() => {
    setAccountTarget(document.getElementById('accountSwitcherMount'));
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('/service-worker.js').catch(() => {});
    }
  }, []);
  return (
    <>
      <div id="legacyAppRoot" dangerouslySetInnerHTML={{ __html: legacyMarkup }} />
      {accountTarget && createPortal(<AccountSwitcher />, accountTarget)}
      {createPortal(<UploadQueue />, document.body)}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);

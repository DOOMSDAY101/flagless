'use client';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import type { Site } from '@/lib/types';
import StatusPill from '@/components/StatusPill';

export default function DashboardPage() {
  const router = useRouter();
  const [sites, setSites] = useState<Site[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ sites: Site[] }>('/sites')
      .then((d) => setSites(d.sites))
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);

  async function addSite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const d = await api<{ site: Site }>('/sites', { method: 'POST', body: { name, url } });
      router.push(`/sites/${d.site.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  const form = (
    <form className="panel" onSubmit={addSite} style={{ marginBottom: 24 }}>
      <div className="grid-2">
        <div>
          <label className="label" htmlFor="site-name">Name</label>
          <input id="site-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Client landing page" />
        </div>
        <div>
          <label className="label" htmlFor="site-url">Site address</label>
          <input id="site-url" type="text" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="mysite.webflow.io" />
        </div>
      </div>
      <p className="hint">Use the address visitors see. You can add a specific page, like mysite.com/offer.</p>
      {error && <div className="alert alert-bad">{error}</div>}
      <div className="action-bar" style={{ marginTop: 14 }}>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Adding' : 'Add site'}</button>
        <button type="button" className="btn btn-quiet" onClick={() => setAdding(false)}>Cancel</button>
      </div>
    </form>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Your sites</h1>
          <p className="muted">Each site gets one line to paste. After that, you control it from here.</p>
        </div>
        {!adding && sites && sites.length > 0 && (
          <button className="btn btn-primary" onClick={() => setAdding(true)}>Add a site</button>
        )}
      </div>

      {error && !adding && <div className="alert alert-bad">{error}</div>}
      {adding && form}

      {sites === null && !error && <div className="spinner" aria-label="Loading" />}

      {sites && sites.length === 0 && !adding && (
        <div className="panel empty">
          <h3>Add the website you want to control</h3>
          <p>
            You will paste one line into Webflow or Framer, then click anything on your page to change it, hide it, or
            test it against a new version.
          </p>
          <button className="btn btn-primary" onClick={() => setAdding(true)}>Add your first site</button>
        </div>
      )}

      {sites && sites.length > 0 && (
        <div className="rows">
          {sites.map((s) => (
            <Link key={s.id} href={`/sites/${s.id}`} className="row-item">
              <div>
                <div className="row-title">{s.name}</div>
                <div className="row-sub">{s.url.replace(/^https?:\/\//, '')}</div>
              </div>
              <div className="row-meta">
                <span>{s.changeCount} {s.changeCount === 1 ? 'change' : 'changes'}</span>
                <StatusPill on={s.verified} label={s.verified ? 'Connected' : 'Waiting for your site'} wait={!s.verified} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

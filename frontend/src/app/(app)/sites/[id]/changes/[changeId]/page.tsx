'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import type { Change, Release, Site, Variant } from '@/lib/types';
import { describeRelease, describeWhat, describeWho, percent, sourceNote, statusLabel, verdictCopy } from '@/lib/format';
import StatusPill from '@/components/StatusPill';
import Switch from '@/components/Switch';
import WinMeter from '@/components/WinMeter';

function waitingTime(from: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - from) / 1000));
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function sameAsCurrent(change: Change, release: Release): boolean {
  const a = release.after;
  if (!a) return false;
  return (
    a.name === change.name &&
    a.value === (change.value ?? null) &&
    JSON.stringify(a.options || {}) === JSON.stringify(change.options || {}) &&
    JSON.stringify(a.audience || {}) === JSON.stringify(change.audience || {}) &&
    a.splitPercent === change.splitPercent &&
    (a.goalSelector ?? null) === (change.goalSelector ?? null)
  );
}

function when(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default function ChangePage() {
  const { id: siteId, changeId } = useParams<{ id: string; changeId: string }>();
  const router = useRouter();
  const [change, setChange] = useState<Change | null>(null);
  const [site, setSite] = useState<Site | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [waitStart, setWaitStart] = useState<number | null>(null);
  const [releases, setReleases] = useState<Release[] | null>(null);
  const [moreReleases, setMoreReleases] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(
    () => api<{ change: Change }>(`/changes/${changeId}`).then((d) => { setChange(d.change); return d.change; }),
    [changeId]
  );
  const loadReleases = useCallback(async () => {
    const d = await api<{ releases: Release[] }>(`/changes/${changeId}/releases?limit=20`);
    setReleases(d.releases);
    setMoreReleases(d.releases.length === 20);
  }, [changeId]);

  useEffect(() => {
    load().then((c) => setValue(c.value || '')).catch((e: unknown) => setError(errorMessage(e)));
    api<{ site: Site }>(`/sites/${siteId}`).then((d) => setSite(d.site)).catch(() => {});
    loadReleases().catch(() => setReleases([]));
  }, [load, loadReleases, siteId]);

  const isLiveTest = change && change.kind === 'test' && change.status === 'running';
  useEffect(() => {
    if (!isLiveTest) return undefined;
    const t = setInterval(() => { void load().catch(() => {}); }, 6000);
    return () => clearInterval(t);
  }, [isLiveTest, load]);

  const waitingForResults = Boolean(change && change.kind === 'test' && !change.results);
  useEffect(() => {
    if (!waitingForResults) {
      setWaitStart(null);
      return undefined;
    }
    setWaitStart(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waitingForResults]);

  async function refresh() {
    const c = await load();
    setValue(c.value || '');
    await loadReleases();
  }

  async function act(fn: () => Promise<unknown>) {
    setError('');
    setBusy(true);
    try {
      await fn();
      setNote('');
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const toggleLive = (on: boolean) => act(() => api(`/changes/${changeId}/${on ? 'resume' : 'pause'}`, { method: 'POST', body: { note: note || undefined } }));
  const rollout = (winner: Variant) => {
    const msg = winner === 'B'
      ? 'Everyone will see the new version. You can change it again later from the editor.'
      : 'Everyone will keep seeing your original. The new version is switched off.';
    if (!window.confirm(msg)) return;
    act(() => api(`/changes/${changeId}/rollout`, { method: 'POST', body: { winner, note: note || undefined } }));
  };
  const saveValue = () => act(() => api(`/changes/${changeId}`, { method: 'PATCH', body: { value, note: note || undefined } }));
  const resync = () => act(() => api(`/changes/${changeId}/resync`, { method: 'POST' }));
  const restore = (releaseId: string) => {
    if (!window.confirm('Bring this version back? It will go live now.')) return;
    act(() => api(`/changes/${changeId}/restore`, { method: 'POST', body: { releaseId, note: note || undefined } }));
  };
  async function remove() {
    if (!window.confirm('Delete this change? Visitors go back to seeing your original page.')) return;
    try {
      await api(`/changes/${changeId}`, { method: 'DELETE' });
      router.push(`/sites/${siteId}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  async function showMore() {
    if (!releases || releases.length === 0) return;
    setLoadingMore(true);
    try {
      const last = releases[releases.length - 1];
      const d = await api<{ releases: Release[] }>(`/changes/${changeId}/releases?limit=20&before=${encodeURIComponent(last.id)}`);
      setReleases([...releases, ...d.releases]);
      setMoreReleases(d.releases.length === 20);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  }

  if (error && !change) return <div className="alert alert-bad">{error}</div>;
  if (!change) return (
    <div className="panel empty connect-state">
      <div className="spinner" aria-hidden="true" />
      <span className="muted small" style={{ margin: 0 }}>Getting results from Flagsmith…</span>
    </div>
  );

  const r = change.results;
  const finished = change.status === 'completed';
  const editable = ['text', 'color', 'banner'].includes(change.action) && !finished;

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumbs">
            <Link href="/dashboard">Your sites</Link> / <Link href={`/sites/${siteId}`}>{site ? site.name : 'Site'}</Link> / {change.name}
          </div>
          <h1>{change.name}</h1>
        </div>
        <StatusPill on={change.status === 'running'} label={statusLabel(change)} />
      </div>

      {error && <div className="alert alert-bad">{error}</div>}
      {change.syncError && (
        <div className="alert alert-warn">
          We saved this, but could not reach Flagsmith, so visitors are not seeing it yet.
          <div className="small" style={{ marginTop: 4 }}>{change.syncError}</div>
          <div className="alert-actions">
            <button className="btn btn-line btn-sm" onClick={resync} disabled={busy}>Try again</button>
          </div>
        </div>
      )}

      {change.kind === 'test' && !r && (
        <div className="panel empty connect-state">
          <div className="spinner" aria-hidden="true" />
          <span className="muted small" style={{ margin: 0 }}>
            Getting results from Flagsmith… {waitingTime(waitStart ?? now, now)}
          </span>
        </div>
      )}

      {change.kind === 'test' && r && (
        <div className="panel">
          <div className="results-head">
            <h2 style={{ fontSize: 20 }}>Results</h2>
            <span className="muted small">{r.totalVisitors} visitors so far</span>
          </div>
          <p className="muted small">{sourceNote()}</p>
          <p className="verdict">{verdictCopy(r)}</p>
          <WinMeter probability={r.probabilityBBetter} verdict={r.verdict} />
          <div className="arms">
            <div className="arm">
              <div className="arm-name">Original</div>
              <div className="arm-rate">{percent(r.A.rate)}</div>
              <div className="arm-sub">{r.A.conversions} wins out of {r.A.visitors} visitors</div>
            </div>
            <div className="arm">
              <div className="arm-name">New version</div>
              <div className="arm-rate">{percent(r.B.rate)}</div>
              <div className="arm-sub">{r.B.conversions} wins out of {r.B.visitors} visitors</div>
            </div>
          </div>

          {!finished && (
            <div className="action-bar" style={{ marginTop: 22 }}>
              <button className="btn btn-gold" onClick={() => rollout('B')} disabled={busy}>Use the new version for everyone</button>
              <button className="btn btn-line" onClick={() => rollout('A')} disabled={busy}>Keep the original</button>
            </div>
          )}
          {finished && (
            <p className="muted" style={{ marginTop: 18 }}>
              This test is finished. Everyone now sees {change.winner === 'B' ? 'the new version' : 'your original'}.
            </p>
          )}
        </div>
      )}

      {change.kind !== 'test' && !finished && (
        <div className="panel">
          <div className="results-head">
            <h2 style={{ fontSize: 20 }}>Visitors see this</h2>
            <Switch on={change.status === 'running'} onChange={toggleLive} disabled={busy} labelOn="Live" labelOff="Paused" />
          </div>
          <p className="muted">When paused, everyone sees your original page again.</p>
        </div>
      )}

      <div className="section">
        <h2>Details</h2>
        <div className="panel">
          <dl className="facts">
            <dt>What happens</dt>
            <dd>{describeWhat(change)}</dd>
            <dt>Who sees it</dt>
            <dd>{describeWho(change)}</dd>
            {change.target && (
              <>
                <dt>On this element</dt>
                <dd><code>{change.target}</code></dd>
              </>
            )}
            {change.kind === 'test' && change.goalSelector && (
              <>
                <dt>What counts as a win</dt>
                <dd>A click on <code>{change.goalSelector}</code></dd>
              </>
            )}
          </dl>

          {editable && (
            <>
              <div className="divider" />
              <label className="label" htmlFor="edit-value">
                {change.action === 'color' ? 'Color' : change.action === 'banner' ? 'Banner message' : 'New text'}
              </label>
              <div className="edit-inline">
                {change.action === 'color' && (
                  <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#0B7A75'} onChange={(e) => setValue(e.target.value)} aria-label="Pick a color" />
                )}
                <input id="edit-value" type="text" value={value} onChange={(e) => setValue(e.target.value)} />
                <button className="btn btn-primary" onClick={saveValue} disabled={busy || value === (change.value || '')}>Save</button>
              </div>
              {change.kind === 'test' && (
                <p className="hint">Editing the new version during a test can muddy the result. Pause and start a fresh test for a clean comparison.</p>
              )}
            </>
          )}
        </div>
      </div>

      {!finished && (
        <div className="section">
          <div className="panel">
            <label className="label" htmlFor="history-note">Add a note to the history</label>
            <input id="history-note" type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Optional note for the next action" />
            <p className="hint">Sent with the next action, then cleared.</p>
          </div>
        </div>
      )}

      {!finished && change.kind === 'test' && (
        <div className="section">
          <div className="action-bar">
            <Switch on={change.status === 'running'} onChange={toggleLive} disabled={busy} labelOn="Test is live" labelOff="Test is paused" />
          </div>
        </div>
      )}

      <div className="section">
        <h2>History</h2>
        <div className="panel">
          {!releases ? (
            <p className="muted small" style={{ margin: 0 }}>Loading history…</p>
          ) : releases.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>History starts from when this was added to Flagless.</p>
          ) : (
            <div className="rows">
              {releases.map((r) => {
                const canRestore = ['created', 'edited', 'restored'].includes(r.action) && r.after && !finished && !sameAsCurrent(change, r);
                return (
                  <div key={r.id} className="row-item" style={{ alignItems: 'flex-start' }}>
                    <div>
                      <div className="row-title">{describeRelease(r)}</div>
                      <div className="row-sub">
                        {r.actor ? r.actor.email : 'Unknown'} · {when(r.createdAt)}{r.note ? ` · ${r.note}` : ''}
                      </div>
                    </div>
                    {canRestore && (
                      <div className="row-meta">
                        <button className="btn btn-quiet btn-sm" onClick={() => restore(r.id)} disabled={busy}>Restore this version</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {releases && moreReleases && (
            <div style={{ marginTop: 14 }}>
              <button className="btn btn-line btn-sm" onClick={showMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Show more'}</button>
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <button className="btn btn-quiet btn-bad" onClick={remove}>Delete this change</button>
      </div>
    </>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import type {
  Change,
  ChangeAction,
  ChangeInput,
  ChangeKind,
  Release,
  Site,
} from "@/lib/types";
import {
  describeRelease,
  describeWhat,
  describeWho,
  statusLabel,
  verdictCopy,
} from "@/lib/format";
import CopyBox from "@/components/CopyBox";
import StatusPill from "@/components/StatusPill";

type InstallPlatform = "framer" | "code";

// Replace these with the real YouTube links when both walkthroughs are ready.
const installVideoUrl: Record<InstallPlatform, string> = {
  framer: "https://youtu.be/BaKQSfawNg4",
  code: "https://youtu.be/eoTdXgCsdIs",
};

// Accept a normal YouTube link (watch or youtu.be) and turn it into one an iframe can play.
function youtubeEmbed(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname === "youtu.be")
      return "https://www.youtube.com/embed/" + u.pathname.slice(1);
    const id = u.searchParams.get("v");
    if (id) return "https://www.youtube.com/embed/" + id;
  } catch (e) {
    /* an embed link can be used as it is */
  }
  return url;
}

interface ManualForm {
  action: ChangeAction;
  target: string;
  value: string;
  kind: ChangeKind;
  splitPercent: string;
  goalSelector: string;
  device: string;
  visitor: string;
  colorProp: string;
  bannerLink: string;
}

const emptyForm: ManualForm = {
  action: "text",
  target: "",
  value: "",
  kind: "everyone",
  splitPercent: "50",
  goalSelector: "",
  device: "",
  visitor: "",
  colorProp: "background-color",
  bannerLink: "",
};

export default function SitePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [site, setSite] = useState<Site | null>(null);
  const [changes, setChanges] = useState<Change[] | null>(null);
  const [releases, setReleases] = useState<Release[] | null>(null);
  const [relQ, setRelQ] = useState('');
  const [relAction, setRelAction] = useState('');
  const [relPage, setRelPage] = useState(1);
  const [relTotal, setRelTotal] = useState(0);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);
  const [platform, setPlatform] = useState<InstallPlatform>("framer");
  const [showManual, setShowManual] = useState(false);
  const [form, setForm] = useState<ManualForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadSite = useCallback(
    () => api<{ site: Site }>(`/sites/${id}`).then((d) => setSite(d.site)),
    [id],
  );
  const loadChanges = useCallback(
    () =>
      api<{ changes: Change[] }>(`/sites/${id}/changes`).then((d) =>
        setChanges(d.changes),
      ),
    [id],
  );
  const relLimit = 10;
  const loadReleases = useCallback(
    async (q: string, action: string, page: number) => {
      const params = new URLSearchParams({ limit: String(relLimit), offset: String((page - 1) * relLimit) });
      if (q.trim()) params.set('q', q.trim());
      if (action) params.set('action', action);
      const d = await api<{ releases: Release[]; total: number }>(`/sites/${id}/releases?${params.toString()}`);
      setReleases(d.releases);
      setRelTotal(d.total);
    },
    [id],
  );

  useEffect(() => {
    loadSite().catch((e: unknown) => setError(errorMessage(e)));
    loadChanges().catch((e: unknown) => setError(errorMessage(e)));
  }, [loadSite, loadChanges]);

  useEffect(() => {
    setRelPage(1);
  }, [relQ, relAction]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadReleases(relQ, relAction, relPage).catch(() => { setReleases([]); setRelTotal(0); });
    }, relQ ? 300 : 0);
    return () => clearTimeout(t);
  }, [loadReleases, relQ, relAction, relPage]);

  // Until the snippet has loaded once on the real site, keep checking.
  useEffect(() => {
    if (!site || site.verified) return undefined;
    const t = setInterval(() => loadSite().catch(() => {}), 3000);
    return () => clearInterval(t);
  }, [site, loadSite]);

  // Keep running tests fresh.
  useEffect(() => {
    if (
      !changes ||
      !changes.some((c) => c.kind === "test" && c.status === "running")
    )
      return undefined;
    const t = setInterval(() => loadChanges().catch(() => {}), 8000);
    return () => clearInterval(t);
  }, [changes, loadChanges]);

  async function openEditor() {
    setError("");
    setOpening(true);
    const win = window.open("", "_blank"); // opened first so the browser does not block it
    try {
      const d = await api<{ url: string }>(`/sites/${id}/edit-link`, {
        method: "POST",
      });
      if (win) win.location.href = d.url;
      else window.location.href = d.url;
    } catch (err) {
      if (win) win.close();
      setError(errorMessage(err));
    } finally {
      setOpening(false);
    }
  }

  async function deleteSite() {
    if (
      !window.confirm(
        "Delete this site and everything you set up on it? Visitors will see your original page again.",
      )
    )
      return;
    try {
      await api(`/sites/${id}`, { method: "DELETE" });
      router.push("/dashboard");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const set =
    (k: keyof ManualForm) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm({ ...form, [k]: e.target.value });

  async function addManual(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    const f = form;
    const labels: Record<ChangeAction, string> = {
      text: "Change text",
      color: "Change color",
      hide: "Hide",
      show: "Show",
      banner: "Banner",
    };
    const label = labels[f.action];
    const body: ChangeInput = {
      name: `${f.kind === "test" ? "Test: " : ""}${label}${f.action === "banner" ? "" : ` on ${f.target}`}`.slice(
        0,
        160,
      ),
      kind: f.kind,
      action: f.action,
      target: f.action === "banner" ? null : f.target,
      value: ["hide", "show"].includes(f.action) ? null : f.value,
      options:
        f.action === "color"
          ? { prop: f.colorProp }
          : f.action === "banner" && f.bannerLink
            ? { link: f.bannerLink }
            : {},
      audience:
        f.kind === "audience"
          ? {
              ...(f.device ? { device: f.device as "mobile" | "desktop" } : {}),
              ...(f.visitor
                ? { visitor: f.visitor as "new" | "returning" }
                : {}),
            }
          : {},
      splitPercent: Number(f.splitPercent),
      goalSelector:
        f.kind === "test" ? f.goalSelector || f.target || null : null,
    };
    try {
      const d = await api<{ change: Change }>(`/sites/${id}/changes`, {
        method: "POST",
        body,
      });
      router.push(`/sites/${id}/changes/${d.change.id}`);
    } catch (err) {
      setFormError(errorMessage(err));
      setSaving(false);
    }
  }

  const loadingChanges = (
    <div className="panel empty" role="status">
      <p className="muted small">Loading changes and tests…</p>
      <div aria-hidden="true">
        <div className="shimmer shimmer-line" />
        <div className="shimmer shimmer-line" />
        <div className="shimmer shimmer-line short" />
      </div>
    </div>
  );

  if (error && !site) return <div className="alert alert-bad">{error}</div>;
  if (!site) return loadingChanges;

  const f = form;
  const install = (
    <div className="panel">
      <div
        className="platform-picker"
        role="group"
        aria-label="Where are you adding Flagless?"
      >
        <button
          type="button"
          className={
            "btn btn-sm " + (platform === "framer" ? "btn-primary" : "btn-line")
          }
          aria-pressed={platform === "framer"}
          onClick={() => setPlatform("framer")}
        >
          Framer
        </button>
        <button
          type="button"
          className={
            "btn btn-sm " + (platform === "code" ? "btn-primary" : "btn-line")
          }
          aria-pressed={platform === "code"}
          onClick={() => setPlatform("code")}
        >
          Normal code
        </button>
      </div>
      <ol className="steps">
        <li className="step">
          <span className="step-n">1</span>
          <div>
            <h3>Copy this line</h3>
            <CopyBox text={site.snippet} />
            <iframe
              className="install-video"
              src={youtubeEmbed(installVideoUrl[platform])}
              title={
                platform === "framer"
                  ? "Framer walkthrough"
                  : "Normal code walkthrough"
              }
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
            <p className="small muted">
              Short walkthrough video —{" "}
              {platform === "framer" ? "Framer" : "Normal code"}
            </p>
          </div>
        </li>
        <li className="step">
          <span className="step-n">2</span>
          <div>
            <h3>Paste it into your site&apos;s custom code</h3>
            {platform === "framer" ? (
              <ul className="install-bullets">
                <li>Go to Site settings.</li>
                <li>Click Code in the left sidebar.</li>
                <li>Click Add to add a new piece of code.</li>
                <li>
                  In the box that opens, give it a name. &ldquo;Flagless
                  snippet&rdquo; works well.
                </li>
                <li>Paste the line you copied into the code box.</li>
                <li>Set Placement to end of &lt;head&gt;.</li>
                <li>Leave the rest as it is.</li>
                <li>Click Publish at the top right.</li>
              </ul>
            ) : (
              <ul className="install-bullets">
                <li>
                  Open the file that loads on every page. In plain HTML that is
                  index.html; in React or Next.js, open your root layout.
                </li>
                <li>Find the &lt;head&gt; section.</li>
                <li>
                  Paste the line just before the closing &lt;/head&gt; tag.
                </li>
              </ul>
            )}
          </div>
        </li>
        <li className="step">
          <span className="step-n">3</span>
          <div>
            <h3>Publish, then open your site once</h3>
            <p>
              Changes only go live after you publish. This page updates by
              itself when we see your site.
            </p>
            <div className="connect-state">
              {site.verified ? (
                <StatusPill on label="Connected" />
              ) : (
                <>
                  <div className="spinner" aria-hidden="true" />
                  <span className="muted" style={{ margin: 0 }}>
                    Waiting for your site to load once
                  </span>
                </>
              )}
            </div>
          </div>
        </li>
      </ol>
    </div>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumbs">
            <Link href="/dashboard">Your sites</Link> / {site.name}
          </div>
          <h1>{site.name}</h1>
          <p className="muted">{site.url.replace(/^https?:\/\//, "")}</p>
        </div>
        <div className="head-actions">
          <StatusPill
            on={site.verified}
            label={site.verified ? "Connected" : "Waiting for your site"}
            wait={!site.verified}
          />
          <button
            className="btn btn-primary"
            onClick={openEditor}
            disabled={opening || !site.verified}
          >
            {opening ? "Opening" : "Create a change or test"}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-bad">{error}</div>}
      {!site.verified && install}
      {site.verified && changes && changes.length === 0 && (
        <div className="panel empty">
          <h3>Your site is connected</h3>
          <p>
            Press &ldquo;Create a change or test&rdquo;. Your own site opens
            with a small toolbar on top. Click the thing you want to change,
            type the new version, and decide who sees it.
          </p>
          <button
            className="btn btn-primary"
            onClick={openEditor}
            disabled={opening}
          >
            Create a change or test
          </button>
        </div>
      )}

      {((changes === null && !error) || (changes && changes.length > 0)) && (
        <div className="section" style={{ marginTop: site.verified ? 0 : 36 }}>
          <h2>Changes and tests</h2>
          {changes === null ? (
            loadingChanges
          ) : (
            <div className="rows">
              {changes.map((c) => (
                <Link
                  key={c.id}
                  href={`/sites/${id}/changes/${c.id}`}
                  className="row-item"
                >
                  <div>
                    <div className="row-title">{c.name}</div>
                    <div className="row-sub">
                      {describeWhat(c)}. {describeWho(c)}.
                    </div>
                  </div>
                  <div className="row-meta">
                    {c.results &&
                      c.results.totalVisitors > 0 &&
                      c.status !== "completed" && (
                        <span>
                          {c.results.verdict === "collecting"
                            ? `${c.results.totalVisitors} visitors`
                            : verdictCopy(c.results).split(".")[0]}
                        </span>
                      )}
                    <StatusPill
                      on={c.status === "running"}
                      label={statusLabel(c)}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="section">
        <h2>Recent activity</h2>
        <div className="panel">
          <div className="grid-2" style={{ marginBottom: 14 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="rel-q">Search</label>
              <input id="rel-q" type="text" value={relQ} onChange={(e) => setRelQ(e.target.value)} placeholder="Name or note" />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="rel-action">Filter</label>
              <select id="rel-action" value={relAction} onChange={(e) => setRelAction(e.target.value)}>
                <option value="">All activity</option>
                <option value="created">Went live</option>
                <option value="edited">Edited</option>
                <option value="paused">Paused</option>
                <option value="resumed">Resumed</option>
                <option value="rolled_out">Rolled out</option>
                <option value="restored">Restored</option>
                <option value="deleted">Deleted</option>
              </select>
            </div>
          </div>
          {!releases ? (
            <p className="muted small" style={{ margin: 0 }}>Loading history…</p>
          ) : releases.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>{relQ.trim() || relAction ? 'No matching activity.' : 'No activity yet.'}</p>
          ) : (
            <div className="rows">
              {releases.map((r) => {
                const known = changes === null ? true : changes.some((c) => c.id === r.changeId);
                const name = known ? r.changeName : `${r.changeName} (deleted)`;
                return (
                  <div key={r.id} className="row-item">
                    <div>
                      <div className="row-title">
                        {known ? <Link href={`/sites/${id}/changes/${r.changeId}`}>{name}</Link> : name}
                      </div>
                      <div className="row-sub">{describeRelease(r)}</div>
                    </div>
                    <div className="row-meta">
                      <span className="small muted">{r.actor ? r.actor.email : 'Unknown'} · {new Date(r.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {releases && (
            <div className="pager">
              <button className="btn btn-line btn-sm" onClick={() => setRelPage((p) => Math.max(1, p - 1))} disabled={relPage <= 1} aria-label="Previous page">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
              </button>
              {Array.from({ length: Math.max(1, Math.ceil(relTotal / relLimit)) }, (_, i) => i + 1)
                .filter((n, _i, arr) => n === 1 || n === arr.length || Math.abs(n - relPage) <= 1)
                .reduce<(number | string)[]>((acc, n, i, arr) => {
                  if (i > 0 && n - (arr[i - 1] as number) > 1) acc.push('...');
                  acc.push(n);
                  return acc;
                }, [])
                .map((n, i) => typeof n === 'string' ? (
                  <span key={`gap-${i}`} className="muted small" style={{ padding: '0 4px' }}>…</span>
                ) : (
                  <button key={n} className={`btn btn-sm ${n === relPage ? 'btn-primary' : 'btn-line'}`} onClick={() => setRelPage(n)} aria-current={n === relPage ? 'page' : undefined}>{n}</button>
                ))}
              <button className="btn btn-line btn-sm" onClick={() => setRelPage((p) => Math.min(Math.max(1, Math.ceil(relTotal / relLimit)), p + 1))} disabled={relPage >= Math.max(1, Math.ceil(relTotal / relLimit))} aria-label="Next page">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
              </button>
            </div>
          )}
        </div>
      </div>

      {site.verified && (
        <div className="section">
          <details>
            <summary>Show the install line again</summary>
            {install}
          </details>
        </div>
      )}

      <div className="section">
        <details
          open={showManual}
          onToggle={(e) => setShowManual(e.currentTarget.open)}
        >
          <summary>Add a change by typing instead of clicking</summary>
          <form className="panel" onSubmit={addManual}>
            <p className="muted" style={{ marginTop: 0 }}>
              For when you already know the element&apos;s CSS selector, for
              example #hero-button.
            </p>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="m-action">What should happen?</label>
                <select id="m-action" value={f.action} onChange={set("action")}>
                  <option value="text">Change text</option>
                  <option value="color">Change color</option>
                  <option value="hide">Hide it</option>
                  <option value="show">Show it</option>
                  <option value="banner">Show a banner</option>
                </select>
              </div>
              {f.action !== "banner" && (
                <div className="field">
                  <label htmlFor="m-target">Element</label>
                  <input
                    id="m-target"
                    type="text"
                    value={f.target}
                    onChange={set("target")}
                    placeholder="#hero-button"
                  />
                </div>
              )}
            </div>
            {["text", "banner"].includes(f.action) && (
              <div className="field">
                <label htmlFor="m-value">
                  {f.action === "banner" ? "Banner message" : "New text"}
                </label>
                <input
                  id="m-value"
                  type="text"
                  value={f.value}
                  onChange={set("value")}
                />
              </div>
            )}
            {f.action === "color" && (
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="m-color">Color (like #F2B632)</label>
                  <input
                    id="m-color"
                    type="text"
                    value={f.value}
                    onChange={set("value")}
                    placeholder="#0B7A75"
                  />
                </div>
                <div className="field">
                  <label htmlFor="m-prop">Apply to</label>
                  <select
                    id="m-prop"
                    value={f.colorProp}
                    onChange={set("colorProp")}
                  >
                    <option value="background-color">Background</option>
                    <option value="color">Text</option>
                  </select>
                </div>
              </div>
            )}
            {f.action === "banner" && (
              <div className="field">
                <label htmlFor="m-link">Banner link (optional)</label>
                <input
                  id="m-link"
                  type="text"
                  value={f.bannerLink}
                  onChange={set("bannerLink")}
                  placeholder="https://"
                />
              </div>
            )}
            <div className="grid-2">
              <div className="field">
                <label htmlFor="m-kind">Who should see it?</label>
                <select id="m-kind" value={f.kind} onChange={set("kind")}>
                  <option value="everyone">Everyone</option>
                  <option value="test">A test: some see the new version</option>
                  <option value="audience">Specific visitors</option>
                </select>
              </div>
              {f.kind === "test" && (
                <div className="field">
                  <label htmlFor="m-split">
                    Percent who see the new version
                  </label>
                  <input
                    id="m-split"
                    type="number"
                    min="5"
                    max="95"
                    value={f.splitPercent}
                    onChange={set("splitPercent")}
                  />
                </div>
              )}
            </div>
            {f.kind === "test" && (
              <div className="field">
                <label htmlFor="m-goal">
                  What counts as a win? (element people click)
                </label>
                <input
                  id="m-goal"
                  type="text"
                  value={f.goalSelector}
                  onChange={set("goalSelector")}
                  placeholder="Same element as above if left empty"
                />
              </div>
            )}
            {f.kind === "audience" && (
              <>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="m-device">Device</label>
                    <select
                      id="m-device"
                      value={f.device}
                      onChange={set("device")}
                    >
                      <option value="">Any</option>
                      <option value="mobile">Phones</option>
                      <option value="desktop">Computers</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="m-visitor">Visitors</label>
                    <select
                      id="m-visitor"
                      value={f.visitor}
                      onChange={set("visitor")}
                    >
                      <option value="">New and returning</option>
                      <option value="new">First-time only</option>
                      <option value="returning">Returning only</option>
                    </select>
                  </div>
                </div>
              </>
            )}
            {formError && <div className="alert alert-bad">{formError}</div>}
            <button className="btn btn-primary" disabled={saving}>
              {saving ? "Saving" : f.kind === "test" ? "Start test" : "Go live"}
            </button>
          </form>
        </details>
      </div>

      <div className="section">
        <button className="btn btn-quiet btn-bad" onClick={deleteSite}>
          Delete this site
        </button>
      </div>
    </>
  );
}

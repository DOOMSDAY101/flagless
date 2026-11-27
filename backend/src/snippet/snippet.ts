/*! Flagless snippet
 *  One file, two modes:
 *   - Visitor mode (default): asks the Flagless API what this visitor should see and applies it.
 *   - Edit mode (only when the page is opened with a valid ?flagless_edit= token): shows a
 *     click-to-pick toolbar so the site owner can create changes without writing code.
 *  It never stores anything on the site itself. All changes happen in the visitor's browser.
 *
 *  This is browser code. `npm run build:snippet` compiles it to backend/public/snippet.js,
 *  which the API serves at /snippet.js.
 */
interface Window {
  __flagless?: boolean;
  __flNav?: { cb: () => void };
}

(function () {
  'use strict';

  type Action = 'text' | 'color' | 'hide' | 'show' | 'banner';
  type Kind = 'everyone' | 'test' | 'audience';
  type Variant = 'A' | 'B';

  interface Opts {
    prop?: string;
    link?: string;
    bg?: string;
    color?: string;
  }
  interface Instruction {
    changeId: string;
    variant: Variant;
    apply: boolean;
    testing: boolean;
    action: Action;
    target: string | null;
    value: string | null;
    options: Opts;
    fallbackText: string | null;
    goalSelector: string | null;
  }
  // The parts of an instruction needed to change the page.
  interface ActionLike {
    action: Action;
    value: string | null;
    options: Opts;
  }
  interface Traits {
    device: string;
    visitor: string;
    language: string;
  }
  interface FlElement extends HTMLElement {
    __fl?: { text: string | null; style: string | null };
  }
  interface Audience {
    device?: string;
    visitor?: string;
    language?: string;
  }
  interface ChangeBody {
    name: string;
    kind: Kind;
    action: Action;
    target: string | null;
    value: string | null;
    options: Opts;
    audience: Audience;
    splitPercent: number;
    goalSelector: string | null;
    fallbackText: string | null;
  }
  interface LiveChange {
    id: string;
    target: string | null;
    name: string;
    kind: Kind;
  }
  interface EditState {
    site: { id: string; name: string } | null;
    dashboardUrl: string;
    picking: 'target' | 'goal' | null;
    step: 'form' | 'done';
    mode: 'pick' | 'browse';
    el: FlElement | null;
    leaf: boolean;
    selector: string;
    label: string;
    existingKind: Kind | '';
    existingName: string;
    fallbackText: string;
    action: Action;
    value: string;
    colorVal: string;
    colorProp: string;
    bannerLink: string;
    bannerBg: string;
    kind: Kind;
    split: number;
    goalSelector: string;
    goalLabel: string;
    device: string;
    visitorKind: string;
    langOn: boolean;
    preview: 'new' | 'orig';
    saving: boolean;
    error: string;
    doneUrl: string;
  }

  if (window.__flagless) return;
  window.__flagless = true;

  const script =
    (document.currentScript as HTMLScriptElement | null) ||
    document.querySelector<HTMLScriptElement>('script[data-site][src*="snippet.js"]');
  if (!script) return;
  const SITE = script.getAttribute('data-site');
  let API: string;
  try {
    API = new URL(script.src).origin;
  } catch (e) {
    return;
  }
  if (!SITE) return;

  /* ---------- tiny helpers ---------- */
  function lsGet(k: string): string | null {
    try { return window.localStorage.getItem(k); } catch (e) { return null; }
  }
  function lsSet(k: string, v: string): void {
    try { window.localStorage.setItem(k, v); } catch (e) { /* storage blocked */ }
  }
  function ssGet(k: string): string | null {
    try { return window.sessionStorage.getItem(k); } catch (e) { return null; }
  }
  function ssSet(k: string, v: string): void {
    try { window.sessionStorage.setItem(k, v); } catch (e) { /* storage blocked */ }
  }
  function ssDel(k: string): void {
    try { window.sessionStorage.removeItem(k); } catch (e) { /* storage blocked */ }
  }
  function esc(s: unknown): string {
    const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => map[c]);
  }
  function rand(): string {
    const a = new Uint8Array(12);
    window.crypto.getRandomValues(a);
    return Array.prototype.map.call(a, (b: number) => ('0' + b.toString(16)).slice(-2)).join('');
  }
  function ready(fn: () => void): void {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }
  // The address bar keeps ?flagless_edit=... while editing, so it is obvious the page is in edit mode.
  // The token is left out of the page-change comparison, so putting it back never looks like navigation.
  function navKey(): string {
    const p = new URLSearchParams(location.search);
    p.delete('flagless_edit');
    const s = p.toString();
    return location.pathname + (s ? '?' + s : '');
  }

  // Sites that change pages without a reload (Framer, Next.js) never fire `load` again.
  // Watch the URL and call back when it really changed (ignoring hash-only changes).
  // The site's own history methods are wrapped once and must never throw into its code.
  function watchPageChanges(cb: () => void): void {
    const w = window as Window;
    if (w.__flNav) {
      // Already wrapped; just swap in the latest callback.
      w.__flNav.cb = cb;
      return;
    }
    const state = { cb };
    w.__flNav = state;
    let last = navKey();
    let timer: number | null = null;
    const fire = (): void => {
      const now = navKey();
      if (now === last) return;
      last = now;
      try { state.cb(); } catch (e) { /* never surface our bug on the site */ }
    };
    const schedule = (): void => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(fire, 50);
    };
    const wrap = (name: 'pushState' | 'replaceState'): void => {
      const orig = history[name];
      history[name] = function (this: History, ...args: Parameters<History['pushState']>): void {
        const out = orig.apply(this, args);
        try { schedule(); } catch (e) { /* never throw into the site's own code */ }
        return out;
      };
    };
    wrap('pushState');
    wrap('replaceState');
    window.addEventListener('popstate', schedule);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function call(method: string, path: string, body?: unknown, token?: string): Promise<any> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined }).then((r) =>
      r.json().then((d) => {
        if (!r.ok) throw new Error((d && d.error && d.error.message) || 'Request failed');
        return d;
      })
    );
  }

  const urlToken = new URLSearchParams(window.location.search).get('flagless_edit');
  if (urlToken) ssSet('flagless_edit', urlToken);
  const editToken = urlToken || ssGet('flagless_edit');

  /* ---------- visitor identity and traits ---------- */
  let vid = lsGet('fl_vid');
  if (!vid) {
    vid = rand();
    lsSet('fl_vid', vid);
  }
  const visitorId: string = vid;
  let firstSeen = parseInt(lsGet('fl_first') || '0', 10);
  if (!firstSeen) {
    firstSeen = Date.now();
    lsSet('fl_first', String(firstSeen));
  }
  const isNew = Date.now() - firstSeen < 30 * 60 * 1000;

  function getTraits(): Traits {
    const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 768;
    return {
      device: mobile ? 'mobile' : 'desktop',
      visitor: isNew ? 'new' : 'returning',
      language: (navigator.language || 'en').slice(0, 2).toLowerCase()
    };
  }

  /* ---------- finding and changing elements (shared by both modes) ---------- */
  function findElement(ins: { target: string | null; fallbackText: string | null }): FlElement | null {
    let el: FlElement | null = null;
    try {
      if (ins.target) el = document.querySelector<FlElement>(ins.target);
    } catch (e) { /* invalid selector */ }
    if (!el && ins.fallbackText) {
      const all = document.body ? document.body.querySelectorAll<FlElement>('*') : [];
      for (let i = 0; i < all.length; i++) {
        if (all[i].children.length === 0 && (all[i].textContent || '').trim() === ins.fallbackText) {
          el = all[i];
          break;
        }
      }
    }
    return el;
  }

  // Only plain text elements (no child elements) ever get their words saved and restored.
  // Restoring textContent on an element that contains other elements would flatten them all
  // into one text node and wreck the page.
  function snapshot(el: FlElement): void {
    if (!el.__fl) el.__fl = { text: el.children.length === 0 ? el.textContent : null, style: el.getAttribute('style') };
  }
  function revert(el: FlElement | null): void {
    if (!el || !el.__fl) return;
    if (el.__fl.text !== null && el.children.length === 0) el.textContent = el.__fl.text;
    if (el.__fl.style === null) el.removeAttribute('style');
    else el.setAttribute('style', el.__fl.style);
    delete el.__fl;
  }

  function needsApply(ins: ActionLike, el: FlElement): boolean {
    const o = ins.options || {};
    if (ins.action === 'text') return ins.value !== null && el.textContent !== ins.value;
    if (ins.action === 'color') {
      const prop = o.prop === 'color' ? 'color' : 'background-color';
      return el.style.getPropertyValue(prop) !== ins.value || el.style.getPropertyPriority(prop) !== 'important';
    }
    if (ins.action === 'hide') return window.getComputedStyle(el).display !== 'none';
    if (ins.action === 'show') {
      const s = window.getComputedStyle(el);
      return s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0';
    }
    return false;
  }

  function applyAction(ins: ActionLike, el: FlElement): void {
    const o = ins.options || {};
    if (ins.action === 'text') {
      // Changing text on an element that contains other elements would delete them. Skip it.
      if (el.children.length === 0 && ins.value !== null) el.textContent = ins.value;
    } else if (ins.action === 'color') {
      el.style.setProperty(o.prop === 'color' ? 'color' : 'background-color', ins.value, 'important');
    } else if (ins.action === 'hide') {
      el.style.setProperty('display', 'none', 'important');
    } else if (ins.action === 'show') {
      const d = window.getComputedStyle(el).display;
      el.removeAttribute('hidden');
      el.style.setProperty('display', d === 'none' ? 'block' : d, 'important');
      el.style.setProperty('visibility', 'visible', 'important');
      el.style.setProperty('opacity', '1', 'important');
    }
  }

  function showBanner(ins: Instruction): void {
    const id = 'fl-banner-' + ins.changeId;
    if (document.getElementById(id)) return;
    const o = ins.options || {};
    const bar = document.createElement(o.link ? 'a' : 'div');
    bar.id = id;
    if (o.link) (bar as HTMLAnchorElement).href = o.link;
    bar.textContent = ins.value;
    bar.setAttribute(
      'style',
      'display:block;position:relative;z-index:2147483000;box-sizing:border-box;width:100%;padding:10px 16px;' +
      'text-align:center;font:600 14px/1.4 system-ui,-apple-system,sans-serif;text-decoration:none;' +
      'color:' + (o.color || '#1E2B33') + ';background:' + (o.bg || '#F2B632') + ';'
    );
    document.body.insertBefore(bar, document.body.firstChild);
  }

  /* =====================================================================
   *  VISITOR MODE
   * ===================================================================== */
  function startVisitorMode(): void {
    const CK = 'fl_cfg_' + SITE;
    let pending: Instruction[] = [];
    const exposed: Record<string, boolean> = {};
    const sentGoal: Record<string, boolean> = {};
    let observer: MutationObserver | null = null;
    let observerTimer: number | null = null;
    let finished = false;
    let lastList: Instruction[] = [];

    // Anti-flicker: hide elements that were changed on the last visit until we know what to show.
    function prehide(): void {
      const raw = lsGet(CK);
      if (!raw) return;
      try {
        const sels = JSON.parse(raw) as string[];
        if (!sels.length) return;
        const st = document.createElement('style');
        st.id = 'fl-prehide';
        st.textContent = sels.map((s) => s + '{visibility:hidden !important}').join('\n');
        (document.head || document.documentElement).appendChild(st);
      } catch (e) { /* ignore bad cache */ }
    }
    function unhide(): void {
      const st = document.getElementById('fl-prehide');
      if (st && st.parentNode) st.parentNode.removeChild(st);
    }

    function send(type: 'exposure' | 'goal', ins: Instruction): void {
      try {
        void fetch(API + '/api/public/events', {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ site: SITE, changeId: ins.changeId, visitorId: visitorId, variant: ins.variant, type: type })
        });
      } catch (e) { /* ignore */ }
    }

    function finish(): void {
      if (finished) return;
      finished = true;
      if (observerTimer !== null) window.clearTimeout(observerTimer);
      if (observer) observer.disconnect();
      unhide();
    }

    // Framer and other builders can replace a node after we first change it. Keep
    // watching for a short window and put our changes back if the page undoes them.
    function reconcile(): void {
      if (finished) return;
      for (const ins of lastList) {
        if (!ins.apply) continue;
        if (ins.action === 'banner') {
          if (!document.getElementById('fl-banner-' + ins.changeId)) showBanner(ins);
          continue;
        }
        const el = findElement(ins);
        if (!el || !needsApply(ins, el)) continue;
        snapshot(el);
        applyAction(ins, el);
      }
    }

    function onChange(): void {
      resolve();
      reconcile();
    }

    function resolve(): void {
      pending = pending.filter((ins) => {
        let el: FlElement | null = null;
        if (ins.action === 'banner') {
          if (!document.body) return true;
        } else {
          el = findElement(ins);
          if (!el) return true;
        }
        if (ins.apply) {
          if (ins.action === 'banner') showBanner(ins);
          else if (el) {
            snapshot(el);
            applyAction(ins, el);
          }
        }
        // Only count a visitor once the element they would have seen is really on the page.
        // Guarded so re-applying after a page change never sends the same exposure twice.
        if (ins.testing && !exposed[ins.changeId]) {
          exposed[ins.changeId] = true;
          send('exposure', ins);
        }
        return false;
      });
    }

    function watchGoals(list: Instruction[]): void {
      const tests = list.filter((i) => i.testing && i.goalSelector);
      if (!tests.length) return;
      document.addEventListener(
        'click',
        (e) => {
          tests.forEach((ins) => {
            if (!exposed[ins.changeId] || sentGoal[ins.changeId]) return;
            try {
              const t = e.target as Element | null;
              if (t && t.closest && ins.goalSelector && t.closest(ins.goalSelector)) {
                sentGoal[ins.changeId] = true;
                send('goal', ins);
              }
            } catch (err) { /* invalid selector */ }
          });
        },
        true
      );
    }

    function run(list: Instruction[]): void {
      lastList = list;
      lsSet(
        CK,
        JSON.stringify(
          list
            .filter((i) => (i.apply || i.testing) && ['text', 'color', 'hide'].indexOf(i.action) > -1 && i.target)
            .map((i) => i.target)
        )
      );

      if (!list.length) {
        finish();
        return;
      }
      pending = list.slice();
      watchGoals(list);
      observer = new MutationObserver(onChange);
      observer.observe(document.documentElement, { childList: true, subtree: true });
      document.addEventListener('DOMContentLoaded', onChange);
      window.addEventListener('load', onChange);
      resolve();
      observerTimer = window.setTimeout(finish, 8000);
    }

    // A site that changes pages without a reload needs the same instructions applied again.
    // Reuses the last evaluate response (it does not depend on the page) and keeps the
    // goal listener and the anti-flicker prehide untouched.
    function reapply(): void {
      if (!lastList.length) return;
      if (observer) observer.disconnect();
      finished = false;
      pending = lastList.slice();
      observer = new MutationObserver(onChange);
      observer.observe(document.documentElement, { childList: true, subtree: true });
      resolve();
      reconcile();
      observerTimer = window.setTimeout(finish, 8000);
    }

    watchPageChanges(reapply);

    prehide();
    setTimeout(unhide, 3000); // never leave the page hidden if something is slow

    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => {
      if (ctl) ctl.abort();
    }, 2500);
    fetch(API + '/api/public/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ site: SITE, visitorId: visitorId, traits: getTraits() }),
      signal: ctl ? ctl.signal : undefined
    })
      .then((r) => r.json())
      .then((d: { instructions?: Instruction[] }) => {
        clearTimeout(timer);
        run((d && d.instructions) || []);
      })
      .catch(() => {
        clearTimeout(timer);
        unhide();
      });
  }

  /* =====================================================================
   *  EDIT MODE
   * ===================================================================== */
  function unstableId(id: string): boolean {
    return /^(framer-|w-)/.test(id) || /\d{3,}/.test(id);
  }
  function stableClass(c: string): boolean {
    return !/^(framer-|w-|w\d)/.test(c) && !/^[a-z]{0,3}[-_]?[0-9a-f]{6,}$/i.test(c) && c.length < 40;
  }
  function countMatches(sel: string): number {
    try { return document.querySelectorAll(sel).length; } catch (e) { return 0; }
  }
  function seg(e: Element): string {
    let s = e.tagName.toLowerCase();
    const fn = e.getAttribute('data-framer-name');
    if (fn) return s + '[data-framer-name="' + fn.replace(/"/g, '\\"') + '"]';
    const wid = e.getAttribute('data-w-id');
    if (wid) return s + '[data-w-id="' + wid + '"]';
    const cls = Array.from(e.classList).filter(stableClass).slice(0, 2);
    if (cls.length) s += '.' + cls.map((c) => CSS.escape(c)).join('.');
    const p = e.parentElement;
    if (p) {
      const sib = Array.from(p.children).filter((c) => c.tagName === e.tagName);
      if (sib.length > 1) s += ':nth-of-type(' + (sib.indexOf(e) + 1) + ')';
    }
    return s;
  }
  // Build a selector that survives republishing: prefers ids, Framer layer names and Webflow classes.
  function cssPath(el: Element): string {
    if (el.id && !unstableId(el.id)) {
      const byId = '#' + CSS.escape(el.id);
      if (countMatches(byId) === 1) return byId;
    }
    const parts: string[] = [];
    let cur: Element | null = el;
    while (cur && cur !== document.documentElement && parts.length < 7) {
      parts.unshift(seg(cur));
      const sel = parts.join(' > ');
      if (countMatches(sel) === 1) return sel;
      cur = cur.parentElement;
    }
    return parts.join(' > ');
  }
  function labelOf(el: HTMLElement): string {
    const t = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return t ? '\u201c' + t + '\u201d' : '<' + el.tagName.toLowerCase() + '>';
  }
  function rgbToHex(rgb: string): string {
    const m = String(rgb).match(/\d+(\.\d+)?/g);
    if (!m || m.length < 3 || (m.length > 3 && parseFloat(m[3]) === 0)) return '#0B7A75';
    return '#' + m.slice(0, 3).map((n) => ('0' + Math.round(parseFloat(n)).toString(16)).slice(-2)).join('');
  }

  const EDITOR_CSS = [
    ':host{all:initial}',
    '*{box-sizing:border-box;font-family:"Instrument Sans",ui-sans-serif,system-ui,-apple-system,sans-serif}',
    '.bar{position:fixed;top:0;left:0;right:0;height:48px;display:flex;align-items:center;gap:12px;padding:0 16px;background:#0B7A75;color:#fff;font-size:14px;z-index:2;box-shadow:0 1px 0 rgba(0,0,0,.08)}',
    '.mark{display:inline-block;width:26px;height:15px;border-radius:8px;background:#fff;position:relative;flex:none}',
    '.mark:after{content:"";position:absolute;right:2px;top:2px;width:11px;height:11px;border-radius:50%;background:#F2B632}',
    '.bar b{font-weight:600}',
    '.hint{opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.sp{flex:1}',
    'button{font:inherit;cursor:pointer}',
    '.bar button{background:transparent;border:1px solid rgba(255,255,255,.55);color:#fff;border-radius:8px;padding:6px 12px;font-size:13px}',
    '.bar button:hover{background:rgba(255,255,255,.14)}',
    '.bar .seg{display:inline-flex;flex:none;border:1px solid rgba(255,255,255,.55);border-radius:999px;padding:2px}',
    '.bar .seg button{background:transparent;border:0;border-radius:999px;padding:4px 12px;font-size:13px;color:#fff}',
    '.bar .seg button:hover{background:transparent}',
    '.bar .seg button.on{background:#F2B632;color:#1E2B33;font-weight:600}',
    '.bar .seg button:focus-visible{outline:2px solid #fff;outline-offset:2px}',
    '.bar .hint{min-width:0}',
    '.page{font-size:13px;opacity:.9;white-space:nowrap;flex:none}',
    '.page .ppath{display:inline-block;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom}',
    '@media (max-width:640px){.hint{display:none}}',
    '.panel{position:fixed;right:16px;bottom:16px;width:min(372px,calc(100vw - 32px));max-height:calc(100vh - 80px);overflow:auto;background:#fff;color:#1E2B33;border:1px solid #D5DDE0;border-radius:12px;padding:16px;font-size:14px;line-height:1.45;box-shadow:0 8px 28px rgba(30,43,51,.18);z-index:2}',
    '.panel[hidden]{display:none}',
    '.head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}',
    '.x{flex:none;background:#fff;border:1px solid #D5DDE0;border-radius:8px;padding:4px 10px;font-size:13px;color:#4B5C66}',
    '.x:hover{border-color:#0B7A75;color:#1E2B33}',
    'h3{margin:0 0 2px;font-size:16px;font-weight:600}',
    '.sub{margin:0 0 12px;color:#6A7A84;font-size:13px;word-break:break-all}',
    'fieldset{border:0;margin:0 0 14px;padding:0}',
    'legend{padding:0;margin:0 0 6px;font-weight:600;font-size:13px}',
    '.chips{display:flex;flex-wrap:wrap;gap:6px}',
    '.chip{border:1px solid #D5DDE0;background:#fff;color:#1E2B33;border-radius:999px;padding:6px 12px;font-size:13px}',
    '.chip:hover{border-color:#0B7A75}',
    '.chip.on{background:#0B7A75;border-color:#0B7A75;color:#fff}',
    '.chip[disabled]{opacity:.45;cursor:not-allowed}.chip[disabled]:hover{border-color:#D5DDE0}',
    'textarea,input[type=text],select{width:100%;margin-top:8px;border:1px solid #D5DDE0;border-radius:8px;padding:8px 10px;font-size:14px;color:#1E2B33;background:#fff}',
    'textarea:focus,input:focus,select:focus{outline:2px solid #0B7A75;outline-offset:1px}',
    'input[type=color]{width:44px;height:36px;border:1px solid #D5DDE0;border-radius:8px;padding:2px;background:#fff}',
    '.row{display:flex;gap:8px;align-items:center;margin-top:8px}.row select{margin-top:0}',
    'input[type=range]{width:100%;accent-color:#0B7A75;margin:6px 0 0}',
    'label.chk{display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px}',
    '.note{margin:8px 0 0;font-size:13px;color:#4B5C66}',
    '.link{background:none;border:0;color:#0B7A75;text-decoration:underline;padding:0;font-size:13px}',
    '.seg{display:inline-flex;border:1px solid #D5DDE0;border-radius:999px;padding:2px}',
    '.seg button{border:0;background:transparent;border-radius:999px;padding:5px 12px;font-size:13px;color:#4B5C66}',
    '.seg button.on{background:#F2B632;color:#1E2B33;font-weight:600}',
    '.pv{display:flex;align-items:center;justify-content:space-between;margin:0 0 14px;font-size:13px;font-weight:600}',
    '.go{width:100%;background:#0B7A75;color:#fff;border:0;border-radius:10px;padding:11px 14px;font-size:15px;font-weight:600}',
    '.go:hover{background:#085F5B}.go[disabled]{opacity:.6;cursor:default}',
    '.ghost{width:100%;margin-top:8px;background:#fff;color:#1E2B33;border:1px solid #D5DDE0;border-radius:10px;padding:10px 14px;font-size:14px;text-decoration:none;display:block;text-align:center}',
    '.err{margin:0 0 10px;color:#C8453B;font-size:13px}',
    '.ok{width:34px;height:20px;border-radius:10px;background:#0B7A75;position:relative;margin-bottom:10px}',
    '.ok:after{content:"";position:absolute;right:3px;top:3px;width:14px;height:14px;border-radius:50%;background:#F2B632}'
  ].join('\n');

  function startEditMode(token: string): void {
    if (window.top !== window) {
      startVisitorMode();
      return;
    }

    const S: EditState = {
      site: null, dashboardUrl: '', picking: 'target', step: 'form', mode: 'pick',
      el: null, leaf: true, selector: '', label: '', existingKind: '', existingName: '', fallbackText: '',
      action: 'text', value: '', colorVal: '#0B7A75', colorProp: 'background-color',
      bannerLink: '', bannerBg: '#F2B632',
      kind: 'everyone', split: 50, goalSelector: '', goalLabel: '',
      device: '', visitorKind: '', langOn: false,
      preview: 'new', saving: false, error: '', doneUrl: ''
    };
    let liveChanges: LiveChange[] = [];
    let host: HTMLElement;
    let root: ShadowRoot;
    let outline: HTMLElement;
    let panel: HTMLElement;
    let hint: HTMLElement;
    let pagePathEl: HTMLElement;
    let modePick: HTMLElement;
    let modeBrowse: HTMLElement;
    let ended = false;
    let savedPaddingTop = '';
    let framerBarStyle: HTMLStyleElement | null = null;

    // The toolbar is fixed at the top, so give the page 48px of room while editing,
    // otherwise it covers the site's own header and menu links.
    function pushPageDown(): void {
      try {
        savedPaddingTop = document.documentElement.style.paddingTop;
        document.documentElement.style.paddingTop = '48px';
      } catch (e) { /* ignore */ }
      // Framer's own "Edit Content" bar listens before this snippet, so a click cannot be
      // intercepted in Pick mode. Make it inert until editing ends; it is not site content.
      try {
        framerBarStyle = document.createElement('style');
        framerBarStyle.textContent = '#__framer-editorbar-container{pointer-events:none!important}';
        document.documentElement.appendChild(framerBarStyle);
      } catch (e) { /* ignore */ }
    }
    function restorePage(): void {
      try { document.documentElement.style.paddingTop = savedPaddingTop; } catch (e) { /* ignore */ }
      try {
        if (framerBarStyle && framerBarStyle.parentNode) framerBarStyle.parentNode.removeChild(framerBarStyle);
      } catch (e) { /* ignore */ }
    }

    function exitEdit(): void {
      restorePage();
      ssDel('flagless_edit');
      revert(S.el);
      const u = new URL(window.location.href);
      u.searchParams.delete('flagless_edit');
      window.location.replace(u.toString());
    }

    // Keep ?flagless_edit=... in the address bar while editing, so anyone looking at the screen can
    // see the page is in edit mode. This never changes what the page shows: navKey() ignores the
    // token, so putting it back is not treated as navigation.
    function showTokenInUrl(): void {
      try {
        const u = new URL(window.location.href);
        if (u.searchParams.get('flagless_edit') === token) return;
        u.searchParams.set('flagless_edit', token);
        history.replaceState(history.state, '', u.toString());
      } catch (e) { /* ignore */ }
    }

    function setToken(t: string): void {
      token = t;
      ssSet('flagless_edit', t);
      showTokenInUrl();
    }

    // Drop the token from the address bar. endEditing() does not reload the page, so it has to
    // tidy the URL itself; exitEdit() reloads and removes it there instead.
    function hideTokenInUrl(): void {
      try {
        const u = new URL(window.location.href);
        if (!u.searchParams.has('flagless_edit')) return;
        u.searchParams.delete('flagless_edit');
        history.replaceState(history.state, '', u.toString());
      } catch (e) { /* ignore */ }
    }

    function toast(message: string): void {
      ready(() => {
        const n = document.createElement('div');
        n.textContent = 'Flagless: ' + message;
        n.setAttribute('style', 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#fff;color:#1E2B33;border:1px solid #D5DDE0;border-radius:10px;padding:10px 16px;font:500 14px system-ui,sans-serif;box-shadow:0 6px 20px rgba(30,43,51,.18)');
        document.body.appendChild(n);
        setTimeout(() => {
          if (n.parentNode) n.parentNode.removeChild(n);
        }, 6000);
      });
    }

    // The session ended (idle too long, past its time limit, or the network is gone).
    // Put the page back exactly as the site made it and carry on as a normal visitor.
    function endEditing(message: string): void {
      if (ended) return;
      ended = true;
      restorePage();
      // Neutralise the document listeners left behind by mount() so the page behaves normally.
      S.picking = null;
      S.mode = 'pick';
      try { revert(S.el); } catch (e) { /* ignore */ }
      S.el = null;
      try { if (outline && outline.parentNode) outline.parentNode.removeChild(outline); } catch (e) { /* ignore */ }
      try { if (host && host.parentNode) host.parentNode.removeChild(host); } catch (e) { /* ignore */ }
      ssDel('flagless_edit');
      hideTokenInUrl();
      toast(message);
      startVisitorMode();
    }

    interface Session {
      site: { id: string; name: string };
      dashboardUrl: string;
      token?: string;
      changes?: LiveChange[];
    }

    function applySession(s: Session): void {
      S.site = s.site;
      S.dashboardUrl = s.dashboardUrl;
      if (typeof s.token === 'string') setToken(s.token);
      if (Array.isArray(s.changes)) liveChanges = s.changes;
    }

    // Every page load and save refreshes the token, so an open editor does not expire while it is used.
    function refreshSession(done?: () => void): void {
      call('GET', '/api/public/edit/session', null, token)
        .then((s: Session) => {
          applySession(s);
          if (done) done();
        })
        .catch((err: Error) => endEditing(err.message));
    }

    // Show the site's live changes on the editor's own page, so refreshing the edit link still shows
    // what visitors see instead of looking like the save was lost. Applied without a snapshot:
    // revert() must never undo a change that is really live. Best effort, never breaks the editor.
    function applyLivePreview(): void {
      call('POST', '/api/public/evaluate', { site: SITE, visitorId: visitorId, traits: getTraits() })
        .then((d: { instructions?: Instruction[] }) => {
          for (const ins of (d && d.instructions) || []) {
            if (!ins.apply) continue;
            try {
              if (ins.action === 'banner') showBanner(ins);
              else {
                const el = findElement(ins);
                if (el) applyAction(ins, el);
              }
            } catch (e) { /* a preview must never break the editor */ }
          }
        })
        .catch(() => { /* the editor still works without the preview */ });
    }

    function placeOutline(el: Element | null, color?: string): void {
      if (!el) {
        outline.style.display = 'none';
        return;
      }
      const r = el.getBoundingClientRect();
      outline.style.display = 'block';
      outline.style.left = r.left + 'px';
      outline.style.top = r.top + 'px';
      outline.style.width = r.width + 'px';
      outline.style.height = r.height + 'px';
      outline.style.borderColor = color || '#0B7A75';
    }

    function draft(): ActionLike & { target: string } {
      const opts: Opts = {};
      if (S.action === 'color') opts.prop = S.colorProp;
      if (S.action === 'banner') {
        opts.bg = S.bannerBg;
        if (S.bannerLink) opts.link = S.bannerLink;
      }
      return { action: S.action, target: S.selector, value: S.action === 'color' ? S.colorVal : S.value, options: opts };
    }

    function updatePreview(): void {
      if (!S.el || S.action === 'banner') return;
      revert(S.el);
      if (S.preview === 'new') {
        snapshot(S.el);
        applyAction(draft(), S.el);
      }
      placeOutline(S.el, '#F2B632');
    }

    function selectTarget(el: FlElement): void {
      revert(S.el);
      S.el = el;
      S.selector = cssPath(el);
      S.label = labelOf(el);
      // Does this part already have a running change? The editor says so instead of letting the
      // user stack a second one or quietly wipe a test.
      const existing = liveChanges.filter((c) => c.target !== null && c.target === S.selector)[0];
      S.existingKind = existing ? existing.kind : '';
      S.existingName = existing ? existing.name : '';
      S.leaf = el.children.length === 0;
      S.fallbackText = S.leaf ? (el.textContent || '').trim().slice(0, 200) : '';
      S.value = S.leaf ? (el.textContent || '').trim() : '';
      // "Change text" only makes sense on plain text. For a section, start on a harmless action.
      if (!S.leaf && S.action === 'text') S.action = 'color';
      const cs = window.getComputedStyle(el);
      S.colorVal = rgbToHex(S.colorProp === 'color' ? cs.color : cs.backgroundColor);
      S.picking = null;
      S.step = 'form';
      S.error = '';
      hint.textContent = 'Fill in the panel to continue.';
      placeOutline(el, '#F2B632');
      render();
      updatePreview();
    }

    function chip(act: string, label: string, on: boolean, disabled?: boolean): string {
      return '<button class="chip' + (on ? ' on' : '') + '" data-act="' + act + '"' +
        (disabled ? ' disabled title="This part contains other elements. Click a smaller piece, like a heading or a button."' : '') +
        '>' + label + '</button>';
    }

    function render(): void {
      if (S.picking) {
        panel.hidden = true;
        return;
      }
      panel.hidden = false;
      if (S.step === 'done') {
        panel.innerHTML =
          '<div class="ok"></div><h3>' + (S.kind === 'test' ? 'Your test is running' : 'It is live') + '</h3>' +
          '<p class="note">' + (S.kind === 'test'
            ? 'Visitors are being split now. Results show up in your dashboard.'
            : 'Visitors will see this the next time they load the page.') + '</p>' +
          '<a class="ghost" href="' + esc(S.doneUrl) + '" target="_blank" rel="noopener">Open in dashboard</a>' +
          '<button class="ghost" data-act="again">Add another change</button>';
        return;
      }
      const isBanner = S.action === 'banner';
      // A part that is in a running test belongs to that test. Do not show a form the server would
      // only refuse; explain what to do instead.
      if (S.existingKind === 'test') {
        panel.innerHTML =
          '<div class="head"><h3>' + esc(S.label) + '</h3>' +
          '<button class="x" data-act="cancel">Cancel</button></div>' +
          '<p class="note">This part is in a test right now: <b>' + esc(S.existingName) + '</b>. ' +
          'Finish the test in your dashboard to pick a winner, then change this part again.</p>' +
          '<a class="ghost" href="' + esc(S.dashboardUrl) + '" target="_blank" rel="noopener">Open in dashboard</a>';
        return;
      }
      let h = '';
      h += '<div class="head"><h3>' + (isBanner ? 'Add a banner' : esc(S.label)) + '</h3>' +
        '<button class="x" data-act="cancel">Cancel</button></div>';
      h += '<p class="sub">' + (isBanner ? 'A message across the top of the page.' : 'Selected on your page. ') +
        (isBanner ? '' : '<button class="link" data-act="repick">Pick a different element</button>') + '</p>';
      if (S.existingKind) {
        h += '<p class="note">This part already has a change, so saving will update it rather than add a second.</p>';
      }

      h += '<fieldset><legend>What should happen?</legend><div class="chips">';
      if (isBanner) {
        h += chip('noop', 'Show a banner', true);
      } else {
        h += chip('a-text', 'Change text', S.action === 'text', !S.leaf) + chip('a-color', 'Change color', S.action === 'color') +
          chip('a-hide', 'Hide it', S.action === 'hide') + chip('a-show', 'Show it', S.action === 'show');
      }
      h += '</div>';
      if (!isBanner && !S.leaf) {
        h += '<p class="note">This part contains other elements, so its text cannot be changed. Hiding it hides everything inside it. To change words, click a smaller piece like a heading or a button.</p>';
      }
      if (S.action === 'text') h += '<textarea id="val" rows="2" placeholder="New text">' + esc(S.value) + '</textarea>';
      if (S.action === 'color') {
        h += '<div class="row"><input type="color" id="colorVal" value="' + esc(S.colorVal) + '">' +
          '<select id="colorProp"><option value="background-color"' + (S.colorProp === 'background-color' ? ' selected' : '') + '>Background</option>' +
          '<option value="color"' + (S.colorProp === 'color' ? ' selected' : '') + '>Text</option></select></div>';
      }
      if (isBanner) {
        h += '<input type="text" id="val" placeholder="Banner message" value="' + esc(S.value) + '">' +
          '<input type="text" id="bannerLink" placeholder="Link (optional)" value="' + esc(S.bannerLink) + '">' +
          '<div class="row"><input type="color" id="bannerBg" value="' + esc(S.bannerBg) + '"><span class="note" style="margin:0">Banner color</span></div>';
      }
      h += '</fieldset>';

      h += '<fieldset><legend>Who should see it?</legend><div class="chips">' +
        chip('k-everyone', 'Everyone', S.kind === 'everyone') + chip('k-test', 'Test it', S.kind === 'test') +
        chip('k-audience', 'Specific visitors', S.kind === 'audience') + '</div>';
      if (S.kind === 'test') {
        h += '<p class="note">New version shown to <b id="splitLbl">' + S.split + '%</b> of visitors. The rest see the original.</p>' +
          '<input type="range" id="split" min="10" max="90" step="5" value="' + S.split + '">' +
          '<p class="note">What counts as a win: people click <b>' + esc(S.goalLabel || (S.action === 'banner' ? 'an element you pick' : S.label)) + '</b>. ' +
          '<button class="link" data-act="pickgoal">Pick something else</button></p>';
      }
      if (S.kind === 'audience') {
        h += '<select id="device"><option value="">Any device</option><option value="mobile"' + (S.device === 'mobile' ? ' selected' : '') + '>Phones only</option>' +
          '<option value="desktop"' + (S.device === 'desktop' ? ' selected' : '') + '>Computers only</option></select>' +
          '<select id="visitorKind"><option value="">New and returning visitors</option><option value="new"' + (S.visitorKind === 'new' ? ' selected' : '') + '>First-time visitors only</option>' +
          '<option value="returning"' + (S.visitorKind === 'returning' ? ' selected' : '') + '>Returning visitors only</option></select>' +
          '<label class="chk"><input type="checkbox" id="langOn"' + (S.langOn ? ' checked' : '') + '> Only visitors whose browser language is ' + esc(getTraits().language) + '</label>';
      }
      h += '</fieldset>';

      if (!isBanner) {
        h += '<div class="pv"><span>Preview</span><div class="seg">' +
          '<button data-act="pv-orig" class="' + (S.preview === 'orig' ? 'on' : '') + '">Original</button>' +
          '<button data-act="pv-new" class="' + (S.preview === 'new' ? 'on' : '') + '">New version</button></div></div>';
      }
      h += '<div class="err" id="err">' + esc(S.error) + '</div>';
      h += '<button class="go" data-act="save"' + (S.saving ? ' disabled' : '') + '>' +
        (S.saving ? 'Saving' : S.kind === 'test' ? 'Start test' : 'Go live') + '</button>';
      panel.innerHTML = h;
    }

    function buildBody(): ChangeBody {
      const d = draft();
      const verbs: Record<Action, string> = { text: 'Change text', color: 'Change color', hide: 'Hide', show: 'Show', banner: 'Banner' };
      const name = (S.kind === 'test' ? 'Test: ' : '') + verbs[S.action] + (S.action === 'banner' ? '' : ' on ' + S.label);
      const audience: Audience = {};
      if (S.kind === 'audience') {
        if (S.device) audience.device = S.device;
        if (S.visitorKind) audience.visitor = S.visitorKind;
        if (S.langOn) audience.language = getTraits().language;
      }
      return {
        name: name.slice(0, 160), kind: S.kind, action: S.action,
        target: S.action === 'banner' ? null : S.selector,
        value: d.action === 'hide' || d.action === 'show' ? null : d.value,
        options: d.options, audience: audience, splitPercent: S.split,
        goalSelector: S.kind === 'test' ? (S.goalSelector || S.selector || null) : null,
        fallbackText: S.fallbackText || null
      };
    }

    function save(): void {
      if (S.saving) return;
      if (S.kind === 'test' && S.action === 'banner' && !S.goalSelector) {
        S.error = 'Pick the element that counts as a win.';
        render();
        return;
      }
      if ((S.action === 'text' || S.action === 'banner') && !String(S.value).trim()) {
        S.error = S.action === 'text' ? 'Type the new text first.' : 'Type the banner message first.';
        render();
        return;
      }
      S.saving = true;
      S.error = '';
      render();
      call('POST', '/api/public/edit/changes', buildBody(), token)
        .then((res: { dashboardUrl: string; token?: string; change: LiveChange }) => {
          keepLive();
          // Keep the local list current, so picking the same part again says it will be updated.
          liveChanges = liveChanges.filter((c) => c.id !== res.change.id);
          liveChanges.unshift(res.change);
          S.saving = false;
          S.step = 'done';
          S.doneUrl = res.dashboardUrl;
          if (typeof res.token === 'string') setToken(res.token);
          placeOutline(null);
          hint.textContent = 'Saved.';
          render();
        })
        .catch((err: Error) => {
          S.saving = false;
          S.error = err.message;
          render();
        });
    }

    // After a save the change is live, so show it on this page too instead of going back to the
    // original. No snapshot is kept, so Cancel or "Add another change" leaves the live version in place.
    function keepLive(): void {
      try {
        if (S.el && S.action !== 'banner') {
          revert(S.el);
          applyAction(draft(), S.el);
        }
      } catch (e) { /* the change is saved either way; only the preview is skipped */ }
      S.el = null;
    }

    function resetForNew(): void {
      revert(S.el);
      S.el = null; S.leaf = true; S.selector = ''; S.label = ''; S.value = ''; S.action = 'text'; S.kind = 'everyone';
      S.existingKind = ''; S.existingName = '';
      S.goalSelector = ''; S.goalLabel = ''; S.device = ''; S.visitorKind = ''; S.langOn = false;
      S.preview = 'new'; S.error = ''; S.step = 'form'; S.picking = 'target';
      placeOutline(null);
      hint.textContent = 'Click anything on your page to change it.';
      panel.hidden = true;
    }

    function onPanelClick(e: Event): void {
      const b = (e.target as Element).closest('[data-act]');
      if (!b) return;
      const a = b.getAttribute('data-act') || '';
      if (a.indexOf('a-') === 0) {
        S.action = a.slice(2) as Action;
        render();
        updatePreview();
      } else if (a.indexOf('k-') === 0) {
        S.kind = a.slice(2) as Kind;
        if (S.kind === 'test' && !S.goalSelector) {
          S.goalSelector = S.selector;
          S.goalLabel = S.label;
        }
        render();
      } else if (a === 'pv-orig') {
        S.preview = 'orig';
        render();
        updatePreview();
      } else if (a === 'pv-new') {
        S.preview = 'new';
        render();
        updatePreview();
      } else if (a === 'repick') {
        revert(S.el);
        placeOutline(null);
        S.picking = 'target';
        hint.textContent = 'Click the element you want to change.';
        panel.hidden = true;
      } else if (a === 'pickgoal') {
        S.picking = 'goal';
        hint.textContent = 'Click the element that should count as a win.';
        panel.hidden = true;
      } else if (a === 'save') save();
      else if (a === 'again') resetForNew();
      else if (a === 'cancel') resetForNew();
    }

    function onPanelInput(e: Event): void {
      const t = e.target as HTMLInputElement;
      if (t.id === 'val') { S.value = t.value; updatePreview(); }
      else if (t.id === 'colorVal') { S.colorVal = t.value; updatePreview(); }
      else if (t.id === 'colorProp') { S.colorProp = t.value; updatePreview(); }
      else if (t.id === 'bannerLink') S.bannerLink = t.value;
      else if (t.id === 'bannerBg') S.bannerBg = t.value;
      else if (t.id === 'split') {
        S.split = parseInt(t.value, 10);
        const l = root.getElementById('splitLbl');
        if (l) l.textContent = S.split + '%';
      }
      else if (t.id === 'device') S.device = t.value;
      else if (t.id === 'visitorKind') S.visitorKind = t.value;
      else if (t.id === 'langOn') S.langOn = t.checked;
    }

    function inHost(e: Event): boolean {
      // Clicks inside the shadow root are retargeted to the host at document level, where
      // composedPath() can be empty. Check the retargeted target first so panel buttons
      // are never mistaken for elements on the customer's page.
      const t = e.target as Element | null;
      return t === host || (!!t && host.contains(t)) || e.composedPath().indexOf(host) > -1;
    }

    function pageText(): string {
      const p = location.pathname || '/';
      return p === '/' ? 'Home (/)' : p;
    }

    function updatePageLabel(): void {
      if (pagePathEl) pagePathEl.textContent = pageText();
    }

    function updateModeUI(): void {
      if (modePick) {
        modePick.classList.toggle('on', S.mode === 'pick');
        modePick.setAttribute('aria-pressed', String(S.mode === 'pick'));
      }
      if (modeBrowse) {
        modeBrowse.classList.toggle('on', S.mode === 'browse');
        modeBrowse.setAttribute('aria-pressed', String(S.mode === 'browse'));
      }
    }

    function setMode(mode: 'pick' | 'browse'): void {
      S.mode = mode;
      if (mode === 'browse') {
        // Same clean state as starting over: no selection, no preview, no panel.
        resetForNew();
        S.picking = null;
        hint.textContent = 'Browsing. Click a link to go to another page. Switch back to Pick when you get there.';
      } else {
        S.picking = 'target';
        hint.textContent = 'Click anything on this page to change it.';
      }
      updateModeUI();
    }

    // Browse mode: a same-origin link that would open a new tab opens here instead, so the
    // editing session in this tab is not lost. Modifier clicks and other origins are left alone.
    function handleBrowseClick(e: MouseEvent): void {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const t = e.target as Element | null;
      if (!t || !t.closest) return;
      const a = t.closest('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target !== '_blank') return;
      let url: URL;
      try { url = new URL(a.href, location.href); } catch (err) { return; }
      if (url.origin !== location.origin) return;
      e.preventDefault();
      window.location.href = a.href;
    }

    // A site that changed page without a reload: drop the stale selection and carry on in Pick.
    function onPageChange(): void {
      resetForNew();
      S.mode = 'pick';
      S.picking = 'target';
      showTokenInUrl();
      hint.textContent = 'You are on ' + (location.pathname || '/') + '. Click anything to change it.';
      updateModeUI();
      updatePageLabel();
      refreshSession();
      applyLivePreview();
    }

    function mount(): void {
      pushPageDown();
      showTokenInUrl();
      outline = document.createElement('div');
      outline.setAttribute('style', 'position:fixed;display:none;pointer-events:none;z-index:2147483646;border:2px solid #0B7A75;background:rgba(11,122,117,.12);border-radius:4px;box-sizing:border-box;');
      document.documentElement.appendChild(outline);

      host = document.createElement('div');
      host.id = 'flagless-editor';
      host.setAttribute('style', 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;');
      document.documentElement.appendChild(host);
      root = host.attachShadow({ mode: 'open' });
      root.innerHTML = '<style>' + EDITOR_CSS + '</style>' +
        '<div class="bar" style="pointer-events:auto"><span class="mark"></span><b>Flagless</b>' +
        '<span class="hint" id="hint">Click anything on your page to change it.</span>' +
        '<div class="seg" role="group" aria-label="Pick or browse"><button id="modePick" data-top="mode-pick" aria-pressed="true" class="on">Pick</button>' +
        '<button id="modeBrowse" data-top="mode-browse" aria-pressed="false">Browse</button></div>' +
        '<span class="page">Page: <span class="ppath" id="pagePath">/</span></span>' +
        '<span class="sp"></span>' +
        '<button data-top="banner">Add banner</button><button data-top="exit">Exit editing</button></div>' +
        '<div class="panel" id="panel" style="pointer-events:auto" hidden></div>';
      panel = root.getElementById('panel') as HTMLElement;
      hint = root.getElementById('hint') as HTMLElement;
      pagePathEl = root.getElementById('pagePath') as HTMLElement;
      modePick = root.getElementById('modePick') as HTMLElement;
      modeBrowse = root.getElementById('modeBrowse') as HTMLElement;
      updatePageLabel();
      updateModeUI();
      watchPageChanges(onPageChange);

      root.addEventListener('click', (e) => {
        const top = (e.target as Element).closest('[data-top]');
        if (top) {
          const which = top.getAttribute('data-top');
          if (which === 'exit') exitEdit();
          else if (which === 'mode-pick') setMode('pick');
          else if (which === 'mode-browse') setMode('browse');
          else if (which === 'banner') {
            revert(S.el);
            placeOutline(null);
            S.mode = 'pick';
            S.el = null; S.action = 'banner'; S.value = ''; S.kind = 'everyone'; S.picking = null; S.step = 'form'; S.error = '';
            updateModeUI();
            hint.textContent = 'Write your banner and choose who sees it.';
            render();
          }
          return;
        }
        onPanelClick(e);
      });
      root.addEventListener('input', onPanelInput);
      root.addEventListener('change', onPanelInput);

      document.addEventListener('mouseover', (e) => {
        if (S.mode === 'browse' || !S.picking || inHost(e)) return;
        placeOutline(e.target as Element, '#0B7A75');
      }, true);

      // Capture on window, not document: site routers (Framer, Next) listen on document capture and
      // may register first. Window capture always runs earlier, so Pick mode can stop navigation.
      window.addEventListener('click', (e) => {
        if (inHost(e)) return;
        if (S.mode === 'browse') {
          handleBrowseClick(e);
          return;
        }
        // Pick mode never follows a link, even while the form for an earlier selection is open.
        // Otherwise clicking a page link navigates away and drops the edit session.
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (!S.picking) return;
        const t = e.target as FlElement;
        // The whole page is never a sensible thing to change, hide or count clicks on.
        if (t === document.body || t === document.documentElement) {
          hint.textContent = 'That is the whole page. Click a specific part of it instead.';
          return;
        }
        if (S.picking === 'goal') {
          S.goalSelector = cssPath(t);
          S.goalLabel = labelOf(t);
          S.picking = null;
          hint.textContent = 'Fill in the panel to continue.';
          placeOutline(S.el, '#F2B632');
          panel.hidden = false;
          render();
        } else {
          selectTarget(t);
        }
      }, true);

      const reposition = (): void => {
        if (S.el && !S.picking) placeOutline(S.el, '#F2B632');
      };
      window.addEventListener('scroll', reposition, true);
      window.addEventListener('resize', reposition);
      applyLivePreview();
    }

    refreshSession(() => ready(mount));
  }

  /* ---------- go ---------- */
  if (editToken) startEditMode(editToken);
  else startVisitorMode();
})();

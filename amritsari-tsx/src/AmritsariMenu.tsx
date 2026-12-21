import { useEffect } from 'react';
// The original Manwaar menu page, byte for byte (the same file Vercel serves at manwaar-food-court.vercel.app).
import menuHtml from './menu-source/menu.html?raw';

/** Brand key of the menu this app shows. f = Amritsari Express (h = Bake Affair, g = Drunken Monkey). */
export const BRAND = 'f' as const;

/**
 * Table number for this phone. It is read, in order, from:
 *  - the path: /t-5 or /t-5/f
 *  - the hash: #t-5 or #t-5/f
 *  - the query: ?t=5
 * Falls back to table 1.
 */
export function tableFromUrl(loc: Location = window.location): number {
  const m =
    loc.pathname.match(/\/t-(\d{1,3})/) ||
    loc.hash.match(/#t-(\d{1,3})/) ||
    loc.search.match(/[?&]t=(\d{1,3})/);
  const n = m ? parseInt(m[1], 10) : 1;
  return n >= 1 && n <= 999 ? n : 1;
}

/** Keep the address on the Amritsari menu (#t-N/f) before the menu code reads it. */
export function lockToBrand(): number {
  const t = tableFromUrl();
  const want = `#t-${t}/${BRAND}`;
  if (window.location.hash !== want || window.location.pathname !== '/') {
    history.replaceState(null, '', '/' + window.location.search + want);
  }
  return t;
}

/* ---------- loader: puts the original page into this document in its original order ---------- */

let started = false; // React may mount twice in dev; the menu must only start once

function copyAttrs(from: Element, to: Element): void {
  for (const a of Array.from(from.attributes)) to.setAttribute(a.name, a.value);
}

/** A fresh <script> runs when inserted; a cloned one would not. External ones are awaited so order is kept. */
function runScript(src: HTMLScriptElement, parent: Node, deferred: HTMLScriptElement[]): Promise<void> {
  if (src.hasAttribute('defer') && src.hasAttribute('src')) {
    deferred.push(src);
    return Promise.resolve();
  }
  const s = document.createElement('script');
  copyAttrs(src, s);
  if (s.hasAttribute('src')) {
    return new Promise<void>((done) => {
      s.onload = () => done();
      s.onerror = () => done();
      parent.appendChild(s);
    });
  }
  s.textContent = src.textContent;
  parent.appendChild(s); // inline scripts run right here, before the next element exists (same as the browser's own parser)
  return Promise.resolve();
}

/** Rebuild a node tree into `parent`, top to bottom, running every script at its place. */
async function rebuild(node: Node, parent: Node, deferred: HTMLScriptElement[]): Promise<void> {
  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as Element;
    if (el.tagName === 'SCRIPT') return runScript(el as HTMLScriptElement, parent, deferred);
    const copy = document.importNode(el, false);
    parent.appendChild(copy);
    for (const child of Array.from(el.childNodes)) await rebuild(child, copy, deferred);
    return;
  }
  if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.COMMENT_NODE) {
    parent.appendChild(document.importNode(node, false));
  }
}

export async function startMenu(): Promise<void> {
  if (started) return;
  started = true;
  lockToBrand();

  const doc = new DOMParser().parseFromString(menuHtml, 'text/html');
  const deferred: HTMLScriptElement[] = [];

  copyAttrs(doc.documentElement, document.documentElement);
  // Head: base, config, Supabase, fonts, all the styles and the early scripts.
  for (const n of Array.from(doc.head.childNodes)) {
    if (n.nodeType === Node.ELEMENT_NODE) {
      const el = n as Element;
      // charset and viewport are already in index.html; the title is replaced, not added twice
      if (el.tagName === 'META' && (el.hasAttribute('charset') || el.getAttribute('name') === 'viewport')) continue;
      if (el.tagName === 'TITLE') { document.title = 'Amritsari Express · Manwaar'; continue; }
    }
    await rebuild(n, document.head, deferred);
  }
  // Body: the menu itself, with its scripts in place.
  copyAttrs(doc.body, document.body);
  for (const n of Array.from(doc.body.childNodes)) await rebuild(n, document.body, deferred);
  // "defer" scripts (ads.js) run after the page, as in the original.
  for (const d of deferred) {
    const s = document.createElement('script');
    copyAttrs(d, s);
    s.removeAttribute('defer');
    await new Promise<void>((done) => {
      s.onload = () => done();
      s.onerror = () => done();
      document.body.appendChild(s);
    });
  }
}

/**
 * <AmritsariMenu /> — the Amritsari Express table menu (Manwaar), exactly as on the live site:
 * opening doors, menu stations, dish photos, tray, pay, order tracking, waiter call, live link to the counter.
 * It renders nothing itself; it starts the original menu code once.
 */
export default function AmritsariMenu(): null {
  useEffect(() => {
    void startMenu();
  }, []);
  return null;
}

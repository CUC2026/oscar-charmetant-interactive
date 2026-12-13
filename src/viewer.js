// The preview window, the evidence buttons on the stop signs, and the Work page (#work).
// No 3D here: this also runs when the browser has no WebGL.
import { ITEMS, GROUPS, byId, forStop } from './content.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LINE = { s: 'Sport', b: 'Business', c: 'Camera' };
const buls = (lines, cls = '') => lines.length || cls ? `<span class="buls ${cls}" aria-hidden="true">${lines.map(k => `<b class="bul ${k}">${k.toUpperCase()}</b>`).join('')}</span>` : '';
const ICON = {
  doc: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.5h7l3.5 3.5v11.5H5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 2.5V6h3.5M7.5 10h5M7.5 13h5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  photos: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 6.5h3l1.5-2h6l1.5 2h3v9h-15z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="10" cy="11" r="2.8" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  close: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  prev: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5L7 10l5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5L13 10l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const STATUS = { soon: 'Coming soon', progress: 'In progress', marked: 'After marking' };
const meta = (it) => [it.subject, it.when].filter(Boolean).join(', ');

// Line drawings for photo frames that are still empty, in the style of a viewfinder.
export const ART = {
  pitch: '<path d="M0 92H300"/><ellipse cx="150" cy="128" rx="78" ry="24"/><path d="M150 92V200"/>',
  stadium: '<path d="M0 150H300"/><path d="M96 150V82H204V150"/><path d="M96 82l14 16H190l14-16M110 98V150M190 98V150M120 98V150M140 98V150M160 98V150M180 98V150"/>',
  road: '<path d="M60 200L130 96M240 200L170 96M150 200v-18M150 166v-16M150 136v-12"/><path d="M104 96V40h92v56M104 52h92"/>',
  skyline: '<path d="M0 160H300"/><path d="M40 160V96h26v64M74 160V60h30v100M112 160V84h22v76M142 160V40h24v120M172 160V70h28v90M208 160V100h26v60M242 160V80h22v80"/><path d="M154 40V22"/>',
};
export const frameSVG = (art) => `<svg viewBox="0 0 300 200" aria-hidden="true"><g fill="none" stroke="#3a4a6e" stroke-width="2">${ART[art] || ART.pitch}</g><g fill="none" stroke="#e8edf6" stroke-width="2.5"><path d="M18 40V18H40M260 18H282V40M282 160V182H260M40 182H18V160"/><rect x="138" y="88" width="24" height="24" stroke-width="1.5"/></g></svg>`;

// ---------- the preview window ----------
let dlg, strip, opener = null;
function build() {
  dlg = document.getElementById('viewer');
  strip = dlg.querySelector('.v-strip');
  dlg.querySelector('.v-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { document.documentElement.classList.remove('has-modal'); if (opener && opener.focus) opener.focus({ preventScroll: true }); opener = null; });
  const step = (d) => {
    const items = [...strip.children], left = strip.scrollLeft;
    let i = items.findIndex(el => el.offsetLeft - strip.offsetLeft >= left - 4);
    i = Math.max(0, Math.min(items.length - 1, (i < 0 ? 0 : i) + d));
    strip.scrollTo({ left: items[i].offsetLeft - strip.offsetLeft - 20, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  dlg.querySelector('.v-prev').addEventListener('click', () => step(-1));
  dlg.querySelector('.v-next').addEventListener('click', () => step(1));
  dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); } if (e.key === 'ArrowRight') { step(1); e.preventDefault(); } });
}

function coverPages(it) {
  // A title page drawn from what we know, until the real pages arrive.
  return `<figure class="v-page ${it.format}"><div class="pg cover"><p class="pg-sub">${esc(it.subject || '')}</p><p class="pg-title">${esc(it.title)}</p>${it.detail ? `<p class="pg-q">${esc(it.detail)}</p>` : ''}<p class="pg-by">Oscar Charmetant<br>${esc(it.when || '')}</p></div></figure>`;
}

export function openViewer(id, from, at = 0) {
  const it = byId(id);
  if (!it) return;
  if (it.kind === 'link') { window.open?.(it.href, '_blank', 'noopener'); return; }
  if (!dlg) build();
  opener = from || document.activeElement;
  const color = it.color || '#ffffff';
  dlg.style.setProperty('--v', color);
  dlg.querySelector('.v-meta').textContent = meta(it);
  dlg.querySelector('#v-title').textContent = it.title;
  dlg.querySelector('.v-buls').innerHTML = buls(it.lines);
  let html = '';
  if (it.kind === 'doc') html = it.pages && it.pages.length ? it.pages.map((src, i) => `<figure class="v-page ${it.format}"><img src="${esc(src)}" alt="${esc(it.title)}, ${it.format === 'slides' ? 'slide' : 'page'} ${i + 1}" loading="lazy"></figure>`).join('') : coverPages(it);
  else if (it.kind === 'photos') html = it.photos && it.photos.length ? it.photos.map((p) => `<figure class="v-photo"><img src="${esc(p.src)}" alt="${esc(p.caption || it.title)}"${p.w ? ` width="${p.w}" height="${p.h}"` : ''} loading="lazy" decoding="async">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`).join('') : `<figure class="v-photo empty">${frameSVG(it.art)}</figure>`;
  else if (it.kind === 'site') html = `<figure class="v-photo empty">${frameSVG('skyline')}</figure>`;
  else html = `<figure class="v-page page"><div class="pg cover"><p class="pg-title">${esc(it.title)}</p></div></figure>`;
  strip.innerHTML = html;
  strip.scrollLeft = 0; strip.scrollTop = 0;
  // a real page to read: full width, scrolling down, instead of a thumbnail in a row
  strip.classList.toggle('read', it.kind === 'doc' && it.format === 'page' && !!(it.pages && it.pages.length));
  const ready = it.kind === 'doc' ? it.pages && it.pages.length : it.kind === 'photos' ? it.photos && it.photos.length : true;
  const note = [it.detail && it.kind !== 'doc' ? it.detail : '', ready ? '' : (it.status === 'marked' ? 'This goes up once it’s been marked.' : it.status === 'progress' ? 'In progress. The preview goes up when it’s done.' : it.kind === 'photos' ? 'Photos coming soon.' : 'Preview coming soon.')].filter(Boolean).join(' ');
  dlg.querySelector('.v-note').textContent = note;
  const open = dlg.querySelector('.v-open');
  open.hidden = !it.link; if (it.link) open.href = it.link;
  dlg.querySelector('.v-work').hidden = document.documentElement.classList.contains('in-work');
  const many = strip.children.length > 1;
  dlg.querySelector('.v-prev').hidden = dlg.querySelector('.v-next').hidden = !many;
  document.documentElement.classList.add('has-modal');
  dlg.showModal();
  if (at && strip.children[at]) strip.scrollLeft = strip.children[at].offsetLeft - strip.offsetLeft - 20;
}

// ---------- buttons on the stop signs ----------
export function wireStops(colorOf) {
  for (const sec of document.querySelectorAll('[data-scene="stop"]')) {
    const items = forStop(sec.id);
    if (!items.length) continue;
    const copy = sec.querySelector('.sign .copy');
    const row = document.createElement('div');
    row.className = 'ev';
    row.innerHTML = items.map(it => `<button type="button" class="chip" data-open="${esc(it.id)}">${ICON[it.kind] || ICON.doc}<span>${esc(it.chip || 'Preview')}</span>${it.status !== 'ready' ? `<em>${esc(STATUS[it.status] || '')}</em>` : ''}</button>`).join('');
    copy.appendChild(row);
    items.forEach(it => { it.color = colorOf(sec); });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-open]');
    if (!b) return;
    e.preventDefault(); openViewer(b.dataset.open, b, +b.dataset.at || 0);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][data-open]')) { e.preventDefault(); openViewer(e.target.dataset.open, e.target); }
  });
}

// ---------- the Work page ----------
export function renderWork() {
  const box = document.getElementById('w-boards');
  if (!box) return;
  box.innerHTML = GROUPS.map(g => {
    const mine = ITEMS.filter(i => i.group === g.id);
    if (!mine.length) return '';
    const grid = mine.filter(i => i.grid).map(it => `<ul class="w-grid" role="list">${it.photos.map((p, i) => p.frame ? `<li><button type="button" data-open="${esc(it.id)}" data-at="${i}" aria-label="Open photo ${i + 1} of ${it.photos.length}"><img src="${esc(p.h > p.w ? p.src : p.frame)}" alt="" width="960" height="640" loading="lazy" decoding="async"></button></li>` : '').join('')}</ul>`).join('');
    const rows = mine.filter(i => !i.grid).map(it => {
      const right = it.kind === 'link' ? 'Open' : it.kind === 'site' ? 'You’re on it' : it.status === 'ready' ? 'Preview' : STATUS[it.status] || '';
      const cls = it.status === 'ready' ? 'go' : it.status;
      const inner = `${buls(it.lines, 'w-b')}<span class="w-main"><span class="w-title">${esc(it.title)}</span><span class="w-detail">${esc(it.subject || it.detail || '')}</span></span><span class="w-when">${esc(it.when || '')}</span><span class="w-status ${cls}">${esc(right)}</span>`;
      const nob = it.lines.length ? '' : ' nob';
      if (it.kind === 'link') return `<li><a class="w-row${nob}" href="${esc(it.href)}" target="_blank" rel="noopener">${inner}</a></li>`;
      if (it.kind === 'site') return `<li><a class="w-row${nob}" href="#top">${inner}</a></li>`;
      if (it.kind === 'soon') return `<li><div class="w-row quiet${nob}">${inner}</div></li>`;
      return `<li><button type="button" class="w-row${nob}" data-open="${esc(it.id)}">${inner}</button></li>`;
    }).join('');
    return `<section class="w-group" id="work-${g.id}" aria-labelledby="wg-${g.id}"><h2 id="wg-${g.id}">${esc(g.title)}</h2>${grid}<ul class="w-rows" role="list">${rows}</ul></section>`;
  }).join('');
}

// #work and #work-<group> show the Work page; anything else shows the ride.
export function initRoute(hooks = {}) {
  const root = document.documentElement, work = document.getElementById('work');
  let inWork = null, rideY = 0;
  // the Work page gets its own title and description, like a separate page
  const metaD = document.querySelector('meta[name="description"]'), rideTitle = document.title, rideDesc = metaD ? metaD.content : '';
  const workDesc = 'Oscar Charmetant’s work: photos, his resume and things he builds.';
  const setMeta = (w) => { document.title = w ? 'Work | Oscar Charmetant' : rideTitle; if (metaD) metaD.content = w ? workDesc : rideDesc; };
  const jump = (h) => { const el = h !== 'work' && document.getElementById(h); if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' }); else window.scrollTo({ top: 0, behavior: 'instant' }); };
  const apply = () => {
    const h = decodeURIComponent(location.hash.slice(1));
    const want = h === 'work' || h.startsWith('work-');
    if (want === inWork) { if (want) jump(h); return; }
    if (want) {
      if (inWork === false) rideY = scrollY;
      root.classList.add('in-work'); work.hidden = false; setMeta(true); hooks.onWork && hooks.onWork();
      jump(h);
      const t = work.querySelector('h1'); if (t) t.focus({ preventScroll: true });
    } else {
      root.classList.remove('in-work'); work.hidden = true; setMeta(false); hooks.onRide && hooks.onRide();
      if (inWork) { const el = h && document.getElementById(h); if (el && h !== 'top') el.scrollIntoView({ behavior: 'instant' }); else window.scrollTo({ top: h === 'top' ? 0 : rideY, behavior: 'instant' }); }
    }
    inWork = want;
  };
  addEventListener('hashchange', apply);
  apply();
}

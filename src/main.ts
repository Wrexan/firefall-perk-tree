import './fonts.css';
import './styles.css';
import perksJson from './data/perks.json';
import * as L from './logic';
import { LANGS, initLang, langLabel, perkText, setLang, t, getLang } from './i18n';
import type { Lang } from './i18n';
import type { CalcState, Perk, Section } from './types';

const PERKS = perksJson as Perk[];
const STAGE_W = 976;
const STAGE_H = 840;
const TOOLTIP_DELAY = 600;
const MOBILE_QUERY = '(max-width: 760px)';
/** Tree content width in design pixels — phones scale the tree to fit it */
const TREE_W = 474;

const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

/** URL of a file from public/ — honours the Vite base (root or a sub-path) */
const asset = (path: string): string => `${import.meta.env.BASE_URL}${path}`;

const stage = $('stage');
const tree = $('tree');
const treeContent = $('treeContent');
const tooltip = $('tooltip');
const toastEl = $('toast');
const classPicker = $('classPicker');
const helpModal = $('helpModal');
const codeInput = $<HTMLInputElement>('codeInput');
const langBtn = $<HTMLButtonElement>('langBtn');
const langMenu = $('langMenu');

let state: CalcState = L.emptyState();
let reqShown = false;
let scale = 1;
let mouse = { x: 0, y: 0 };
let tooltipTimer = 0;
let toastTimer = 0;
let mobile = false;
let mTab: 'tree' | 'build' = 'tree';
/** Touch long-press opened the tooltip: the next click only closes it */
let longPressClick = false;
let pendingTouch = false;
let pendingY = 0;
/** overview row whose slot is highlighted right now */
let hlSlot: number | null = null;

const SECTION_LABELS: Record<Section, { key: string; y: number }> = {
  basic: { key: 'section.basic', y: 8 },
  inter: { key: 'section.inter', y: 552 },
  adv: { key: 'section.adv', y: 952 },
  master: { key: 'section.master', y: 1208 },
  ach: { key: 'section.ach', y: 1464 },
};

/* ------------------------------------------------------------- i18n helpers */

function applyStaticTexts() {
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n as string);
  });
  document.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    el.title = t(el.dataset.i18nTitle as string);
  });
  codeInput.setAttribute('aria-label', t('code.aria'));
  document.title = t('htmlTitle');
  document.documentElement.lang = getLang();
}

function renderLangSwitcher() {
  $('langCode').textContent = getLang().toUpperCase();
  langMenu.innerHTML = LANGS.map(
    (code) =>
      `<button class="lang-item${code === getLang() ? ' active' : ''}" type="button" role="option" data-lang="${code}">${langLabel(code)}</button>`,
  ).join('');
  langMenu.querySelectorAll<HTMLElement>('.lang-item').forEach((b) =>
    b.addEventListener('click', () => {
      closeLangMenu();
      switchLang(b.dataset.lang as Lang);
    }),
  );
}

function closeLangMenu() {
  langMenu.hidden = true;
  langBtn.setAttribute('aria-expanded', 'false');
}

function switchLang(code: Lang) {
  if (code === getLang()) return;
  hideTooltip();
  closeClassPicker();
  setLang(code);
  applyStaticTexts();
  buildTree();
  render();
  renderLangSwitcher();
  if (!helpModal.hidden) openHelp();
}

/** Localized requirement line for the tooltip and the requirements list */
function requirementText(p: Perk): string {
  if (p.ach) return t('reqText.achievement');
  if (!p.frame) return t('reqText.none');
  if (p.level > 0) return t('reqText.frameLevel', { frame: p.frame, level: p.level });
  return p.frame;
}

/* ----------------------------------------------------------------- scaling */

function fit() {
  const pad = 16;
  scale = Math.min(
    (window.innerWidth - pad) / STAGE_W,
    (window.innerHeight - pad) / STAGE_H,
    1.35,
  );
  stage.style.transform = `scale(${scale})`;
  const wrap = $('wrap');
  wrap.style.width = `${STAGE_W * scale}px`;
  wrap.style.height = `${STAGE_H * scale}px`;
}

/**
 * Desktop keeps the fixed 976×840 stage scaled to the window. Phones get a
 * normal vertical layout (see the mobile block in styles.css): the tree is
 * scaled to the screen width and the two panes are tabs — Perks / Build.
 */
function applyLayout() {
  mobile = window.matchMedia(MOBILE_QUERY).matches;
  const wrap = $('wrap');
  if (mobile) {
    stage.style.transform = '';
    wrap.style.width = '';
    wrap.style.height = '';
    treeContent.style.setProperty('zoom', String(Math.min(1, window.innerWidth / TREE_W)));
  } else {
    treeContent.style.removeProperty('zoom');
    fit();
  }
  stage.dataset.mtab = mTab;
}

/* ------------------------------------------------------------------- tree */

function buildTree() {
  treeContent.innerHTML = '';
  treeContent.style.height = '1612px';
  const frag = document.createDocumentFragment();

  (Object.keys(SECTION_LABELS) as Section[]).forEach((sec) => {
    const info = SECTION_LABELS[sec];
    const label = document.createElement('div');
    label.className = 'sec-label';
    label.dataset.sec = sec;
    label.style.top = `${info.y}px`;
    const span = document.createElement('span');
    span.textContent = t(info.key);
    label.appendChild(span);
    frag.appendChild(label);
  });

  for (const p of PERKS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'perk';
    b.dataset.id = String(p.id);
    b.style.left = `${p.x - 40}px`;
    b.style.top = `${p.y - 40}px`;
    b.setAttribute('aria-label', perkText(p.id).title);
    for (const st of ['out', 'over', 'down']) {
      const img = document.createElement('img');
      img.className = `ic ${st}`;
      img.src = asset(`icons/perks/${p.id}-${st}.png`);
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      // only the idle state loads eagerly — hover/selected states on demand
      if (st !== 'out') img.loading = 'lazy';
      b.appendChild(img);
    }
    b.addEventListener('pointerenter', (e) => queueTooltip(p, e.pointerType === 'touch', e.clientY));
    b.addEventListener('pointerleave', (e) => {
      // on touch there is no hover: keep a shown card, drop a pending one
      if (e.pointerType === 'touch') window.clearTimeout(tooltipTimer);
      else hideTooltip();
    });
    b.addEventListener('pointercancel', hideTooltip);
    b.addEventListener('click', () => onPerkClick(p));
    frag.appendChild(b);
  }
  treeContent.appendChild(frag);
}

function perkButton(id: number): HTMLElement {
  return treeContent.querySelector(`.perk[data-id="${id}"]`) as HTMLElement;
}

function onPerkClick(p: Perk) {
  // a touch long-press opened the description card — this click only closes it
  if (longPressClick) {
    longPressClick = false;
    hideTooltip();
    return;
  }
  hideTooltip();
  if (state.slots.includes(p.id)) {
    setState(L.deselectPerk(state, PERKS, p.id));
    return;
  }
  const next = L.selectPerk(state, PERKS, p.id);
  if (next === state) {
    toast(notSelectableReason(p));
    return;
  }
  setState(next);
}

/** Why a perk cannot be added right now (localized) */
function notSelectableReason(p: Perk): string {
  if (L.perkCount(state) >= L.MAX_PERKS) return t('toast.maxPerks', { max: L.MAX_PERKS });
  if (L.isBlocked(p, state, PERKS)) {
    const bf = L.battleframe(L.activeClass(state, PERKS));
    return t('toast.classBlocked', { class: bf ? bf.name : '' });
  }
  if (!L.fitsPoints(p, state, PERKS)) {
    return t('toast.notEnoughPoints', { cost: p.cost, left: L.leftPoints(state, PERKS) });
  }
  if (p.excl > 0) return t('toast.exclusive');
  return t('toast.unavailable');
}

/* ---------------------------------------------------------------- tooltip */

function queueTooltip(p: Perk, touch = false, clientY = 0) {
  window.clearTimeout(tooltipTimer);
  pendingTouch = touch;
  pendingY = clientY;
  tooltipTimer = window.setTimeout(() => showTooltip(p), TOOLTIP_DELAY);
}

function showTooltip(p: Perk) {
  const txt = perkText(p.id);
  tooltip.innerHTML = `
    <div class="tt-head">
      <span class="tt-title">${txt.title}</span>
      <span class="tt-cost" title="${t('tooltip.cost')}">${p.cost}</span>
    </div>
    <div class="tt-desc">${txt.desc}</div>
    <div class="tt-foot">
      <span class="tt-req">${t('tooltip.requires', { req: requirementText(p) })}</span>
    </div>`;
  tooltip.hidden = false;
  if (pendingTouch) longPressClick = true;
  if (mobile) {
    // the card opens on the opposite half of the screen so it never covers
    // the icon that was just pressed
    const lower = pendingY > window.innerHeight * 0.5;
    tooltip.classList.toggle('top', lower);
    tooltip.classList.toggle('bottom', !lower);
    return;
  }
  const w = 266;
  const h = tooltip.offsetHeight;
  let x = mouse.x + 14;
  let y = mouse.y + 6;
  if (x + w > STAGE_W - 8) x = mouse.x - w - 14;
  if (y + h > STAGE_H - 8) y = STAGE_H - h - 8;
  if (y < 4) y = 4;
  if (x < 4) x = 4;
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${y}px`;
}

function hideTooltip() {
  window.clearTimeout(tooltipTimer);
  tooltip.hidden = true;
}

/* ------------------------------------------------------------------ render */

function setState(next: CalcState) {
  state = next;
  hlSlot = null;
  render();
  syncUrl();
}

function syncUrl() {
  const url = new URL(window.location.href);
  url.search = L.perkCount(state) ? `?${L.genCode(state, PERKS)}` : '';
  window.history.replaceState(null, '', url.toString());
}

function render() {
  renderHeader();
  renderTree();
  renderOverview();
  renderReq();
  renderCompat();
  renderPoints();
  renderSlots();
  if (document.activeElement !== codeInput) {
    codeInput.value = L.genCode(state, PERKS);
  }
}

function renderHeader() {
  const n = L.perkCount(state);
  $('perkCount').textContent = `${n}/${L.MAX_PERKS}`;
  $('pointsUsed').textContent = String(L.usedPoints(state, PERKS));
  $('mTabBadge').textContent = `${n}/${L.MAX_PERKS}`;
}

function renderTree() {
  for (const p of PERKS) {
    const b = perkButton(p.id);
    b.classList.toggle('selected', state.slots.includes(p.id));
    b.classList.toggle('blocked', L.isDimmed(p, state, PERKS));
  }
}

function renderOverview() {
  const rows: string[] = [];
  for (let i = 0; i < L.MAX_PERKS; i++) {
    const id = state.slots[i];
    const p = id === null ? null : PERKS[id];
    rows.push(`
      <div class="ov-row${p ? '' : ' empty'}${i === hlSlot ? ' hl' : ''}" data-slot="${i}" ${p ? `data-perk="${p.id}"` : ''}>
        <span class="ov-num">${i + 1}</span>
        <span class="ov-text">${p ? perkText(p.id).desc : '—'}</span>
      </div>`);
  }
  const ov = $('overview');
  ov.classList.toggle('expanded', hlSlot !== null);
  const hint = t('ov.hint', { used: L.usedPoints(state, PERKS), max: L.MAX_POINTS });
  ov.innerHTML =
    `<div class="panel-head"><span>${t('ov.title')}</span><span class="panel-hint">${hint}</span></div>
     <div class="ov-rows">${rows.join('')}</div>`;
  ov.querySelectorAll<HTMLElement>('.ov-row[data-perk]').forEach((row) => {
    const p = PERKS[Number(row.dataset.perk)];
    const slot = Number(row.dataset.slot);
    row.addEventListener('pointerenter', (e) => queueTooltip(p, e.pointerType === 'touch', e.clientY));
    row.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'touch') window.clearTimeout(tooltipTimer);
      else hideTooltip();
    });
    // tapping a description opens the full text and lights up the matching slot
    row.addEventListener('click', () => {
      hlSlot = hlSlot === slot ? null : slot;
      render();
      document.querySelector('.slot.hl')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  });
}

function renderReq() {
  const panel = $('reqPanel');
  panel.hidden = !reqShown;
  // the requirements panel replaces the overview — never both at once
  $('overview').hidden = reqShown;
  if (!reqShown) return;

  const rows: string[] = [];
  for (let i = 0; i < L.MAX_PERKS; i++) {
    const id = state.slots[i];
    if (id === null) continue;
    const p = PERKS[id];
    // perks without any requirement (no frame, no achievement) get no row —
    // the "no requirements" line only appears when the whole list is empty
    if (!p.ach && !p.frame) continue;
    rows.push(
      `<div class="req-row">
         <span class="ov-num">${i + 1}</span>
         <span class="req-text">${requirementText(p)}</span>
       </div>`,
    );
  }
  if (!rows.length) {
    rows.push(
      `<div class="req-row empty"><span class="ov-num"></span><span class="req-text">${t('reqText.none')}</span></div>`,
    );
  }
  panel.innerHTML =
    `<div class="panel-head"><span>${t('req.title')}</span><span class="panel-hint">${t('req.hint')}</span></div>
     <div class="req-rows">${rows.join('')}</div>`;
}

function renderCompat() {
  const main = L.activeClass(state, PERKS);
  const extra = L.compatClasses(state, PERKS).filter((n) => n !== main);

  const row = $('compatRow');
  row.innerHTML = extra.length
    ? extra
        .map((n) => {
          const bf = L.battleframe(n);
          if (!bf) return '';
          return `<button class="badge-mini" type="button" data-class="${n}" title="${bf.full}">
              <img src="${asset(`icons/frames/${n}.png`)}" alt="${bf.name}" draggable="false" />
            </button>`;
        })
        .join('')
    : `<span class="compat-none">${main ? '—' : ''}</span>`;
  row.querySelectorAll<HTMLElement>('.badge-mini').forEach((b) =>
    b.addEventListener('click', openClassPicker),
  );
  row.title = main ? t('compat.none') : '';

  const wrap = $('classes');
  const bf = main ? L.battleframe(main) : undefined;
  if (!bf) {
    wrap.innerHTML = `<button class="compat-empty" id="compatEmpty" type="button">${t('compat.empty')}</button>`;
    $('compatEmpty').addEventListener('click', openClassPicker);
  } else {
    wrap.innerHTML = `<button class="badge-main" type="button" data-class="${main}" title="${bf.full}">
        <img src="${asset(`icons/frames/${main}.png`)}" alt="" draggable="false" />
        <span>${bf.name}</span>
      </button>`;
    wrap.querySelector('.badge-main')!.addEventListener('click', openClassPicker);
  }

  const lock = $<HTMLButtonElement>('lockBtn');
  lock.classList.toggle('locked', state.locked);
  lock.style.backgroundImage = `url(${asset(`icons/ui/lock-${state.locked ? 3 : main ? 2 : 1}.png`)})`;
  lock.title = state.locked ? t('lock.locked') : main ? t('lock.ready') : t('lock.none');

  renderMobileChip(main);
}

/**
 * Phone top bar: the class icon of the build. Gold = restriction (the class is
 * implied by the picked perks), red = the class lock is on. The slot is always
 * reserved so the counters don't jump when the icon appears.
 */
function renderMobileChip(main: number) {
  const chip = $('mhClass');
  const img = $<HTMLImageElement>('mhClassIcon');
  const show = main > 0;
  chip.classList.toggle('on', show);
  chip.classList.toggle('locked', show && state.locked);
  chip.classList.toggle('restrict', show && !state.locked);
  chip.setAttribute('aria-hidden', String(!show));
  if (show) {
    img.src = asset(`icons/frames/${main}${state.locked ? '-locked' : ''}.png`);
    chip.title = L.battleframe(main)?.full ?? '';
  }
}

/* --------------------------------------------------------------- panel tabs */

/** Overview / Requirements toggle — the header buttons and the phone segment */
function setPanelTab(showReq: boolean) {
  reqShown = showReq;
  $('tabOverview').classList.toggle('active', !showReq);
  $('tabReq').classList.toggle('active', showReq);
  document.querySelectorAll<HTMLElement>('#mSeg .m-seg-btn').forEach((b) =>
    b.classList.toggle('active', (b.dataset.seg === 'req') === showReq),
  );
  renderReq();
}

/** Phone tab bar: Perks (tree) / Build (side panel) */
function setMTab(tab: 'tree' | 'build') {
  mTab = tab;
  stage.dataset.mtab = tab;
  $('mTabTree').classList.toggle('active', tab === 'tree');
  $('mTabBuild').classList.toggle('active', tab === 'build');
  hideTooltip();
  closeClassPicker();
  window.scrollTo(0, 0);
}

function renderPoints() {
  const used = L.usedPoints(state, PERKS);
  const n = L.perkCount(state);
  $('pointsValue').textContent = String(used);
  $('pointsPerks').textContent = `${n}/${L.MAX_PERKS}`;
  const cells = Array.from(
    { length: L.MAX_POINTS },
    (_, i) => `<span class="cell${i < Math.min(used, L.MAX_POINTS) ? ' on' : ''}"></span>`,
  ).join('');
  $('meter').innerHTML = cells;
}

function renderSlots() {
  const wrap = $('slots');
  const cells: string[] = [];
  for (let i = 0; i < L.MAX_PERKS; i++) {
    const id = state.slots[i];
    const p = id === null ? null : PERKS[id];
    cells.push(
      p
        ? `<button class="slot filled${i === hlSlot ? ' hl' : ''}" type="button" data-slot="${i}" data-perk="${p.id}" title="${perkText(p.id).title}">
             <img src="${asset(`icons/perks/${p.id}-out.png`)}" alt="" draggable="false" />
             <span class="slot-cost">${p.cost}</span>
           </button>`
        : `<span class="slot empty"></span>`,
    );
  }
  wrap.innerHTML = cells.join('');
  wrap.querySelectorAll<HTMLElement>('.slot.filled').forEach((el) => {
    const p = PERKS[Number(el.dataset.perk)];
    el.addEventListener('pointerenter', (e) => queueTooltip(p, e.pointerType === 'touch', e.clientY));
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'touch') window.clearTimeout(tooltipTimer);
      else hideTooltip();
    });
    el.addEventListener('click', () => {
      if (longPressClick) {
        longPressClick = false;
        hideTooltip();
        return;
      }
      hideTooltip();
      setState(L.deselectPerk(state, PERKS, p.id));
    });
  });
}

/* ------------------------------------------------------------ class picker */

function openClassPicker() {
  hideTooltip();
  const rows = L.BATTLEFRAME_ROWS.map(
    (row) =>
      `<div class="cp-row">${row
        .map((n) => {
          const bf = L.battleframe(n)!;
          const active = L.activeClass(state, PERKS) === n ? ' active' : '';
          return `<button class="cp-item${active}" type="button" data-class="${n}" title="${bf.full}">
              <img src="${asset(`icons/frames/${n}.png`)}" alt="" draggable="false" />
              <span>${bf.name}</span>
            </button>`;
        })
        .join('')}</div>`,
  ).join('');
  classPicker.innerHTML = `
    <div class="cp-head">
      <span>${t('picker.title')}</span>
      <button class="cp-close" type="button" aria-label="${t('picker.close')}">×</button>
    </div>
    <div class="cp-hint">${t('picker.hint')}</div>
    <div class="cp-body">${rows}</div>`;
  classPicker.hidden = false;
  classPicker.querySelector('.cp-close')!.addEventListener('click', closeClassPicker);
  classPicker.querySelectorAll<HTMLElement>('.cp-item').forEach((b) =>
    b.addEventListener('click', () => {
      const num = Number(b.dataset.class);
      closeClassPicker();
      setState(L.chooseClass(num));
      toast(t('toast.classLocked', { class: L.battleframe(num)?.full ?? '' }));
    }),
  );
}

function closeClassPicker() {
  classPicker.hidden = true;
}

/* -------------------------------------------------------------------- help */

function openHelp() {
  hideTooltip();
  const items = Array.from({ length: 10 }, (_, i) => `<li>${t(`help.item${i + 1}`)}</li>`).join('');
  helpModal.innerHTML = `
    <div class="help-back"></div>
    <div class="help-window">
      <div class="help-head"><span>${t('help.title')}</span><button class="cp-close" type="button" aria-label="${t('help.close')}">×</button></div>
      <ol class="help-list">${items}</ol>
      <div class="help-foot">${t('help.foot')}</div>
      <div class="help-copy">© 2026 Wrexan</div>
    </div>`;
  helpModal.hidden = false;
  helpModal.querySelector('.cp-close')!.addEventListener('click', closeHelp);
  helpModal.querySelector('.help-back')!.addEventListener('click', closeHelp);
}

function closeHelp() {
  helpModal.hidden = true;
}

/* ------------------------------------------------------------------- toast */

function toast(text: string, ms = 2600) {
  if (!text) return;
  toastEl.textContent = text;
  toastEl.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, ms);
}

async function copy(text: string, okMessage: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast(okMessage);
}

/* ---------------------------------------------------------------- actions */

/** Perk list as Discord markdown — one line per perk, ready to paste */
function discordList(): string {
  const out: string[] = [];
  for (const id of state.slots) {
    if (id === null) continue;
    const txt = perkText(id);
    out.push(`**${txt.title}** — ${txt.desc}`);
  }
  return out.join('\n');
}

function applyCode(code: string) {
  const clean = code.trim().toUpperCase();
  const next = L.decodeCode(clean, PERKS);
  if (!next) {
    toast(t('toast.codeError', { code: clean }), 4000);
    setState(L.respec());
    codeInput.value = L.genCode(state, PERKS);
    return;
  }
  setState(next);
  codeInput.value = L.genCode(state, PERKS);
}

function init() {
  initLang();
  applyStaticTexts();
  renderLangSwitcher();
  applyLayout();
  window.addEventListener('resize', applyLayout);
  window.matchMedia(MOBILE_QUERY).addEventListener('change', applyLayout);
  buildTree();
  render();

  // Mouse position in stage coordinates (used to place the tooltip)
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    mouse = { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  });

  // --- tree drag-scroll (as in the original) plus the mouse wheel.
  // NOTE: no setPointerCapture here — with it the click event after pointerup
  // is dispatched to the capturing container instead of the perk button and
  // picking perks stops working. We listen on window while the button is held.
  let drag: { y: number; top: number; moved: boolean } | null = null;
  let dragEndAt = 0;

  const onDragMove = (e: PointerEvent) => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dy) > 4) {
      drag.moved = true;
      tree.classList.add('dragging');
    }
    if (drag.moved) tree.scrollTop = drag.top - dy / scale;
  };
  const onDragEnd = () => {
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('pointercancel', onDragEnd);
    if (drag?.moved) dragEndAt = performance.now();
    drag = null;
    tree.classList.remove('dragging');
  };
  tree.addEventListener('pointerdown', (e) => {
    longPressClick = false;
    if (mobile || e.pointerType === 'touch' || e.button !== 0) return; // touch: native scroll
    drag = { y: e.clientY, top: tree.scrollTop, moved: false };
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragEnd);
  });
  // a click right after a drag must not pick a perk
  tree.addEventListener(
    'click',
    (e) => {
      if (performance.now() - dragEndAt > 150) return;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );

  // --- panel tabs: header buttons (desktop) / segment in the Build tab (phone)
  $('tabOverview').addEventListener('click', () => setPanelTab(false));
  $('tabReq').addEventListener('click', () => setPanelTab(true));
  document.querySelectorAll<HTMLElement>('#mSeg .m-seg-btn').forEach((b) =>
    b.addEventListener('click', () => setPanelTab(b.dataset.seg === 'req')),
  );
  $('btnHelp').addEventListener('click', openHelp);

  // --- phone tab bar
  $('mTabTree').addEventListener('click', () => setMTab('tree'));
  $('mTabBuild').addEventListener('click', () => setMTab('build'));

  // --- language menu
  langBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = langMenu.hidden;
    langMenu.hidden = !open;
    langBtn.setAttribute('aria-expanded', String(open));
  });

  // --- class lock
  $('lockBtn').addEventListener('click', () => {
    if (!L.activeClass(state, PERKS)) {
      toast(t('toast.pickClassFirst'));
      return;
    }
    setState(L.toggleLock(state, PERKS));
  });

  // --- build code
  codeInput.addEventListener('input', () => {
    codeInput.value = codeInput.value
      .toUpperCase()
      .replace(/[^0-9A-F]/g, '')
      .slice(0, 20);
  });
  codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyCode(codeInput.value);
      codeInput.blur();
    }
  });
  $('btnApply').addEventListener('click', () => applyCode(codeInput.value));
  $('btnCopyCode').addEventListener('click', () =>
    copy(L.genCode(state, PERKS), t('toast.codeCopied')),
  );
  $('btnCopyLink').addEventListener('click', () =>
    copy(
      `${window.location.origin}${window.location.pathname}?${L.genCode(state, PERKS)}`,
      t('toast.linkCopied'),
    ),
  );
  $('btnCopyPsd').addEventListener('click', () => {
    const list = discordList();
    if (!list) {
      toast(t('toast.noPerks'));
      return;
    }
    copy(list, t('toast.bbCopied'));
  });
  $('btnRespec').addEventListener('click', () => {
    setState(L.respec());
    codeInput.value = L.genCode(state, PERKS);
  });

  // --- close popups
  document.addEventListener('pointerdown', (e) => {
    const target = e.target as HTMLElement;
    if (!classPicker.hidden && !classPicker.contains(target) && !target.closest('#classes')) {
      closeClassPicker();
    }
    if (!langMenu.hidden && !langMenu.contains(target) && !target.closest('#langBtn')) {
      closeLangMenu();
    }
    // the touch tooltip card closes on any tap outside the perk/slot rows
    if (!tooltip.hidden && !tooltip.contains(target) && !target.closest('.perk, .ov-row, .slot')) {
      hideTooltip();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeClassPicker();
      closeHelp();
      closeLangMenu();
      hideTooltip();
    }
  });

  // --- build code from the address bar (?XXXX...)
  const q = window.location.search.slice(1).trim();
  if (/^[0-9a-fA-F]{20}$/.test(q)) {
    applyCode(q);
  }
}

init();
// the first frame is rendered — reveal the app (index.html keeps #wrap hidden
// until body.ready so a slow load shows only the background, never raw text)
document.body.classList.add('ready');

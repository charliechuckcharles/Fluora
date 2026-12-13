/* Reference templates: a picture to find your way by, such as an anatomy drawing of the brain or a
   cross-section of the gut, with your own images laid over it (see-through) or next to it.
   Add a picture with the button, by dropping a file, or by copying it in a web browser and
   pasting here (⌘V). Then drag images or snaps from the list on the left onto it. Each picture
   and how its images are laid out are saved in the project's references/ folder. */
'use strict';

const REF = { list: [], cur: null, sel: null, loaded: false, show: 'good', q: '', view: null };
let refSaveTimer;

const refCur = () => REF.list.find(r => r.id === REF.cur);
const refItem = id => (refCur()?.items || []).find(i => i.id === id);
const refSrc = it => it.snap ? snapUrl(SNAPS.list.find(x => x.id === it.snap) || { file: '' }) : imgUrl(it.slice, 'merged');
const refLabel = it => {
  if (it.snap) { const x = SNAPS.list.find(x => x.id === it.snap); return x ? `Snap · ${slideName(x.slide)} · IM${pad(x.im)}` : 'Snap'; }
  const s = sliceById(it.slice);
  return s ? sliceLabel(s) : it.slice;
};

async function loadReferences() {
  try { REF.list = (await api('/api/references')).refs || []; } catch (e) { console.warn('References not loaded', e); }
  REF.loaded = true;
  if (!refCur()) REF.cur = REF.list[0]?.id || null;
}

function saveRef(now = false) {
  const r = refCur();
  if (!r) return;
  clearTimeout(refSaveTimer);
  const go = () => api('/api/references', { action: 'save', id: r.id, items: r.items, name: r.name })
    .catch(e => toast(`<span class="err">Couldn’t save the reference: ${esc(e.message)}</span>`, 6000));
  if (now) go(); else refSaveTimer = setTimeout(go, 400);
}

// ---------------------------------------------------------------- drawing

async function renderReference() {
  const el = $('#reference');
  if (!REF.loaded) { el.innerHTML = '<div class="empty"><div>Loading…</div></div>'; await loadReferences(); }
  const r = refCur();
  el.innerHTML = `<aside class="ref-side">
      <h4>Reference pictures</h4>
      <button class="primary ref-add" data-act="ref-add">＋ Add a picture</button>
      <input type="file" id="ref-file" accept="image/*" hidden>
      <p class="fine">An anatomy drawing or diagram to find your way by. Add one with the button, drop a file here, or copy a picture in your web browser and press <kbd>⌘V</kbd>.</p>
      <div class="ref-list">${REF.list.map(x => `<div class="ref-row ${x.id === REF.cur ? 'on' : ''}" data-act="ref-pick" data-id="${x.id}">
          <img src="/ref/${encodeURIComponent(x.file)}" alt="" draggable="false">
          <span>${esc(x.name)}<em>${(x.items || []).length} on it</em></span>
          <button class="ghost" data-act="ref-rename" data-id="${x.id}" title="Rename">✎</button>
          <button class="ghost" data-act="ref-del" data-id="${x.id}" title="Remove this picture">✕</button></div>`).join('')}</div>
      <h4 class="ref-yours">Your images <span class="fine">drag onto the picture</span></h4>
      <div class="seg ref-seg">${['good', 'ok', 'all', 'snaps'].map(k => `<button class="${REF.show === k ? 'on' : ''}" data-act="ref-show" data-v="${k}">${{ good: '✓ Good', ok: '~ Okay', all: 'All', snaps: 'Snaps' }[k]}</button>`).join('')}</div>
      <input type="search" class="tray-q" data-in="ref-q" placeholder="Slide number, e.g. 22" value="${esc(REF.q)}">
      <div class="tray-list" id="ref-tray">${refTray()}</div>
    </aside>
    <div class="ref-stage" id="ref-stage">${r ? `
      <div class="ref-world" id="ref-world"><img class="ref-base" src="/ref/${encodeURIComponent(r.file)}" alt="" draggable="false" style="width:${r.w}px;height:${r.h}px">
        ${(r.items || []).map(refItemHtml).join('')}</div>
      <div class="ref-tools glass" id="ref-tools">${refToolsHtml()}</div>
      <div class="ref-zoom glass"><button data-act="ref-fit" title="Fit the picture">Fit</button><button data-act="ref-zoom" data-k="1.25" title="Zoom in">+</button><button data-act="ref-zoom" data-k="0.8" title="Zoom out">−</button></div>
      <div class="bhint glass">Saves by itself · Drag an image to move it · Corner to resize · Top dot to turn · Scroll to zoom · Drag empty space to move around · Double-click an image to open it</div>`
    : `<div class="empty"><div><div class="big">No reference pictures yet</div>
        <div>Add an anatomy picture (for example a brain map, or a cross-section of the gut) with <b>＋ Add a picture</b>, by dropping a file here, or by copying a picture in your web browser and pressing <kbd>⌘V</kbd>. Then drag your images onto it.</div></div></div>`}
    </div>`;
  if (r) {
    if (!REF.view || REF.view.id !== r.id) refFit(); else refApplyView();
  }
  bindReference();
}

function refItemHtml(it) {
  const on = REF.sel === it.id;
  return `<div class="ref-item ${on ? 'on' : ''}" data-item="${it.id}" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;opacity:${it.opacity};transform:rotate(${it.angle || 0}deg)" title="${esc(refLabel(it))}">
    <img src="${refSrc(it)}" alt="" draggable="false">
    ${on ? '<i class="ref-h ref-rot" data-h="rot" title="Drag to turn"></i><i class="ref-h ref-size" data-h="size" title="Drag to resize"></i>' : ''}</div>`;
}

function refToolsHtml() {
  const it = REF.sel && refItem(REF.sel);
  if (!it) return '<span class="fine">Click an image on the picture to change how see-through it is, turn it, or remove it.</span>';
  return `<b>${esc(refLabel(it))}</b>
    <label>See-through <input type="range" min="0.1" max="1" step="0.05" value="${it.opacity}" data-in="ref-opacity"><span class="mono" id="ref-op">${Math.round((1 - it.opacity) * 100)}%</span></label>
    <label>Turn <input type="range" min="-180" max="180" step="1" value="${it.angle || 0}" data-in="ref-angle"><span class="mono" id="ref-an">${Math.round(it.angle || 0)}°</span></label>
    <button class="ghost" data-act="ref-front" title="Put it on top of the other images">To front</button>
    <button class="ghost" data-act="ref-open" title="Open this image in the viewer">Open</button>
    <button class="ghost" data-act="ref-remove" title="Take it off the picture (Delete)">Remove</button>`;
}

function refTray() {
  const q = REF.q.trim().replace(/^sl\s*/i, '').replace(/^0+(?=\d)/, '');
  if (REF.show === 'snaps') {
    const list = [...SNAPS.list].filter(x => !q || String(x.slide) === q).sort((a, b) => b.created - a.created);
    if (!list.length) return `<p class="note">No snaps${q ? ' of that slide' : ''} yet.</p>`;
    return list.map(x => `<div class="tray-item" draggable="true" data-rsnap="${x.id}" title="Drag onto the picture">
      <img src="${snapThumb(x)}" alt="" loading="lazy" draggable="false">
      <div><b>${slideName(x.slide)} · IM${pad(x.im)}</b><span>${esc(chanLabel(x.channel))}${x.widthUm ? ' · ' + fmtUm(x.widthUm) : ''}</span></div></div>`).join('');
  }
  const list = S.data.slices.filter(s => (REF.show === 'all' || markOf(s.id).status === REF.show) && (!q || String(s.slide) === q));
  if (!list.length) return `<p class="note">No ${{ good: 'good', ok: 'okay', all: '' }[REF.show]} images${q ? ' on that slide' : ''}${REF.show === 'all' ? '' : ' yet'}.</p>`;
  return list.slice(0, 400).map(s => `<div class="tray-item" draggable="true" data-rslice="${s.id}" title="Drag onto the picture">
      <img src="${imgUrl(s.id, 'thumb')}" alt="" loading="lazy" draggable="false">
      <div><b>${sliceLabel(s)}</b><span>${esc(sliceMeta(s))}</span></div></div>`).join('');
}

// ---------------------------------------------------------------- view (pan and zoom)

function refFit() {
  const r = refCur(), st = $('#ref-stage');
  if (!r || !st) return;
  // room for the toolbar above and the hints below
  const top = 76, bottom = 56, k = Math.min((st.clientWidth - 60) / r.w, (st.clientHeight - top - bottom) / r.h);
  REF.view = { id: r.id, k, x: (st.clientWidth - r.w * k) / 2, y: top + (st.clientHeight - top - bottom - r.h * k) / 2 };
  refApplyView();
}
function refApplyView() {
  const w = $('#ref-world'), v = REF.view;
  if (w && v) w.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.k})`;
}
function refZoomAt(f, mx, my) {
  const v = REF.view;
  if (!v) return;
  const k = Math.min(Math.max(v.k * f, 0.02), 20);
  v.x = mx - (mx - v.x) * k / v.k; v.y = my - (my - v.y) * k / v.k; v.k = k;
  refApplyView();
}
// a point on screen → a point on the reference picture (its own pixels)
function refPoint(e) {
  const st = $('#ref-stage').getBoundingClientRect(), v = REF.view;
  return [(e.clientX - st.left - v.x) / v.k, (e.clientY - st.top - v.y) / v.k];
}

function refRedrawItems() {
  const r = refCur(), w = $('#ref-world');
  if (!r || !w) return;
  w.querySelectorAll('.ref-item').forEach(n => n.remove());
  w.insertAdjacentHTML('beforeend', (r.items || []).map(refItemHtml).join(''));
  const t = $('#ref-tools');
  if (t) t.innerHTML = refToolsHtml();
}
function refSelect(id) {
  if (REF.sel === id) return;
  REF.sel = id;
  refRedrawItems();
}

// ---------------------------------------------------------------- adding things

async function addReferenceFile(file) {
  if (!file || !/^image\//.test(file.type)) { toast('That isn’t a picture. Use a PNG, JPEG, WebP, GIF or SVG.', 5000); return; }
  if (file.size > 40e6) { toast('That picture is over 40 MB. Use a smaller one.', 5000); return; }
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' }[file.type];
  if (!ext) { toast('Fluora can’t use that kind of picture. Use a PNG, JPEG, WebP, GIF or SVG.', 5000); return; }
  toast('<span class="spin"></span>Adding the picture…', 0);
  try {
    const url = URL.createObjectURL(file);
    const size = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok([i.naturalWidth || 800, i.naturalHeight || 600]); i.onerror = bad; i.src = url; });
    URL.revokeObjectURL(url);
    const data = await new Promise((ok, bad) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = bad; fr.readAsDataURL(file); });
    const name = (file.name && !/^image\.\w+$/i.test(file.name) ? file.name.replace(/\.[^.]+$/, '') : '') || `Reference ${REF.list.length + 1}`;
    const j = await api('/api/references', { action: 'add', name, ext, data, w: size[0], h: size[1] });
    REF.list = j.refs;
    REF.cur = REF.list[REF.list.length - 1].id;
    REF.sel = null; REF.view = null;
    toast('Added. Now drag your images onto it.', 4000);
    renderReference();
  } catch (e) {
    toast(`<span class="err">Couldn’t add the picture: ${esc(e.message || 'it didn’t load')}</span>`, 7000);
  }
}

function addRefItem(kind, id, px, py) {
  const r = refCur();
  if (!r) { toast('Add a reference picture first.', 4000); return; }
  const w = Math.round(Math.max(r.w, r.h) * 0.35);
  let aspect = 0.75;
  if (kind === 'slice') {
    const [sw, sh] = sliceById(id) ? shownSize(sliceById(id)) : [4, 3];
    aspect = sh / sw;
  } else {
    const x = SNAPS.list.find(x => x.id === id);
    if (x?.width) aspect = x.height / x.width;
  }
  const it = { id: uid('ri'), [kind]: id, x: Math.round(px - w / 2), y: Math.round(py - w * aspect / 2), w, angle: 0, opacity: 0.6 };
  r.items = [...(r.items || []), it];
  REF.sel = it.id;
  refRedrawItems();
  saveRef();
}

// ---------------------------------------------------------------- mouse and keys

function bindReference() {
  const fileIn = $('#ref-file');
  if (fileIn) fileIn.onchange = () => { addReferenceFile(fileIn.files[0]); fileIn.value = ''; };
  const side = $('#reference .ref-side');
  side.ondragstart = e => {
    const t = e.target.closest('[data-rslice], [data-rsnap]');
    if (!t) return;
    e.dataTransfer.setData('text/x-fluora', t.dataset.rslice ? `slice:${t.dataset.rslice}` : `snap:${t.dataset.rsnap}`);
    e.dataTransfer.effectAllowed = 'copy';
  };
  const st = $('#ref-stage');
  // dropping: one of your images onto the picture, or a picture file to add as a reference
  st.ondragover = e => { e.preventDefault(); st.classList.add('drop'); };
  st.ondragleave = () => st.classList.remove('drop');
  st.ondrop = e => {
    e.preventDefault(); st.classList.remove('drop');
    const mine = e.dataTransfer.getData('text/x-fluora');
    if (mine) {
      if (!REF.view) return;
      const [px, py] = refPoint(e), [kind, id] = mine.split(':');
      addRefItem(kind, id, px, py);
      return;
    }
    const f = [...(e.dataTransfer.files || [])].find(f => /^image\//.test(f.type));
    if (f) addReferenceFile(f);
    else if (e.dataTransfer.types.includes('text/uri-list')) toast('To use a picture from a web page: right-click it, choose <b>Copy Image</b>, then press <kbd>⌘V</kbd> here.', 8000);
  };
  side.ondragover = e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); };
  side.ondrop = e => { const f = [...(e.dataTransfer.files || [])].find(f => /^image\//.test(f.type)); if (f) { e.preventDefault(); addReferenceFile(f); } };
  if (!refCur()) return;
  st.onwheel = e => {
    e.preventDefault();
    const b = st.getBoundingClientRect();
    refZoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - b.left, e.clientY - b.top);
  };
  st.ondblclick = e => { const n = e.target.closest('.ref-item'); if (n) refOpen(n.dataset.item); };
  st.onmousedown = e => {
    if (e.button !== 0 || e.target.closest('.ref-tools, .ref-zoom, .bhint')) return;
    const node = e.target.closest('.ref-item'), handle = e.target.dataset.h;
    const [sx, sy] = refPoint(e);
    if (!node) {
      // empty space: deselect and move around
      if (REF.sel) refSelect(null);
      const v = REF.view, ox = e.clientX - v.x, oy = e.clientY - v.y;
      st.classList.add('drag');
      const move = ev => { v.x = ev.clientX - ox; v.y = ev.clientY - oy; refApplyView(); };
      const up = () => { st.classList.remove('drag'); removeEventListener('mousemove', move); removeEventListener('mouseup', up); };
      addEventListener('mousemove', move); addEventListener('mouseup', up);
      return;
    }
    e.preventDefault();
    const id = node.dataset.item;
    refSelect(id);
    const it = refItem(id), el = $(`#ref-world [data-item="${id}"]`);
    const h = el.offsetHeight, cx = it.x + it.w / 2, cy = it.y + h / 2;
    const start = { x: it.x, y: it.y, w: it.w, angle: it.angle || 0, d: Math.hypot(sx - cx, sy - cy) || 1, a: Math.atan2(sy - cy, sx - cx) };
    const move = ev => {
      const [px, py] = refPoint(ev);
      if (handle === 'size') {
        // keep the centre where it is; grow or shrink with the distance from it
        const w = Math.max(20, start.w * Math.hypot(px - cx, py - cy) / start.d);
        const nh = h * w / start.w;
        Object.assign(it, { w: Math.round(w), x: Math.round(cx - w / 2), y: Math.round(cy - nh / 2) });
        el.style.left = `${it.x}px`; el.style.top = `${it.y}px`; el.style.width = `${it.w}px`;
      } else if (handle === 'rot') {
        let a = start.angle + (Math.atan2(py - cy, px - cx) - start.a) * 180 / Math.PI;
        a = ((a + 540) % 360) - 180;
        if (ev.shiftKey) a = Math.round(a / 15) * 15;
        it.angle = Math.round(a * 10) / 10;
        el.style.transform = `rotate(${it.angle}deg)`;
        const r = $('[data-in="ref-angle"]'); if (r) { r.value = it.angle; $('#ref-an').textContent = `${Math.round(it.angle)}°`; }
      } else {
        it.x = Math.round(start.x + px - sx); it.y = Math.round(start.y + py - sy);
        el.style.left = `${it.x}px`; el.style.top = `${it.y}px`;
      }
    };
    const up = () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); saveRef(); };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
  };
}

function refOpen(itemId) {
  const it = refItem(itemId);
  if (!it) return;
  if (it.snap) { const x = SNAPS.list.find(x => x.id === it.snap); if (x && typeof goToSource === 'function') goToSource(x); return; }
  if (!sliceById(it.slice)) return;
  showTab('slides');
  openViewer(it.slice, [it.slice]);
}

Object.assign(ACT, {
  'ref-add': () => $('#ref-file')?.click(),
  'ref-pick': el => { if (el.dataset.id !== REF.cur) { REF.cur = el.dataset.id; REF.sel = null; REF.view = null; renderReference(); } },
  // renamed in place: the name turns into a text box; Enter or clicking away saves, Esc doesn't
  'ref-rename': el => {
    const r = REF.list.find(x => x.id === el.dataset.id), span = el.closest('.ref-row')?.querySelector('span');
    if (!r || !span) return;
    span.innerHTML = `<input class="ref-name" value="${esc(r.name)}" spellcheck="false" aria-label="Name for this reference picture">`;
    const inp = span.querySelector('input');
    inp.onclick = e => e.stopPropagation();
    inp.focus(); inp.select();
    let done = false;
    const finish = keep => {
      if (done) return; done = true;
      const name = inp.value.trim();
      if (keep && name && name !== r.name) {
        r.name = name;
        api('/api/references', { action: 'save', id: r.id, name }).catch(e => alert(e.message));
      }
      renderReference();
    };
    inp.onkeydown = e => { if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') { e.stopPropagation(); finish(false); } };
    inp.onblur = () => finish(true);
  },
  'ref-del': async el => {
    const r = REF.list.find(x => x.id === el.dataset.id);
    if (!r || !confirm(`Remove the reference picture “${r.name}”? Your images aren’t affected.`)) return;
    try { REF.list = (await api('/api/references', { action: 'delete', id: r.id })).refs; } catch (e) { alert(e.message); return; }
    if (REF.cur === r.id) { REF.cur = REF.list[0]?.id || null; REF.sel = null; REF.view = null; }
    renderReference();
  },
  'ref-show': el => { REF.show = el.dataset.v; renderReference(); },
  'ref-fit': () => refFit(),
  'ref-zoom': el => { const st = $('#ref-stage'); refZoomAt(+el.dataset.k, st.clientWidth / 2, st.clientHeight / 2); },
  'ref-front': () => {
    const r = refCur(), it = refItem(REF.sel);
    if (!it) return;
    r.items = [...r.items.filter(i => i !== it), it];
    refRedrawItems(); saveRef();
  },
  'ref-remove': () => {
    const r = refCur();
    if (!r || !REF.sel) return;
    r.items = r.items.filter(i => i.id !== REF.sel);
    REF.sel = null;
    refRedrawItems(); saveRef();
  },
  'ref-open': () => REF.sel && refOpen(REF.sel),
});

document.addEventListener('input', e => {
  if (S.tab !== 'reference') return;
  const k = e.target.dataset?.in, it = REF.sel && refItem(REF.sel), el = it && $(`#ref-world [data-item="${it.id}"]`);
  if (k === 'ref-q') { REF.q = e.target.value; $('#ref-tray').innerHTML = refTray(); return; }
  if (!el) return;
  if (k === 'ref-opacity') { it.opacity = +e.target.value; el.style.opacity = it.opacity; $('#ref-op').textContent = `${Math.round((1 - it.opacity) * 100)}%`; saveRef(); }
  if (k === 'ref-angle') { it.angle = +e.target.value; el.style.transform = `rotate(${it.angle}deg)`; $('#ref-an').textContent = `${Math.round(it.angle)}°`; saveRef(); }
});

document.addEventListener('keydown', e => {
  if (S.tab !== 'reference' || S.v.open || !$('#modal').hidden || e.target.matches?.('input, textarea')) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && REF.sel) { e.preventDefault(); ACT['ref-remove'](); }
  else if (e.key === 'Escape' && REF.sel) refSelect(null);
});

// Pasting a picture copied in a web browser (or anywhere) adds it as a reference
document.addEventListener('paste', e => {
  if (S.tab !== 'reference' || e.target.matches?.('input, textarea')) return;
  const f = [...(e.clipboardData?.files || [])].find(f => /^image\//.test(f.type))
    || [...(e.clipboardData?.items || [])].find(i => /^image\//.test(i.type))?.getAsFile();
  if (f) { e.preventDefault(); addReferenceFile(f); }
  else toast('Nothing to paste: copy a picture first (in a web browser, right-click it and choose <b>Copy Image</b>).', 6000);
});
addEventListener('resize', () => { if (S.tab === 'reference' && REF.view) refApplyView(); });

'use strict';

// The token lives only in this tab's memory. All authenticated requests go to GitHub.
const API = 'https://api.github.com/repos/mandybwong-commits/mandybea-portfolio/contents/';
const BRANCH = 'main';
const byId = (id) => document.getElementById(id);
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; };
let token = '', data = null, sourceSha = '', selected = 0, dirty = false, busy = false, drag = null;
const staged = new Map();

function message(text, error = false) { const node = byId('status'); node.textContent = text; node.className = error ? 'error' : ''; }
function setBusy(value) { busy = value; for (const control of document.querySelectorAll('button, input, textarea, select')) control.disabled = value; }
function markDirty() { dirty = true; byId('publish').textContent = 'Publish changes •'; }
function bytesToBase64(bytes) { let binary = ''; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(binary); }
function encode(text) { return bytesToBase64(new TextEncoder().encode(text)); }
function decode(encoded) { const binary = atob(encoded.replace(/\s/g, '')); return new TextDecoder().decode(Uint8Array.from(binary, c => c.charCodeAt(0))); }
function parseContent(text) { const match = text.match(/^\s*window\.PORTFOLIO\s*=\s*([\s\S]*);\s*$/); if (!match) throw new Error('The portfolio data is not in the expected format.'); const parsed = JSON.parse(match[1]); if (!Array.isArray(parsed.projects)) throw new Error('The portfolio project list is missing.'); return parsed; }
async function request(path, options = {}) {
  const response = await fetch(API + path, { ...options, headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) { if (response.status === 401) throw new Error('GitHub did not accept that token. Check it and try again.'); if (response.status === 403) throw new Error('GitHub denied access. Check that the token can access this repository and has Contents: read and write.'); if (response.status === 409 || response.status === 422) throw new Error('The portfolio changed on GitHub. Your changes have not been published. Copy any edits you need, disconnect, and reconnect to load the latest version.'); throw new Error(result.message || `GitHub returned ${response.status}.`); }
  return result;
}
async function currentContent() { return request(`content.js?ref=${BRANCH}`); }
function previewUrl(src) { if (src?.startsWith('pending:')) return staged.get(src)?.preview || ''; if (!src || !/^(assets\/|https:\/\/)/i.test(src)) return ''; return src.startsWith('assets/') ? `../${src}` : src; }
function validSrc(src) { return typeof src === 'string' && /^(assets\/[a-zA-Z0-9._/-]+|https:\/\/\S+)$/i.test(src) && !src.includes('..'); }
function cleanFilename(name) { const parts = name.toLowerCase().match(/\.([a-z0-9]+)$/); return parts ? parts[1] : ''; }
function stageFile(file, callback) {
  if (!file) return;
  const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' };
  if (!extensions[file.type] || !['jpg','jpeg','png','gif','webp','avif'].includes(cleanFilename(file.name))) { message('Choose a JPEG, PNG, GIF, WebP, or AVIF image.', true); return; }
  if (file.size > 10 * 1024 * 1024) { message('Choose an image smaller than 10 MB.', true); return; }
  const id = `pending:${crypto.randomUUID()}`; staged.set(id, { file, ext: extensions[file.type], preview: URL.createObjectURL(file) }); callback(id); markDirty(); render(); message('Image added to your draft. Publish to save it.');
}
function filePicker(label, callback) { const wrap = el('label', 'file-label', label); const input = el('input'); input.type = 'file'; input.accept = 'image/jpeg,image/png,image/gif,image/webp,image/avif'; input.addEventListener('change', () => stageFile(input.files[0], callback)); wrap.append(input); return wrap; }
function button(text, action, className = '', label = '') { const b = el('button', className, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', action); return b; }
function field(label, value, callback, options = {}) { const wrap = el('div', `field${options.full ? ' full' : ''}`); const input = el(options.multiline ? 'textarea' : 'input'); const id = `field-${crypto.randomUUID()}`; input.id = id; input.value = value || ''; if (options.placeholder) input.placeholder = options.placeholder; const l = el('label', '', label); l.htmlFor = id; input.addEventListener('input', () => { callback(input.value); markDirty(); if (options.updateList) renderList(); }); wrap.append(l, input); return wrap; }
function mediaWidth(item) { return Number.isFinite(item.widthPercent) && item.widthPercent >= 20 && item.widthPercent <= 100 ? item.widthPercent : ({ full: 100, half: 50, third: 100 / 3 }[item.size] || 50); }
function sizeField(item, refresh) {
  const wrap = el('div', 'field size-field'), select = el('select'); select.id = `field-${crypto.randomUUID()}`;
  const label = el('label', '', 'Display width'); label.htmlFor = select.id;
  for (const [value, text] of [['full', 'Full width'], ['half', 'Half width'], ['third', 'One-third width'], ['custom', 'Custom width']]) { const option = el('option', '', text); option.value = value; select.append(option); }
  const range = el('input', 'size-range'); range.type = 'range'; range.min = '20'; range.max = '100'; range.step = '1'; range.setAttribute('aria-label', 'Adjust width');
  const value = el('span', 'size-value');
  const sync = () => { select.value = Number.isFinite(item.widthPercent) ? 'custom' : item.size; range.value = String(Math.round(mediaWidth(item))); value.textContent = `${Math.round(mediaWidth(item))}%`; };
  select.addEventListener('change', () => { if (select.value === 'custom') item.widthPercent = Math.round(mediaWidth(item)); else { item.size = select.value; delete item.widthPercent; } markDirty(); refresh(); });
  range.addEventListener('input', () => { item.widthPercent = Number(range.value); markDirty(); refresh(); });
  const slider = el('div', 'size-slider'); slider.append(range, value); wrap.append(label, select, slider); sync(); return { wrap, sync };
}
function move(list, from, to) { if (to < 0 || to >= list.length || from === to) return; const [item] = list.splice(from, 1); list.splice(to, 0, item); }
function arrows(list, index, onMove, name) { const box = el('div', 'arrows'); box.append(button('↑', () => onMove(index, index - 1), '', `Move ${name} up`), button('↓', () => onMove(index, index + 1), '', `Move ${name} down`)); return box; }
function enableDrag(node, type, index, onMove) { node.draggable = true; node.addEventListener('dragstart', (event) => { drag = { type, index }; node.classList.add('dragging'); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)); }); node.addEventListener('dragend', () => { drag = null; node.classList.remove('dragging'); }); node.addEventListener('dragover', (event) => { if (drag?.type === type) event.preventDefault(); }); node.addEventListener('drop', (event) => { event.preventDefault(); if (drag?.type === type) onMove(drag.index, index); drag = null; }); }
function renderList() {
  const list = byId('project-list'); list.replaceChildren(); byId('project-count').textContent = `(${data.projects.length})`;
  data.projects.forEach((p, i) => {
    const row = el('div', `project-row${i === selected ? ' selected' : ''}`), grip = el('span', 'grip', '⠿'); grip.setAttribute('aria-hidden', 'true');
    const select = button('', () => { selected = i; render(); }, 'project-select'); select.setAttribute('aria-pressed', String(i === selected));
    if (previewUrl(p.cover)) { const image = el('img'); image.src = previewUrl(p.cover); image.alt = ''; select.append(image); }
    select.append(el('span', '', p.title || 'Untitled project'));
    const reorder = (from, to) => { if (to < 0 || to >= data.projects.length) return; const current = data.projects[selected]; move(data.projects, from, to); selected = data.projects.indexOf(current); markDirty(); render(); };
    row.append(grip, select, arrows(data.projects, i, reorder, p.title || 'project')); enableDrag(row, 'project', i, reorder); list.append(row);
  });
}
function renderEditor() {
  const panel = byId('project-editor'); panel.replaceChildren(); const p = data.projects[selected];
  if (!p) { panel.append(el('p', '', 'Add a project to get started.')); return; }
  const heading = el('div', 'editor-heading'), title = el('div'); title.append(el('span', 'eyebrow', 'EDIT PROJECT'), el('h3', '', p.title || 'Untitled project')); heading.append(title, button('Remove project', () => { if (!confirm(`Remove “${p.title || 'Untitled project'}” from the portfolio? The uploaded files will stay in GitHub.`)) return; data.projects.splice(selected, 1); selected = Math.max(0, Math.min(selected, data.projects.length - 1)); markDirty(); render(); }, 'danger')); panel.append(heading);
  const fields = el('div', 'fields');
  fields.append(field('Project title', p.title, value => p.title = value, { updateList: true }), field('Subtitle on the main page', p.sub, value => p.sub = value), field('Project page heading', p.heading, value => p.heading = value, { full: true, multiline: true }), field('Project description', p.description, value => p.description = value, { full: true, multiline: true }), field('Role', p.role, value => p.role = value, { full: true }));
  const cover = el('div', 'field full'), coverLabel = el('label', '', 'Cover image'); cover.append(coverLabel); const image = el('img', 'cover-preview'); image.alt = 'Current cover'; if (previewUrl(p.cover)) image.src = previewUrl(p.cover); cover.append(image, filePicker('Choose a new cover', value => p.cover = value), el('p', 'hint', 'JPEG, PNG, GIF, WebP, or AVIF; up to 10 MB.'));
  fields.append(cover); panel.append(fields);
  const sectionsTitle = el('div', 'section-title'); sectionsTitle.append(el('h3', '', 'Text sections'), button('Add text section', () => { p.sections.push(['', '']); markDirty(); render(); })); panel.append(sectionsTitle, el('p', 'hint', 'Optional headings and text shown before the project media.'));
  p.sections.forEach((pair, i) => { const box = el('div', 'copy-section'), top = el('div', 'item-top'); top.append(el('strong', '', `Section ${i + 1}`), button('Remove', () => { p.sections.splice(i, 1); markDirty(); render(); }, 'remove')); const t = field('Heading', pair[0], value => pair[0] = value); const d = field('Text', pair[1], value => pair[1] = value, { multiline: true }); box.append(top, t, d); panel.append(box); });
  const galleryTitle = el('div', 'section-title'); galleryTitle.append(el('h3', '', 'Project media'), button('Add video link', () => { p.gallery.push({ type: 'video', src: '', size: p.gallery.length ? 'half' : 'full' }); markDirty(); render(); })); panel.append(galleryTitle, el('p', 'hint', 'Drag the handle on a preview to resize it. Use the arrows below to rearrange media. On phones, media fills the screen width.'));
  panel.append(filePicker('Add an image', value => p.gallery.push({ type: 'image', src: value, size: p.gallery.length ? 'half' : 'full' })));
  const preview = el('div', 'layout-preview'); preview.setAttribute('aria-label', 'Project media layout preview');
  const previews = [], sizeControls = [];
  const refreshSizes = () => { previews.forEach(({ tile, text }, i) => { const width = mediaWidth(p.gallery[i]); tile.style.width = `calc(${width}% - ${12 * (1 - width / 100)}px)`; text.textContent = `${Math.round(width)}%`; }); sizeControls.forEach(control => control.sync()); };
  p.gallery.forEach((item, i) => {
    const tile = el('div', 'layout-tile'), visual = el('div', 'layout-visual'), caption = el('div', 'layout-caption');
    const src = item.type === 'image' ? item.src : item.poster;
    if (previewUrl(src)) { const img = el('img'); img.alt = ''; img.src = previewUrl(src); visual.append(img); }
    else visual.append(el('span', '', item.type === 'video' ? '▶ Video' : 'Image'));
    const text = el('span'), handle = button('↔', () => {}, 'resize-handle', `Resize media ${i + 1}`);
    handle.title = 'Drag left or right to resize';
    handle.addEventListener('pointerdown', event => { if (event.button !== 0) return; event.preventDefault(); event.stopPropagation(); const startX = event.clientX, startWidth = mediaWidth(item), available = preview.getBoundingClientRect().width + 12; handle.setPointerCapture(event.pointerId);
      const resize = moveEvent => { item.widthPercent = Math.max(20, Math.min(100, Math.round(startWidth + (moveEvent.clientX - startX) / available * 100))); markDirty(); refreshSizes(); };
      const finish = () => { handle.removeEventListener('pointermove', resize); handle.removeEventListener('pointerup', finish); handle.removeEventListener('pointercancel', finish); };
      handle.addEventListener('pointermove', resize); handle.addEventListener('pointerup', finish); handle.addEventListener('pointercancel', finish);
    });
    handle.addEventListener('keydown', event => { if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return; event.preventDefault(); item.widthPercent = Math.max(20, Math.min(100, Math.round(mediaWidth(item)) + (event.key === 'ArrowLeft' ? -1 : 1))); markDirty(); refreshSizes(); });
    caption.append(el('span', '', item.label || `${item.type === 'video' ? 'Video' : 'Image'} ${i + 1}`), text); tile.append(visual, caption, handle); preview.append(tile); previews.push({ tile, text });
  });
  if (p.gallery.length) panel.append(el('h4', 'preview-heading', 'Layout preview'), preview);
  p.gallery.forEach((item, i) => {
    const box = el('div', 'gallery-item'), top = el('div', 'item-top'), grip = el('span', 'grip', '⠿'); grip.setAttribute('aria-hidden', 'true');
    const reorder = (from, to) => { if (to < 0 || to >= p.gallery.length) return; move(p.gallery, from, to); markDirty(); render(); };
    top.append(grip, el('strong', '', item.label || `${item.type === 'video' ? 'Video' : 'Image'} ${i + 1}`), arrows(p.gallery, i, reorder, `media ${i + 1}`), button('Remove', () => { p.gallery.splice(i, 1); markDirty(); render(); }, 'remove'));
    const grid = el('div', 'item-grid'), thumb = el('div');
    if (item.type === 'image' || item.poster) { const img = el('img', 'item-preview'); img.alt = ''; const src = item.type === 'image' ? item.src : item.poster; if (previewUrl(src)) img.src = previewUrl(src); thumb.append(img); } else { thumb.append(el('div', 'item-preview', '▶ Video')); }
    const info = el('div'), sizeControl = sizeField(item, refreshSizes); sizeControls.push(sizeControl); info.append(field('Label for the editor (optional)', item.label, value => item.label = value), sizeControl.wrap); if (item.type === 'video') info.append(field('Vimeo or direct video URL', item.src, value => item.src = value, { placeholder: 'https://vimeo.com/123456789' })); else info.append(filePicker('Replace image', value => item.src = value));
    grid.append(thumb, info); box.append(top, grid); enableDrag(box, 'media', i, reorder); panel.append(box);
  });
  refreshSizes();
}
function render() { renderList(); renderEditor(); }

byId('connect-form').addEventListener('submit', async (event) => {
  event.preventDefault(); token = byId('token').value.trim(); if (!token) return; setBusy(true); message('Connecting to GitHub…');
  try { const file = await currentContent(); data = parseContent(decode(file.content)); sourceSha = file.sha; for (const p of data.projects) { p.sections ||= []; p.gallery ||= []; p.gallery.forEach((item, i) => { if (!['full', 'half', 'third'].includes(item.size)) item.size = i === 0 ? 'full' : 'half'; }); } byId('token').value = ''; byId('connect').hidden = true; byId('workspace').hidden = false; selected = 0; dirty = false; render(); message('Connected. Your edits remain a draft until you publish.'); }
  catch (error) { token = ''; byId('token').value = ''; message(error.message, true); }
  finally { setBusy(false); }
});
byId('disconnect').addEventListener('click', () => { if (dirty && !confirm('Discard unpublished changes and disconnect?')) return; token = ''; data = null; sourceSha = ''; dirty = false; for (const item of staged.values()) URL.revokeObjectURL(item.preview); staged.clear(); byId('workspace').hidden = true; byId('connect').hidden = false; byId('token').value = ''; byId('publish').textContent = 'Publish changes'; message('Disconnected.'); });
byId('add-project').addEventListener('click', () => { const id = `project-${crypto.randomUUID().slice(0, 8)}`; data.projects.push({ id, title: '', sub: '', heading: '', description: '', role: '', sections: [], cover: '', gallery: [] }); selected = data.projects.length - 1; markDirty(); render(); });
async function uploadStaged(id) { const item = staged.get(id); if (!item) throw new Error('A selected image is no longer available. Please choose it again.'); if (item.uploaded) return item.uploaded; const filename = `editor-${crypto.randomUUID()}.${item.ext}`, path = `assets/${filename}`; const content = bytesToBase64(new Uint8Array(await item.file.arrayBuffer())); await request(path, { method: 'PUT', body: JSON.stringify({ message: 'Add portfolio image', content, branch: BRANCH }) }); item.uploaded = path; return path; }
byId('publish').addEventListener('click', async () => {
  if (busy || !dirty) { if (!dirty) message('There are no unpublished changes.'); return; }
  for (const p of data.projects) { if (!p.title.trim() || !p.heading.trim() || !p.cover || (!p.cover.startsWith('pending:') && !validSrc(p.cover))) { message('Each project needs a title, page heading, and cover image.', true); return; } for (const item of p.gallery) if (!item.src || (!item.src.startsWith('pending:') && !validSrc(item.src))) { message(`Check the media URL in “${p.title}”. Use an HTTPS link or a site image.`, true); return; } }
  setBusy(true); message('Checking for changes on GitHub…');
  try {
    const latest = await currentContent(); if (latest.sha !== sourceSha) throw new Error('The portfolio changed on GitHub. Your draft was not published. Copy any edits you need, disconnect, and reconnect to load the latest version.');
    const output = structuredClone(data);
    for (const p of output.projects) { if (p.cover.startsWith('pending:')) { message('Uploading images…'); p.cover = await uploadStaged(p.cover); } for (const item of p.gallery) if (item.src.startsWith('pending:')) { message('Uploading images…'); item.src = await uploadStaged(item.src); } }
    message('Publishing your portfolio…'); const body = `window.PORTFOLIO = ${JSON.stringify(output, null, 2)};\n`;
    const result = await request('content.js', { method: 'PUT', body: JSON.stringify({ message: 'Update portfolio content', content: encode(body), sha: sourceSha, branch: BRANCH }) });
    sourceSha = result.content.sha; data = output; dirty = false; for (const item of staged.values()) URL.revokeObjectURL(item.preview); staged.clear(); byId('publish').textContent = 'Publish changes'; render(); message('Published! GitHub Pages may take a minute to update.');
  } catch (error) { message(error.message, true); } finally { setBusy(false); }
});
window.addEventListener('beforeunload', (event) => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });

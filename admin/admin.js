'use strict';

// The token lives only in this tab's memory. All authenticated requests go to GitHub.
const API = 'https://api.github.com/repos/mandybwong-commits/mandybea-portfolio/contents/';
const BRANCH = 'main';
const byId = (id) => document.getElementById(id);
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; };
let token = '', data = null, sourceSha = '', selected = 0, dirty = false, busy = false, drag = null, previewObserver = null;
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
function field(label, value, callback, options = {}) { const wrap = el('div', `field${options.full ? ' full' : ''}`); const input = el(options.multiline ? 'textarea' : 'input'); const id = `field-${crypto.randomUUID()}`; input.id = id; input.value = value || ''; if (options.placeholder) input.placeholder = options.placeholder; const l = el('label', '', label); l.htmlFor = id; input.addEventListener('input', () => { callback(input.value); markDirty(); if (options.updateList) renderList(); if (options.onInput) options.onInput(); }); wrap.append(l, input); return wrap; }
function mediaWidth(item) { return Number.isFinite(item.widthPercent) && item.widthPercent >= 20 && item.widthPercent <= 100 ? item.widthPercent : ({ full: 100, half: 50, third: 100 / 3 }[item.size] || 50); }
function previewWidth(container) { const style = getComputedStyle(container); return Math.max(1, container.clientWidth - parseFloat(style.paddingLeft || 0) - parseFloat(style.paddingRight || 0)); }
function applyPreviewMove(target, box, container) { const width = previewWidth(container), reference = container.classList.contains('project-preview-intro') ? 720 : 1100; box.style.transform = `translate(${(target.moveX || 0) * width / 100}px, ${(target.moveY || 0) * width / reference}px)`; }
function resizeHandle(target, container, width, changed, label) {
  const handle = button('↔', () => {}, 'resize-handle', label); handle.title = 'Drag left or right to resize';
  handle.addEventListener('pointerdown', event => { if (event.button !== 0) return; event.preventDefault(); event.stopPropagation(); const startX = event.clientX, initial = width(), available = container.getBoundingClientRect().width; handle.setPointerCapture(event.pointerId);
    const resize = moveEvent => { target.widthPercent = Math.max(20, Math.min(100, Math.round(initial + (moveEvent.clientX - startX) / available * 100))); markDirty(); changed(); };
    const finish = () => { handle.removeEventListener('pointermove', resize); handle.removeEventListener('pointerup', finish); handle.removeEventListener('pointercancel', finish); };
    handle.addEventListener('pointermove', resize); handle.addEventListener('pointerup', finish); handle.addEventListener('pointercancel', finish);
  });
  handle.addEventListener('keydown', event => { if (!['ArrowLeft','ArrowRight'].includes(event.key)) return; event.preventDefault(); target.widthPercent = Math.max(20, Math.min(100, Math.round(width()) + (event.key === 'ArrowLeft' ? -1 : 1))); markDirty(); changed(); });
  return handle;
}
function moveHandle(target, container, box, changed, prepare, label) {
  const handle = button('✥', () => {}, 'move-handle', label); handle.title = 'Drag to move';
  handle.addEventListener('pointerdown', event => { if (event.button !== 0) return; event.preventDefault(); event.stopPropagation();
    const startX = event.clientX, startY = event.clientY, initialX = target.moveX || 0, initialY = target.moveY || 0, width = previewWidth(container), reference = container.classList.contains('project-preview-intro') ? 720 : 1100, layout = box.closest('.layout-preview'), boxRect = box.getBoundingClientRect(), layoutRect = layout?.getBoundingClientRect(), startCenter = boxRect.left + boxRect.width / 2, pageCenter = layoutRect ? layoutRect.left + layoutRect.width / 2 : 0; let moved = false, frame = 0; handle.setPointerCapture(event.pointerId); box.classList.add('moving');
    const paint = () => { frame = 0; box.style.transform = `translate(${(target.moveX || 0) * width / 100}px, ${(target.moveY || 0) * width / reference}px)`; if (layout) { const centered = Math.abs(startCenter + ((target.moveX || 0) - initialX) * width / 100 - pageCenter) < 6; layout.classList.toggle('center-aligned', centered); box.classList.toggle('is-centered', centered); } };
    const onMove = e => { if (Math.abs(e.clientX-startX) + Math.abs(e.clientY-startY) < 2 && !moved) return; moved = true; target.moveX = Math.max(-100, Math.min(100, Math.round((initialX + (e.clientX-startX) / width * 100) * 100) / 100)); target.moveY = Math.max(-1000, Math.min(1000, Math.round((initialY + (e.clientY-startY) / width * reference) * 10) / 10)); if (!frame) frame = requestAnimationFrame(paint); };
    const finish = () => { handle.removeEventListener('pointermove', onMove); handle.removeEventListener('pointerup', finish); handle.removeEventListener('pointercancel', finish); if (frame) cancelAnimationFrame(frame); paint(); box.classList.remove('moving', 'is-centered'); if (moved) { markDirty(); changed(); } };
    handle.addEventListener('pointermove', onMove); handle.addEventListener('pointerup', finish); handle.addEventListener('pointercancel', finish);
  });
  handle.addEventListener('keydown', event => { if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return; event.preventDefault(); if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') target.moveX = Math.max(-100, Math.min(100, (target.moveX || 0) + (event.key === 'ArrowLeft' ? -1 : 1))); else target.moveY = Math.max(-1000, Math.min(1000, (target.moveY || 0) + (event.key === 'ArrowUp' ? -5 : 5))); markDirty(); changed(); });
  return handle;
}
function layoutControls(target, title, options = {}) {
  const details = el('details', 'layout-controls'), summary = el('summary', '', title), grid = el('div', 'layout-control-grid'); details.append(summary, grid);
  const sample = options.text ? el('div', `text-layout-sample${options.displayFont ? ' display-font' : ''}`, options.sample || 'Sample text') : null;
  const preview = (sample || options.image) ? el('div', 'text-layout-preview') : null, box = preview ? el('div', 'resizable-sample') : null;
  const refreshSample = () => { if (!box) return; const width = target.widthPercent || options.defaultWidth || 100; box.style.width = `${width}%`; box.style.marginLeft = Number.isFinite(target.offsetX) ? `${(100-width) * target.offsetX / 100}%` : target.pageCenter || (target.position && target.position !== 'left') ? 'auto' : '0'; box.style.marginRight = Number.isFinite(target.offsetX) ? '0' : target.pageCenter || (target.position && target.position !== 'right') ? 'auto' : '0'; box.style.marginTop = Number.isFinite(target.offsetY) ? `${target.offsetY * Math.min(1, preview.getBoundingClientRect().width / 1100)}px` : ''; if (sample) { sample.style.fontSize = target.fontSize ? `${target.fontSize}px` : ''; sample.style.textAlign = target.textAlign || ''; } applyPreviewMove(target, box, preview); };
  function numberControl(label, key, min, max, unit) { const wrap = el('div', 'field'), input = el('input'), id = `field-${crypto.randomUUID()}`, l = el('label', '', label); l.htmlFor = id; input.id = id; input.type = 'number'; input.min = String(min); input.max = String(max); input.placeholder = `Default (${unit})`; input.value = target[key] ?? ''; input.addEventListener('input', () => { if (input.value === '') delete target[key]; else { const n = Number(input.value); if (!Number.isFinite(n) || n < min || n > max) return; target[key] = n; } markDirty(); refreshSample(); if (options.onChange) options.onChange(); }); input.addEventListener('change', () => { if (input.value !== '') { const n = Number(input.value); if (!Number.isFinite(n)) return; target[key] = Math.max(min, Math.min(max, n)); input.value = String(target[key]); markDirty(); refreshSample(); if (options.onChange) options.onChange(); } }); wrap.append(l, input); grid.append(wrap); }
  function choice(label, key, choices, changed) { const wrap = el('div', 'field'), select = el('select'), id = `field-${crypto.randomUUID()}`, l = el('label', '', label); l.htmlFor = id; select.id = id; for (const [value, text] of choices) { const option = el('option', '', text); option.value = value; select.append(option); } select.value = target[key] || ''; select.addEventListener('change', () => { if (select.value) target[key] = select.value; else delete target[key]; if (key === 'position') { delete target.offsetX; delete target.moveX; delete target.pageCenter; } markDirty(); refreshSample(); if (changed) changed(); }); wrap.append(l, select); grid.append(wrap); return select; }
  if (options.text) numberControl('Text size (px)', 'fontSize', 10, 120, 'px');
  const alignButtons = [], syncAlignment = () => alignButtons.forEach(({button, value}) => button.setAttribute('aria-pressed', String((target.textAlign || '') === value)));
  const positionSelect = choice(options.positionLabel || 'Position', 'position', [['','Default'],['left','Left'],['center','Center'],['right','Right']], options.onPosition);
  numberControl('Space below (px)', 'spacing', 0, 200, 'px');
  if (options.text) { const actions = el('div', 'alignment-actions'); actions.setAttribute('aria-label', `${title} text alignment`); for (const [value, name] of [['','Default'],['left','Left'],['center','Center'],['right','Right']]) { const b = button(name, () => { if (value) target.textAlign = value; else delete target.textAlign; syncAlignment(); markDirty(); refreshSample(); if (options.onChange) options.onChange(); }, '', `${name} align ${title} text`); alignButtons.push({button:b, value}); actions.append(b); } if (options.pageCenter) actions.append(button('Center on page', () => { target.pageCenter = true; target.textAlign = 'center'; for (const key of ['position','offsetX','moveX']) delete target[key]; positionSelect.value = ''; syncAlignment(); markDirty(); refreshSample(); if (options.onCenter) options.onCenter(); else if (options.onChange) options.onChange(); }, 'center-page')); details.append(el('p', 'alignment-label', 'Text alignment'), actions); syncAlignment(); }
  details.append(button('Reset position', () => { for (const key of ['position','offsetX','offsetY','moveX','moveY','pageCenter']) delete target[key]; positionSelect.value = ''; markDirty(); refreshSample(); if (options.onPosition) options.onPosition(); else if (options.onChange) options.onChange(); }, 'reset-position'));
  if (preview) { if (options.image) { const img = el('img', 'sample-image'); img.src = options.image; img.alt = ''; box.append(img); if (options.cardTitle) box.append(el('div', 'sample-card-title', options.cardTitle)); } if (sample) box.append(sample); const update = () => { refreshSample(); if (options.onChange) options.onChange(); }; box.append(moveHandle(target, preview, box, update, null, `Move ${title}`), resizeHandle(target, preview, () => target.widthPercent || options.defaultWidth || 100, update, `Resize ${title}`)); preview.append(box); details.append(el('p', 'hint', 'Drag ✥ to move and ↔ to resize.'), preview); details.addEventListener('toggle', () => { if (details.open) refreshSample(); }); if (options.registerRefresh) options.registerRefresh(refreshSample); refreshSample(); }
  return details;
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
  if (previewObserver) { previewObserver.disconnect(); previewObserver = null; }
  const panel = byId('project-editor'); panel.replaceChildren(); const p = data.projects[selected];
  if (!p) { panel.append(el('p', '', 'Add a project to get started.')); return; }
  let updateLayoutPreview = () => {}; const sampleRefreshes = [];
  const heading = el('div', 'editor-heading'), title = el('div'); title.append(el('span', 'eyebrow', 'EDIT PROJECT'), el('h3', '', p.title || 'Untitled project')); heading.append(title, button('Remove project', () => { if (!confirm(`Remove “${p.title || 'Untitled project'}” from the portfolio? The uploaded files will stay in GitHub.`)) return; data.projects.splice(selected, 1); selected = Math.max(0, Math.min(selected, data.projects.length - 1)); markDirty(); render(); }, 'danger')); panel.append(heading);
  const fields = el('div', 'fields');
  fields.append(field('Project title', p.title, value => p.title = value, { updateList: true }), field('Subtitle on the main page', p.sub, value => p.sub = value), field('Project page heading', p.heading, value => p.heading = value, { full: true, multiline: true, onInput: () => updateLayoutPreview() }), field('Project description', p.description, value => p.description = value, { full: true, multiline: true, onInput: () => updateLayoutPreview() }), field('Role', p.role, value => p.role = value, { full: true, onInput: () => updateLayoutPreview() }));
  const cover = el('div', 'field full'), coverLabel = el('label', '', 'Cover image'); cover.append(coverLabel); const image = el('img', 'cover-preview'); image.alt = 'Current cover'; if (previewUrl(p.cover)) image.src = previewUrl(p.cover); cover.append(image, filePicker('Choose a new cover', value => p.cover = value), el('p', 'hint', 'JPEG, PNG, GIF, WebP, or AVIF; up to 10 MB.'));
  fields.append(cover); panel.append(fields);
  p.homeLayout ||= {}; const home = p.homeLayout;
  const homeTitle = el('div', 'section-title'); homeTitle.append(el('h3', '', 'Main page layout')); panel.append(homeTitle, el('p', 'hint', 'Adjust this project’s card, cover, title and subtitle. Leave a setting blank or set to Default to keep the current look.'));
  for (const [key, title, options] of [['card', 'Project card', { image: previewUrl(p.cover), cardTitle: p.title, defaultWidth: 48 }], ['image', 'Cover image', { image: previewUrl(p.cover) }], ['title', 'Project title', { text: true, displayFont: true, sample: p.title }], ['subtitle', 'Project subtitle', { text: true, displayFont: true, sample: p.sub }]]) { home[key] ||= {}; panel.append(layoutControls(home[key], title, { ...options, registerRefresh: fn => sampleRefreshes.push(fn) })); }
  p.textLayout ||= {}; const texts = p.textLayout;
  const textTitle = el('div', 'section-title'); textTitle.append(el('h3', '', 'Project page text layout')); panel.append(textTitle, el('p', 'hint', 'Set text size, alignment, width and spacing. Section heading and text settings apply to all text sections in this project.'));
  for (const [key, title, sample] of [['heading','Page heading',p.heading],['description','Description',p.description],['role','Role',p.role],['sectionHeading','Section headings',p.sections[0]?.[0]],['sectionText','Section text',p.sections[0]?.[1]]]) { texts[key] ||= {}; panel.append(layoutControls(texts[key], title, { text: true, pageCenter: true, displayFont: key === 'heading' || key === 'sectionHeading', sample, onChange: () => updateLayoutPreview(), onCenter: () => updateLayoutPreview(true), onPosition: () => updateLayoutPreview(), registerRefresh: fn => sampleRefreshes.push(fn) })); }
  const sectionsTitle = el('div', 'section-title'); sectionsTitle.append(el('h3', '', 'Text sections'), button('Add text section', () => { p.sections.push(['', '']); markDirty(); render(); })); panel.append(sectionsTitle, el('p', 'hint', 'Optional headings and text shown before the project media.'));
  p.sections.forEach((pair, i) => { const box = el('div', 'copy-section'), top = el('div', 'item-top'); top.append(el('strong', '', `Section ${i + 1}`), button('Remove', () => { p.sections.splice(i, 1); markDirty(); render(); }, 'remove')); const t = field('Heading', pair[0], value => pair[0] = value, {onInput: () => updateLayoutPreview()}); const d = field('Text', pair[1], value => pair[1] = value, { multiline: true, onInput: () => updateLayoutPreview() }); box.append(top, t, d); panel.append(box); });
  const galleryTitle = el('div', 'section-title'); galleryTitle.append(el('h3', '', 'Project media'), button('Add video link', () => { p.gallery.push({ type: 'video', src: '', size: p.gallery.length ? 'half' : 'full' }); markDirty(); render(); })); panel.append(galleryTitle, el('p', 'hint', 'Drag ✥ to move and ↔ to resize. The dashed line marks the page center and turns green when an item is centered. Items can overlap; use the arrows below to reorder media.'));
  panel.append(filePicker('Add an image', value => p.gallery.push({ type: 'image', src: value, size: p.gallery.length ? 'half' : 'full' })));
  const preview = el('div', 'layout-preview'); preview.setAttribute('aria-label', 'Project layout preview');
  const previews = [], textPreviews = [];
  const refreshSizes = () => {
    const scale = Math.min(1, preview.getBoundingClientRect().width / 1100) || 0.5;
    textPreviews.forEach(({row, box, content, target, read, font}) => { const width = target.widthPercent || 100, copy = read() || '', canvas = box.parentElement; content.textContent = copy; row.hidden = !copy; canvas.style.marginLeft = target.pageCenter ? 'auto' : '0'; canvas.style.marginRight = target.pageCenter ? 'auto' : '0'; box.style.width = `${width}%`; box.style.textAlign = target.textAlign || 'left'; box.style.fontSize = `${Math.max(8, (target.fontSize || font) * scale)}px`; box.style.marginLeft = Number.isFinite(target.offsetX) ? `${(100-width)*target.offsetX/100}%` : target.pageCenter || (target.position && target.position !== 'left') ? 'auto' : '0'; box.style.marginRight = Number.isFinite(target.offsetX) ? '0' : target.pageCenter || (target.position && target.position !== 'right') ? 'auto' : '0'; row.style.marginTop = Number.isFinite(target.offsetY) ? `${target.offsetY * scale}px` : ''; row.style.marginBottom = Number.isFinite(target.spacing) ? `${target.spacing * scale}px` : ''; applyPreviewMove(target, box, canvas); });
    previews.forEach(({ tile }, i) => { const item = p.gallery[i], width = mediaWidth(item); tile.style.width = `calc(${width}% - ${12 * (1 - width / 100)}px)`; const row = tile.parentElement?.classList.contains('preview-position-row') ? tile.parentElement : null, target = row || tile; if (row && Number.isFinite(item.offsetX)) { row.style.justifyContent = 'flex-start'; tile.style.marginLeft = `calc(${(100-width)*item.offsetX/100}% + ${12*(1-width/100)*item.offsetX/100}px)`; } else tile.style.marginLeft = ''; target.style.marginTop = Number.isFinite(item.offsetY) ? `${item.offsetY * scale}px` : ''; target.style.marginBottom = Number.isFinite(item.spacing) ? `${item.spacing * scale}px` : ''; applyPreviewMove(item, tile, preview); });
  };
  const addTextPreview = (target, label, read, font, intro) => { const row = el('div', 'project-preview-text-row'), canvas = el('div', intro ? 'project-preview-intro' : 'project-preview-line'), box = el('div', 'project-preview-text'), content = el('div', 'project-preview-copy'); box.append(content); box.append(moveHandle(target, canvas, box, refreshSizes, null, `Move ${label} in layout`), resizeHandle(target, canvas, () => target.widthPercent || 100, refreshSizes, `Resize ${label} in layout`)); canvas.append(box); row.append(canvas); textPreviews.push({row, box, content, target, read, font}); };
  addTextPreview(texts.heading, 'heading', () => p.heading, 60, false);
  addTextPreview(texts.description, 'description', () => p.description, 14, true);
  addTextPreview(texts.role, 'role', () => p.role ? `Role: ${p.role}` : '', 14, true);
  p.sections.forEach((pair, i) => { if (pair[0]) addTextPreview(texts.sectionHeading, `section ${i + 1} heading`, () => pair[0], 40, true); if (pair[1]) addTextPreview(texts.sectionText, `section ${i + 1} text`, () => pair[1], 14, true); });
  p.gallery.forEach((item, i) => {
    const tile = el('div', 'layout-tile'), visual = el('div', 'layout-visual'), caption = el('div', 'layout-caption');
    const src = item.type === 'image' ? item.src : item.poster;
    let detected = '', posterShape = '';
    const refreshShape = () => { visual.style.aspectRatio = ({ portrait:'9 / 16', landscape:'16 / 9', square:'1 / 1' })[item.orientation] || detected || posterShape || '16 / 9'; };
    if (item.type === 'video' && previewUrl(item.src) && !/^https:\/\/(?:www\.|player\.)?vimeo\.com\//i.test(item.src)) { const video = el('video'); video.muted = true; video.playsInline = true; video.preload = 'metadata'; if (previewUrl(item.poster)) video.poster = previewUrl(item.poster); video.addEventListener('loadedmetadata', () => { if (video.videoWidth && video.videoHeight) { detected = `${video.videoWidth} / ${video.videoHeight}`; refreshShape(); } }); video.src = previewUrl(item.src); visual.append(video); }
    else if (previewUrl(src)) { const img = el('img'); img.alt = ''; img.addEventListener('load', () => { if (img.naturalWidth && img.naturalHeight) { posterShape = `${img.naturalWidth} / ${img.naturalHeight}`; refreshShape(); } }); img.src = previewUrl(src); visual.append(img); }
    else visual.append(el('span', '', item.type === 'video' ? '▶ Video' : 'Image'));
    if (item.type === 'video' && /^https:\/\/(?:www\.|player\.)?vimeo\.com\//i.test(item.src)) { const url = new URL('https://vimeo.com/api/oembed.json'); url.searchParams.set('url', item.src); fetch(url.href, { credentials:'omit', referrerPolicy:'no-referrer' }).then(response => response.ok ? response.json() : null).then(info => { if (info?.width && info?.height) { detected = `${info.width} / ${info.height}`; refreshShape(); } if (!previewUrl(src) && info?.thumbnail_url) { const img = el('img'); img.alt = ''; img.src = info.thumbnail_url; visual.replaceChildren(img); } }).catch(() => {}); }
    refreshShape();
    const handle = resizeHandle(item, preview, () => mediaWidth(item), refreshSizes, `Resize media ${i + 1}`);
    caption.append(el('span', '', item.label || `${item.type === 'video' ? 'Video' : 'Image'} ${i + 1}`)); tile.append(visual, caption, moveHandle(item, preview, tile, refreshSizes, null, `Move media ${i + 1} in layout`), handle);
    previews.push({ tile, refreshShape });
  });
  const refreshPositions = () => { preview.replaceChildren(); textPreviews.forEach(({row}) => preview.append(row)); previews.forEach(({ tile }, i) => { const item = p.gallery[i], position = item.position; tile.style.marginBottom = ''; tile.style.marginTop = ''; if (Number.isFinite(item.offsetX) || ['left','center','right'].includes(position)) { const row = el('div', 'preview-position-row'); row.style.justifyContent = ({ left: 'flex-start', center: 'center', right: 'flex-end' })[position] || 'flex-start'; row.append(tile); preview.append(row); } else preview.append(tile); }); refreshSizes(); };
  updateLayoutPreview = centered => { refreshSizes(); preview.classList.toggle('center-aligned', centered === true); };
  refreshPositions();
  panel.append(el('h4', 'preview-heading', 'Layout preview'), preview);
  p.gallery.forEach((item, i) => {
    const box = el('div', 'gallery-item'), top = el('div', 'item-top'), grip = el('span', 'grip', '⠿'); grip.setAttribute('aria-hidden', 'true');
    const reorder = (from, to) => { if (to < 0 || to >= p.gallery.length) return; move(p.gallery, from, to); markDirty(); render(); };
    top.append(grip, el('strong', '', item.label || `${item.type === 'video' ? 'Video' : 'Image'} ${i + 1}`), arrows(p.gallery, i, reorder, `media ${i + 1}`), button('Remove', () => { p.gallery.splice(i, 1); markDirty(); render(); }, 'remove'));
    const grid = el('div', 'item-grid'), thumb = el('div');
    if (item.type === 'image' || item.poster) { const img = el('img', 'item-preview'); img.alt = ''; const src = item.type === 'image' ? item.src : item.poster; if (previewUrl(src)) img.src = previewUrl(src); thumb.append(img); } else { thumb.append(el('div', 'item-preview', '▶ Video')); }
    const info = el('div'); info.append(field('Label for the editor (optional)', item.label, value => item.label = value), layoutControls(item, 'Position and spacing', { width: false, onPosition: refreshPositions, onChange: refreshSizes }));
    if (item.type === 'video') { const shape = el('div', 'field'), label = el('label', '', 'Video orientation'), select = el('select'); select.id = `field-${crypto.randomUUID()}`; label.htmlFor = select.id; for (const [value, name] of [['','Automatic'],['portrait','Vertical'],['landscape','Horizontal'],['square','Square']]) { const option = el('option', '', name); option.value = value; select.append(option); } select.value = item.orientation || ''; select.addEventListener('change', () => { if (select.value) item.orientation = select.value; else delete item.orientation; markDirty(); previews[i].refreshShape(); }); shape.append(label, select); const urlField = field('Vimeo or direct video URL', item.src, value => item.src = value, { placeholder: 'https://vimeo.com/123456789' }); urlField.querySelector('input').addEventListener('change', render); info.append(shape, urlField); }
    else info.append(filePicker('Replace image', value => item.src = value));
    grid.append(thumb, info); box.append(top, grid); enableDrag(box, 'media', i, reorder); panel.append(box);
  });
  refreshSizes();
  if (typeof ResizeObserver !== 'undefined') { let lastWidth = -1; previewObserver = new ResizeObserver(entries => { const width = entries[0].contentRect.width; if (Math.abs(width - lastWidth) < 0.5) return; lastWidth = width; refreshSizes(); sampleRefreshes.forEach(refresh => refresh()); }); previewObserver.observe(preview); }
}
function render() { renderList(); renderEditor(); }

byId('connect-form').addEventListener('submit', async (event) => {
  event.preventDefault(); token = byId('token').value.trim(); if (!token) return; setBusy(true); message('Connecting to GitHub…');
  try { const file = await currentContent(); data = parseContent(decode(file.content)); sourceSha = file.sha; for (const p of data.projects) { p.sections ||= []; p.gallery ||= []; p.gallery.forEach((item, i) => { if (!['full', 'half', 'third'].includes(item.size)) item.size = i === 0 ? 'full' : 'half'; }); } byId('token').value = ''; byId('connect').hidden = true; byId('workspace').hidden = false; selected = 0; dirty = false; render(); message('Connected. Your edits remain a draft until you publish.'); }
  catch (error) { token = ''; byId('token').value = ''; message(error.message, true); }
  finally { setBusy(false); }
});
byId('disconnect').addEventListener('click', () => { if (dirty && !confirm('Discard unpublished changes and disconnect?')) return; if (previewObserver) { previewObserver.disconnect(); previewObserver = null; } token = ''; data = null; sourceSha = ''; dirty = false; for (const item of staged.values()) URL.revokeObjectURL(item.preview); staged.clear(); byId('workspace').hidden = true; byId('connect').hidden = false; byId('token').value = ''; byId('publish').textContent = 'Publish changes'; message('Disconnected.'); });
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

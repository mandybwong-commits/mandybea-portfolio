const projects = window.PORTFOLIO.projects;
const app = document.querySelector('#app');
const element = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const param = new URLSearchParams(location.search).get('page');
const bounded = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
function applyMove(node, options = {}) {
  if (bounded(options.moveX, -100, 100) || bounded(options.moveY, -1000, 1000)) {
    node.style.position = 'relative';
    if (bounded(options.moveX, -100, 100)) node.style.left = `${options.moveX}%`;
    if (bounded(options.moveY, -1000, 1000)) node.style.top = `${options.moveY}px`;
  }
}
function applyBlock(node, options = {}, defaults = {}) {
  if (bounded(options.widthPercent, 20, 100)) node.style.width = `${options.widthPercent}%`;
  if (bounded(options.fontSize, 10, 120)) node.style.fontSize = `min(${options.fontSize}px, 10vw)`;
  if (['left', 'center', 'right'].includes(options.textAlign)) node.style.textAlign = options.textAlign;
  if (['left', 'center', 'right'].includes(options.position)) {
    node.style.marginLeft = options.position === 'left' ? '0' : 'auto';
    node.style.marginRight = options.position === 'right' ? '0' : 'auto';
  }
  if (options.pageCenter === true) { node.style.marginLeft = 'auto'; node.style.marginRight = 'auto'; }
  if (bounded(options.offsetX, 0, 100)) { const width = bounded(options.widthPercent, 20, 100) ? options.widthPercent : 100; node.style.marginLeft = `${(100 - width) * options.offsetX / 100}%`; node.style.marginRight = '0'; }
  if (bounded(options.offsetY, -150, 200)) { const base = node.classList.contains('role') ? '25px' : node.tagName === 'H2' ? '2em' : '0px'; node.style.marginTop = `calc(${base} + ${options.offsetY}px)`; }
  if (bounded(options.spacing, 0, 200)) node.style.marginBottom = `${options.spacing}px`;
  applyMove(node, options);
}
function appendPositioned(container, node, options = {}, kind = 'media') {
  let target = node;
  if (bounded(options.offsetX, 0, 100) || ['left', 'center', 'right'].includes(options.position)) {
    target = element('div', 'position-row');
    if (bounded(options.offsetX, 0, 100)) { const width = bounded(options.widthPercent, 20, 100) ? options.widthPercent : kind === 'card' ? 50 : ({full:100,half:50,third:100/3}[options.size] || 50); const fraction = options.offsetX / 100; node.style.marginLeft = kind === 'card' ? `${(100 - width + 4 * (1 - width / 100)) * fraction}%` : `calc(${(100 - width) * fraction}% + ${20 * (1 - width / 100) * fraction}px)`; }
    else target.style.justifyContent = ({left:'flex-start', center:'center', right:'flex-end'})[options.position]; target.append(node);
  }
  if (bounded(options.offsetY, -150, 200)) target.style.marginTop = `${options.offsetY}px`;
  if (bounded(options.spacing, 0, 200)) target.style.marginBottom = `${options.spacing}px`;
  applyMove(node, options);
  container.append(target);
}
function vimeoPlayerUrl(src) {
  try {
    const url = new URL(src);
    if (!['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(url.hostname) || url.protocol !== 'https:') return null;
    const parts = url.pathname.split('/').filter(Boolean);
    const videoPart = parts.lastIndexOf('video');
    const index = videoPart >= 0 && /^\d+$/.test(parts[videoPart + 1] || '') ? videoPart + 1 : parts.findIndex(part => /^\d+$/.test(part));
    if (index < 0) return null;
    const player = new URL(`https://player.vimeo.com/video/${parts[index]}`);
    const hash = url.searchParams.get('h') || (/^[a-zA-Z0-9]+$/.test(parts[index + 1] || '') ? parts[index + 1] : '');
    if (hash) player.searchParams.set('h', hash);
    return player.href;
  } catch { return null; }
}

if (param === 'about') {
  document.title = 'About — Mandy Wong';
  const section = element('section', 'about');
  section.append(element('p', '', 'From suburbs of Philly, now living in Los Angeles, making anything from social campaigns to experimental 3D renders.'), element('p', '', 'Currently a senior video editor at Media Arts Lab.'));
  const p = element('p', '', 'Please reach out '), link = element('a', '', 'here.');
  link.href = 'mailto:mandybea.wong@gmail.com'; link.style.textDecoration = 'underline'; p.append(link); section.append(p);
  const social = element('div', 'socials');
  for (const [label, url] of [['Instagram', 'https://www.instagram.com/m.andy.bea/'], ['LinkedIn', 'https://www.linkedin.com/in/mandy-wong-52892b148/']]) { const a = element('a', '', label); a.href = url; social.append(a); }
  section.append(social); app.append(section);
} else if (param && projects.some((p) => p.id === param)) {
  const p = projects.find((project) => project.id === param);
  document.title = `${p.title} — Mandy Wong`;
  const textLayout = p.textLayout || {};
  const section = element('article', 'project'), heading = element('h1', '', p.heading); applyBlock(heading, textLayout.heading); section.append(heading);
  const intro = element('div', 'intro'), description = element('div', '', p.description), wideIntro = textLayout.description?.pageCenter === true || textLayout.role?.pageCenter === true;
  const textArea = (node, layout, wide) => { if (!wide) return node; const wrap = element('div', 'intro-text-area'); if (layout?.pageCenter === true) wrap.classList.add('page-centered'); wrap.append(node); return wrap; };
  if (wideIntro) intro.classList.add('intro-wide'); applyBlock(description, textLayout.description); intro.append(textArea(description, textLayout.description, wideIntro));
  if (p.role) { const role = element('p', 'role', `Role: ${p.role}`); applyBlock(role, textLayout.role); intro.append(textArea(role, textLayout.role, wideIntro)); } section.append(intro);
  if (p.sections?.length) { const details = element('div', 'intro'), wideSections = textLayout.sectionHeading?.pageCenter === true || textLayout.sectionText?.pageCenter === true; if (wideSections) details.classList.add('intro-wide'); for (const [title, copy] of p.sections) { const group = element('section'), subheading = element('h2', '', title); applyBlock(subheading, textLayout.sectionHeading); group.append(textArea(subheading, textLayout.sectionHeading, wideSections)); if (copy) { const body = element('p', '', copy); applyBlock(body, textLayout.sectionText); group.append(textArea(body, textLayout.sectionText, wideSections)); } details.append(group); } section.append(details); }
  const gallery = element('div', 'gallery');
  for (const [i, item] of (p.gallery || []).entries()) {
    const size = ['full', 'half', 'third'].includes(item.size) ? item.size : i === 0 ? 'full' : 'half';
    const cls = `media-${size}`;
    const customWidth = Number(item.widthPercent);
    const setCustomWidth = node => { if (Number.isFinite(customWidth) && customWidth >= 20 && customWidth <= 100) { node.classList.add('media-custom'); node.style.setProperty('--media-width', `${customWidth}%`); node.style.setProperty('--media-gap', `${20 * (1 - customWidth / 100)}px`); } };
    if (item.type === 'video') {
      const vimeo = vimeoPlayerUrl(item.src);
      if (vimeo) { const frame = element('iframe', cls); setCustomWidth(frame); frame.src = vimeo; frame.title = item.label || `${p.title} video ${i + 1}`; frame.loading = 'lazy'; frame.allow = 'autoplay; fullscreen; picture-in-picture'; frame.allowFullscreen = true; const ratio = ({portrait:'9 / 16',landscape:'16 / 9',square:'1 / 1'})[item.orientation]; if (ratio) frame.style.aspectRatio = ratio; else { const metadata = new URL('https://vimeo.com/api/oembed.json'); metadata.searchParams.set('url', item.src); fetch(metadata.href, {credentials:'omit',referrerPolicy:'no-referrer'}).then(r => r.ok ? r.json() : null).then(info => { if (info?.width && info?.height) frame.style.aspectRatio = `${info.width} / ${info.height}`; }).catch(() => {}); } appendPositioned(gallery, frame, item); }
      else { const video = element('video', cls); setCustomWidth(video); video.controls = true; video.playsInline = true; video.preload = 'metadata'; if (item.poster) video.poster = item.poster; video.src = item.src; appendPositioned(gallery, video, item); }
    }
    else if (item.type === 'image') { const img = element('img', cls); setCustomWidth(img); img.src = item.src; img.alt = item.alt || ''; img.loading = 'lazy'; appendPositioned(gallery, img, item); }
  }
  section.append(gallery); const back = element('a', 'back', 'Back to work'); back.href = './'; section.append(back); app.append(section);
} else {
  const grid = element('div', 'grid');
  for (const p of projects) { const home = p.homeLayout || {}, card = home.card || {}; const a = element('a', 'card'); a.href = `?page=${encodeURIComponent(p.id)}`; if (bounded(card.widthPercent, 20, 100)) a.style.width = `calc(${card.widthPercent}% - ${4 * (1 - card.widthPercent / 100)}%)`; const img = element('img'); img.src = p.cover; img.alt = ''; img.loading = 'lazy'; applyBlock(img, home.image); const title = element('span', 'card-title', p.title); applyBlock(title, home.title); a.append(img, title); if (p.sub) { const sub = element('small', '', p.sub); applyBlock(sub, home.subtitle); a.append(sub); } appendPositioned(grid, a, card, 'card'); }
  app.append(grid);
}

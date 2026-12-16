const projects = window.PORTFOLIO.projects;
const app = document.querySelector('#app');
const element = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const param = new URLSearchParams(location.search).get('page');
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
  const section = element('article', 'project'); section.append(element('h1', '', p.heading));
  const intro = element('div', 'intro'); intro.append(element('div', '', p.description));
  if (p.role) intro.append(element('p', 'role', `Role: ${p.role}`)); section.append(intro);
  if (p.sections?.length) { const details = element('div', 'intro'); for (const [title, copy] of p.sections) { const group = element('section'); group.append(element('h2', '', title)); if (copy) group.append(element('p', '', copy)); details.append(group); } section.append(details); }
  const gallery = element('div', 'gallery');
  for (const [i, item] of (p.gallery || []).entries()) {
    const size = ['full', 'half', 'third'].includes(item.size) ? item.size : i === 0 ? 'full' : 'half';
    const cls = `media-${size}`;
    const customWidth = Number(item.widthPercent);
    const setCustomWidth = node => { if (Number.isFinite(customWidth) && customWidth >= 20 && customWidth <= 100) { node.classList.add('media-custom'); node.style.setProperty('--media-width', `${customWidth}%`); node.style.setProperty('--media-gap', `${20 * (1 - customWidth / 100)}px`); } };
    if (item.type === 'video') {
      const vimeo = vimeoPlayerUrl(item.src);
      if (vimeo) { const frame = element('iframe', cls); setCustomWidth(frame); frame.src = vimeo; frame.title = item.label || `${p.title} video ${i + 1}`; frame.loading = 'lazy'; frame.allow = 'autoplay; fullscreen; picture-in-picture'; frame.allowFullscreen = true; gallery.append(frame); }
      else { const video = element('video', cls); setCustomWidth(video); video.controls = true; video.playsInline = true; video.preload = 'metadata'; if (item.poster) video.poster = item.poster; video.src = item.src; gallery.append(video); }
    }
    else if (item.type === 'image') { const img = element('img', cls); setCustomWidth(img); img.src = item.src; img.alt = item.alt || ''; img.loading = 'lazy'; gallery.append(img); }
  }
  section.append(gallery); const back = element('a', 'back', 'Back to work'); back.href = './'; section.append(back); app.append(section);
} else {
  const grid = element('div', 'grid');
  for (const p of projects) { const a = element('a', 'card'); a.href = `?page=${encodeURIComponent(p.id)}`; const img = element('img'); img.src = p.cover; img.alt = ''; img.loading = 'lazy'; a.append(img, element('span', '', p.title)); if (p.sub) a.append(element('small', '', p.sub)); grid.append(a); }
  app.append(grid);
}

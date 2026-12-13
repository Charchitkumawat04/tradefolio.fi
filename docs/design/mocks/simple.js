// T-DT-12 mocks: icons (Lucide paths, ISC licence), the status bar and the tab bar.
// ?full=1 hides the tab bar so a full-length capture has no bar in the middle.
const P = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  minus: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/>',
  dashed: '<circle cx="12" cy="12" r="10" stroke-dasharray="4 4"/><path d="M12 8v5"/><path d="M12 16h.01"/>',
  ok: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/>',
  play: '<circle cx="12" cy="12" r="10"/><path d="m10 8 6 4-6 4z"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  up: '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
  dn: '<path d="m7 7 10 10"/><path d="M17 7v10H7"/>',
  dl: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
// ?theme=green loads the green skin (simple-green.css) on top of simple.css. It also puts back the earlier
// logo: the rising-line tile and a green ".fi". The ".fi" span is marked data-nocount so that the name is
// still counted as one word, as it is without the skin.
const params = new URLSearchParams(location.search);
if (params.get('theme') === 'green') {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'simple-green.css';
  document.head.appendChild(link);
  document.documentElement.dataset.theme = 'green';
  P.trend = '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>';
  document.querySelectorAll('.wm').forEach((wm) => {
    wm.innerHTML = '<i data-i="trend"></i><span>tradefolio<span class="fi" data-nocount>.fi</span></span>';
  });
}
const st = document.querySelector('.status');
if (st) { st.setAttribute('data-nocount', ''); st.innerHTML = '<span>9:41</span><span></span>'; }
const tabs = document.querySelector('.tabs');
if (tabs) {
  const on = tabs.dataset.on;
  tabs.innerHTML = [['discover', 'compass', 'Discover'], ['play', 'play', 'Play'], ['profile', 'user', 'Profile']]
    .map(([k, i, l]) => `<a class="${k === on ? 'on' : ''}"><i data-i="${i}"></i>${l}</a>`).join('');
}
document.querySelectorAll('i[data-i]').forEach((el) => { el.innerHTML = svg(el.dataset.i); });
if (params.has('full')) document.body.classList.add('full');

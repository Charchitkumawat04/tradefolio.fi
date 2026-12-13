import './main.css';

// Mobile navigation toggle
const nav = document.querySelector('.nav');
const toggle = document.querySelector('.nav-toggle');
if (nav && toggle) {
  const setOpen = (open) => {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  nav.querySelectorAll('.nav-links a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('open')) { setOpen(false); toggle.focus(); }
  });
}

// A link to a question (for example #pricing, which now lands on "Is it free?") opens its answer.
const openTarget = () => {
  const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (el && el.tagName === 'DETAILS') el.open = true;
};
openTarget();
window.addEventListener('hashchange', openTarget);

// Copy-to-clipboard for the checksums. Text only; the status line is announced to screen readers.
const copyStatus = document.getElementById('copy-status');
document.querySelectorAll('.copy-btn[data-copy]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const src = document.getElementById(btn.dataset.copy);
    if (!src) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(src.textContent.trim());
      ok = true;
    } catch {
      const range = document.createRange();
      range.selectNodeContents(src);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    btn.textContent = ok ? 'Copied' : 'Selected';
    btn.dataset.state = 'done';
    if (copyStatus) copyStatus.textContent = ok ? 'Copied to clipboard' : 'Selected; press Ctrl or Cmd + C to copy';
    setTimeout(() => { btn.textContent = 'Copy'; delete btn.dataset.state; }, 2000);
  });
});

// One orchestrated moment: the hero plays in on load. Everything below it is shown as-is, with no
// per-section scroll entrances. Reduced motion skips the hero sequence too.
const items = document.querySelectorAll('.reveal, .reveal-phone');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
items.forEach((el) => { if (reduce || !el.closest('.hero')) el.classList.add('in'); });
if (!reduce) {
  const onLoad = document.querySelectorAll('.hero .reveal, .hero .reveal-phone');
  requestAnimationFrame(() => requestAnimationFrame(() => onLoad.forEach((el) => el.classList.add('in'))));
}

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
  // The open menu closes as soon as focus leaves it (Tab past its last link, or Shift+Tab before the toggle).
  nav.addEventListener('focusout', (e) => {
    if (nav.classList.contains('open') && e.relatedTarget && !nav.contains(e.relatedTarget)) setOpen(false);
  });
}

// No keyboard-focused control may sit under the fixed header, in either Tab direction. The root's scroll-padding-top
// does this for most; this covers a control the browser counts as already in view while it is still behind the header.
const header = document.querySelector('.site-header .nav');
document.addEventListener('focusin', (e) => {
  const el = e.target;
  if (!header || !(el instanceof Element) || header.contains(el)) return;
  const clear = header.getBoundingClientRect().bottom + 12;
  const top = el.getBoundingClientRect().top;
  if (top < clear) window.scrollBy({ top: top - clear, behavior: 'instant' });
});

// A link to a question (for example #pricing, which now lands on "Is it free?") opens its answer.
const openTarget = () => {
  const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (el && el.tagName === 'DETAILS') el.open = true;
};
openTarget();
window.addEventListener('hashchange', openTarget);

// Copy a SHA-256 value (as at cdc4dd1). Each button has its own accessible name ("Copy APK hash", "Copy certificate
// hash"); pressing one clears the other's confirmation, so two buttons never claim success at once. If the browser
// refuses the clipboard, the value is selected and the status line says how to copy it by hand.
const copyStatus = document.getElementById('copy-status');
const copyButtons = [...document.querySelectorAll('.copy-btn[data-copy]')];
let resetTimer;
const resetAll = () => {
  copyButtons.forEach((b) => { b.textContent = 'Copy'; delete b.dataset.state; });
  if (copyStatus) copyStatus.textContent = '';
};
copyButtons.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const src = document.getElementById(btn.dataset.copy);
    if (!src) return;
    clearTimeout(resetTimer);
    resetAll();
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
    if (copyStatus) {
      copyStatus.textContent = ok
        ? `${btn.dataset.name} copied.`
        : `${btn.dataset.name} selected. Copy it with your device’s copy command, or press and hold it.`;
    }
    resetTimer = setTimeout(resetAll, 4000);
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

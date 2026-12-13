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

// The page renders as-is: no entrance animation (the "Checked" hero is static). The .reveal classes below the
// hero are kept for markup stability and shown at once.
document.querySelectorAll('.reveal, .reveal-phone').forEach((el) => el.classList.add('in'));

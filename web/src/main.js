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

// Latest live trigger, read from the landing Worker's /api/latest-signal (a trimmed, cached copy of the
// production API). Text only (textContent), and the line stays hidden if anything is missing or fails.
const GRADE_LABEL = {
  NO_EDGE: 'No edge after costs',
  INSUFFICIENT_EVIDENCE: 'Insufficient evidence',
  PENDING: 'Grade pending',
  EVIDENCE_QUALIFIED: 'Evidence-qualified',
};
const RESOLUTION_LABEL = { TP: 'target hit first', SL: 'stop hit first', TIMEOUT: 'timed out', GAP: 'exited on a gap', NO_FILL: 'no fill' };
const strip = document.getElementById('live-strip');
if (strip && 'fetch' in window) {
  fetch('/api/latest-signal', { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const s = data && data.signal;
      if (!s || !s.market_id || !s.trigger_close_ts) return;
      const asset = s.market_id.split('-')[0];
      const when = new Date(s.trigger_close_ts * 1000);
      const day = when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
      const time = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });
      const parts = [`${asset} / USD`];
      if (s.rule_name) parts.push(s.rule_name.split(',')[0]);
      parts.push(`${day}, ${time} UTC close`);
      if (GRADE_LABEL[s.evidence_grade]) parts.push(GRADE_LABEL[s.evidence_grade]);
      parts.push(s.resolution && RESOLUTION_LABEL[s.resolution] ? `Resolved: ${RESOLUTION_LABEL[s.resolution]}` : 'Open, scored later');
      strip.querySelector('.live-text').textContent = parts.join(' · ');
      if (s.record_hash) {
        const h = document.createElement('span');
        h.className = 'live-hash';
        h.textContent = `record ${s.record_hash}…`;
        strip.appendChild(h);
      }
      strip.hidden = false;
    })
    .catch(() => {});
}

// Scroll reveals (skipped entirely when the user prefers reduced motion)
const items = document.querySelectorAll('.reveal, .reveal-phone');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduce || !('IntersectionObserver' in window)) {
  items.forEach((el) => el.classList.add('in'));
} else {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
  // Hero content plays on load (like the reference's appear animations); the rest reveals on scroll.
  const onLoad = document.querySelectorAll('.hero .reveal, .hero .reveal-phone');
  requestAnimationFrame(() => requestAnimationFrame(() => onLoad.forEach((el) => el.classList.add('in'))));
  items.forEach((el) => { if (!el.closest('.hero')) io.observe(el); });
}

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

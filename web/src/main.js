import './main.css';

// Copy a SHA-256 value. Each button has its own name ("Copy APK hash", "Copy certificate hash"), and the visible
// status line says which value was copied, so two buttons never claim the same success at once (D06, M4). If the
// browser refuses the clipboard, the value is selected and the status line says how to copy it by hand.
const copyStatus = document.getElementById('copy-status');
const copyButtons = [...document.querySelectorAll('.copy-btn[data-copy]')];
let resetTimer;

const resetAll = () => {
  copyButtons.forEach((b) => {
    b.textContent = b.dataset.label;
    delete b.dataset.state;
  });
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

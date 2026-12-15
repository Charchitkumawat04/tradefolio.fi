// T-DT-12: render the simple mocks to PNG and count their visible words.
// Run with the Playwright MCP tool (browser_run_code_unsafe, filename = this file) while
//   python3 -I -m http.server 4391 --bind 127.0.0.1
// serves the worktree root. PNG files go to docs/design/evidence/simple/ (the blue set) and, for the green skin
// (the same pages opened with ?theme=green, which adds simple-green.css), to docs/design/evidence/simple-green/.
//
// Word rule: a word is a run of non-space characters holding at least one letter or digit. Only text that is
// rendered (has a box) is counted. The mock's status bar is skipped. Text inside images is not counted.
async (page) => {
  const base = 'http://127.0.0.1:4391/docs/design/mocks/';
  // [theme, output folder]
  const sets = [['', 'docs/design/evidence/simple/'], ['green', 'docs/design/evidence/simple-green/']];
  const url = (file, theme) => base + file + (theme ? (file.includes('?') ? '&' : '?') + 'theme=' + theme : '');
  const open = async (file, theme) => {
    await page.goto(url(file, theme), { waitUntil: 'load' });
    if (theme) await page.waitForFunction(() => getComputedStyle(document.body).fontFamily.includes('Inter'));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
  };
  const count = () => {
    const vh = window.innerHeight;
    const res = { all: 0, notices: 0, hash: 0, firstView: 0, firstViewNotices: 0 };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || el.closest('script,style,[data-nocount]')) continue;
      // a closed disclosure: only its summary is on screen
      const d = el.closest('details');
      if (d && !d.open && !el.closest('summary')) continue;
      const words = n.textContent.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
      if (!words.length) continue;
      range.selectNodeContents(n);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      if (!rects.length) continue;
      const isNotice = !!el.closest('.notice');
      res.all += words.length;
      if (isNotice) res.notices += words.length;
      if (el.closest('.hash')) res.hash += words.length;
      // first view: the text's first line starts above the fold and is not under the fixed bars
      const top = rects[0].top + window.scrollY;
      const fixed = !!el.closest('.tabs,.sticky');
      const covered = !fixed && document.querySelector('.tabs') && top > vh - 84 - 4;
      if ((top < vh && !covered) || fixed) {
        res.firstView += words.length;
        if (isNotice) res.firstViewNotices += words.length;
      }
    }
    res.height = document.documentElement.scrollHeight;
    res.screens = +(res.height / vh).toFixed(2);
    res.primaryButtons = [...document.querySelectorAll('.btn:not(.quiet):not(.outline)')]
      .filter((b) => b.getClientRects().length).map((b) => Math.round(b.getBoundingClientRect().top + window.scrollY));
    return res;
  };
  const report = {};
  const shots = [
    ['simple-landing.html', 390, 844, 'landing-390', true],
    ['simple-landing.html', 1440, 900, 'landing-1440', true],
    ['simple-discover.html', 390, 844, 'discover-390', false],
    ['simple-discover.html?full=1', 390, 844, 'discover-390-full', true],
    ['simple-evidence.html', 390, 844, 'evidence-390', false],
    ['simple-evidence.html?full=1', 390, 844, 'evidence-390-full', true],
    ['simple-challenge.html', 390, 844, 'challenge-390', false],
    ['simple-reveal.html', 390, 844, 'reveal-390', false],
    ['simple-paper.html', 390, 844, 'paper-signed-out-390', false],
    ['simple-paper.html?in=1', 390, 844, 'paper-signed-in-390', false],
    ['simple-profile.html', 390, 844, 'profile-390', false],
  ];
  for (const [theme, out] of sets) {
    const key = theme ? theme + ':' : '';
    for (const [file, w, h, name, full] of shots) {
      await page.setViewportSize({ width: w, height: h });
      await open(file, theme);
      const broken = await page.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src));
      report[key + name] = { ...(await page.evaluate(count)), broken };
      await page.screenshot({ path: out + name + '.png', fullPage: full });
    }
    // the landing page's first screen at phone size, as the visitor meets it
    await page.setViewportSize({ width: 390, height: 844 });
    await open('simple-landing.html', theme);
    await page.screenshot({ path: out + 'landing-390-first-view.png' });
  }
  return report;
}

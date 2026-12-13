// T-DT-12, green skin: the contrast of every visible piece of text against what is behind it.
// Run with the Playwright MCP tool (browser_run_code_unsafe, filename = this file) while
//   python3 -I -m http.server 4391 --bind 127.0.0.1
// serves the worktree root.
//
// Method. For each text node that has a box: take its computed colour; find what is behind it by walking up the
// ancestors and laying their background colours over each other until one is opaque. Two surfaces are gradients
// and are worked out from their stops: the landing page's first screen (on body) and the app's mint wash (on
// .screen). On a gradient the text is checked at its top and at its bottom and the lower ratio is kept.
// The ratio is WCAG 2's. Text inside images (the chart crops) is not checked.
// Returns, for each page, the lowest ratio and every text under 4.5 (under 3 for text of 24 px and more,
// or 18.66 px and more at weight 600 and up).
async (page) => {
  const base = 'http://127.0.0.1:4391/docs/design/mocks/';
  const pages = [
    ['simple-landing.html?theme=green', 390], ['simple-landing.html?theme=green', 1440],
    ['simple-discover.html?full=1&theme=green', 390], ['simple-evidence.html?full=1&theme=green', 390],
    ['simple-challenge.html?theme=green', 390], ['simple-reveal.html?theme=green', 390],
    ['simple-paper.html?theme=green', 390], ['simple-paper.html?in=1&theme=green', 390],
    ['simple-profile.html?theme=green', 390],
  ];
  const check = () => {
    const parse = (s) => {
      const m = s.match(/rgba?\(([^)]+)\)/);
      if (!m) return [0, 0, 0, 0];
      const p = m[1].split(/[,/ ]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    };
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const over = (top, bottom) => top.slice(0, 3).map((c, i) => c * top[3] + bottom[i] * (1 - top[3]));
    const lum = (c) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const ramp = (stops, y) => {
      if (y <= stops[0][0]) return stops[0][1];
      for (let i = 1; i < stops.length; i++) {
        if (y <= stops[i][0]) {
          const t = (y - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0] || 1);
          return stops[i][1].map((c, k) => stops[i - 1][1][k] + (c - stops[i - 1][1][k]) * t);
        }
      }
      return [255, 255, 255];
    };
    const body = getComputedStyle(document.body);
    const px = (name) => parseFloat(body.getPropertyValue(name));
    const hero = document.body.classList.contains('lp')
      ? [[0, hex('#0a3a2f')], [px('--hero-a'), hex('#11523f')], [px('--hero-b'), hex('#1d6650')], [px('--hero-c'), hex('#3e8a70')], [px('--hero-d'), hex('#cfe5dc')], [px('--hero-e'), hex('#ffffff')]]
      : null;
    const wash = [[44, hex('#eaf3ee')], [44 + 90, hex('#f5faf7')], [44 + 200, hex('#ffffff')]];
    const behind = (el, pageY) => {
      const layers = [];
      for (let e = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (e === document.body && hero) { layers.push([...ramp(hero, pageY), 1]); break; }
        if (e.classList.contains('screen')) { layers.push([...(pageY < 44 ? [255, 255, 255] : ramp(wash, pageY)), 1]); break; }
        if (c[3] > 0) { layers.push(c); if (c[3] === 1) break; }
      }
      let bg = [255, 255, 255];
      for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
      return bg;
    };
    const res = { min: 99, minText: '', under: [], checked: 0 };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || el.closest('script,style') || !n.textContent.trim()) continue;
      const d = el.closest('details');
      if (d && !d.open && !el.closest('summary')) continue;
      range.selectNodeContents(n);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      if (!rects.length) continue;
      const cs = getComputedStyle(el);
      const fg = parse(cs.color);
      const top = rects[0].top + scrollY;
      const bottom = rects[rects.length - 1].bottom + scrollY;
      let worst = 99;
      for (const y of [top, bottom]) {
        const bg = behind(el, y);
        worst = Math.min(worst, ratio(over(fg, bg), bg));
      }
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && parseInt(cs.fontWeight, 10) >= 600);
      res.checked += 1;
      const text = n.textContent.trim().slice(0, 40);
      if (worst < res.min) { res.min = +worst.toFixed(2); res.minText = text; }
      if (worst < (large ? 3 : 4.5)) res.under.push([text, +worst.toFixed(2), size]);
    }
    return res;
  };
  const report = {};
  for (const [file, w] of pages) {
    await page.setViewportSize({ width: w, height: w > 400 ? 900 : 844 });
    await page.goto(base + file, { waitUntil: 'load' });
    await page.waitForFunction(() => getComputedStyle(document.body).fontFamily.includes('Inter'));
    await page.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); return document.fonts.ready; });
    report[file + ' @' + w] = await page.evaluate(check);
  }
  return report;
}

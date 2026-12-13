// Renders the SVG masters in ../source to the PNG files Expo needs, in Chromium.
//
// Run with Playwright, with the repository root served on http://127.0.0.1:4391
// (python3 -I -m http.server 4391 --bind 127.0.0.1, started in the root).
// Output paths are relative to the repository root.
async (page) => {
  const base = 'http://127.0.0.1:4391/docs/design/brand-assets/source/'
  const out = 'docs/design/brand-assets/'
  // [master, output file, side in px, keep transparency]
  const jobs = [
    ['icon.svg', 'icon.png', 1024, false],
    ['adaptive-foreground.svg', 'android-icon-foreground.png', 1024, true],
    ['adaptive-background.svg', 'android-icon-background.png', 1024, false],
    ['adaptive-monochrome.svg', 'android-icon-monochrome.png', 1024, true],
    ['splash.svg', 'splash-icon.png', 1024, true],
    ['icon.svg', 'favicon.png', 48, false],
  ]
  const done = []
  for (const [src, file, size, transparent] of jobs) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(
      `<!doctype html><html><body style="margin:0;background:${transparent ? 'transparent' : '#FFFFFF'}">` +
        `<img id="m" src="${base}${src}" width="${size}" height="${size}" style="display:block"></body></html>`,
    )
    await page.waitForFunction(() => {
      const img = document.getElementById('m')
      return img && img.complete && img.naturalWidth > 0
    })
    await page.screenshot({ path: out + file, omitBackground: transparent, type: 'png' })
    done.push(`${file} ${size}x${size}${transparent ? ' transparent' : ''}`)
  }
  return done
}

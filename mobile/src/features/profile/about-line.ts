// The small line at the foot of Profile (T-DT-05 A-02). The version is the one embedded in the build (app.json
// `expo.version`, which Android uses as versionName), never package.json's, and no server host is printed.
export function aboutLine(appName: string | undefined, version: string | undefined): string {
  const name = appName || 'tradefolio.fi'
  return version
    ? `${name} v${version} · paper trading by default`
    : `${name} · version unknown · paper trading by default`
}

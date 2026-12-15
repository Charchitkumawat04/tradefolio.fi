import { color } from '@/theme/tokens'

import { GEIST_MONO_B64, LWC_SOURCE } from './chart-assets.generated'

// The chart view's whole document: the vendored library, the embedded font and our glue script. It has no network
// access by design: everything is inline, the WebView blocks navigation, and data arrives via injectJavaScript.
// Payload contract (RN → chart): see ChartPayload in tv-chart.tsx. Messages (chart → RN): ready, crosshair.

export const CHART_THEME = {
  bg: color.paper,
  text: color.muted,
  grid: 'rgba(11,42,34,0.06)',
  // Candles: chart colours, never text (SIMPLE_CHANGES.md §1.1). The stop line and its label stay `down`.
  up: color.chartUp,
  down: color.chartDown,
  crosshair: 'rgba(11,42,34,0.35)',
  label: color.brand,
  live: color.brand,
  liveStale: color.warn,
  target: color.brand,
  stop: color.down,
  entry: color.ink,
  box: 'rgba(14,92,72,0.07)',
  boxEdge: 'rgba(14,92,72,0.28)',
  band: 'rgba(255,184,107,0.20)',
  bandEdge: 'rgba(138,75,0,0.55)',
  tp: color.brand,
  sl: color.down,
  timeout: '#8A9893',
}

const GLUE = `
(function () {
  var T = ${JSON.stringify(CHART_THEME)};
  var LW = window.LightweightCharts;
  var RN = window.ReactNativeWebView;
  function post(m) { if (RN) RN.postMessage(JSON.stringify(m)); }
  var el = document.getElementById('c');
  var cv = document.getElementById('o');
  var ctx = cv.getContext('2d');
  var chart = LW.createChart(el, {
    autoSize: true,
    layout: { background: { type: 'solid', color: T.bg }, textColor: T.text, fontFamily: 'GeistMono, monospace', fontSize: 10, attributionLogo: true },
    grid: { vertLines: { color: T.grid }, horzLines: { color: T.grid } },
    rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.1 } },
    timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: 3, minBarSpacing: 1.5,
      tickMarkFormatter: function (t, type) {
        var d = new Date(t * 1000), M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        if (type <= 1) return M[d.getUTCMonth()] + (type === 0 ? ' ' + d.getUTCFullYear() : '');
        if (type === 2) return d.getUTCDate() + ' ' + M[d.getUTCMonth()];
        return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
      } },
    crosshair: { mode: LW.CrosshairMode.Normal,
      vertLine: { color: T.crosshair, labelBackgroundColor: T.label },
      horzLine: { color: T.crosshair, labelBackgroundColor: T.label } },
    handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: { time: true, price: false }, axisDoubleClickReset: true },
    localization: { priceFormatter: function (p) {
      var d = p >= 1000 ? 0 : p >= 10 ? 2 : 4;
      return '$' + p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    } },
  });
  var candles = chart.addSeries(LW.CandlestickSeries, {
    upColor: T.up, downColor: T.down, wickUpColor: T.up, wickDownColor: T.down, borderVisible: false,
    priceLineVisible: false, lastValueVisible: true,
  });
  var markersApi = LW.createSeriesMarkers(candles, []);
  var extra = []; var priceLines = []; var state = null; var data = [];

  function clearExtras() {
    extra.forEach(function (s) { chart.removeSeries(s); }); extra = [];
    priceLines.forEach(function (l) { candles.removePriceLine(l); }); priceLines = [];
  }
  function line(points, opts) {
    var s = chart.addSeries(LW.LineSeries, Object.assign({ lineWidth: 1, priceLineVisible: false, lastValueVisible: false,
      crosshairMarkerVisible: false }, opts));
    s.setData(points); extra.push(s); return s;
  }

  window.__tf = { set: function (p) {
    state = p; clearExtras();
    data = p.candles.slice();
    var lastT = data.length ? data[data.length - 1].time : 0;
    var pad = [];
    for (var i = 1; i <= (p.futureBars || 0); i++) pad.push({ time: lastT + i * 3600 });
    candles.setData(data.concat(pad));
    candles.applyOptions({ lastValueVisible: !p.plan });
    if (p.live) priceLines.push(candles.createPriceLine({ price: p.live.price, color: p.live.stale ? T.liveStale : T.live,
      lineWidth: 1, lineStyle: LW.LineStyle.Dashed, axisLabelVisible: true, title: p.plan ? '' : (p.live.stale ? 'Stale' : 'Live') }));
    (p.ruleLines || []).forEach(function (r) { line(r.points, { color: r.color, lineWidth: 2, lineStyle: LW.LineStyle.Solid }); });
    if (p.band) {
      var b = p.band.points;
      line(b.map(function (x) { return { time: x.time, value: x.p50 }; }), { color: T.bandEdge, lineStyle: LW.LineStyle.Dashed, lineWidth: 2 });
      line(b.map(function (x) { return { time: x.time, value: x.p10 }; }), { color: T.bandEdge, lineStyle: LW.LineStyle.Dotted });
      line(b.map(function (x) { return { time: x.time, value: x.p90 }; }), { color: T.bandEdge, lineStyle: LW.LineStyle.Dotted });
    }
    (p.plan ? p.plan.lines : []).forEach(function (l) {
      // Plan levels are labelled by left-edge tags drawn in draw(), not by axis labels or titles, so they never collide
      // with the price axis ticks, the live tag or each other (A0 review 2026-12-10).
      priceLines.push(candles.createPriceLine({ price: l.price, color: T[l.kind], lineWidth: l.kind === 'entry' ? 1 : 2,
        lineStyle: l.kind === 'entry' ? LW.LineStyle.Dashed : LW.LineStyle.Solid, axisLabelVisible: false, title: '' }));
    });
    markersApi.setMarkers((p.markers || []).map(function (m) {
      return { time: m.time, position: 'belowBar', shape: 'circle', size: 0.8,
        color: m.kind === 'TP' ? T.tp : m.kind === 'SL' ? T.sl : T.timeout };
    }).concat((p.learn ? p.learn.labels : []).map(function (l) {
      // T-PD-24: Learn labels (HH, Sweep, BOS, ...) as text markers.
      return { time: l.time, position: l.above ? 'aboveBar' : 'belowBar', shape: l.above ? 'arrowDown' : 'arrowUp',
        size: 0.6, color: l.color, text: l.text };
    })).sort(function (a, b) { return a.time - b.time; }));
    if (p.visibleBars) {
      var n = data.length + (p.futureBars || 0);
      chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - p.visibleBars - (p.futureBars || 0)), to: n + 2 });
    } else chart.timeScale().fitContent();
    dirty = true;
  } };

  // Shaded overlays the library has no primitive for: the signal's 24 h time box and the past-trigger band fill.
  var dirty = true;
  function draw() {
    var dpr = window.devicePixelRatio || 1, w = el.clientWidth, h = el.clientHeight;
    if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    if (!state) return;
    var ts = chart.timeScale();
    var pw = w - chart.priceScale('right').width();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pw, h - ts.height()); ctx.clip();
    var box = state.plan && state.plan.box;
    if (box) {
      var x1 = ts.timeToCoordinate(box.from), x2 = ts.timeToCoordinate(box.to);
      var y1 = candles.priceToCoordinate(box.top), y2 = candles.priceToCoordinate(box.bottom);
      if (x1 !== null && x2 !== null && y1 !== null && y2 !== null) {
        ctx.fillStyle = T.box; ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
        ctx.strokeStyle = T.boxEdge; ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.strokeRect(x1, y1, x2 - x1, y2 - y1); ctx.setLineDash([]);
        ctx.fillStyle = T.target; ctx.font = '10px GeistMono, monospace'; ctx.fillText('24H LIMIT', x1 + 4, y1 + 13);
      }
    }
    var band = state.band;
    if (band && band.points.length > 1) {
      var top = [], bot = [];
      band.points.forEach(function (p) {
        var x = ts.timeToCoordinate(p.time), a = candles.priceToCoordinate(p.p90), b = candles.priceToCoordinate(p.p10);
        if (x !== null && a !== null && b !== null) { top.push([x, a]); bot.push([x, b]); }
      });
      if (top.length > 1) {
        ctx.beginPath(); ctx.moveTo(top[0][0], top[0][1]);
        top.forEach(function (q) { ctx.lineTo(q[0], q[1]); });
        bot.reverse().forEach(function (q) { ctx.lineTo(q[0], q[1]); });
        ctx.closePath(); ctx.fillStyle = T.band; ctx.fill();
        var last = bot[0], lx = last[0], ly = last[1];
        ctx.font = '10px GeistMono, monospace'; ctx.fillStyle = T.liveStale; ctx.textAlign = 'right';
        ctx.fillText('NOT A FORECAST', Math.min(lx, pw - 4), Math.min(h - ts.height() - 4, ly + 14)); ctx.textAlign = 'left';
      }
    }
    // T-PD-24 Learn: zones shaded between two times, lines between two times, each with a small title.
    var learn = state.learn;
    if (learn) {
      ctx.font = '10px GeistMono, monospace'; ctx.textAlign = 'left';
      learn.zones.forEach(function (z) {
        var zx1 = ts.timeToCoordinate(z.from), zx2 = ts.timeToCoordinate(z.to);
        var zy1 = candles.priceToCoordinate(z.top), zy2 = candles.priceToCoordinate(z.bottom);
        if (zx1 === null || zx2 === null || zy1 === null || zy2 === null) return;
        var zh = Math.max(1, zy2 - zy1);
        ctx.fillStyle = z.fill; ctx.fillRect(zx1, zy1, zx2 - zx1, zh);
        ctx.strokeStyle = z.edge; ctx.lineWidth = 1; ctx.strokeRect(zx1, zy1, zx2 - zx1, zh);
        ctx.fillStyle = z.edge; ctx.fillText(z.title, zx1 + 3, zy1 - 3);
      });
      learn.lines.forEach(function (l) {
        var lx1 = ts.timeToCoordinate(l.from), lx2 = ts.timeToCoordinate(l.to), ly = candles.priceToCoordinate(l.price);
        if (lx1 === null || lx2 === null || ly === null) return;
        ctx.strokeStyle = l.color; ctx.lineWidth = 1.5; ctx.setLineDash(l.dashed ? [4, 3] : []);
        ctx.beginPath(); ctx.moveTo(lx1, ly); ctx.lineTo(lx2, ly); ctx.stroke(); ctx.setLineDash([]);
        if (l.title) { ctx.fillStyle = l.color; ctx.textAlign = 'right'; ctx.fillText(l.title, lx2, ly - 4); ctx.textAlign = 'left'; }
      });
    }
    var tags = (state.plan ? state.plan.lines : []).map(function (l) {
      var y = candles.priceToCoordinate(l.price);
      return y === null ? null : { y: y, color: T[l.kind], text: (l.title + ' · ' + fmt(l.price)).toUpperCase() };
    }).filter(Boolean).sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < 16) tags[i].y = tags[i - 1].y + 16;
    ctx.font = '10px GeistMono, monospace'; ctx.textAlign = 'left';
    tags.forEach(function (t) {
      var tw = ctx.measureText(t.text).width, ty = t.y - 3;
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(4, ty - 10, tw + 8, 13);
      ctx.fillStyle = t.color; ctx.fillText(t.text, 8, ty);
    });
    ctx.restore();
  }
  function fmt(p) { var d = p >= 1000 ? 0 : p >= 10 ? 2 : 4;
    return '$' + p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function loop() { if (dirty) { dirty = false; draw(); } requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
  chart.timeScale().subscribeVisibleLogicalRangeChange(function () { dirty = true; });
  chart.timeScale().subscribeSizeChange(function () { dirty = true; });
  chart.subscribeCrosshairMove(function (param) {
    dirty = true;
    var d = param && param.seriesData ? param.seriesData.get(candles) : null;
    post({ type: 'crosshair', bar: d && d.open !== undefined ? { time: d.time, o: d.open, h: d.high, l: d.low, c: d.close } : null });
  });
  new ResizeObserver(function () { dirty = true; }).observe(el);
  post({ type: 'ready' });
})();
`

export function buildChartHtml() {
  return `<!DOCTYPE html><html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:;" />
<style>
@font-face { font-family: 'GeistMono'; src: url(data:font/ttf;base64,${GEIST_MONO_B64}) format('truetype'); font-weight: 500; }
html, body { margin: 0; padding: 0; height: 100%; background: ${CHART_THEME.bg}; overflow: hidden; -webkit-user-select: none; user-select: none; }
#c { position: absolute; inset: 0; }
#o { position: absolute; left: 0; top: 0; pointer-events: none; z-index: 3; }
a#tv-attr-logo { opacity: 0.7; }
</style></head><body><div id="c"></div><canvas id="o"></canvas>
<script>${LWC_SOURCE}</script>
<script>${GLUE}</script>
</body></html>`
}

// Area of a GPS boundary (lat/lng points) in acres, using a local flat projection.
// Accurate enough for small farm plots.
function areaAcres(points) {
  if (!points || points.length < 3) return 0;
  const lat0 = points.reduce((s, p) => s + p[0], 0) / points.length * Math.PI / 180;
  const R = 6371000;
  const xy = points.map(([lat, lng]) => [R * lng * Math.PI / 180 * Math.cos(lat0), R * lat * Math.PI / 180]);
  let a = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.round(Math.abs(a) / 2 / 4046.86 * 10) / 10;
}

// A wobbly closed boundary of roughly the requested size (used by seed data and the demo walk).
function samplePlot(lat, lng, acres, n = 18, seed = 1) {
  const radius = Math.sqrt(acres * 4046.86 / Math.PI);
  const pts = [];
  let s = seed;
  const rand = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const r = radius * (0.82 + rand() * 0.3);
    const dy = r * Math.sin(t), dx = r * Math.cos(t) * 1.25;
    pts.push([+(lat + dy / 111320).toFixed(6), +(lng + dx / (111320 * Math.cos(lat * Math.PI / 180))).toFixed(6)]);
  }
  return pts;
}

module.exports = { areaAcres, samplePlot };

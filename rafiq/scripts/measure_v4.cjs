// Measures every word's width (canvas, 40px, its page's QPC V4 font) for scripts/rebreak_v4.py.
// Serve rafiq/dist on port 3040 first, then: node scripts/measure_v4.cjs  -> widths.json
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext()).newPage();
  await p.goto('http://localhost:3040/manifest.webmanifest').catch(()=>{});
  await p.goto('http://localhost:3040/qpc/sura-names.json');
  const out = await p.evaluate(async () => {
    const L = await (await fetch('/layout.json')).json(); const res = [];
    const cv = document.createElement('canvas').getContext('2d');
    for (let pg = 1; pg <= 604; pg++) {
      const f = new FontFace('q' + pg, `url(/qpc/p${pg}.woff2)`); await f.load(); document.fonts.add(f);
      cv.font = `40px q${pg}`;
      res.push(L.pages[pg - 1].map(line => Array.isArray(line[0]) ? line.map(w => +(cv.measureText(w[0]).width / 40).toFixed(4)) : line[0]));
    }
    return res;
  });
  fs.writeFileSync('widths.json', JSON.stringify(out)); await b.close();
})();

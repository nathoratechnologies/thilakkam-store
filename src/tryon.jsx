import { useEffect, useRef, useState } from 'react';
import { SHOP } from './config';

/* Try it on: the customer's own photo with the item placed on top.
   Everything happens in the browser; the photo is never uploaded. */

// Where an item starts on the photo: width (share of photo width) and centre (x, y).
const SPOTS = {
  earrings: { w: .16, x: .5, y: .32 }, jhumkas: { w: .16, x: .5, y: .32 },
  necklaces: { w: .38, x: .5, y: .45 }, bracelets: { w: .22, x: .5, y: .65 }, hair: { w: .3, x: .5, y: .15 },
  sarees: { w: .62, x: .5, y: .62 }, kurtis: { w: .58, x: .5, y: .58 }, dresses: { w: .62, x: .5, y: .62 },
  ethnic: { w: .62, x: .5, y: .62 }, shirts: { w: .58, x: .5, y: .55 }, pants: { w: .45, x: .5, y: .78 },
};
const DRESS = ['sarees', 'kurtis', 'dresses', 'ethnic', 'shirts', 'pants'];
export const isDress = p => DRESS.includes(p.cat) || /dress|saree|sari|kurti|gown|shirt|top|lehenga|churidar|frock|jeans|pant/i.test(p.cat + ' ' + p.name);
const spotOf = p => SPOTS[p.cat] || (isDress(p) ? SPOTS.dresses : { w: .3, x: .5, y: .45 });

const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

// Makes the plain background around the item transparent (flood fill from the edges), then trims it.
function cutOut(img, tol) {
  const s = Math.min(1, 800 / Math.max(img.width, img.height));
  const w = Math.round(img.width * s), h = Math.round(img.height * s);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  if (tol <= 0) return c;
  const d = g.getImageData(0, 0, w, h), px = d.data;
  const at = (x, y) => (y * w + x) * 4;
  // Background colour: average of the four corners.
  const ref = [0, 1, 2].map(k => ([at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)].reduce((a, i) => a + px[i + k], 0) / 4));
  const dist = i => Math.hypot(px[i] - ref[0], px[i + 1] - ref[1], px[i + 2] - ref[2]);
  const seen = new Uint8Array(w * h), stack = [];
  const push = (x, y) => { const n = y * w + x; if (!seen[n] && dist(n * 4) <= tol) { seen[n] = 1; stack.push(n); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const n = stack.pop(), x = n % w, y = (n / w) | 0;
    px[n * 4 + 3] = 0;
    if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1);
  }
  // Soften the edge: pixels next to the removed area fade by how close they are to the background.
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const n = y * w + x;
    if (seen[n] || !(seen[n - 1] || seen[n + 1] || seen[n - w] || seen[n + w])) continue;
    px[n * 4 + 3] = Math.min(255, Math.round(255 * Math.min(1, dist(n * 4) / (tol * 2))));
  }
  g.putImageData(d, 0, 0);
  // Trim to the visible item so it can be placed easily.
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[at(x, y) + 3] > 20) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return c;
  const t = document.createElement('canvas');
  t.width = x1 - x0 + 1; t.height = y1 - y0 + 1;
  t.getContext('2d').drawImage(c, x0, y0, t.width, t.height, 0, 0, t.width, t.height);
  return t;
}

export default function TryOn({ p, imgs, onClose, onBuy, inBag }) {
  const [src, setSrc] = useState(imgs[0]);
  const [photo, setPhoto] = useState(null);
  const [art, setArt] = useState(null);
  const [tol, setTol] = useState(isDress(p) ? 45 : 60);
  const [t, setT] = useState(() => ({ ...spotOf(p), r: 0, a: 1 }));
  const [err, setErr] = useState('');
  const canvas = useRef(null);
  const ptrs = useRef(new Map());
  const start = useRef(null);
  const url = useRef('');

  // Close on Escape; keep the page behind from scrolling.
  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; if (url.current) URL.revokeObjectURL(url.current); };
  }, [onClose]);

  useEffect(() => {
    let live = true;
    load(src).then(i => live && setArt(cutOut(i, tol))).catch(() => live && setErr('Could not load the item photo.'));
    return () => { live = false; };
  }, [src, tol]);

  // Draw the photo with the item on top.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !photo) return;
    const s = Math.min(1, 1080 / Math.max(photo.width, photo.height));
    c.width = Math.round(photo.width * s); c.height = Math.round(photo.height * s);
    const g = c.getContext('2d');
    g.drawImage(photo, 0, 0, c.width, c.height);
    if (!art) return;
    const w = t.w * c.width, h = w * art.height / art.width;
    g.save();
    g.globalAlpha = t.a;
    g.translate(t.x * c.width, t.y * c.height);
    g.rotate(t.r * Math.PI / 180);
    g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = w * .02; g.shadowOffsetY = w * .01;
    g.drawImage(art, -w / 2, -h / 2, w, h);
    g.restore();
  }, [photo, art, t]);

  async function pick(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr('');
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = URL.createObjectURL(f);
    try { setPhoto(await load(url.current)); setT({ ...spotOf(p), r: 0, a: 1 }); }
    catch { setErr('Could not open that photo. Try a JPG or PNG photo.'); }
  }

  // Drag with one finger; pinch with two to resize and turn.
  const pt = e => { const b = canvas.current.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height, b }; };
  const snap = () => { const [a, b] = [...ptrs.current.values()]; start.current = { t, a, b }; };
  const down = e => { try { canvas.current.setPointerCapture(e.pointerId); } catch {} ptrs.current.set(e.pointerId, pt(e)); snap(); };
  const up = e => { ptrs.current.delete(e.pointerId); snap(); };
  const move = e => {
    if (!ptrs.current.has(e.pointerId) || !start.current) return;
    ptrs.current.set(e.pointerId, pt(e));
    const s = start.current, [a, b] = [...ptrs.current.values()];
    if (b && s.b) {
      const ar = a.b.width / a.b.height;
      const len = (u, v) => Math.hypot((u.x - v.x) * ar, u.y - v.y), ang = (u, v) => Math.atan2(v.y - u.y, (v.x - u.x) * ar);
      setT({ ...s.t, w: Math.max(.05, Math.min(1.6, s.t.w * len(a, b) / Math.max(.01, len(s.a, s.b)))), r: s.t.r + (ang(a, b) - ang(s.a, s.b)) * 180 / Math.PI,
        x: s.t.x + ((a.x + b.x) - (s.a.x + s.b.x)) / 2, y: s.t.y + ((a.y + b.y) - (s.a.y + s.b.y)) / 2 });
    } else if (!b && !s.b) setT({ ...s.t, x: s.t.x + a.x - s.a.x, y: s.t.y + a.y - s.a.y });
  };
  const wheel = e => { e.preventDefault(); setT(v => ({ ...v, w: Math.max(.05, Math.min(1.6, v.w * (e.deltaY < 0 ? 1.06 : .94))) })); };
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.addEventListener('wheel', wheel, { passive: false });
    return () => c.removeEventListener('wheel', wheel);
  }, [photo]);

  function save() {
    canvas.current.toBlob(async b => {
      const file = new File([b], `${SHOP.name}-try-on.jpg`, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: p.name }); return; } catch (e2) { if (e2.name === 'AbortError') return; } }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/jpeg', .9);
  }

  const range = (id, label, k, min, max, step) => (
    <label htmlFor={id}>{label}<input id={id} type="range" min={min} max={max} step={step} value={t[k]} onChange={e => setT({ ...t, [k]: Number(e.target.value) })} /></label>
  );

  return (
    <div className="tryon" role="dialog" aria-modal="true" aria-labelledby="try-h">
      <div className="tbox">
        <div className="thead">
          <h2 className="h2" id="try-h">Try it on</h2>
          <button className="vclose" onClick={onClose} aria-label="Close">×</button>
        </div>
        {!photo ? (
          <div className="tstart">
            <p>Upload a photo of yourself and see <strong>{p.name}</strong> on you before you buy.</p>
            <p className="muted small">{isDress(p) ? 'Use a full photo, standing straight, facing the camera.' : 'Use a clear photo facing the camera, with your ears, neck or hands showing.'}</p>
            <div className="actions">
              <label className="btn" htmlFor="try-photo">Choose my photo</label>
              <label className="btn ghost" htmlFor="try-cam">Take a selfie</label>
            </div>
            <input id="try-photo" className="sr" type="file" accept="image/*" onChange={pick} />
            <input id="try-cam" className="sr" type="file" accept="image/*" capture="user" onChange={pick} />
            <p className="muted small">🔒 Your photo stays on your phone. It is not uploaded or saved by us.</p>
          </div>
        ) : (
          <div className="twork">
            <canvas ref={canvas} className="tcanvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
              role="img" aria-label={`${p.name} placed on your photo`} />
            <p className="muted small">Drag the item into place. Pinch with two fingers to resize and turn it.</p>
            {imgs.length > 1 && (
              <div className="thumbs" role="group" aria-label="Item photo to use">
                {imgs.map((s, n) => <button key={n} className="thumb" aria-pressed={src === s} onClick={() => setSrc(s)}><img src={s} alt={`Item photo ${n + 1}`} /></button>)}
              </div>
            )}
            <div className="tctl">
              {range('t-size', 'Size', 'w', .05, 1.6, .01)}
              {range('t-turn', 'Turn', 'r', -45, 45, 1)}
              {range('t-fade', 'See-through', 'a', .3, 1, .05)}
              <label htmlFor="t-bg">Remove background<input id="t-bg" type="range" min="0" max="140" step="5" value={tol} onChange={e => setTol(Number(e.target.value))} /></label>
            </div>
            <p className="muted small">This is a preview made from the item photo, so the fit and colour can look a little different in real life.</p>
            <div className="actions">
              <button className="btn" onClick={onBuy}>{inBag ? 'Go to bag' : 'Add to bag'}</button>
              <button className="btn ghost" onClick={save}>Save / share picture</button>
              <label className="btn ghost" htmlFor="try-photo2">Change photo</label>
              <input id="try-photo2" className="sr" type="file" accept="image/*" onChange={pick} />
            </div>
          </div>
        )}
        {err && <p className="err" role="alert">{err}</p>}
      </div>
    </div>
  );
}

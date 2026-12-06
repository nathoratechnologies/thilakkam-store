import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SHOP } from './config';

/* Try it on: the customer's own photo with the item placed on them automatically.
   An on-device AI model (MediaPipe pose) finds the ears, neck, shoulders and wrists.
   Everything runs in the browser; the photo is never uploaded. */

const DRESS = ['sarees', 'kurtis', 'dresses', 'ethnic', 'shirts', 'pants'];
export const isDress = p => DRESS.includes(p.cat) || /dress|saree|sari|kurti|gown|shirt|top|lehenga|churidar|frock|jeans|pant/i.test(p.cat + ' ' + p.name);
// What kind of item this is, for placing it on the body.
const kindOf = p => {
  const t = (p.cat + ' ' + p.name).toLowerCase();
  if (/pant|jeans|trouser|legging/.test(t)) return 'legs';
  if (isDress(p)) return 'body';
  if (/ear|jhumka|stud|hoop/.test(t)) return 'ears';
  if (/bracelet|bangle|kada|wrist|watch|hand ?chain|kaapu/.test(t)) return 'wrist';
  if (/hair|clip|tiara|maang|band/.test(t)) return 'hair';
  return 'neck'; // necklaces, chains, malas, pendants
};
const HINT = {
  body: 'Use a full photo, standing straight and facing the camera.',
  legs: 'Use a full photo, standing straight and facing the camera.',
  ears: 'Use a clear photo of your face, looking at the camera, with your ears showing.',
  wrist: 'Use a photo that shows your hand and arm clearly.',
  hair: 'Use a clear photo of your face, looking at the camera.',
  neck: 'Use a photo from the waist up, facing the camera, with your neck showing.',
};
// Fallback spots (share of photo width / height) when no person is found.
const SPOT = { body: [.62, .5, .62], legs: [.45, .5, .78], ears: [.16, .5, .32], wrist: [.22, .5, .65], hair: [.3, .5, .15], neck: [.38, .5, .45] };

const load = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });

// Trims transparent edges from a canvas region.
function trim(c, sx = 0, sw = c.width) {
  const px = c.getContext('2d').getImageData(sx, 0, sw, c.height).data;
  let x0 = sw, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < sw; x++) if (px[(y * sw + x) * 4 + 3] > 20) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  const t = document.createElement('canvas');
  t.width = x1 - x0 + 1; t.height = y1 - y0 + 1;
  t.getContext('2d').drawImage(c, sx + x0, y0, t.width, t.height, 0, 0, t.width, t.height);
  return t;
}

// Makes the plain background around the item transparent (flood fill from the edges).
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
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const n = y * w + x;
    if (seen[n] || !(seen[n - 1] || seen[n + 1] || seen[n - w] || seen[n + w])) continue;
    px[n * 4 + 3] = Math.min(255, Math.round(255 * Math.min(1, dist(n * 4) / (tol * 2))));
  }
  g.putImageData(d, 0, 0);
  return trim(c) || c;
}

// The pose model loads once, on the first try.
let poseModel = null;
function getPose() {
  poseModel ||= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const files = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm');
    const opts = d => ({ baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task', delegate: d }, runningMode: 'IMAGE', numPoses: 1 });
    try { return await PoseLandmarker.createFromOptions(files, opts('GPU')); }
    catch { return await PoseLandmarker.createFromOptions(files, opts('CPU')); }
  })();
  poseModel.catch(() => { poseModel = null; });
  return poseModel;
}

/* Places the item on the body. Returns parts in pixels of the photo: { img, x, y (centre), w, r (degrees) }. */
function layout(kind, art, lm, W, H) {
  const P = i => ({ x: lm[i].x * W, y: lm[i].y * H, v: lm[i].visibility ?? 1 });
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const deg = (a, b) => Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  const level = a => ((a + 90) % 180 + 180) % 180 - 90; // keep a line's tilt between -90 and 90
  const ok = (...i) => i.every(n => (lm[n].visibility ?? 1) > .4);
  const top = (img, x, y, w, r = 0) => ({ img, x, y: y + w * img.height / img.width / 2, w, r }); // placed by its top edge
  const ls = P(11), rs = P(12), sw = d(ls, rs), sm = mid(ls, rs), tilt = level(deg(rs, ls));
  if (kind === 'ears' && ok(7, 8)) {
    const le = P(7), re = P(8), ed = d(le, re);
    const [a, b] = le.x < re.x ? [le, re] : [re, le];
    const wide = art.width > art.height * 1.15;
    const left = wide ? trim(art, 0, art.width >> 1) : art, right = wide ? trim(art, art.width >> 1, art.width - (art.width >> 1)) : art;
    const w = ed * (wide ? .16 : .2);
    return [top(left || art, a.x - ed * .02, a.y + ed * .12, w), top(right || art, b.x + ed * .02, b.y + ed * .12, w)];
  }
  if (kind === 'hair' && ok(0, 7, 8)) {
    const ed = d(P(7), P(8)), n = P(0);
    return [{ img: art, x: n.x, y: n.y - ed * .85, w: ed * .9, r: tilt }];
  }
  if (kind === 'wrist' && ok(13, 14, 15, 16) || kind === 'wrist' && (ok(13, 15) || ok(14, 16))) {
    const [e, wr] = (lm[15].visibility ?? 1) >= (lm[16].visibility ?? 1) ? [P(13), P(15)] : [P(14), P(16)];
    const at = { x: wr.x + (e.x - wr.x) * .12, y: wr.y + (e.y - wr.y) * .12 };
    return [{ img: art, x: at.x, y: at.y, w: Math.max(sw * .26, d(e, wr) * .45), r: 0 }];
  }
  if (!ok(11, 12)) return null;
  if (kind === 'neck') {
    const m = ok(9, 10) ? mid(P(9), P(10)) : { x: sm.x, y: sm.y - sw * .45 };
    return [top(art, sm.x, m.y + (sm.y - m.y) * .5, sw * .52, tilt)];
  }
  if (kind === 'legs' && ok(23, 24)) {
    const lh = P(23), rh = P(24), hm = mid(lh, rh);
    return [top(art, hm.x, hm.y - d(lh, rh) * .25, d(lh, rh) * 2.1, level(deg(rh, lh)))];
  }
  if (kind === 'body' || kind === 'legs') return [top(art, sm.x, sm.y - sw * .14, sw * 1.55, tilt)];
  return null;
}

export default function TryOn({ p, imgs: shown, onClose, onBuy, inBag }) {
  const kind = kindOf(p);
  // The clean try-on photo (if the shop added one) goes first.
  const imgs = p.tryImg ? [p.tryImg, ...shown] : shown;
  const [src, setSrc] = useState(imgs[0]);
  const [photo, setPhoto] = useState(null);
  const [art, setArt] = useState(null);
  const [tol, setTol] = useState(kind === 'body' || kind === 'legs' ? 45 : 60);
  const [pose, setPose] = useState(undefined); // undefined = finding, null = not found
  const [t, setT] = useState({ dx: 0, dy: 0, s: 1, r: 0, a: 1 });
  const [err, setErr] = useState('');
  const canvas = useRef(null);
  const ptrs = useRef(new Map());
  const start = useRef(null);
  const url = useRef('');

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

  // Find the person in the photo.
  useEffect(() => {
    if (!photo) return;
    let live = true;
    setPose(undefined);
    getPose().then(m => { if (live) setPose(m.detect(photo).landmarks?.[0] || null); })
      .catch(e => { console.error(e); if (live) setPose(null); });
    return () => { live = false; };
  }, [photo]);

  const W = photo ? Math.round(photo.width * Math.min(1, 1080 / Math.max(photo.width, photo.height))) : 0;
  const H = photo ? Math.round(photo.height * W / photo.width) : 0;
  let parts = null;
  if (photo && art && pose !== undefined) {
    parts = (pose && layout(kind, art, pose, W, H)) || (() => { const [w, x, y] = SPOT[kind]; return [{ img: art, x: x * W, y: y * H, w: w * W, r: 0 }]; })();
  }
  const found = !!(pose && art && layout(kind, art, pose, W, H));

  useEffect(() => {
    const c = canvas.current;
    if (!c || !photo) return;
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.drawImage(photo, 0, 0, W, H);
    if (!parts) return;
    const ax = parts.reduce((s, q) => s + q.x, 0) / parts.length, ay = parts.reduce((s, q) => s + q.y, 0) / parts.length;
    parts.forEach(q => {
      const w = q.w * t.s, h = w * q.img.height / q.img.width;
      g.save();
      g.globalAlpha = t.a;
      g.translate(ax + (q.x - ax) * t.s + t.dx * W, ay + (q.y - ay) * t.s + t.dy * H);
      g.rotate((q.r + t.r) * Math.PI / 180);
      g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = w * .03; g.shadowOffsetY = w * .015;
      g.drawImage(q.img, -w / 2, -h / 2, w, h);
      g.restore();
    });
  });

  async function pick(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr('');
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = URL.createObjectURL(f);
    try { setPhoto(await load(url.current)); setT({ dx: 0, dy: 0, s: 1, r: 0, a: 1 }); }
    catch { setErr('Could not open that photo. Try a JPG or PNG photo.'); }
  }

  // Fine-tune by hand: drag with one finger, pinch with two to resize and turn.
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
      setT({ ...s.t, s: Math.max(.2, Math.min(4, s.t.s * len(a, b) / Math.max(.01, len(s.a, s.b)))), r: s.t.r + (ang(a, b) - ang(s.a, s.b)) * 180 / Math.PI,
        dx: s.t.dx + ((a.x + b.x) - (s.a.x + s.b.x)) / 2, dy: s.t.dy + ((a.y + b.y) - (s.a.y + s.b.y)) / 2 });
    } else if (!b && !s.b) setT({ ...s.t, dx: s.t.dx + a.x - s.a.x, dy: s.t.dy + a.y - s.a.y });
  };
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const wheel = e => { e.preventDefault(); setT(v => ({ ...v, s: Math.max(.2, Math.min(4, v.s * (e.deltaY < 0 ? 1.06 : .94))) })); };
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

  // Rendered on <body> so it always sits above the page header.
  return createPortal(
    <div className="tryon" role="dialog" aria-modal="true" aria-labelledby="try-h" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="tbox">
        <div className="thead">
          <h2 className="h2" id="try-h">Try it on</h2>
          <button className="vclose" onClick={onClose} aria-label="Close">×</button>
        </div>
        {!photo ? (
          <div className="tstart">
            <p>Upload a photo of yourself. We place <strong>{p.name}</strong> on you automatically.</p>
            <p className="muted small">{HINT[kind]}</p>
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
            <div className="tstage">
              <canvas ref={canvas} className="tcanvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
                role="img" aria-label={`${p.name} placed on your photo`} />
              {pose === undefined && <div className="tbusy" role="status"><span className="tspin" aria-hidden="true" />Finding you in the photo…</div>}
            </div>
            {pose !== undefined && <p className={found ? 'ok' : 'muted small'} role="status">{found
              ? '✨ Placed on you. Drag or pinch to adjust if needed.'
              : `Could not find your ${kind === 'ears' || kind === 'hair' ? 'face' : kind === 'wrist' ? 'hand' : 'body'} clearly. ${HINT[kind]} Or drag the item into place.`}</p>}
            {imgs.length > 1 && (
              <div className="thumbs" role="group" aria-label="Item photo to use">
                {imgs.map((s, n) => <button key={n} className="thumb" aria-pressed={src === s} onClick={() => setSrc(s)}><img src={s} alt={`Item photo ${n + 1}`} /></button>)}
              </div>
            )}
            <div className="tctl">
              {range('t-size', 'Size', 's', .2, 4, .01)}
              {range('t-turn', 'Turn', 'r', -45, 45, 1)}
              {range('t-fade', 'See-through', 'a', .3, 1, .05)}
              <label htmlFor="t-bg">Remove background<input id="t-bg" type="range" min="0" max="140" step="5" value={tol} onChange={e => setTol(Number(e.target.value))} /></label>
            </div>
            <p className="muted small">This preview is made from the item photo, so the fit and colour can look a little different in real life.</p>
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
    </div>,
    document.body,
  );
}

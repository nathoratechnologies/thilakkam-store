import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useShop } from './ctx';
import { SHOP } from './config';

// Grand opening posters, shown until the admin adds a poster in Dashboard > Posters.
export const DEMO_POSTERS = [
  { id: 'open1', tag: 'Now online', title: 'The shop, on your phone',
    text: 'The same earrings, chains and dresses you see on our shelves. Order from home and we deliver to your door.' },
  { id: 'open2', tag: 'New stock', title: 'New cards go up every week',
    text: 'Jhumkas, studs, bracelets and hair pieces come in all the time. Check back, or ask us on WhatsApp for something specific.' },
  { id: 'open3', tag: 'How ordering works', title: 'Order here, confirm on WhatsApp',
    text: 'Add pieces to your bag and place the order. We message you to confirm the price and the delivery date.' },
]
export const POSTER_TAGS = ['Grand opening', 'Shop offer', 'Item offer', 'New arrivals', 'News'];

// Active posters, newest first; the opening posters if there are none yet.
export function usePosters() {
  const { posters } = useShop();
  if (posters === null) return null;
  const live = posters.filter(p => p.active !== false);
  return live.length ? live : DEMO_POSTERS;
}


// Auto-advancing index; pauses while `hold` is true.
function useSlides(n, hold, ms = 4500) {
  const [i, setI] = useState(0);
  useEffect(() => { if (i >= n) setI(0); }, [n, i]);
  useEffect(() => {
    if (n < 2 || hold) return;
    const t = setInterval(() => setI(x => (x + 1) % n), ms);
    return () => clearInterval(t);
  }, [n, hold, ms]);
  return [Math.min(i, Math.max(0, n - 1)), setI];
}

/* One poster: a photo with text on top, or a designed text poster when there is no photo. */
export function Poster({ p, onGo }) {
  const { products } = useShop();
  const item = p.productId && (products || []).find(x => x.id === p.productId);
  return (
    <div className={'poster' + (p.img ? ' photo' : ' design')}>
      {p.img && <img className="pimg" src={p.img} alt="" />}
      <div className="ptext">
        {p.tag && <span className="ptag">{p.tag}</span>}
        {p.title && <h2 className="ptitle">{p.title}</h2>}
        {p.text && <p className="pbody">{p.text}</p>}
        {item && <Link to={'/p/' + item.id} className="btn sm" onClick={onGo}>Shop {item.name}</Link>}
        {!p.img && <span className="pbrand">{SHOP.malayalam} · {SHOP.name}</span>}
      </div>
    </div>
  );
}

function Dots({ n, i, set }) {
  if (n < 2) return null;
  return (
    <div className="pdots">
      {Array.from({ length: n }, (_, k) => <button key={k} aria-label={`Poster ${k + 1} of ${n}`} aria-pressed={k === i} onClick={() => set(k)} />)}
    </div>
  );
}

/* Sliding banner on the home page. */
export function PosterBanner() {
  const list = usePosters();
  const [hold, setHold] = useState(false);
  const [i, setI] = useSlides(list?.length || 0, hold);
  if (!list) return null;
  return (
    <section className="wrap pbanner" aria-label="Offers and news" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
      <div className="pslides">
        {list.map((p, k) => <div key={p.id} className={'pslide' + (k === i ? ' on' : '')} aria-hidden={k !== i}><Poster p={p} /></div>)}
      </div>
      <Dots n={list.length} i={i} set={setI} />
    </section>
  );
}


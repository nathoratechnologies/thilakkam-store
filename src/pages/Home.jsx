import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { collection, deleteDoc, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useShop } from '../ctx';
import { SHOP, SECTIONS, allCats, inSection, priceText, hasPrice, catName, askPriceLink, daysText, bagKey, inBag } from '../config';
import { STORE_PHOTOS } from '../catalog';
import { Gem, Spark, Loader, useReveal, Stars, RatingBadge, Reel, reelEmbed } from '../ui';
import { when } from './Orders';
import { PosterBanner } from '../posters';
import TryOn, { isDress } from '../tryon';

// Puts one piece in the bag (if it is not there yet) and opens the bag / address page. Quantity is changed there.
// Signed-out visitors login first; Login then sends them on to the bag.
function useBuy() {
  const { user, cart, add } = useShop();
  const nav = useNavigate();
  return (id, size) => { const k = bagKey(id, size); if (!cart[k]) add(k, 1); nav(user === null ? '/login' : '/cart', user === null ? { state: { buy: true } } : undefined); };
}

function Card({ p, i }) {
  const buy = useBuy();
  const ref = useReveal();
  const { cart, ratings } = useShop();
  const q = inBag(cart, p.id);
  const out = !(p.stock > 0);
  const rt = ratings[p.id];
  const sized = p.sizes?.length > 0;
  return (
    <article ref={ref} className="card reveal" style={{ transitionDelay: (i % 4) * 70 + 'ms' }}>
      <Link to={'/p/' + p.id} className="pic">
        {p.img ? <img src={p.img} alt={p.name} loading="lazy" /> : <Gem size={64} />}
        {out ? <span className="tag out">Sold out</span> : p.stock <= 3 ? <span className="tag">Only {p.stock} left</span> : null}
        {reelEmbed(p.reel) && <span className="tag reeltag">▶ Reel</span>}
      </Link>
      <div className="info">
        <span className="cat">{catName(p.cat)}</span>
        <Link to={'/p/' + p.id} className="name">{p.name}</Link>
        {rt && <RatingBadge avg={rt.avg} count={rt.count} />}
        <div className="row">
          {hasPrice(p.price)
            ? <span className="price">{priceText(p.price)}</span>
            : <a className="price ask asklink" href={askPriceLink(p)} target="_blank" rel="noopener">Request price</a>}
          {sized && !out
            ? <Link className="btn sm" to={'/p/' + p.id}>Choose size</Link>
            : <button className={'btn sm' + (q ? ' ghost' : '')} disabled={out} onClick={() => buy(p.id)}>{q ? 'Go to bag' : 'Add'}</button>}
        </div>
      </div>
    </article>
  );
}

export default function Home() {
  const { products } = useShop();
  const [cat, setCat] = useState('all');
  const [sec, setSec] = useState('all');
  const [q, setQ] = useState('');
  const reels = (products || []).filter(p => reelEmbed(p.reel));
  const inSec = (products || []).filter(p => inSection(p, sec));
  const cats = allCats(products).filter(([k]) => k === 'all' || inSec.some(p => p.cat === k));
  const list = inSec.filter(p => (cat === 'all' || p.cat === cat) && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const pickSec = s => { setSec(s); setCat('all'); };

  return (
    <>
      <section className="hero">
        <Spark className="s1" /><Spark className="s2" /><Spark className="s3" />
        <div className="hglow" aria-hidden="true" />
        <div className="hring" aria-hidden="true" />
        <div className="wrap hero-in">
          <span className="nowopen pop">✦ Now open ✦</span>
          <div className="eyebrow rise" style={{ animationDelay: '0ms' }}>{SHOP.malayalam} · {SHOP.tagline}</div>
          <h1 className="rise" style={{ animationDelay: '120ms' }}>Ornaments that make every day <em>shine</em></h1>
          <p className="rise" style={{ animationDelay: '240ms' }}>Fashion ornaments and dresses for ladies and gents. Try them on with your own photo, add to bag, place your order, and we confirm it on WhatsApp.</p>
          <a href="#shop" className="btn rise" style={{ animationDelay: '360ms' }}>Shop the collection</a>
        </div>
      </section>

      <div className="marquee" aria-hidden="true">
        <div className="mtrack">
          {[0, 1].map(n => <span key={n}>{['Grand opening', 'Earrings', 'Jhumkas', 'Necklaces', 'Bracelets', 'Sarees', 'Kurtis', 'Dresses', 'Ladies', 'Gents', 'Try it on', 'Order on WhatsApp'].map(t => <b key={t}>{t} <i>✦</i> </b>)}</span>)}
        </div>
      </div>

      <PosterBanner />

      <section id="shop" className="wrap page">
        <div className="sections" role="group" aria-label="Shop for">
          {SECTIONS.map(([k, l]) => (
            <button key={k} className="sec" aria-pressed={sec === k} onClick={() => pickSec(k)}>
              <span className="secicon" aria-hidden="true">{k === 'women' ? '♀' : k === 'men' ? '♂' : '✦'}</span>{l}
              <small>{k === 'all' ? (products || []).length : (products || []).filter(p => inSection(p, k)).length} items</small>
            </button>
          ))}
        </div>
        <div className="tools">
          <div className="chips" role="group" aria-label="Categories">
            {cats.map(([k, l]) => <button key={k} className="chip" aria-pressed={cat === k} onClick={() => setCat(k)}>{l}</button>)}
          </div>
          <input className="search" id="search" type="search" placeholder="Search ornaments" aria-label="Search" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        {products === null ? <Loader /> : list.length === 0
          ? <p className="empty">{products.length ? 'Nothing matches. Try another search.' : 'New items are being added. Check back in a little while.'}</p>
          : <div className="grid">{list.map((p, i) => <Card key={p.id} p={p} i={i} />)}</div>}
      </section>

      {reels.length > 0 && (
        <section className="wrap page store" aria-labelledby="reels-h">
          <h2 className="h2" id="reels-h">Reels</h2>
          <p className="muted">See the pieces up close. Tap the name to order.</p>
          <div className="strip reels">
            {reels.map(p => (
              <div className="reelcard" key={p.id}>
                <Reel url={p.reel} title={'Reel: ' + p.name} />
                <Link to={'/p/' + p.id} className="lname">{p.name}</Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {STORE_PHOTOS.length > 0 && (
        <section className="wrap page store" aria-labelledby="store-h">
          <h2 className="h2" id="store-h">From our store</h2>
          <p className="muted">A peek at the collection on our shelves. Ask us on WhatsApp for anything you see here.</p>
          <div className="strip">{STORE_PHOTOS.map((src, n) => <img key={src} src={src} alt={`${SHOP.name} store display ${n + 1}`} loading="lazy" />)}</div>
        </section>
      )}
    </>
  );
}

export function Product() {
  const { id } = useParams();
  const buy = useBuy();
  const { products, cart, ratings } = useShop();
  const [shown, setShown] = useState(0);
  const [big, setBig] = useState(false);
  const [tryOn, setTryOn] = useState(false);
  const [size, setSize] = useState('');
  const [ask, setAsk] = useState(false);
  useEffect(() => { setSize(''); setAsk(false); }, [id]); // new item, new size choice
  if (products === null) return <Loader />;
  const p = products.find(x => x.id === id);
  if (!p) return <div className="wrap page narrow"><p className="empty">This item is no longer available.</p><Link to="/" className="btn">Back to shop</Link></div>;
  const sizes = p.sizes || [];
  const q = cart[bagKey(p.id, size)] || 0;
  const out = !(p.stock > 0);
  // Sized items need a size first.
  const take = () => { if (sizes.length && !size) { setTryOn(false); setAsk(true); document.getElementById('sizes')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; } buy(p.id, size); };
  const imgs = p.imgs?.length ? p.imgs : p.img ? [p.img] : [];
  return (
    <div className="wrap page detail fade">
      <div className="gallery">
        <div className="pic big">{imgs.length
          ? <button className="zoomin" onClick={() => setBig(true)} aria-label={'View larger photo of ' + p.name}>
              <img src={imgs[Math.min(shown, imgs.length - 1)]} alt={p.name} />
              <span className="zoomhint" aria-hidden="true">⤢ Tap to zoom</span>
            </button>
          : <Gem size={96} />}</div>
        {big && <Viewer imgs={imgs} start={Math.min(shown, imgs.length - 1)} name={p.name} onClose={n => { setShown(n); setBig(false); }} />}
        {imgs.length > 1 && (
          <div className="thumbs">
            {imgs.map((src, n) => (
              <button key={n} className="thumb" aria-pressed={shown === n} aria-label={`Photo ${n + 1} of ${imgs.length}`} onClick={() => setShown(n)}><img src={src} alt="" /></button>
            ))}
          </div>
        )}
      </div>
      <div className="dinfo">
        <span className="cat">{catName(p.cat)}</span>
        <h1 className="h1">{p.name}</h1>
        {ratings[p.id] && <a href="#reviews" className="rlink"><RatingBadge avg={ratings[p.id].avg} count={ratings[p.id].count} /> <span>See reviews</span></a>}
        <div className={'price big' + (hasPrice(p.price) ? '' : ' ask')}>{priceText(p.price)}</div>
        {!hasPrice(p.price) && <>
          <a className="btn wa" href={askPriceLink(p)} target="_blank" rel="noopener">Request price on WhatsApp</a>
          <p className="muted small">Or add it to your bag and place the order. We share the price on WhatsApp before confirming.</p>
        </>}
        {p.desc && <p className="muted">{p.desc}</p>}
        <p className="muted">{out ? 'Sold out' : p.stock <= 3 ? `Only ${p.stock} left` : 'In stock'}</p>
        {daysText(p.days) && <p className="eta">🚚 {daysText(p.days)}</p>}
        {imgs.length > 0 && !out && (
          <div className="trycall">
            <div><strong>✨ See it on you</strong><span className="muted small">Want to try this {isDress(p) ? 'dress' : 'piece'} on your own photo before you buy?</span></div>
            <button className="btn sm" onClick={() => setTryOn(true)}>Try it on</button>
          </div>
        )}
        {tryOn && <TryOn p={p} imgs={imgs} inBag={q > 0} onClose={() => setTryOn(false)} onBuy={take} />}
        {sizes.length > 0 && !out && (
          <div className="sizes" id="sizes" role="group" aria-labelledby="size-h">
            <span id="size-h" className="small">Size{size ? ': ' + size : ''}</span>
            <div className="chips">
              {sizes.map(s => <button key={s} className="chip sm" aria-pressed={size === s} onClick={() => { setSize(s); setAsk(false); }}>{s}</button>)}
            </div>
            {ask && <p className="err" role="alert">Choose your size first.</p>}
          </div>
        )}
        <div className="actions">
          <button className="btn" disabled={out} onClick={take}>{q ? 'Go to bag' : 'Add to bag'}</button>
        </div>
        {reelEmbed(p.reel) && <div className="preel"><h2 className="h2">Watch the reel</h2><Reel url={p.reel} title={'Reel: ' + p.name} /></div>}
      </div>
      <Reviews pid={p.id} />
    </div>
  );
}

/* Full-screen photo viewer: arrows / swipe for the next photo, tap the photo to zoom in. */
function Viewer({ imgs, start, name, onClose }) {
  const [n, setN] = useState(start);
  const [zoom, setZoom] = useState(false);
  const x0 = useRef(null);
  const go = d => { setZoom(false); setN(i => (i + d + imgs.length) % imgs.length); };
  const close = () => onClose(n);
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; };
  });
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={'Photos of ' + name}
      onTouchStart={e => { x0.current = e.touches.length === 1 ? e.touches[0].clientX : null; }}
      onTouchEnd={e => { if (zoom || x0.current === null || imgs.length < 2) return; const dx = e.changedTouches[0].clientX - x0.current; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
      <button className="vclose" autoFocus onClick={close} aria-label="Close">×</button>
      <div className={'vstage' + (zoom ? ' zoomed' : '')} onClick={e => e.target === e.currentTarget && close()}>
        <img key={n} src={imgs[n]} alt={`${name}, photo ${n + 1} of ${imgs.length}`} onClick={() => setZoom(z => !z)} />
      </div>
      {imgs.length > 1 && <>
        <button className="varrow prev" onClick={() => go(-1)} aria-label="Previous photo">‹</button>
        <button className="varrow next" onClick={() => go(1)} aria-label="Next photo">›</button>
        <div className="vcount">{n + 1} / {imgs.length}</div>
      </>}
      <div className="vhint">{zoom ? 'Tap photo to zoom out' : 'Tap photo to zoom in'}</div>
    </div>
  );
}

/* ---------- Ratings & reviews, Flipkart style ---------- */
const removeReview = r => {
  deleteDoc(doc(db, 'reviews', r.id));
  if (r.photoCount) deleteDoc(doc(db, 'reviewPhotos', r.id)).catch(() => {});
};
const SORTS = [['new', 'Newest'], ['high', 'Highest rated'], ['low', 'Lowest rated'], ['photos', 'With photos']];

function Reviews({ pid }) {
  const { reviews, ratings, user } = useShop();
  const [photos, setPhotos] = useState({}); // review id -> photos
  const [zoom, setZoom] = useState(null);
  const [sort, setSort] = useState('new');
  const box = useRef(null);
  const { hash } = useLocation();
  const team = user && user.role !== 'customer';

  useEffect(() => onSnapshot(query(collection(db, 'reviewPhotos'), where('productId', '==', pid)), s => {
    const m = {};
    s.docs.forEach(d => { m[d.id] = d.data().photos || []; });
    setPhotos(m);
  }, () => setPhotos({})), [pid]);
  useEffect(() => { if (hash === '#reviews') box.current?.scrollIntoView({ behavior: 'smooth' }); }, [hash]);
  useEffect(() => {
    if (!zoom) return;
    const k = e => e.key === 'Escape' && setZoom(null);
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [zoom]);

  const list = reviews.filter(r => r.productId === pid);
  const rt = ratings[pid];
  const by = { high: (a, b) => b.rating - a.rating, low: (a, b) => a.rating - b.rating, photos: (a, b) => (b.photoCount || 0) - (a.photoCount || 0) };
  const sorted = by[sort] ? [...list].sort(by[sort]) : list;
  const allPhotos = list.flatMap(r => (photos[r.id] || []).map(src => ({ src, r })));
  const Thumbs = ({ items }) => (
    <div className="cphotos">
      {items.map((x, n) => <button key={n} className="thumb" onClick={() => setZoom(x)} aria-label={`Customer photo ${n + 1} from ${x.r.name}`}><img src={x.src} alt="" loading="lazy" /></button>)}
    </div>
  );

  return (
    <section className="reviews panel" id="reviews" ref={box} aria-labelledby="rv-h">
      <h2 className="h2" id="rv-h">Ratings & reviews</h2>
      {!rt ? <p className="muted">No reviews yet. Bought this? Rate it from <Link to="/orders">My orders</Link> once it is delivered.</p> : <>
        <div className="rsum">
          <div className="ravg">
            <div className="big">{rt.avg.toFixed(1)} <span>★</span></div>
            <div className="muted small">{rt.count} {rt.count === 1 ? 'rating' : 'ratings'} · {list.filter(r => r.text).length} reviews</div>
          </div>
          <ul className="bars" aria-label="Rating breakdown">
            {[5, 4, 3, 2, 1].map(n => {
              const c = list.filter(r => r.rating === n).length;
              return <li key={n}><span>{n} ★</span><i><b className={'r' + n} style={{ width: (c / rt.count * 100) + '%' }} /></i><span>{c}</span></li>;
            })}
          </ul>
        </div>

        {allPhotos.length > 0 && <>
          <h3 className="h3">Customer photos ({allPhotos.length})</h3>
          <Thumbs items={allPhotos} />
        </>}

        <div className="chips sub" role="group" aria-label="Sort reviews">
          {SORTS.map(([k, l]) => <button key={k} className="chip sm" aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>)}
        </div>
        <ul className="rlist">
          {sorted.map(r => (
            <li key={r.id}>
              <div className="rhead"><span className={'rpill r' + r.rating}>{r.rating} ★</span><strong>{r.name || 'Customer'}</strong></div>
              {r.text && <p>{r.text}</p>}
              {(photos[r.id] || []).length > 0 && <Thumbs items={photos[r.id].map(src => ({ src, r }))} />}
              <div className="muted small">✔ Verified buyer · {when(r.updatedAt || r.createdAt)}
                {team && <> · <button className="link danger" onClick={() => removeReview(r)}>Remove</button></>}
              </div>
            </li>
          ))}
        </ul>
      </>}

      {zoom && (
        <div className="zoom" role="dialog" aria-modal="true" aria-label="Customer photo" onClick={() => setZoom(null)}>
          <figure onClick={e => e.stopPropagation()}>
            <img src={zoom.src} alt={'Photo from ' + zoom.r.name} />
            <figcaption><Stars value={zoom.r.rating} /> {zoom.r.name}{zoom.r.text ? ' · ' + zoom.r.text : ''}</figcaption>
            <button className="btn sm ghost" autoFocus onClick={() => setZoom(null)}>Close</button>
          </figure>
        </div>
      )}
    </section>
  );
}

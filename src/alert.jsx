import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { useShop } from './ctx';
import { SHOP, shortId, totalText } from './config';

/* New-order alert for admin and staff while the website is open: sound, banner and system notification. */
export default function OrderAlert() {
  const { user } = useShop();
  const team = !!user && user.role !== 'customer';
  const [list, setList] = useState([]);
  const [perm, setPerm] = useState(() => 'Notification' in window ? Notification.permission : 'none');
  const audio = useRef(null);

  // Browsers allow sound only after the first tap.
  useEffect(() => {
    if (!team) return;
    const unlock = () => { try { audio.current ||= new AudioContext(); audio.current.resume(); } catch {} };
    addEventListener('pointerdown', unlock);
    return () => removeEventListener('pointerdown', unlock);
  }, [team]);

  useEffect(() => {
    if (!team) { setList([]); return; }
    let first = true;
    return onSnapshot(query(collection(db, 'orders'), where('status', '==', 'Placed')), s => {
      const added = s.docChanges().filter(c => c.type === 'added').map(c => ({ id: c.doc.id, ...c.doc.data() }));
      if (first) { first = false; return; }
      // Ignore an old order that was only set back to Placed.
      const fresh = added.filter(o => !o.updatedAt);
      if (!fresh.length) return;
      setList(l => [...fresh, ...l]);
      const ac = audio.current;
      if (ac) [0, .25, .5].forEach(t => {
        const osc = ac.createOscillator(), g = ac.createGain();
        osc.frequency.value = 880;
        g.gain.value = .2;
        osc.connect(g).connect(ac.destination);
        osc.start(ac.currentTime + t);
        osc.stop(ac.currentTime + t + .15);
      });
      navigator.vibrate?.([200, 100, 200]);
      // Android Chrome does not allow this call; the banner and sound still work there.
      try { if (Notification.permission === 'granted') new Notification(`New order - ${SHOP.name}`, { body: `${fresh[0].name} · ${totalText(fresh[0].items, fresh[0].total)}`, icon: '/logo.png' }); } catch {}
    }, e => console.error(e));
  }, [team]);

  if (!team) return null;
  return (
    <div className="oalert" role="status">
      {perm === 'default' && <button className="btn sm ghost" onClick={async () => setPerm(await Notification.requestPermission())}>Turn on order alerts</button>}
      {list.length > 0 && (
        <div className="oabox">
          <strong>🔔 {list.length} new {list.length === 1 ? 'order' : 'orders'}</strong>
          <span className="small">{shortId(list[0].id)} · {list[0].name}</span>
          <Link className="btn sm" to="/admin" onClick={() => setList([])}>View</Link>
          <button className="link" onClick={() => setList([])}>Close</button>
        </div>
      )}
    </div>
  );
}

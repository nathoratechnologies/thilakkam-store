// ===== Shop details: change these =====
export const SHOP = {
  name: 'Thilakkam',
  malayalam: 'തിളക്കം',
  tagline: 'Lifestyle Store',
  whatsapp: '919446760354', // your WhatsApp number: country code + number, no + or spaces
  instagram: '',            // e.g. thilakkam.store (optional)
};

export const STATUSES = ['Placed', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];
// Shop categories [key, label]. Only categories that have items show on the shop page.
export const CATS = [
  ['all', 'All'], ['earrings', 'Earrings'], ['jhumkas', 'Jhumkas'], ['necklaces', 'Necklaces & Chains'], ['bracelets', 'Bracelets'],
  ['hair', 'Hair Accessories'], ['ladies', 'Ladies'], ['gents', 'Gents'],
  ['sarees', 'Sarees'], ['kurtis', 'Kurtis & Tops'], ['dresses', 'Dresses & Gowns'], ['ethnic', 'Ethnic Sets'],
  ['shirts', 'Shirts & T-Shirts'], ['pants', 'Pants & Jeans'],
];
export const catName = k => (CATS.find(c => c[0] === k) || [k, k])[1];
// Fixed categories plus any new ones typed in while adding items (stored as the typed name).
export const allCats = (products = []) => {
  const extra = [...new Set((products || []).map(p => p.cat).filter(c => c && !CATS.some(x => x[0] === c)))].sort();
  return [...CATS, ...extra.map(c => [c, c])];
};
// Typed category text -> category key. Reuses an existing category when the name matches.
export const catKey = (text, products) => {
  const t = text.trim().replace(/\s+/g, ' ');
  const low = t.toLowerCase();
  const hit = allCats(products).find(([k, l]) => k !== 'all' && (k.toLowerCase() === low || l.toLowerCase() === low));
  return hit ? hit[0] : t.charAt(0).toUpperCase() + t.slice(1);
};

// Shop sections: Women / Men. Items keep a `who` field ('women' | 'men' | 'both').
export const SECTIONS = [['all', 'All'], ['women', 'Women'], ['men', 'Men']];
// Older items without `who`: the Gents category is Men, everything else Women.
export const whoOf = p => p.who || (p.cat === 'gents' ? 'men' : 'women');
export const inSection = (p, s) => s === 'all' || whoOf(p) === s || whoOf(p) === 'both';
export const rupee = n => '₹' + Number(n || 0).toLocaleString('en-IN');
// Price is optional. Items without a price show "Price on request" and are priced on WhatsApp.
export const hasPrice = n => n !== null && n !== undefined && n !== '' && Number(n) > 0;
export const ASK = 'Price on request';
export const priceText = n => hasPrice(n) ? rupee(n) : ASK;
export const lineText = (price, qty) => hasPrice(price) ? rupee(price * qty) : ASK;
// Order total; mentions items that still need a price.
export const totalText = (items, total) => {
  const ask = items.some(i => !hasPrice(i.price));
  if (!ask) return rupee(total);
  return total > 0 ? `${rupee(total)} + items on request` : ASK;
};
// Delivery time. Items carry `days`; an order can get a fixed date (deliverBy, 'YYYY-MM-DD') from the dashboard.
export const daysText = d => Number(d) > 0 ? `Delivery in about ${d} ${Number(d) === 1 ? 'day' : 'days'}` : '';
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const deliverBy = o => {
  if (o.deliverBy) return o.deliverBy;
  const days = Math.max(0, ...(o.items || []).map(i => Number(i.days) || 0));
  if (!days) return '';
  const d = new Date(o.createdAt);
  d.setDate(d.getDate() + days);
  return ymd(d);
};
export const dateText = s => s ? new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
// Sizes (dresses). A bag key is "productId" or "productId|size".
export const parseSizes = s => [...new Set(String(s || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean))].slice(0, 20);
export const bagKey = (id, size) => size ? id + '|' + size : id;
export const splitKey = k => { const n = k.indexOf('|'); return n < 0 ? { id: k, size: '' } : { id: k.slice(0, n), size: k.slice(n + 1) }; };
export const inBag = (cart, id) => Object.keys(cart).some(k => splitKey(k).id === id);
export const sizeText = i => i.size ? ` (Size ${i.size})` : '';
export const shortId = id => '#' + id.slice(-6).toUpperCase();
// WhatsApp link for a customer to ask the shop the price of an item that has none.
export const askPriceLink = p => `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(
  `Hi ${SHOP.name}, I would like to know the price of this item:\n${p.name}\n${location.origin}/p/${p.id}`)}`;

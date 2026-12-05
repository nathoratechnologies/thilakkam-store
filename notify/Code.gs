/* Thilakkam: email + WhatsApp to the shop owner for each new order.
   Runs in Google Apps Script (free). Setup: see README.md. Keep keys in Script Properties, not here. */
const PROJECT = 'thilakkam-store';
const BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents';

// Run once by hand: asks permission, skips old orders, starts the 1-minute check.
function setup() {
  const old = query_(Date.now() - 24 * 3600000); // fails here if access is not working
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('LAST')) {
    p.setProperty('SEEN', JSON.stringify(old.map(o => o.id).slice(-200)));
    p.setProperty('LAST', String(Date.now()));
  }
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('check').timeBased().everyMinutes(1).create();
}

function check() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const p = PropertiesService.getScriptProperties();
    // Look back 10 minutes: createdAt comes from the customer's phone clock.
    const since = Number(p.getProperty('LAST')) - 10 * 60000;
    const seen = JSON.parse(p.getProperty('SEEN') || '[]');
    const start = Date.now();
    query_(since).forEach(o => {
      if (seen.includes(o.id)) return;
      send_(o);
      seen.push(o.id);
      p.setProperty('SEEN', JSON.stringify(seen.slice(-200)));
    });
    p.setProperty('LAST', String(start));
  } finally { lock.releaseLock(); }
}

function send_(o) {
  const p = PropertiesService.getScriptProperties();
  const id = '#' + o.id.slice(-6).toUpperCase();
  const items = (o.items || []).map((i, n) => {
    const url = source_(i.id);
    return (n + 1) + '. ' + i.name + (i.size ? ' (Size ' + i.size + ')' : '') + ' x ' + i.qty + (i.price ? ' - Rs ' + i.price * i.qty : ' - price on request') + (url ? '\n   Buy: ' + url : '');
  }).join('\n');
  const short = 'New order ' + id + '\n' + items + '\nTotal: Rs ' + (o.total || 0);
  const full = short + '\n\n' + o.name + ', ' + o.phone + '\n' + o.address + ' - ' + o.pincode + (o.note ? '\nNote: ' + o.note : '') +
    '\n\nhttps://' + PROJECT + '.web.app/admin';
  MailApp.sendEmail(p.getProperty('EMAIL') || Session.getEffectiveUser().getEmail(), 'New order ' + id, full);
  // Customer name, phone and address go only by email, not through the outside WhatsApp service.
  const phone = p.getProperty('WA_PHONE'), key = p.getProperty('WA_KEY');
  if (!phone || !key) return;
  try {
    const r = UrlFetchApp.fetch('https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(phone) + '&apikey=' + encodeURIComponent(key) + '&text=' + encodeURIComponent(short), { muteHttpExceptions: true });
    console.log('WhatsApp ' + r.getResponseCode());
  } catch (e) { console.error('WhatsApp failed', e); }
}

function call_(url, opt) {
  return UrlFetchApp.fetch(url, Object.assign({
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJECT }, muteHttpExceptions: true,
  }, opt || {}));
}
function query_(since) {
  const r = call_(BASE + ':runQuery', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ structuredQuery: {
    from: [{ collectionId: 'orders' }],
    where: { fieldFilter: { field: { fieldPath: 'createdAt' }, op: 'GREATER_THAN', value: { integerValue: String(Math.floor(since)) } } },
  } }) });
  if (r.getResponseCode() !== 200) throw new Error(r.getContentText());
  return JSON.parse(r.getContentText()).filter(x => x.document).map(x =>
    Object.assign({ id: x.document.name.split('/').pop() }, val_({ mapValue: x.document })));
}
function source_(id) {
  const r = call_(BASE + '/productPrivate/' + encodeURIComponent(id));
  if (r.getResponseCode() === 404) return '';
  if (r.getResponseCode() !== 200) throw new Error(r.getContentText());
  return val_({ mapValue: JSON.parse(r.getContentText()) }).sourceUrl || '';
}
function val_(v) {
  if (v.mapValue) { const o = {}; Object.entries(v.mapValue.fields || {}).forEach(e => { o[e[0]] = val_(e[1]); }); return o; }
  if (v.arrayValue) return (v.arrayValue.values || []).map(val_);
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return v.doubleValue;
  if (v.stringValue !== undefined) return v.stringValue;
  return v.booleanValue !== undefined ? v.booleanValue : null;
}

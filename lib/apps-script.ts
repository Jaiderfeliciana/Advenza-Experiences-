// The Google Apps Script the owner pastes into script.google.com, signed in as the business Gmail.
// Every 5 minutes it sends new Viator emails to the website and copies the bookings into a Google Calendar.

export function appsScript(site: string, token: string) {
  return `// Advenza Experience: Viator emails → admin panel, and bookings → Google Calendar.
// Made by the admin panel at ${site}/admin/connect. Run "setup" once; it then runs by itself every 5 minutes.

const SITE = ${JSON.stringify(site)};
const KEY = ${JSON.stringify(token)};
const CALENDAR_NAME = 'Advenza Bookings';
const LABEL = 'advenza-imported';

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sync').timeBased().everyMinutes(5).create();
  sync();
  console.log('All set. This runs by itself every 5 minutes.');
}

function sync() {
  importViator();
  syncCalendar();
}

function call(path, options) {
  options = options || {};
  options.muteHttpExceptions = true;
  options.headers = { 'x-advenza-token': KEY };
  const res = UrlFetchApp.fetch(SITE + path, options);
  const code = res.getResponseCode();
  if (code === 401) throw new Error('The website did not accept the key. The admin password was probably changed: copy the script again from ' + SITE + '/admin/connect');
  return { code: code, data: code < 300 ? JSON.parse(res.getContentText()) : null, text: res.getContentText() };
}

// Viator booking emails (new, amended, cancelled) → admin panel. Each email is sent once, then labelled.
function importViator() {
  const label = GmailApp.getUserLabelByName(LABEL) || GmailApp.createLabel(LABEL);
  const threads = GmailApp.search('from:booking@t1.viator.com subject:booking -label:' + LABEL, 0, 100).reverse(); // oldest first
  threads.slice(0, 40).forEach(function (thread) {
    let ok = true;
    thread.getMessages().forEach(function (m) {
      const r = call('/api/sync/viator', {
        method: 'post', contentType: 'application/json',
        payload: JSON.stringify({ subject: m.getSubject(), body: m.getPlainBody() || m.getBody() }),
      });
      if (r.code >= 300) { ok = false; console.log('Viator: ' + m.getSubject() + ' failed: ' + r.text); }
      else console.log('Viator: ' + m.getSubject() + ' → ' + r.data.result);
    });
    if (ok) thread.addLabel(label);
  });
}

// Admin panel bookings → the "Advenza Bookings" calendar. Only touches events this script made.
function syncCalendar() {
  const r = call('/api/sync/calendar');
  if (r.code >= 300) { console.log('Calendar: ' + r.text); return; }
  const cal = CalendarApp.getCalendarsByName(CALENDAR_NAME)[0]
    || CalendarApp.createCalendar(CALENDAR_NAME, { timeZone: 'America/Aruba', color: CalendarApp.Color.RED });
  const from = new Date(r.data.from + 'T00:00:00-04:00');
  const to = new Date(Date.now() + 500 * 86400000);
  const have = {};
  cal.getEvents(from, to).forEach(function (ev) {
    const id = ev.getTag('advenzaId');
    if (!id) return;
    if (have[id]) ev.deleteEvent(); else have[id] = ev;
  });
  const keep = {};
  let added = 0, changed = 0, removed = 0;
  r.data.events.forEach(function (e) {
    const id = String(e.id);
    keep[id] = true;
    const ev = have[id];
    if (ev && ev.getTag('advenzaSig') === e.sig) return;
    if (ev) { ev.deleteEvent(); changed++; } else added++;
    const n = cal.createEvent(e.title, new Date(e.start), new Date(e.end), { description: e.description, location: e.location });
    n.setTag('advenzaId', id);
    n.setTag('advenzaSig', e.sig);
    if (e.color) n.setColor(e.color);
  });
  Object.keys(have).forEach(function (id) { if (!keep[id]) { have[id].deleteEvent(); removed++; } });
  console.log('Calendar: ' + added + ' added, ' + changed + ' changed, ' + removed + ' removed.');
}
`;
}

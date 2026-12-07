// The Google Apps Script the owner pastes into script.google.com, signed in as the business Gmail.
// Every 5 minutes it sends new Viator emails to the website and copies the bookings into a Google Calendar.

/** Bump when the script changes, so the connect page can ask the owner to paste the new one. */
import { BOOKING_EMAIL_SENDERS } from "./site";

export const SCRIPT_VERSION = "4";

export function appsScript(site: string, token: string) {
  return `// Advenza Experience: Viator and booking emails → admin panel, bookings → Google Calendar, a phone alert for each new booking\n// and a pop-up 30 minutes before each ride.\n// Version ${SCRIPT_VERSION}
// Made by the admin panel at ${site}/admin/connect. Run "setup" once; it then runs by itself every 5 minutes.

const SITE = ${JSON.stringify(site)};
const KEY = ${JSON.stringify(token)};
const CALENDAR_NAME = 'Advenza Bookings';
const LABEL = 'advenza-imported';
const BOOKING_SENDERS = ${JSON.stringify(BOOKING_EMAIL_SENDERS)}; // their emails become bookings

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sync').timeBased().everyMinutes(5).create();
  sync();
  console.log('All set. This runs by itself every 5 minutes.');
}

function sync() {
  importViator();
  importBookingEmails();
  syncCalendar();
}

function call(path, options) {
  options = options || {};
  options.muteHttpExceptions = true;
  options.headers = { 'x-advenza-token': KEY, 'x-advenza-script': '${SCRIPT_VERSION}' };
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

// Booking emails from BOOKING_SENDERS → admin panel. Each message is sent once (by its id), then the thread is labelled.
function importBookingEmails() {
  if (!BOOKING_SENDERS.length) return;
  const label = GmailApp.getUserLabelByName(LABEL) || GmailApp.createLabel(LABEL);
  const props = PropertiesService.getScriptProperties();
  const done = JSON.parse(props.getProperty('mailDone') || '[]');
  const q = '(' + BOOKING_SENDERS.map(function (s) { return 'from:' + s; }).join(' OR ') + ') newer_than:7d'; // replies in an old thread count too: "done" keeps each message to once
  GmailApp.search(q, 0, 50).reverse().slice(0, 30).forEach(function (thread) {
    let ok = true;
    thread.getMessages().forEach(function (m) {
      const from = m.getFrom().toLowerCase();
      if (done.indexOf(m.getId()) >= 0 || !BOOKING_SENDERS.some(function (s) { return from.indexOf(s) >= 0; })) return;
      const r = call('/api/sync/email', {
        method: 'post', contentType: 'application/json',
        payload: JSON.stringify({ id: m.getId(), from: m.getFrom(), subject: m.getSubject(), body: m.getPlainBody() || m.getBody() }),
      });
      if (r.code >= 300) { ok = false; console.log('Email: ' + m.getSubject() + ' failed: ' + r.text); return; }
      done.push(m.getId());
      console.log('Email: ' + m.getSubject() + ' → ' + r.data.result);
    });
    if (ok) thread.addLabel(label);
  });
  props.setProperty('mailDone', JSON.stringify(done.slice(-500)));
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
    n.removeAllReminders();
    if (e.remind) n.addPopupReminder(e.remind); // phone pop-up before the ride
  });
  Object.keys(have).forEach(function (id) { if (!keep[id]) { have[id].deleteEvent(); removed++; } });
  console.log('Calendar: ' + added + ' added, ' + changed + ' changed, ' + removed + ' removed.');
  alertNewBookings(cal, r.data.events);
}

// New bookings from guests → a short "New booking" event 2 minutes from now with a pop-up,
// so the Google Calendar app on the phone shows a notification. Each booking alerts once.
function alertNewBookings(cal, events) {
  const props = PropertiesService.getScriptProperties();
  const done = JSON.parse(props.getProperty('alerted') || '[]');
  const now = Date.now();
  // Remove alert events older than 2 days.
  cal.getEvents(new Date(now - 7 * 86400000), new Date(now - 2 * 86400000)).forEach(function (ev) {
    if (ev.getTag('advenzaAlert')) ev.deleteEvent();
  });
  events.forEach(function (e) {
    if (!e.alert || done.indexOf(e.id) >= 0) return;
    const start = new Date(now + 2 * 60000);
    const when = Utilities.formatDate(new Date(e.start), 'America/Aruba', 'EEE MMM d, h:mm a');
    const ev = cal.createEvent('📥 New booking: ' + when + ' · ' + e.title.replace(/^NEW · /, ''), start, new Date(start.getTime() + 10 * 60000),
      { description: e.description });
    ev.removeAllReminders();
    ev.addPopupReminder(0);
    ev.setColor('11'); // red
    ev.setTag('advenzaAlert', String(e.id));
    done.push(e.id);
    console.log('Alert: ' + e.title);
  });
  props.setProperty('alerted', JSON.stringify(done.slice(-300)));
}
`;
}

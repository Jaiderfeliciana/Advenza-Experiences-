import "server-only";
import postgres from "postgres";

export type BookingStatus = "new" | "confirmed" | "completed" | "cancelled";
export const STATUSES: BookingStatus[] = ["new", "confirmed", "completed", "cancelled"];

export type Booking = {
  id: number;
  created_at: Date;
  status: BookingStatus;
  service: string;
  vehicle: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM, 24-hour
  pickup: string;
  dropoff: string;
  pax: number;
  airline: string;
  flight: string;
  activities: string;
  name: string;
  email: string;
  phone: string;
  notes: string;
  price: number | null; // USD
  source: BookingSource;
  updated_at: Date | null;
  ref: string | null; // outside reference, e.g. the Viator booking number BR-123456789
};

export type BookingSource = "website" | "manual" | "whatsapp" | "phone" | "viator" | "email" | "other";
export const SOURCES: { key: BookingSource; label: string }[] = [
  { key: "website", label: "Website" },
  { key: "manual", label: "Added in panel" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "phone", label: "Phone" },
  { key: "viator", label: "Viator" },
  { key: "email", label: "Email" },
  { key: "other", label: "Other" },
];

/** What the booking form on the website sends. */
export type NewBooking = Omit<Booking, "id" | "created_at" | "status" | "price" | "source" | "updated_at" | "ref">;
/** What the admin panel can set. */
export type BookingInput = NewBooking & { status: BookingStatus; price: number | null; source: BookingSource };

/**
 * The database address. Vercel's Neon integration names it DATABASE_URL, or <PREFIX>_URL /
 * <PREFIX>_DATABASE_URL when a custom prefix was chosen, so look for any of those.
 */
function findDatabaseUrl(): string | undefined {
  const env = process.env;
  const isPg = (v?: string) => !!v && /^postgres(ql)?:\/\//.test(v);
  for (const k of ["DATABASE_URL", "POSTGRES_URL"]) if (isPg(env[k])) return env[k];
  const names = Object.keys(env)
    .filter((k) => /_URL$/.test(k) && !/UNPOOLED|NON_POOLING|NO_SSL/.test(k) && isPg(env[k]))
    .sort((a, b) => Number(/DATABASE_URL$/.test(b)) - Number(/DATABASE_URL$/.test(a)) || a.localeCompare(b));
  return names.length ? env[names[0]] : undefined;
}

const url = findDatabaseUrl();
export const dbConfigured = Boolean(url);

declare global {
  // Reuse one connection pool across hot reloads and warm serverless invocations.
  var __advenzaSql: postgres.Sql | undefined;
  var __advenzaReady: Promise<unknown> | undefined;
}

function sql() {
  if (!url) throw new Error("DATABASE_URL is not set");
  globalThis.__advenzaSql ??= postgres(url, {
    max: 1,
    prepare: false,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require",
  });
  const db = globalThis.__advenzaSql;
  globalThis.__advenzaReady ??= db`
    CREATE TABLE IF NOT EXISTS bookings (
      id          SERIAL PRIMARY KEY,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      status      TEXT NOT NULL DEFAULT 'new',
      service     TEXT NOT NULL,
      vehicle     TEXT NOT NULL DEFAULT '',
      date        TEXT NOT NULL,
      time        TEXT NOT NULL,
      pickup      TEXT NOT NULL,
      dropoff     TEXT NOT NULL DEFAULT '',
      pax         INTEGER NOT NULL,
      airline     TEXT NOT NULL DEFAULT '',
      flight      TEXT NOT NULL DEFAULT '',
      activities  TEXT NOT NULL DEFAULT '',
      name        TEXT NOT NULL,
      email       TEXT NOT NULL,
      phone       TEXT NOT NULL,
      notes       TEXT NOT NULL DEFAULT ''
    )`
    .then(() => db`
      ALTER TABLE bookings
        ADD COLUMN IF NOT EXISTS price      NUMERIC(10,2),
        ADD COLUMN IF NOT EXISTS source     TEXT NOT NULL DEFAULT 'website',
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS ref        TEXT`)
    .then(() => db`CREATE UNIQUE INDEX IF NOT EXISTS bookings_ref ON bookings (ref) WHERE ref IS NOT NULL`)
    .then(() => db`CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now())`)
    .then(() => db`CREATE TABLE IF NOT EXISTS partners (
      id         SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      name       TEXT NOT NULL,
      company    TEXT NOT NULL,
      phone      TEXT NOT NULL,
      email      TEXT NOT NULL
    )`)
    .then(() => db`ALTER TABLE partners ADD COLUMN IF NOT EXISTS rate NUMERIC(5,2)`)
    .then(() => db`CREATE TABLE IF NOT EXISTS commissions (
      id           SERIAL PRIMARY KEY,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      booking_date TEXT NOT NULL DEFAULT '',
      client       TEXT NOT NULL DEFAULT '',
      partner_id   INTEGER REFERENCES partners(id) ON DELETE SET NULL,
      via          TEXT NOT NULL DEFAULT '',
      service      TEXT NOT NULL DEFAULT '',
      amount       NUMERIC(10,2),
      viator_fee   NUMERIC(10,2),
      paid         BOOLEAN NOT NULL DEFAULT false,
      paid_date    TEXT NOT NULL DEFAULT ''
    )`)
    .catch((e) => {
    globalThis.__advenzaReady = undefined;
    throw e;
  });
  return db;
}

async function ready() {
  const db = sql();
  await globalThis.__advenzaReady;
  return db;
}

export async function createBooking(b: NewBooking, source: BookingSource = "website"): Promise<number> {
  const db = await ready();
  const [row] = await db`
    INSERT INTO bookings (source, service, vehicle, date, time, pickup, dropoff, pax, airline, flight, activities, name, email, phone, notes)
    VALUES (${source}, ${b.service}, ${b.vehicle}, ${b.date}, ${b.time}, ${b.pickup}, ${b.dropoff}, ${b.pax}, ${b.airline}, ${b.flight},
            ${b.activities}, ${b.name}, ${b.email}, ${b.phone}, ${b.notes})
    RETURNING id`;
  return row.id as number;
}

const COLS = (db: postgres.Sql) => db`id, created_at, status, service, vehicle, date, time, pickup, dropoff, pax, airline, flight,
  activities, name, email, phone, notes, price::float8 AS price, source, updated_at, ref`;

export async function listBookings(): Promise<Booking[]> {
  const db = await ready();
  return db<Booking[]>`SELECT ${COLS(db)} FROM bookings ORDER BY date, time, id`;
}

export async function getBooking(id: number): Promise<Booking | null> {
  const db = await ready();
  const [row] = await db<Booking[]>`SELECT ${COLS(db)} FROM bookings WHERE id = ${id}`;
  return row ?? null;
}

export async function addBooking(b: BookingInput): Promise<number> {
  const db = await ready();
  const [row] = await db`
    INSERT INTO bookings (status, source, price, service, vehicle, date, time, pickup, dropoff, pax, airline, flight, activities, name, email, phone, notes)
    VALUES (${b.status}, ${b.source}, ${b.price}, ${b.service}, ${b.vehicle}, ${b.date}, ${b.time}, ${b.pickup}, ${b.dropoff}, ${b.pax},
            ${b.airline}, ${b.flight}, ${b.activities}, ${b.name}, ${b.email}, ${b.phone}, ${b.notes})
    RETURNING id`;
  return row.id as number;
}

export async function updateBooking(id: number, b: BookingInput) {
  const db = await ready();
  await db`
    UPDATE bookings SET status = ${b.status}, source = ${b.source}, price = ${b.price}, service = ${b.service}, vehicle = ${b.vehicle},
      date = ${b.date}, time = ${b.time}, pickup = ${b.pickup}, dropoff = ${b.dropoff}, pax = ${b.pax}, airline = ${b.airline},
      flight = ${b.flight}, activities = ${b.activities}, name = ${b.name}, email = ${b.email}, phone = ${b.phone}, notes = ${b.notes},
      updated_at = now()
    WHERE id = ${id}`;
}

export async function setStatus(id: number, status: BookingStatus) {
  const db = await ready();
  await db`UPDATE bookings SET status = ${status}, updated_at = now() WHERE id = ${id}`;
}

export async function deleteBooking(id: number) {
  const db = await ready();
  await db`DELETE FROM bookings WHERE id = ${id}`;
}

export async function getBookingByRef(ref: string): Promise<Booking | null> {
  const db = await ready();
  const [row] = await db<Booking[]>`SELECT ${COLS(db)} FROM bookings WHERE ref = ${ref}`;
  return row ?? null;
}

/** Adds a booking that came from outside (e.g. a Viator email), keyed by its reference. */
export async function addImported(b: BookingInput, ref: string): Promise<number | null> {
  const db = await ready();
  const [row] = await db`
    INSERT INTO bookings (ref, status, source, price, service, vehicle, date, time, pickup, dropoff, pax, airline, flight, activities, name, email, phone, notes)
    VALUES (${ref}, ${b.status}, ${b.source}, ${b.price}, ${b.service}, ${b.vehicle}, ${b.date}, ${b.time}, ${b.pickup}, ${b.dropoff}, ${b.pax},
            ${b.airline}, ${b.flight}, ${b.activities}, ${b.name}, ${b.email}, ${b.phone}, ${b.notes})
    ON CONFLICT (ref) WHERE ref IS NOT NULL DO NOTHING
    RETURNING id`;
  return row ? (row.id as number) : null;
}

/** Bookings from a date on (YYYY-MM-DD), for the Google Calendar sync. */
export async function listFrom(date: string): Promise<Booking[]> {
  const db = await ready();
  return db<Booking[]>`SELECT ${COLS(db)} FROM bookings WHERE date >= ${date} ORDER BY date, time, id`;
}

/** Small notes the panel keeps, e.g. when the Google script last checked in. */
export async function setSetting(k: string, v: string) {
  const db = await ready();
  await db`INSERT INTO settings (k, v) VALUES (${k}, ${v}) ON CONFLICT (k) DO UPDATE SET v = ${v}, at = now()`;
}

export async function getSettings(): Promise<Record<string, { v: string; at: Date }>> {
  const db = await ready();
  const rows = await db<{ k: string; v: string; at: Date }[]>`SELECT k, v, at FROM settings`;
  return Object.fromEntries(rows.map((r) => [r.k, { v: r.v, at: r.at }]));
}

/** Guest bookings (website, WhatsApp button, Viator) made in the last minutes that are still New. */
export async function listUnanswered(maxMinutes: number): Promise<Booking[]> {
  const db = await ready();
  return db<Booking[]>`SELECT ${COLS(db)} FROM bookings
    WHERE status = 'new' AND source IN ('website', 'whatsapp', 'viator', 'email') AND created_at > now() - make_interval(mins => ${maxMinutes})`;
}

export type Partner = { id: number; created_at: Date; name: string; company: string; phone: string; email: string; rate: number | null };

/** Sign-ups from the "Become a partner" form on the home page. */
export async function createPartner(p: Omit<Partner, "id" | "created_at" | "rate">): Promise<number> {
  const db = await ready();
  const [r] = await db<{ id: number }[]>`INSERT INTO partners (name, company, phone, email)
    VALUES (${p.name}, ${p.company}, ${p.phone}, ${p.email}) RETURNING id`;
  return r.id;
}

export async function listPartners(): Promise<Partner[]> {
  const db = await ready();
  return db<Partner[]>`SELECT id, created_at, name, company, phone, email, rate::float8 AS rate FROM partners ORDER BY id`;
}

export async function deletePartner(id: number) {
  const db = await ready();
  await db`DELETE FROM partners WHERE id = ${id}`;
}

export async function addPartner(): Promise<Partner> {
  const db = await ready();
  const [r] = await db<Partner[]>`INSERT INTO partners (name, company, phone, email) VALUES ('', '', '', '')
    RETURNING id, created_at, name, company, phone, email, rate::float8 AS rate`;
  return r;
}

export async function updatePartner(p: Omit<Partner, "created_at">) {
  const db = await ready();
  await db`UPDATE partners SET name = ${p.name}, company = ${p.company}, phone = ${p.phone}, email = ${p.email}, rate = ${p.rate} WHERE id = ${p.id}`;
}

/** One row of the commission sheet: a client a partner sent. */
export type Commission = {
  id: number;
  booking_date: string;
  client: string;
  partner_id: number | null;
  via: string;
  service: string;
  amount: number | null;
  viator_fee: number | null;
  paid: boolean;
  paid_date: string;
};

const CCOLS = (db: postgres.Sql) => db`id, booking_date, client, partner_id, via, service,
  amount::float8 AS amount, viator_fee::float8 AS viator_fee, paid, paid_date`;

export async function listCommissions(): Promise<Commission[]> {
  const db = await ready();
  return db<Commission[]>`SELECT ${CCOLS(db)} FROM commissions ORDER BY id`;
}

export async function addCommission(): Promise<Commission> {
  const db = await ready();
  const [r] = await db<Commission[]>`INSERT INTO commissions DEFAULT VALUES RETURNING ${CCOLS(db)}`;
  return r;
}

export async function updateCommission(c: Commission) {
  const db = await ready();
  await db`UPDATE commissions SET booking_date = ${c.booking_date}, client = ${c.client}, partner_id = ${c.partner_id},
    via = ${c.via}, service = ${c.service}, amount = ${c.amount}, viator_fee = ${c.viator_fee},
    paid = ${c.paid}, paid_date = ${c.paid_date} WHERE id = ${c.id}`;
}

export async function deleteCommission(id: number) {
  const db = await ready();
  await db`DELETE FROM commissions WHERE id = ${id}`;
}

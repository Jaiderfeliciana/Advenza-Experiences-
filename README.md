# Advenza Experience

Website for Advenza Experience — private transportation, airport transfers and tours in Aruba.
Built with [Next.js](https://nextjs.org) (App Router, TypeScript) and hosted on Vercel.

## Run it locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Where things are

| What | File |
| --- | --- |
| Phone, WhatsApp, email, Facebook, address | `lib/site.ts` (`CONTACT`) |
| Services and vehicles offered in the booking form, hotel list, airlines, tour stops | `lib/site.ts` |
| Fleet cards: rates, packages and perks | `components/Fleet.tsx` (`FLEET`) |
| Top banner and menu | `components/Hero.tsx` |
| Service photo tiles | `components/Services.tsx` |
| Booking form (3 steps, saves the booking or sends it on WhatsApp) | `components/Booking.tsx` |
| Saving bookings from the form | `app/api/bookings/route.ts`, `lib/db.ts` |
| Email to the owner for each new booking | `lib/notify.ts` |
| Admin panel (`/admin`) | `app/admin/` |
| Contact section | `components/Footer.tsx` |
| Scroll and pointer animations | `components/Motion.tsx` |
| Styles | `app/globals.css` |
| Photos and logo | `assets/images/` |

## Admin panel

`/admin` is a password-protected page where the owner sees and manages the bookings guests send from the website
(mark them confirmed, completed or cancelled, message the customer, delete).
It is not linked from the site and is hidden from search engines.

It also holds the planner's tools:

- **Calendar** (the default view): a month grid with each day's rides; tap a day to see and add rides.
- **Add and edit bookings** by hand (WhatsApp, phone, Viator…), with a price and where the booking came from.
  Paste a WhatsApp chat in the box at the top of `/admin` and **Save booking**: it's added straight away (marked New
  and WhatsApp, with the chat in the notes) and opened. `lib/chat-reader.ts` reads dates, times, flights, hotels,
  group size, name and phone from ordinary messages (English, Spanish, Dutch, Papiamento); with `ANTHROPIC_API_KEY`
  set, Claude reads it instead (`lib/ai-booking.ts`). **Fill in the form only** fills the form instead. Bookings guests send with the
  website's **Send on WhatsApp** button are saved automatically (marked WhatsApp).
- Warnings when the same vehicle has another ride within 3 hours, or the group is bigger than the vehicle.
- The month's booked total, and lists of upcoming, new, past and all bookings.

**Viator & Calendar** (`/admin/connect`) gives the owner a Google Apps Script to paste once into script.google.com,
signed in as the business Gmail. Every 5 minutes it:

- sends new Viator booking emails to `/api/sync/viator`, which adds, amends or cancels the booking (matched by its
  `BR-` reference; parser in `lib/viator.ts`). Viator bookings arrive as **New**, since Viator rarely gives a pickup time;
- sends emails from the booking senders in `lib/site.ts` (`BOOKING_EMAIL_SENDERS`) to `/api/sync/email`, which adds each
  one as a **New** booking (source Email), read like a pasted WhatsApp chat;
- reads `/api/sync/calendar` and keeps a Google Calendar called **Advenza Bookings** in step with the panel.

The script also adds a pop-up for each new guest booking and 30 minutes before every ride.

**Loud phone alerts:** every new website, WhatsApp-button or Viator booking is pushed (urgent priority) to a private
[ntfy](https://ntfy.sh) topic shown on `/admin/connect` (`lib/push.ts`); the owner subscribes to it in the ntfy app.
`NTFY_URL` can point at another ntfy server.

Both endpoints take a key derived from `ADMIN_PASSWORD` (`x-advenza-token` header); changing the password means
pasting the script again. Renato's bookings still come in through the claude.ai planner (the **Email imports ↗** button).

It needs two settings in the Vercel project (**Settings → Environment Variables**), then a redeploy:

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | A Postgres database. In Vercel, **Storage → Create → Neon** adds it automatically. The bookings table is created on first use. |
| `ADMIN_PASSWORD` | The admin password, at least 8 characters. Changing it signs everyone out. |
| `ANTHROPIC_API_KEY` | Optional. Has Claude read pasted WhatsApp chats instead of the built-in rules. From [console.anthropic.com](https://console.anthropic.com) → API keys. |
| `NEXT_PUBLIC_GOOGLE_ADS_ID` | Optional. The Google Ads tag ID (`AW-…`). Loads the Google tag on the site. |
| `NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_LABEL` | Optional. The label of the "Booking" conversion action: each booking (form or WhatsApp button) is reported to Google Ads (`lib/ads.ts`). |
| `RESEND_API_KEY` | Optional. Turns on an email to the owner for every new booking, sent through [Resend](https://resend.com). |
| `NOTIFY_EMAIL` | Optional. Who gets those emails (comma-separated). Defaults to the business email in `lib/site.ts`. |
| `NOTIFY_FROM` | Optional. The sender. Defaults to Resend's test sender, which only delivers to the email the Resend account was created with; verify a domain in Resend to send to anyone, e.g. `Advenza Bookings <bookings@yourdomain.com>`. |

Until both are set, `/admin` shows these steps and the booking form asks guests to use WhatsApp.

For local development, put them in `.env.local`.

## Publishing

The site is hosted on Vercel. Every push to `main` publishes it automatically.

`/bookings` opens the Advenza Bookings planner on claude.ai.

## Font

Montserrat, included under the SIL Open Font License — see `assets/fonts/OFL.txt`.

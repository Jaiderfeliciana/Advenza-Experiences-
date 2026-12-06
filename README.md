# Advenza Experience

Website for Advenza Experience — private transportation, airport transfers and tours in Aruba.
Built with [Next.js](https://nextjs.org) (App Router, TypeScript) and exported as a static site.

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
| Booking form (3 steps, sends by WhatsApp or email) | `components/Booking.tsx` |
| Contact section | `components/Footer.tsx` |
| Scroll and pointer animations | `components/Motion.tsx` |
| Styles | `app/globals.css` |
| Photos and logo | `assets/images/` |

## Publishing

The site is hosted on Vercel. Every push to `main` publishes it automatically.
`npm run build` writes the finished static site to `out/` if you want to host it elsewhere.

If the site is ever served from a sub-path (e.g. GitHub Pages), set `NEXT_PUBLIC_BASE_PATH`; leave it unset on Vercel or a custom domain.

## Font

Montserrat, included under the SIL Open Font License — see `assets/fonts/OFL.txt`.

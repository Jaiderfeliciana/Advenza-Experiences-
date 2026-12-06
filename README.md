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

`npm run build` writes the finished site to `out/`.

GitHub Pages: `.github/workflows/deploy.yml` builds and publishes the site on every push to `main`.
In the repository's **Settings → Pages**, set **Source** to **GitHub Actions** (once).

If the site is served from a sub-path, set `NEXT_PUBLIC_BASE_PATH` (the workflow does this for GitHub Pages).
For a custom domain or a host such as Vercel, leave it unset.

## Font

Montserrat, included under the SIL Open Font License — see `assets/fonts/OFL.txt`.

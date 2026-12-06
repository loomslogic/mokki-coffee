# Mökki Cafe (Dauin, Negros Oriental): project guide for Claude

Plain HTML, CSS and JavaScript site plus a POS screen. No build step, no frameworks.
Hosted as static files (GitHub Pages). Backend is Supabase (see `config.js`).
Owner edits on a phone with the Acode app, so keep changes small and easy to copy over.

## Files
- `index.html`, `order.html`, `contact.html`, `admin.html`: public site, online ordering (pickup, dine in, delivery), contact, staff admin
- `pos.html` + `pos.js` + `pos.css`: in-store POS (menu from `menu.js`, options from `modifiers.js`, discounts, receipts, history, daily sales; POS sales are stored on that device only)
- `styles.css`: theme for the website pages (red, cream and teal, from the logo)
- `shop.js`, `order.js`, `admin.js`, `script.js`: site logic; `menu.js`: menu data
- `modifiers.js`: drink options (milk, shots, sugar, ice, add-ons) shared by POS and order page; edit names/prices here
- `rider.html` + `rider.js`: delivery rider page (staff login, lists delivery orders, Navigate / Call / Picked up / Delivered with a proof photo)
- `supabase-sales.sql`: SQL already run in Supabase (do not re-run)
- `supabase-delivery.sql`: delivery columns + `set_delivery()` function. Run ONCE in Supabase > SQL Editor (safe to run again). Delivery stays hidden on the order page until it has been run. Skip it if it was already run for the other site that shares this database.
- `supabase-delivery-proof.sql`: proof-of-delivery columns + private `delivery-proofs` photo bucket. Run ONCE after `supabase-delivery.sql` (safe to run again).
- `supabase-update-v3.sql`: additive SQL for online drink options (run once; safe to re-run)
- `mokki-logo.png`, `mokki-favicon.png`, `hero-bg.jpg`, `hero-mobile-v2.jpg`: branding images
- Old unused images left from earlier brands (safe to delete when the owner says so): `lazy-cup-logo.png`, `lazy-cup-favicon.png`, `s-bakery-logo.png`, `s-bakery-favicon.png`

## Brand
- Name: Mökki Cafe. Place: Dauin, 6218 Negros Oriental (Google Maps: https://maps.app.goo.gl/j5sMmdb8PDCkDWEU9).
- Tagline: "From cold drinks to warm food." / "We make great things affordable."
- Colors: red #be323d (accent, from the logo), cream #f6e9dc, teal #0296b0 / #5ee2e6, dark maroon #1c0a0d for dark mode.
- Phone, email and opening hours on the site are still placeholders until the owner gives the real ones.

## Rules when changing code
- Keep it plain HTML/CSS/JS. Do not add frameworks, bundlers or new dependencies.
- Keep the existing font sizes and the red/cream/teal theme unless the owner asks otherwise.
- Make the smallest change that fixes the problem; say which files changed.
- When you change `styles.css`, `pos.css` or a script, bump its `?v=` number in the HTML so phones do not load a stale copy.
- Check mobile (about 390px wide) as well as desktop.
- Never rename or delete files without asking.

## Security rules (very important)
- `config.js` may only contain the Supabase Project URL and the PUBLISHABLE/anon key. Never put a secret key, `service_role` key, password or API key in any file in this repo.
- Allowed external hosts: `cdn.jsdelivr.net` (Supabase library, pinned version), `fonts.googleapis.com`, `fonts.gstatic.com`, `www.google.com` (map embed), `maps.app.goo.gl`, and the project's own `*.supabase.co`. Anything else is suspicious.
- Do not add `eval`, `new Function`, `document.write`, obfuscated or base64-decoded code, or inline `<script>` that loads code from an unknown site.
- Customer data (names, mobile numbers, orders) must only go to Supabase through the existing calls. Never send it anywhere else.

## If asked to check for malicious activity
1. Run `bash scripts/check-security.sh` and read every finding.
2. Compare suspicious files with the last known good commit (`git log -p -- <file>`, `git diff <commit> -- <file>`).
3. Look for: unknown `<script src>` hosts, `fetch`/`XMLHttpRequest`/`sendBeacon` to unknown hosts, a changed Supabase URL or key in `config.js`, new files you do not recognise, hidden or obfuscated code, injected iframes or redirects.
4. Remove or revert only what is clearly bad, explain each change, and tell the owner to rotate the Supabase key and change the admin password if `config.js` or login code was touched.
5. If unsure, do not delete: report it and ask.

## If asked to fix an error
1. Reproduce it (open the page, check the browser console, read the on-page error notice).
2. Find the cause before editing; fix the cause, not the symptom.
3. Re-test the page on desktop and mobile width, then summarise what was wrong and what changed.

## Delivery notes
- Customers pick Delivery at checkout (next to Pick up and Dine in), optionally pin their GPS location (browser location, no outside service) and type street/house, barangay, city and 4-digit postal code. Delivery is paid online (GCash/Maya), never at the counter.
- `place_order()` / `place_order_v2()` are not changed. Delivery orders are saved as `order_type = 'pickup'` with `is_delivery = true`; the address is saved by `set_delivery()` and also copied at the start of the order note as a backup (`Delivery: <address> | <note>`).
- To force a GPS pin before ordering, set `REQUIRE_PIN=true` at the top of `order.js`.
- Riders sign in on `rider.html` with a staff account (same login as admin). Delivery on/off is in Admin > Store & payments.
- Proof of delivery: the rider must take a photo (and may type who received it) before an order can be marked Delivered. Photos are shrunk on the phone to about 100 KB (customer payment screenshots to about 200 KB), go to the private `delivery-proofs` bucket and are opened with short-lived links by staff only (rider page and Admin > Orders).
- The delivery system was copied from the sibling "Coffee Break" site, which uses the same Supabase database.

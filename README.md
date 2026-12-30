# My IP & Location

A small standalone page that shows your current public IP address and its
approximate location (city, region, country, network/ISP, ASN, hostname,
timezone and coordinates), plus your IPv4 and IPv6 addresses when both exist.

## Files

- `index.html` — page structure
- `styles.css` — styling (Lexend, light/dark via `prefers-color-scheme`)
- `app.js` — all logic, vanilla JavaScript, no build step

## Run it

Open `index.html` in a browser, or serve the folder with any static host
(GitHub Pages, Netlify, Vercel, nginx…). An internet connection is needed:
the lookups and the Lexend font are fetched live.

## How it works

Your public IP is only visible to a request made from your own browser, so
everything runs client-side against free, no-key services that allow
cross-origin requests:

- [ipinfo.io](https://ipinfo.io) — primary IP + location lookup
- [GeoJS](https://www.geojs.io) — fallback if ipinfo does not answer
- [ipify](https://www.ipify.org) — IPv4/IPv6 pair (best effort)

Nothing is stored. IP location is approximate — it points to your network
provider's area, not your exact address; a VPN or mobile connection can
show a different city entirely.

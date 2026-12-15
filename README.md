# Local Leaf

Browse nearby dispensaries, choose bundle products and plan a pickup route.
The review build uses a warm neutral storefront, olive accents and original
AI-generated still-life artwork. Individual item images come from the menus.

## Price coverage

Local Leaf checks prices on launch, foreground return, reconnect, manual refresh
and every 15 minutes while visible. All stores inside the selected radius remain
in the directory. For large radii the app checks the nearest 100 connected stores
plus any in the cart first. Use **Check 50 more** or **Check prices** in Stores to
request additional menus. A recent result can be reused for three minutes when
the radius changes. Manual and automatic refreshes start a new check.

The directory maps 768 of 814 locations to sources. Those counts describe
connections. Empty menus, missing stores and temporary failures reduce the
number that actually return prices. The 173 direct connections are listed below.

| Source | Locations | Catalog |
| --- | ---: | --- |
| [MÜV](https://muvfl.com/locations) | 89 | Sweed |
| [FLUENT](https://getfluent.com/dispensaries/florida/) | 33 | Sweed |
| [Goldflower](https://www.goldflowerfl.com/) | 17 | Sweed |
| [Cookies](https://cookiesflorida.co/) | 19 | Dovetail |
| [Jungle Boys](https://jungleboysflorida.com/) | 15 | Dovetail |

The other 595 connections read public store pages from [PotBot](https://potbot.co/).
They cover 172 Trulieve, 82 Curaleaf, 65 AYR, 28 RISE and 248 other locations.
[Trulieve's store directory](https://www.trulieve.com/dispensaries/florida)
and the [RISE directory](https://risecannabis.com/dispensaries/florida/) helped
resolve conflicting location information. Confirm addresses before traveling.

- PotBot shows partial menus. A check time records when Local Leaf requested
  the page. The age of an individual price and current stock are unconfirmed.
  Each refresh checks the public page URL and the expected address. Page layout
  changes can interrupt imports. Products with ambiguous prices are skipped.
- Store mappings are in **upgrade/providers.jsx**, **upgrade/locations.jsx** and
  **upgrade/menus.jsx**. Requests omit account credentials and GPS coordinates.
  The app checks up to four stores at once with at most two per provider.
  An HTTP 429 pauses the provider for that refresh.
- The browser replaces archived rows for a store with its returned listings.
  Failed requests discard the previous check. Historical listings remain labeled
  **September 19, 2026**. Use **Hide archive** to exclude them.
- Only explicit variant tags enable verified bundle selection. The cart flags
  unavailable selections, updates changed prices and separates historical and
  third-party amounts. Confirm availability, fees and terms with the store.
- Flyers includes searchable chain announcements with a reported end window
  and separate [FL Cannabis Deals](https://flcannabisdeals.org/todays-florida-dispensary-deals/)
  images. Neither is applied automatically to individual items or cart totals.

## What changed

- The old directory used the first 60 product results. It could hide a store with
  no priced items and omit nearby stores after a single large menu. The new
  directory filters all 814 locations by straight-line distance independently
  of products, stock, promotions, and pagination. It supports name, city and
  street search, including both Goldflower and Gold Flower.
- The directory draws on the [Florida OMMU list](https://knowthefactsmmj.com/mmtc/#search),
  [Goldflower](https://www.goldflowerfl.com/), other store locators, and the archived
  export. It includes 17 Goldflower locations with a connected menu provider. There are 13
  additional locations from the export labeled archived. Coordinates are approximate.
  Geocoding and address matches can be wrong, especially for renamed or relocated
  stores. The Port St. Lucie RISE pin uses the adjacent building on Courtyard Circle.
  No current statewide completeness or open status is implied.
- Archived bundle deals use fixed-price multi-buy tiers. The export has offer terms
  but no qualifying SKU list. The picker suggests same-store products by the
  stated brand, form and weight. It shows available package, strain, potency and
  single-item price data. Confirm selections and repeat items with the store.
- The cart groups products and bundles by stop. It adds each bundle once,
  excludes items without a price, and excludes taxes and fees. Nearest-neighbor
  ordering uses straight-line distance, without traffic or travel-time optimization.
  The app opens directions through [Apple Maps](https://developer.apple.com/documentation/mapkit/unified-map-urls)
  or [Google Maps](https://developers.google.com/maps/documentation/urls/get-started).
  Long trips split into connected segments of up to ten or four stops, respectively.
  Links contain only route locations. Cart and map preferences stay in local storage.
- A small standalone directory can load before the menus. Modern browsers
  read the 4.32 MB gzip copy of the 49.79 MB JSON, with a JSON fallback.
  These are file sizes before server transfer encoding. Changing the radius
  or origin reuses the catalog. Explicit refresh checks connected feeds.

## Build and test

This GitHub Pages repository contains the published build. The importer and the
original matching React source are absent. The integration in **upgrade/build.mjs**
uses the pinned export as its base and checks the integration points at build
time. The new UI source is in **upgrade/leaf.jsx**, **upgrade/shop.jsx**, **upgrade/menus.jsx**, **upgrade/listings.jsx** and **assets/leaf.css**.
Review the integration and refresh **data/locations.json** before replacing
the original export. Regenerate the compressed copy whenever menu data changes.

Run from the repository root with Node 24.

~~~sh
npm install --no-save --package-lock=false prettier@3.10.3 esbuild@0.28.2 playwright-core@1.66.0
node upgrade/build.mjs
npx playwright-core install chromium
node upgrade/check-menus.cjs
node upgrade/check.cjs
node upgrade/check-quality.cjs
~~~

The browser check also accepts BROWSER_CHANNEL=msedge with Edge installed.
For a manual preview, serve the parent directory over HTTP and visit /local-leaf/.
No server-side application is required.

[US Census Geocoder](https://geocoding.geo.census.gov/), [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
[Trulieve](https://www.trulieve.com/dispensaries/florida), [GrowHealthy](https://growhealthy.com/locations/),
[Wellington](https://wellington.postofficehours.us/florida/), [Clermont](https://www.whereorg.com/best-flooring-center-4135836),
[Destin](https://marijuanadoctor.com/dispensaries/curaleaf-St-Pete-2) and
[Port St. Lucie](https://www.findlatitudeandlongitude.com/r/2100%2BNW%2BCourtyard%2BCir%2C%2BPort%2BSt%2BLucie%2C%2BFL%2B34986%2C%2BUSA/258336/)
provided supplemental address information. Historical menus come from Weedmaps
and RISE. Local Leaf is independent and informational. It does not place orders.

## Local GrowHealthy preview

The review build can read all pages of the published GrowHealthy medical menu
for 26 Florida locations. On Windows with Node 24 and Microsoft Edge installed,
run these commands from the repository root.

```sh
npm install --no-save --package-lock=false playwright-core@1.66.0
node upgrade/check-storefront.cjs
node upgrade/local.cjs
```

Open http://127.0.0.1:4178/local-leaf/ and leave the helper running.
The helper reads the storefront as the app requests each store. It checks
store identity, address, medical menu type, pagination, unique product counts
and prices by package. Missing or inconsistent pages fail the check.
Only published prices at the time of the check are available. Promotion text
does not establish bundle eligibility, stock at checkout or personalized discounts.

This is a local pilot. GitHub Pages and standalone HTML cannot run the helper.
The other 569 partial listings still need verified full sources. Production
use should use approved operator feeds with server-side credentials, rate
limits, source timestamps and permission to display the data.

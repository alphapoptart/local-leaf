# Local Leaf

Explore nearby Florida dispensaries, compare archived prices and build a pickup plan.
The site is static. The product snapshot dates to **September 19, 2026**. Confirm prices,
hours, stock and promotion eligibility directly with a store.

## What changed

- The old directory used the first 60 product results. It could hide a store with
  no priced items and omit nearby stores after a single large menu. The new
  directory filters all 814 locations by straight-line distance independently
  of products, stock, promotions, and pagination. It supports name, city and
  street search, including both Goldflower and Gold Flower.
- The directory draws on the [Florida OMMU list](https://knowthefactsmmj.com/mmtc/#search),
  [Goldflower](https://www.goldflowerfl.com/), other store locators, and the archived
  export. It includes 17 Goldflower locations with external menus. There are 13
  additional locations from the export labeled archived. Coordinates are approximate.
  Geocoding and address matches can be wrong, especially for renamed or relocated
  stores. The Port St. Lucie RISE pin uses the adjacent building on Courtyard Circle.
  No current statewide completeness or open status is implied.
- Bundle deals parses fixed-price multi-buy tiers. The export has offer terms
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
  or origin reuses the catalog. Explicit refresh reloads it.

## Build and test

This GitHub Pages repository contains the published build. The importer and the
original matching React source are absent. The integration in **upgrade/build.mjs**
uses the pinned export as its base and checks the integration points at build
time. The new UI source is in **upgrade/leaf.jsx** and **assets/leaf.css**.
Review the integration and refresh **data/locations.json** before replacing
the original export. Regenerate the compressed copy whenever menu data changes.

Run from the repository root with Node 24.

~~~sh
npm install --no-save --package-lock=false prettier@3.10.3 esbuild@0.28.2 playwright-core@1.66.0
node upgrade/build.mjs
npx playwright-core install chromium
node upgrade/check.cjs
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

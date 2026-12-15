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

## Operator feeds in the local backend

Run the local preview above. The [connection report](http://127.0.0.1:4178/local-leaf/coverage.json)
shows configured stores and the result of the most recent request for each.
An empty list means no authorized source is configured. This backend only
runs on the local computer. No credentials or operator snapshots ship with it.

Trulieve, Curaleaf, RISE and AYR can each supply a normalized full snapshot
per store. This is a Local Leaf input format. A provider with a different
schema needs an adapter after access is approved. Use the authorized provider's
store identifier and verify its street address against data/locations.json.
Aggregate all pages from the same snapshot before setting complete to true.
Never infer that a partial listing is complete.

Set LEAF_FEEDS to an absolute path to a private JSON mapping outside this
checkout and restart the helper. Each key is a Local Leaf directory ID.
Example with illustrative identifiers and an inactive endpoint follows.

```json
{
  "64985": {
    "chain": "trulieve",
    "externalId": "EXAMPLE_STORE_ID",
    "menu": "https://www.trulieve.com/dispensaries/florida/orlando-south",
    "endpoint": "https://example.invalid/approved-snapshots/EXAMPLE_STORE_ID"
  }
}
```

For HTTPS, set the matching server environment variable LEAF_TRULIEVE_TOKEN,
LEAF_CURALEAF_TOKEN, LEAF_RISE_TOKEN or LEAF_AYR_TOKEN. The helper sends
a bearer token only to the configured endpoint and rejects redirects. Use
only trusted endpoints approved for that token. For a file export, replace
endpoint with file and use an absolute path outside the checkout. Write
new snapshots atomically. Do not put secrets in URLs or in the repository.

The following synthetic example is intentionally expired. Use the actual
source time in UTC, USD cents, and a stable SKU per package. Include all
available options with a public medical price. Omit saleCents when no
unconditional sale applies. Exclude loyalty offers and conditional bundle
savings from the price. Optional fields include grams, brand, strain, image
(HTTPS), thc and cbd (percentages).

```json
{
  "chain": "trulieve",
  "storeId": "EXAMPLE_STORE_ID",
  "address": "9521 S Orange Blossom Trail Ste 107",
  "city": "Orlando",
  "asOf": "2020-01-01T00:00:00Z",
  "market": "medical",
  "currency": "USD",
  "complete": true,
  "productCount": 1,
  "optionCount": 1,
  "items": [
    {"productId":"sample","sku":"sample-1","name":"Synthetic example","category":"Flower","size":"1g","regularCents":2000,"saleCents":1250}
  ]
}
```

The app requests snapshots on demand during menu refresh. Checks reject
snapshots aged two minutes or more, store mismatches, duplicate SKUs, missing
items and inconsistent prices. The counts are checked against the supplier's
declaration. They cannot establish that the supplier reported every item.
When a direct read fails, the app tries the labeled partial listing where
available. Run `node upgrade/check-operator.cjs` for synthetic tests.

## Official store links and price checks

The Stores tab links to the retailer separately from the source of each reported price.
For Curaleaf, choose **Search Curaleaf product links** on a store card.
The browser or local helper reads only that location's public sitemap, on
request. Search labels come from URL slugs, so punctuation, size and spelling
can differ from the product page. The index cannot confirm stock, deal dates,
bundle eligibility or prices. It never supplies cart items or price estimates.
Links open the retailer's own site, including its normal verification steps.

The directory uses [Curaleaf's public store index](https://curaleaf.com/dispensaries-sitemap.xml),
[Trulieve's published store pages](https://www.trulieve.com/dispensaries/florida),
[RISE Florida](https://risecannabis.com/dispensaries/florida/) and
[AYR Florida](https://ayrdispensaries.com/dispensaries/florida). On December 14,
2026, [RISE Spring Hill](https://risecannabis.com/dispensaries/florida/spring-hill/)
was listed as coming soon. Recheck that notice when updating store mappings.
The product index reader accepts only the selected store's known category
paths, discards promotional URLs and deduplicates IDs. Results stay in memory
for five minutes. No retailer user sessions or checkout data are read.

After a menu fails, **Retry this menu** checks just that store once the current
refresh completes. A provider rate limit can delay the retry. During a recheck,
recent listings may remain visible with their earlier check time. The cart
waits for the new price before updating totals. A failed check drops the old
result and the app distinguishes partial listings from the September archive.
The local helper starts its browser on demand and can start another one if
the browser disconnects.

Run `node upgrade/check-links.cjs` for the offline link, cache, browser recovery
and timeout tests. The existing menu and quality checks also cover throttling,
targeted retry, failed refreshes and store lookup from an empty search.

## Florida store access

Local Leaf shows Florida stores. For an area preview open
[RISE near Fruitland Park](http://127.0.0.1:4178/local-leaf/?area=fruitland-park&stores=rise).
This link uses a ten-mile radius from the approximate city center without
overwriting the saved location. Open the regular app address to return to
saved settings. Distances use the [USGS place coordinates](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/0282844).

Select a store and expand **Check whether verification lasts**. Complete
the retailer's required steps yourself in its own tab and reload the same
tab. Confirm the store address before relying on any price. RISE and AYR
remain in the normal browser. Their verification state is not transferred
to Local Leaf. If a prompt returns, follow the retailer's instructions.

The local helper also offers a separate temporary test window for Florida
Curaleaf and Trulieve locations. Test reload checks the visible page in
the same window. It stops if a prompt, challenge or different location is
detected. The test does not enter information, accept terms or save a
browser profile. Close the window or choose End test to finish. Run
`node upgrade/check-verification.cjs` to exercise this behavior with fixtures.

These checks do not import prices or enable background feed access.
The previous multi-state Trulieve link search and reference-price endpoint
are disabled in the Florida app. Curaleaf product links remain store specific.

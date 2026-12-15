import fs from "node:fs";
import { format } from "prettier";
import { transformSync } from "esbuild";
const read = (p) => fs.readFileSync(p, "utf8");
// This Pages repository only ships compiled assets. Keep the original intact and
// fail the build if a future export changes an integration point.
let app = await format(read("assets/index-BvEfYceZ.js"), { parser: "babel" });
function patch(a, b) {
  if (app.split(a).length !== 2) throw Error("Expected one occurrence of " + a);
  app = app.replace(a, () => b);
}
function section(a, b, value) {
  const start = app.indexOf(a),
    end = app.indexOf(b, start);
  if (start < 0 || end < 0) throw Error(a);
  patch(app.slice(start, end), value + "\n");
}
section(
  "    const T = await fetch(`/local-leaf/data/",
  "const Gp =",
  `
 const data=await readCatalog(o.slug)
 return {...data,dispensaries:nearby(data.dispensaries,s,Infinity)}
 }
}`,
);
patch(
  "label: o,\n    headline:",
  "detail:I(r.detail),label: o,\n    headline:",
);
patch("snapshot: R,", "origin:r,snapshot: R,");
patch("}, [r, p]);\n  B.useEffect(", "}, [r]);\n  B.useEffect(");
patch("const G = await S0(r, p);", "const G = await S0(r);");
patch(
  "[N, p] = B.useState({ ...xt }),",
  "[N, p] = B.useState({ ...xt,radiusMiles:baseCatalog.radius }),",
);
patch(
  "qe = B.useMemo(() => tb(r), [r]),",
  `
 [directory,setDirectory]=B.useState(null),
 [plans,setPlans]=eu('leaf:plans',[],value=>Array.isArray(value)?value.filter(p=>p&&Array.isArray(p.items)&&Number.isFinite(p.total)):[]),
 [mode,setMode]=B.useState('products'),
 [storeSearch,setStoreSearch]=B.useState(''),
 allProducts=T==='browse'&&mode==='products',
 stores=B.useMemo(()=>nearby(directory||r?.dispensaries||[],s.origin,s.radius),[directory,r,s.origin,s.radius]),
 qe=B.useMemo(()=>tb(r),[r]),
 localRows=B.useMemo(()=>qe.filter(d=>d.dispensary.distance<=s.radius),[qe,s.radius]),
 productMap=B.useMemo(()=>new Map(qe.map(d=>[d.product.id,d])),[qe]),
 terms=B.useMemo(()=>ne&&A.trim()?cp(localRows):[],[localRows,ne,!!A.trim()]),`,
);
patch("cp(qe)", "terms");
patch("[qe, A],", "[terms, A],");
patch(
  "() => (N.latestOnly ? wt : qe.filter((d) => ai(d, _t, N, o))),\n      [qe, wt, N, o, _t]",
  "() => !allProducts?[]:N.latestOnly?wt:localRows.filter(d=>ai(d,_t,N,o)),[localRows,allProducts,wt,N,o,_t]",
);
patch(
  "const U = new Map(qe.map(($) => [$.deal.id, $]));",
  "const U = new Map(localRows.map(($) => [$.deal.id, $]));",
);
patch("[qe, it]", "[localRows,it]");
section("    Fl = B.useMemo(", "    sn = B.useMemo(", "");
patch(
  "d.Dispensaries = new Set(sn.map((U) => U.dispensary.id)).size",
  "d.Dispensaries = stores.length",
);
patch("[sn, wt]", "[sn, wt,stores]");
section(
  "    ul = qe.find(",
  "    au =",
  `
 ul=productMap.get(be),
 Ma=ce.map(id=>productMap.get(id)).filter(Boolean),
 oi=al.map(id=>productMap.get(id)).filter(Boolean),`,
);
patch("    di = B.useMemo(", "    di = plans.length+B.useMemo(");
patch("Rl = r?.dispensaries.length ?? 0", "Rl = stores.length");
patch(
  "  function Ot(d) {",
  `
 B.useEffect(()=>{directoryRequest.then(setDirectory)},[])
 function Ot(d) {setMode('products');setStoreSearch('');`,
);
patch(
  "  function pl(d) {",
  `  function pl(d) {
 setMode('products')
 const place=stores.find(x=>x.id===d)||r?.dispensaries.find(x=>x.id===d)
 if(place&&!place.deal_count){Ot('stores');setStoreSearch(place.name);return}
 if(place&&place.distance>s.radius){Ot('stores');ee('Outside your radius. Increase the distance to see this store.');return}`,
);
patch(
  "p(q0(d.filters)),",
  "s.setRadius(q0(d.filters).radiusMiles),p(q0(d.filters)),",
);
patch('(R(""), p({ ...xt }));', '(R(""), p({ ...xt,radiusMiles:s.radius }));');
patch("onApply: p,", "onApply: next=>{p(next);s.setRadius(next.radiusMiles)},");
patch(
  '      (G([]), ee("Cart cleared"));'.trim(),
  'setPlans([]);G([]);ee("Cart cleared");',
);
patch(
  "i.jsx(Of, { size: 23 })",
  '<img width="36" height="36" alt="" src="/local-leaf/icon.svg"/>',
);
patch(
  "i.jsx(Of, { size: 21 })",
  '<img width="28" height="28" alt="" src="/local-leaf/icon.svg"/>',
);
patch('" Live "', '" Sep 19, 2026 "');
patch(
  "children: Ic",
  'children:T==="browse"&&mode==="flyers"?"Statewide flyers":T==="browse"&&mode==="bundles"?"Bundle deals":Ic',
);
patch(
  "children: yi",
  'children:T==="browse"&&mode==="flyers"?"Promotions from across Florida.":T==="stores"?"Every listed location in your radius, including stores without prices.":yi',
);
patch(
  '                  (T === "browse" || T === "stores") &&\n                    i.jsx("button", {',
  '                  T==="browse" &&\n                    i.jsx("button", {',
);
app = app.replaceAll(
  "s.refresh();",
  "s.error?(catalogRequest=null,baseCatalog.refresh()):s.refresh();",
);
patch(
  '              (T === "browse" || T === "stores") &&\n                i.jsxs(i.Fragment, {',
  `
 T==="browse"&&<div className="leafModes">
 <button aria-pressed={allProducts} onClick={()=>setMode("products")}>Products</button>
 <button aria-pressed={mode==="bundles"} onClick={()=>setMode("bundles")}>Bundles</button>
 <button aria-pressed={mode==="flyers"} onClick={()=>setMode("flyers")}>Flyers</button>
 <button onClick={()=>Ot("stores")}>Stores {stores.length||""}</button></div>,
 T==="stores"&&<Directory stores={stores} query={storeSearch} setQuery={setStoreSearch} radius={s.radius} onChange={uu} open={pl} saved={Ne} toggle={Oa} ready={!!directory||!!r}/>,
 T==="browse"&&mode==="flyers"&&<Flyers data={s.flyers}/>,
 T==="browse"&&mode==="bundles"&&<Bundles key={s.locationName+s.radius+N.dispensaryId} records={localRows} radius={s.radius} onChange={uu} storeId={N.dispensaryId} loading={m} save={plan=>{setPlans(prev=>[...prev,plan]);ee("Bundle added to cart")}}/>,
 T==="cart"&&(q.length>0||plans.length>0)&&<Trip catalog={s} records={productMap} items={q} plans={plans} update={setPlans} quantity={Aa} clear={vl} removeMissing={Nt} change={()=>Te(true)} view={mi}/>,
 allProducts&&i.jsxs(i.Fragment, {`,
);
patch(
  '              T === "browse" &&\n                !yl &&',
  "              allProducts &&\n                !yl &&",
);
patch(
  '              (T === "browse" || T === "stores") &&\n                i.jsxs("section", {',
  '              allProducts &&\n                i.jsxs("section", {',
);
patch(
  '              T === "cart" &&\n                i.jsx(Bv, {',
  '              T === "cart" && (!q.length&&!plans.length) &&\n                i.jsx(Bv, {',
);
section(
  '                    T === "browse" &&\n                      !A &&\n                      !N.latestOnly &&\n                      Fl.length',
  '              T === "saved" &&\n                i.jsxs("div", {',
  " ],}),",
);
patch(
  "                        : Rl > 0",
  "                        : Rl > 0 && !A && !Ie.length && !yl",
);
patch(
  'r?.dispensaries.length ?? 0,\n                      " stores"',
  'stores.length," nearby"',
);
patch('s.open_now === !1 ? "Closed now" : "Open now"', "s.city");
patch(
  "hl(s.last_refreshed, z)",
  's.last_refreshed?hl(s.last_refreshed,z):"Directory"',
);
patch(
  'children: [r.length, " listings ", i.jsx(Ta, { size: 16 })]',
  'children:r.length?r.length+" listings →":"View location →"',
);
patch(
  'T === "stores"\n                          ? "Dispensaries"',
  'T === "cart"?"Cart":T === "stores"\n                          ? "Dispensaries"',
);
app = app
  .replaceAll(
    "Live dispensary menus and prices.",
    "Menu snapshot · Sep 19, 2026",
  )
  .replaceAll("Live public menu information", "Archived menu information")
  .replaceAll("Live listing", "Archived listing")
  .replaceAll("Live menu prices", "Snapshot prices")
  .replaceAll("live local deals", "archived local deals")
  .replaceAll("live public dispensary", "archived public dispensary")
  .replaceAll("Live provider", "Menu source")
  .replaceAll("Current listings", "Snapshot listings")
  .replaceAll("live deal feed", "menu snapshot")
  .replaceAll("Live deals will resume", "Menus will load")
  .replaceAll("No live deals", "No listings")
  .replaceAll("Open now", "Open at capture");
app = app
  .replace(
    "Everything you picked, grouped by the dispensary that has it.",
    "Plan your route and review each pickup.",
  )
  .replace(
    "Only products are listed — no store banners or flyers.",
    "The directory combines Florida OMMU records, store locations and archived menus. Bundle matches are estimates.",
  )
  .replace(
    "They are inside ${s.radius} miles of ${s.locationName}, but none are publishing a menu with prices right now.",
    "No prices match the selected filters. Browse all nearby stores in Dispensaries.",
  )
  .replace(
    'N.liveOnly ? "current" : "total"',
    'N.liveOnly ? "snapshot" : "total"',
  );
patch(
  "thc_percent: re(s.thc_percent) || null",
  "thc_percent: re(s.thc_percent)",
);
patch(
  "cbd_percent: re(s.cbd_percent) || null",
  "cbd_percent: re(s.cbd_percent)",
);

patch(
  "const s = lb(),\n    { snapshot: r, loading: m, now: o } = s,",
  "const baseCatalog=lb(),",
);

patch(
  "[mode,setMode]=B.useState('products'),",
  `
 s=useMenus(baseCatalog,q,plans),
 {snapshot:r,loading:m,now:o}=s,
 [freshOnly,setFreshOnly]=B.useState(false),
 [mode,setMode]=B.useState('products'),`,
);
patch("directory||r?.dispensaries||[]", "r?.dispensaries||directory||[]");
patch(
  "qe.filter(d=>d.dispensary.distance<=s.radius),[qe,s.radius]",
  "qe.filter(d=>d.dispensary.distance<=s.radius&&(!freshOnly||d.dispensary.currentMenu)),[qe,s.radius,freshOnly]",
);
patch(
  "qe.filter(\n          (d) =>\n            d.dispensary.distance <= N.radiusMiles",
  "localRows.filter(\n          (d) =>\n            d.dispensary.distance <= N.radiusMiles",
);
patch(
  "[qe, N.radiusMiles, N.inStockOnly, o]",
  "[localRows, N.radiusMiles, N.inStockOnly, o]",
);
patch(
  "Bt = B.useMemo(() => ip(pt, w), [pt, w])",
  'Bt = B.useMemo(()=>{const groups=ip(pt,w);return w==="nearest"?groups.sort((a,b)=>Number(!!b[0].dispensary.currentMenu)-Number(!!a[0].dispensary.currentMenu)):groups},[pt,w])',
);
patch(
  "function lu(s, r = new Date()) {",
  "function lu(s, r = new Date()) {if(s.raw_source_values?.live)r=new Date();",
);
patch(
  '  const m = Date.parse(s);\n  if (!Number.isFinite(m)) return "unknown";',
  '  const m = Date.parse(s);if(m< Date.parse("2026-09-20"))return "Sep 19, 2026";r=new Date();\n  if (!Number.isFinite(m)) return "unknown";',
);
patch(
  'T==="browse"&&<div className="leafModes">',
  '(T==="browse"||T==="stores")&&<FeedStatus catalog={s} only={freshOnly} toggle={T==="browse"&&mode!=="flyers"?setFreshOnly:null}/>, T==="browse"&&<div className="leafModes">',
);
patch('O ? "Running now" : "Not current"', '"Archived offer"');
app = app.replace(
  "children: E0(A.inventory_status)",
  'children: s.dispensary.currentMenu?E0(A.inventory_status):"Archived"',
);
patch(
  "children: C0(O.expires_at, y)",
  'children: O.raw_source_values?.promotions?.join(" · ") || (s.dispensary.currentMenu?"Checked "+formatClock(O.refreshed_at):"Sep 19, 2026")',
);
patch('children: "About this data"', 'children:"About prices"');
patch(
  'onClick: () => Ot("browse"),\n            "aria-label": "Local leaf home"',
  'onClick: () => {setFreshOnly(false);Ot("browse")},\n            "aria-label": "Local leaf home"',
);
patch("function pl(d) {", "function pl(d) {setFreshOnly(false);");
patch('className: "page-heading",', 'className:"page-heading view-"+T,');
patch(
  'i.jsx("h1", { children:T===',
  '<span className="eyeline">{T==="browse"?"Florida  /  "+s.locationName:T==="stores"?"Store directory":T==="cart"?"Trip planner":"Local Leaf"}</span>, i.jsx("h1", { children:T===',
);
app = app
  .replace(
    "You're browsing archived local deals.",
    "Connected menus refresh on open. Check each listing’s date.",
  )
  .replace(
    "Archived listing from the dispensary's public menu. Prices and availability are set by the store and can change.",
    "Check the menu date. Confirm prices and availability with the store.",
  );

app = app
  .replace('" Sep 19, 2026 "', ' " About prices "')
  .replace(
    "Menu snapshot · Sep 19, 2026",
    "Connected menus refresh on open. Check each listing’s date.",
  )
  .replace("Snapshot listings", "Menu listings")
  .replace('N.liveOnly ? "snapshot" : "total"', 'N.liveOnly ? "menu" : "total"')
  .replace(
    "A fixed snapshot of Florida menus, served as plain files with no server behind it. Your location, a quick pick and any Florida city all work exactly as they do live - only the prices are frozen, as of ",
    "Connected prices refresh on open. The remaining menus are archived as of ",
  )
  .replace("Public menus within ", "Menus within ")
  .replace(
    "children: E0(A.inventory_status)",
    'children:N.currentMenu?E0(A.inventory_status):"Archived"',
  );

app = app
  .replace("Search products, brands, or strains", "Product, brand or strain")
  .replace('children: "Live provider"', 'children:"Menu sources"')
  .replace(
    '"Weedmaps public menus"',
    '"Cookies, FLUENT, Goldflower, Jungle Boys, MÜV and the Weedmaps archive"',
  )
  .replace('"Live public menu information · "', ' "Florida menus · "')
  .replace('"Archived menu information · "', ' "Florida menus · "');

app = app
  .replace("A fixed snapshot of Florida menus", "Florida menus")
  .replace(
    "Deals come from archived public dispensary menus near the area you pick.",
    "Connected menus update on launch. Archived listings show older prices.",
  )
  .replace(
    "coordinates only decide which stores and deals are shown.",
    "Menu requests include store IDs and omit GPS coordinates.",
  )
  .replace(
    "The directory combines Florida OMMU records, store locations and archived menus. Bundle matches are estimates.",
    "Connected stores mark eligible products. Other bundle matches use archived offer descriptions.",
  )
  .replace("Weedmaps public menus", "Connected and archived public menus");

section(
  '      i.jsxs("aside", {\n        className: "sidebar",',
  '          i.jsxs("main", {\n            id: "main-content",',
  'i.jsxs("div",{className:"workspace",children:[<ShopHeader catalog={s} view={T} mode={mode} go={d=>{setFreshOnly(false);Ot(d)}} select={setMode} location={()=>Te(true)} count={di}/>,',
);
section(
  'T==="browse"&&<div className="leafModes">',
  'T==="stores"&&<Directory',
  "",
);

patch(
  '              i.jsxs("div", {\n                className:"page-heading view-"+T,',
  'allProducts&&!A&&!yl?<FeaturePhoto open={()=>setMode("bundles")}/>:i.jsxs("div", {className:"page-heading view-"+T,',
);
patch('children: "Jump to a dispensary"', 'children:"Choose store"');
patch('"Listings near you"', '"Nearby products"');
patch('children: "All deals"', 'children:"All products"');

patch(
  'd.length,\n                                              " listings"',
  'Bt.find(group=>group[0]?.dispensary.id===U.id)?.length??d.length, " listings"',
);
const code =
  [
    "upgrade/providers.jsx",
    "upgrade/menus.jsx",
    "upgrade/shop.jsx",
    "upgrade/leaf.jsx",
  ]
    .map(read)
    .join("\n") +
  "\n" +
  app;
fs.writeFileSync(
  "assets/leaf.js",
  transformSync(code, {
    loader: "jsx",
    jsxFactory: "B.createElement",
    minifyWhitespace: true,
    legalComments: "eof",
    charset: "utf8",
  }).code,
);
import { gzipSync } from "node:zlib";
fs.writeFileSync(
  "data/menus.bin",
  gzipSync(fs.readFileSync("data/florida.json"), { level: 9 }),
);

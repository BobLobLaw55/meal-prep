"use strict";
/* Prep Counter: meal prep recipes, weekly plans and shopping lists.
   Ratings, pantry, freezer counts and the plan live in this browser's localStorage.
   Your own recipe photos live in IndexedDB on this phone. */

const KEY = "prepcounter:v1";
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const PROTEINS = [["Beef", "Beef"], ["Chicken", "Chicken"], ["Turkey", "Turkey"], ["Dairy", "Eggs & dairy"]];
const PROTEIN_LABEL = Object.fromEntries(PROTEINS);
const MEAL_LABEL = { breakfast: "Breakfast", lunch: "Lunch", snack: "Snack", dinner: "Dinner" };
const AISLES = ["Meat", "Produce", "Dairy & Eggs", "Bakery", "Frozen", "Pantry", "Condiments", "Spices & Seasonings"];
const HANDY = [["quick", "30 min or less"], ["freezer", "Freezer-friendly"], ["Slow cooker", "Slow cooker"], ["Air fryer", "Air fryer"],
  ["Sheet pan", "Sheet pan"], ["One pot", "One pot"], ["Wrap", "Wraps"], ["Sandwich", "Sandwiches"], ["Pasta", "Pasta"], ["Bowl", "Bowls"], ["No reheat", "No reheating"], ["Yours", "Our own recipes"]];

let DATA = null, R = {}, S = null, PRICES = null;
const STORE_NAMES = { walmart: "Walmart", aldi: "Aldi", publix: "Publix", winndixie: "Winn-Dixie" };
const PHOTOS = {}; // recipe id -> object URL of the user's own photo
const ui = { group: "aisle", open: false, read: "", q: "", meal: (() => { try { return localStorage.getItem("prepcounter:meal") || "dinner"; } catch (e) { return "dinner"; } })(), protein: "all", flavor: "all", cook: "all", handy: new Set(), cuisine: "all", sort: "default", };

/* ---------------- State ---------------- */
function defaultState() {
  const pantry = {}, stock = {};
  for (const [k, v] of Object.entries(DATA.ingredients)) if (v.pantry) pantry[k] = v.pantry;
  for (const [k, v] of Object.entries(DATA.stock)) stock[k] = v.lb;
  return { settings: { nameA: "Tyler", nameB: "Alisha", targetA: 180, targetB: 100, nights: [0, 1, 2, 3, 4] },
    ratings: {}, notes: {}, removed: [], pantry, stock, plan: null, history: [], checked: {}, fridge: [], custom: {} };
}
function load() {
  let s = null;
  try { const raw = localStorage.getItem(KEY); if (raw) s = Object.assign(defaultState(), JSON.parse(raw)); } catch (e) {}
  s = s || defaultState();
  s.custom = s.custom || {};
  for (const r of Object.values(s.custom)) registerRecipe(r); // your own recipes join the library
  if (s.settings.nameB === "Wife") s.settings.nameB = "Alisha";
  for (const [k, v] of Object.entries(DATA.ingredients)) if (v.pantry && !(k in s.pantry) && !s.pantrySeen?.includes(k)) s.pantry[k] = v.pantry;
  s.pantrySeen = Object.keys(DATA.ingredients);
  if (s.plan && !Array.isArray(s.plan.ids)) { // older day-by-day plans become a plain list
    const p = s.plan;
    s.plan = { created: p.created || new Date().toISOString(), ids: [...(p.breakfasts || []), ...(p.lunches || []), ...Object.values(p.dinners || {})], done: [] };
  }
  if (s.plan) { s.plan.ids = [...new Set(s.plan.ids.filter((id) => R[id]))]; s.plan.done = (s.plan.done || []).filter((id) => s.plan.ids.includes(id)); s.plan.mult = s.plan.mult || {}; }
  s.settings.alerts = Object.assign({ ...ALERT_DEFAULTS }, s.settings.alerts);
  s.fridge = (s.fridge || []).filter((f) => R[f.id]);
  return s;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast("Couldn't save on this device"); } }

/* ---------------- Your photos (IndexedDB) ---------------- */
const idb = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open("prepcounter-photos", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("photos");
      r.onsuccess = () => res((this.db = r.result));
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction("photos", mode); const out = fn(t.objectStore("photos")); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); },
  put(id, blob) { return this.tx("readwrite", (s) => s.put(blob, id)); },
  del(id) { return this.tx("readwrite", (s) => s.delete(id)); },
  async all() {
    const db = await this.open();
    return new Promise((res) => {
      const out = {}, req = db.transaction("photos").objectStore("photos").openCursor();
      req.onsuccess = () => { const c = req.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); };
      req.onerror = () => res(out);
    });
  },
};
async function loadPhotos() { try { const all = await idb.all(); for (const [id, blob] of Object.entries(all)) PHOTOS[id] = URL.createObjectURL(blob); } catch (e) {} }
function shrink(file, max = 1200) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? res(b) : rej()), "image/jpeg", 0.82);
    };
    img.onerror = rej; img.src = url;
  });
}

/* ---------------- Helpers ---------------- */
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nameA = () => S.settings.nameA || "Person 1";
const nameB = () => S.settings.nameB || "Person 2";
const fillNames = (s) => esc(s).replaceAll("{A}", esc(nameA())).replaceAll("{B}", esc(nameB()));
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2300); }
const FRACS = [[0, ""], [0.125, "⅛"], [0.25, "¼"], [0.333, "⅓"], [0.5, "½"], [0.667, "⅔"], [0.75, "¾"], [1, ""]];
function frac(x) {
  if (x <= 0) return "0";
  let whole = Math.floor(x), rem = x - whole, best = FRACS[0];
  for (const f of FRACS) if (Math.abs(rem - f[0]) < Math.abs(rem - best[0])) best = f;
  if (best[0] === 1) { whole += 1; best = FRACS[0]; }
  if (whole === 0 && !best[1]) return "⅛";
  return (whole ? whole : "") + best[1];
}
const PLURAL = { cup: "cups", slice: "slices", can: "cans", jar: "jars", scoop: "scoops", pint: "pints", bunch: "bunches", stalk: "stalks" };
const COUNTED = ["each", "can", "jar", "pint", "bunch", "slice", "stalk", "scoop"];
function fmtQty(q, unit, shopping = false) {
  let n;
  if (COUNTED.includes(unit)) n = shopping ? String(Math.ceil(q - 0.01)) : frac(q);
  else if (unit === "lb") n = frac(Math.round(q * 4) / 4 || 0.25);
  else if (unit === "oz") n = String(Math.round(q * 2) / 2).replace(".5", "½");
  else n = frac(q);
  if (unit === "each") return n;
  return `${n} ${q > 1 && PLURAL[unit] ? PLURAL[unit] : unit}`;
}
function itemName(d, q) {
  const n = d.name;
  if (d.unit !== "each" || q <= 1 || /s$|\(|zucchini/i.test(n)) return n;
  return /tomato$/.test(n) ? n + "es" : n + "s";
}
function avgRating(id) { const r = S.ratings[id]; if (!r) return 0; const v = [r.A, r.B].filter(Boolean); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; }
const fmtTime = (t) => (t >= 120 ? `${Math.round(t / 60)} hr` : `${t} min`);
function cookTime(r) { return r.total >= 120 ? `${r.active} min hands-on, ${Math.round(r.total / 60)} hr total` : r.total === r.active ? `${r.total} min` : `${r.active} min hands-on, ${r.total} total`; }
const active = () => DATA.recipes.filter((r) => !S.removed.includes(r.id));
const servingsWord = (n) => `${n} serving${n === 1 ? "" : "s"}`;
function photoHTML(r, size = "thumb") {
  const src = PHOTOS[r.id] || (size === "thumb" ? r.thumb : size === "mid" && r.photo ? r.photo.replace("w=900", "w=520") : r.photo);
  const initial = esc(r.title.charAt(0));
  return `<div class="ph">${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.parentElement.innerHTML='<span class=&quot;ph-fallback&quot;>${initial}</span>'">` : `<span class="ph-fallback">${initial}</span>`}</div>`;
}
const legendHTML = () => `<div class="legend" aria-label="Color key"><span>Color shows the main protein:</span>${PROTEINS.map(([k, l]) => `<span><i class="dot ${k}"></i>${l}</span>`).join("")}</div>`;

/* ---------------- Router ---------------- */
const TABS = ["recipes", "week", "list", "pantry", "more"];
function route() {
  const h = location.hash.slice(1);
  if (h.startsWith("sync=")) return importFromLink(h.slice(5));
  if (h.startsWith("r/")) { if (!view().innerHTML) render("recipes", false); return openRecipe(decodeURIComponent(h.slice(2))); }
  closeSheet(false);
  render(TABS.includes(h) ? h : "recipes");
}
function render(tab, scroll = true) {
  document.querySelectorAll(".tabbar a").forEach((a) => (a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  $("#view").dataset.tab = tab;
  ({ recipes: viewRecipes, week: viewWeek, list: viewList, pantry: viewPantry, more: viewMore })[tab]();
  if (scroll) window.scrollTo(0, 0);
}
const view = () => $("#view");
const currentTab = () => $("#view").dataset.tab || "recipes";
const refreshCurrent = () => render(currentTab(), false);

/* ---------------- Recipes ---------------- */
const MEALS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["snack", "Snack"], ["dinner", "Dinner"]];
const FLAVORS = [["Tex-Mex", (r) => ["Tex-Mex", "Mexican", "Latin"].includes(r.cuisine)], ["Italian", (r) => r.cuisine === "Italian"], ["Mediterranean", (r) => ["Mediterranean", "Indian"].includes(r.cuisine)],
  ["BBQ", (r) => r.cuisine === "BBQ" || /bbq|barbecue/i.test(r.title)], ["Asian", (r) => r.cuisine === "Asian"], ["Comfort food", (r) => r.cuisine === "Comfort" || r.tags.includes("Comfort")], ["American", (r) => r.cuisine === "American"]];
const COOKS = [["30 min or less", (r) => r.total <= 30], ["Air fryer", (r) => r.equipment.includes("Air fryer")], ["Slow cooker", (r) => r.equipment.includes("Slow cooker") || r.tags.includes("Slow cooker")],
  ["Sheet pan", (r) => r.tags.includes("Sheet pan")], ["One pot", (r) => r.tags.includes("One pot") || r.tags.includes("One pan")], ["Oven", (r) => r.equipment.includes("Oven")],
  ["Freezer-friendly", (r) => r.freezer], ["No cooking", (r) => r.equipment.includes("No cook") || r.tags.includes("No cook")], ["Our own", (r) => !!r.custom]];
const typeFns = { protein: Object.fromEntries(PROTEINS.map(([v]) => [v, (r) => r.protein === v])), flavor: Object.fromEntries(FLAVORS), cook: Object.fromEntries(COOKS) };
function viewRecipes() {
  const inMeal = active().filter((r) => r.meal === ui.meal);
  const row = (key, label, opts) => {
    const shown = opts.filter(([v]) => inMeal.some(typeFns[key][v]));
    if (!shown.length) return "";
    return `<div class="type-row"><span class="type-label" id="tl-${key}">${label}</span><div class="scroller chips" role="group" aria-labelledby="tl-${key}">
      ${shown.map(([v, l]) => `<button class="chip" data-type="${key}" data-value="${esc(v)}" aria-pressed="${ui[key] === v}">${key === "protein" ? `<i class="dot ${v}"></i>` : ""}${esc(key === "protein" ? l : v)}</button>`).join("")}</div></div>`;
  };
  view().innerHTML = `
    <div class="browse-head">
      <label class="meal-pick"><span class="sr-only">Which meal</span>
        <select id="mealSel">${MEALS.map(([v, l]) => `<option value="${v}" ${ui.meal === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </label>
      <button class="btn small ghost" type="button" data-addown>${ICON_PLUS}Add your own</button>
    </div>
    <input id="q" class="search" type="search" enterkeyhint="search" placeholder="Search ${ui.meal === "snack" ? "snacks" : ui.meal + (ui.meal === "lunch" ? "es" : "s")}: chicken, wraps, sweet potato…" value="${esc(ui.q)}" autocomplete="off" aria-label="Search recipes">
    ${row("protein", "Protein", PROTEINS)}
    ${row("flavor", "Flavor", FLAVORS)}
    ${row("cook", "How it's cooked", COOKS)}
    <div class="count-row"><p class="count" id="count"></p>
      <label class="sort"><span class="sr-only">Sort by</span><select id="sort">
        ${[["default", "A to Z"], ["rating", "Our favorites"], ["protein", "Most protein"], ["time", "Fastest"], ["cost", "Cheapest"]].map(([v, l]) => `<option value="${v}" ${ui.sort === v ? "selected" : ""}>${l}</option>`).join("")}
      </select></label></div>
    <ul class="tile-grid" id="list"></ul>`;
  $("#mealSel").addEventListener("change", (e) => { ui.meal = e.target.value; ui.protein = ui.flavor = ui.cook = "all"; try { localStorage.setItem("prepcounter:meal", ui.meal); } catch (x) {} viewRecipes(); });
  const q = $("#q");
  q.addEventListener("input", () => { ui.q = q.value; drawList(); });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") q.blur(); });
  view().querySelectorAll("[data-type]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.type; ui[k] = ui[k] === b.dataset.value ? "all" : b.dataset.value;
    b.parentElement.querySelectorAll("[data-type]").forEach((x) => x.setAttribute("aria-pressed", ui[k] === x.dataset.value));
    drawList();
  }));
  $("#sort").addEventListener("change", (e) => { ui.sort = e.target.value; drawList(); });
  drawList();
}
function chip(filter, value, label, prefix = "") {
  return `<button class="chip" data-filter="${filter}" data-value="${esc(value)}" aria-pressed="${ui[filter] === value}">${prefix}${esc(label)}</button>`;
}
function matchesHandy(r, h) {
  if (h === "quick") return r.total <= 30;
  if (h === "freezer") return r.freezer;
  return r.tags.includes(h) || r.equipment.includes(h);
}
/* ---------- "What sounds good?" prompt matching ----------
   Reads a casual prompt ("I'm feeling chicken tonight", "meal prep wraps with peppers")
   into a meal, a protein, style tags, and leftover ingredient words, then ranks recipes. */
const STOP = new Set("i im i'm id i'd ive i've feel feeling like want wanna would love to some something and have has a an the for me make making meal meals prep prepping with using use got of in on we our us my lets let's let cook cooking eat eating maybe or kind please can could you idea ideas recipe recipes food good sounds sound what this week few couple that be is are it its it's any anything kinda sort really just also plus up out new into tonight's today day days night nights batch batches".split(" "));
const ASK_MEAL = [[/\b(breakfast|breakfasts|morning|mornings|brunch)\b/, "breakfast"], [/\b(lunch|lunches|midday)\b/, "lunch"], [/\b(dinner|dinners|supper|tonight)\b/, "dinner"]];
const ASK_PROTEIN = [[/\b(chicken|chickens|thigh|thighs|breast|breasts)\b/, "Chicken"], [/\b(beef|steak|steaks|burger|burgers|cheeseburger|sirloin|brisket|barbacoa|meatball|meatballs)\b/, "Beef"], [/\b(turkey|turkeys)\b/, "Turkey"]];
const ASK_STYLE = [
  [/\b(wrap|wraps|burrito|burritos|crunchwrap|quesadilla|quesadillas|roll|rolls)\b/, "Wraps", (r) => r.tags.includes("Wrap") || (/burrito|wrap|quesadilla|egg roll/i.test(r.title) && !/bowl/i.test(r.title))],
  [/\b(bowl|bowls)\b/, "Bowls", (r) => r.tags.includes("Bowl")],
  [/\b(pasta|noodle|noodles|mac|spaghetti|penne|alfredo)\b/, "Pasta", (r) => r.tags.includes("Pasta") || /pasta|mac (&|and) cheese|protein mac|penne|alfredo|spaghetti|bolognese/i.test(r.title)],
  [/\b(soup|soups|chili|stew)\b/, "Soup or chili", (r) => /soup|chili|stew/i.test(r.title)],
  [/\b(sandwich|sandwiches|sub|melt|melts)\b/, "Sandwiches", (r) => r.tags.includes("Sandwich")],
  [/\b(taco|tacos|tex|mex|mexican|enchilada|enchiladas|fajita|fajitas|salsa)\b/, "Tex-Mex", (r) => /Mex/.test(r.cuisine) || /taco|enchilada|fajita|burrito|quesadilla/i.test(r.title)],
  [/\b(italian|parm|parmesan|marinara|lasagna)\b/, "Italian", (r) => r.cuisine === "Italian"],
  [/\b(greek|mediterranean|gyro|shawarma|tzatziki)\b/, "Mediterranean", (r) => r.cuisine === "Mediterranean" || /greek|gyro|shawarma/i.test(r.title)],
  [/\b(bbq|barbecue)\b/, "BBQ", (r) => r.cuisine === "BBQ" || /bbq/i.test(r.title)],
  [/\b(buffalo|wing|wings)\b/, "Buffalo", (r) => /buffalo/i.test(r.title)],
  [/\b(quick|fast|easy|30|weeknight|lazy|simple)\b/, "Quick", (r) => r.total <= 30],
  [/\b(freezer|freeze|frozen|stash)\b/, "Freezer-friendly", (r) => r.freezer],
  [/\b(slow|crockpot|crock)\b/, "Slow cooker", (r) => r.equipment.includes("Slow cooker")],
  [/\b(air|airfryer)\b/, "Air fryer", (r) => r.equipment.includes("Air fryer")],
  [/\bsheet\b/, "Sheet pan", (r) => r.tags.includes("Sheet pan")],
  [/\b(pot|skillet|pan)\b/, "One pot or pan", (r) => r.tags.includes("One pot") || r.tags.includes("One pan")],
  [/\b(casserole|bake)\b/, "Casserole", (r) => r.tags.includes("Casserole") || /bake|casserole/i.test(r.title)],
  [/\b(cold|reheat|desk|no-reheat)\b/, "No reheating", (r) => r.tags.includes("No reheat") || /eat cold/i.test(r.reheat)],
  [/\b(comfort|cozy|hearty)\b/, "Comfort food", (r) => r.tags.includes("Comfort") || /soup|chili/i.test(r.title)],
  [/\b(egg|eggs)\b/, "Eggs", (r) => r.ingredients.some((i) => i.k === "eggs" || i.k === "whites")],
  [/\b(stuffed)\b/, "Stuffed", (r) => /stuffed/i.test(r.title)],
  [/\b(light|lean|cut|cutting|healthy)\b/, "Lighter", (r) => r.perServing.kcal <= 420],
  [/\b(protein|bulk|bulking|gains)\b/, "Big protein", (r) => r.perServing.p >= 42],
  [/\b(cheap|budget)\b/, "Budget", (r) => r.cost <= 15],
];
function parseAsk(text) {
  const t = " " + text.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' -]/g, " ") + " ";
  const out = { meal: null, protein: null, styles: [], words: [] };
  for (const [re, m] of ASK_MEAL) if (re.test(t)) { out.meal = m; break; }
  for (const [re, p] of ASK_PROTEIN) if (re.test(t)) { out.protein = p; break; }
  const used = new Set();
  for (const [re, label, test] of ASK_STYLE) { const m = t.match(re); if (m) { out.styles.push({ label, test }); used.add(m[0]); } }
  const known = /^(breakfast|breakfasts|morning|mornings|brunch|lunch|lunches|midday|dinner|dinners|supper|tonight|chicken|chickens|thigh|thighs|breast|breasts|beef|steak|steaks|turkey|turkeys|slow|cooker|air|fryer|sheet|pan|pot|one)$/;
  const sing = (w) => (w.endsWith("oes") ? w.slice(0, -2) : w.endsWith("ies") ? w.slice(0, -3) + "y" : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
  const toks = t.split(/\s+/).map((w) => w.replace(/^'+|'+$/g, "")).filter((w) => w.length > 2 && !STOP.has(w) && !known.test(w) && !used.has(w)).map(sing);
  const names = DATA.recipes.map((r) => r.title.toLowerCase()).concat(Object.values(DATA.ingredients).map((d) => d.name.toLowerCase())).join(" | ");
  for (let i = 0; i < toks.length; i++) {
    const pair = toks[i] + " " + toks[i + 1];
    if (toks[i + 1] && names.includes(pair)) { out.words.push(pair); i++; } else out.words.push(toks[i]);
  }
  return out;
}
function haystack(r) { return [r.title, r.blurb, r.cuisine, ...r.tags, ...r.ingredients.map((i) => DATA.ingredients[i.k].name)].join(" ").toLowerCase(); }
function scoreAsk(r, a) {
  let sc = 0;
  for (const st of a.styles) if (st.test(r)) sc += 4;
  const hay = haystack(r), title = r.title.toLowerCase();
  for (const w of a.words) { if (title.includes(w)) sc += 4; else if (hay.includes(w)) sc += 2; }
  const avg = avgRating(r.id); if (avg) sc += (avg - 3) * 0.6;
  for (const g of Object.keys(meatNeeds(r))) if ((S.stock[g] || 0) > 0) sc += 0.5;
  return sc;
}
function readAsk(a) {
  const bits = [a.meal && MEAL_LABEL[a.meal], a.protein && PROTEIN_LABEL[a.protein], ...a.styles.map((s) => s.label), ...a.words.map((w) => `“${w}”`)].filter(Boolean);
  return bits.length ? `Looking for: ${bits.join(" · ")}` : "";
}
function filtered() {
  const a = ui.q.trim() ? parseAsk(ui.q) : null;
  const base = active().filter((r) => {
    if (r.meal !== ui.meal) return false;
    for (const k of ["protein", "flavor", "cook"]) if (ui[k] !== "all" && !typeFns[k][ui[k]](r)) return false;
    return true;
  });
  const sorters = {
    default: (a, b) => a.title.localeCompare(b.title),
    rating: (a, b) => avgRating(b.id) - avgRating(a.id) || a.title.localeCompare(b.title),
    protein: (a, b) => b.perServing.p - a.perServing.p,
    time: (a, b) => a.total - b.total,
    cost: (a, b) => a.cost - b.cost,
  };
  ui.read = "";
  if (!a) return base.sort(sorters[ui.sort] || sorters.default);
  ui.read = readAsk(a);
  // Meal and protein narrow the list when they're asked for; everything else ranks it.
  let pool = base.filter((r) => !a.protein || r.protein === a.protein);
  if (!pool.length) pool = base.filter((r) => !a.protein || r.protein === a.protein);
  const asked = a.styles.length + a.words.length;
  const scored = pool.map((r) => ({ r, s: scoreAsk(r, a) }));
  let hits = a.styles.length ? scored.filter((x) => a.styles.some((st) => st.test(x.r))) : asked ? scored.filter((x) => x.s >= 2) : scored;
  if (!hits.length) { ui.read += (ui.read ? ". " : "") + "Nothing matched that, so here is everything. Try a protein, a dish, or an ingredient."; hits = scored; }
  hits.sort((x, y) => (ui.sort !== "default" ? (sorters[ui.sort](x.r, y.r)) : 0) || y.s - x.s || x.r.title.localeCompare(y.r.title));
  return hits.map((x) => x.r);
}
function drawList() {
  const list = filtered();
  const anyType = ["protein", "flavor", "cook"].some((k) => ui[k] !== "all");
  $("#count").innerHTML = `${list.length} ${MEAL_LABEL[ui.meal].toLowerCase()} recipe${list.length === 1 ? "" : "s"}${ui.q.trim() ? ", best match first" : ""}${anyType || ui.q.trim() ? ` · <button class="linkish" id="clearF">Clear</button>` : ""}`;
  $("#list").innerHTML = list.length ? list.map(cardHTML).join("") : `<li class="empty">Nothing matches. Try clearing a filter${ui.meal === "snack" ? ", or add your own snack" : ""}.</li>`;
  const cf = $("#clearF"); if (cf) cf.addEventListener("click", () => { ui.protein = ui.flavor = ui.cook = "all"; ui.q = ""; viewRecipes(); });
  $("#list").querySelectorAll("[data-id]").forEach((li) => {
    li.addEventListener("click", () => openRecipe(li.dataset.id));
    li.addEventListener("keydown", (e) => { if (e.target === li && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openRecipe(li.dataset.id); } });
  });
  $("#list").querySelectorAll("[data-quick]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    const r = R[b.dataset.quick], on = toggleWeek(r);
    b.setAttribute("aria-pressed", on); b.innerHTML = on ? `${ICON_CHECK}On my list` : "Make this";
  }));
}
function cardHTML(r) {
  const rating = avgRating(r.id), on = onWeek(r.id);
  return `<li class="tile ${r.protein}" data-id="${r.id}" tabindex="0" role="button" aria-label="${esc(r.title)}">
    ${photoHTML(r, "mid")}
    <div class="tile-body">
      <p class="c-title">${esc(r.title)}</p>
      <p class="tile-meta"><b>${r.perServing.p}g protein</b> a serving · ${fmtTime(r.total)}${rating ? ` · <span class="stars-inline" aria-label="Rated ${rating.toFixed(1)} of 5">${"★".repeat(Math.round(rating))}</span>` : ""}</p>
    </div>
    <button class="make" data-quick="${r.id}" aria-pressed="${on}">${on ? `${ICON_CHECK}On my list` : "Make this"}</button>
  </li>`;
}

/* ---------------- Recipe sheet ---------------- */
function openRecipe(id) {
  const r = R[id]; if (!r) return toast("That recipe isn't here anymore");
  const removed = S.removed.includes(id), rate = S.ratings[id] || {}, own = !!PHOTOS[id];
  const tag = (k) => (S.pantry[k] === "have" ? `<span class="tag">in pantry</span>` : S.pantry[k] === "check" ? `<span class="tag">usually have</span>` : DATA.ingredients[k].stock ? `<span class="tag">freezer</span>` : "");
  const ps = r.perServing;
  const who = (name, n, m) => `<div class="who-row"><b>${esc(name)}</b><span class="amt">${servingsWord(n)}</span><span class="tot">${m.p}g protein, ${m.kcal} cal, ${m.c}g carbs, ${m.f}g fat</span></div>`;
  $("#sheetBody").innerHTML = `
    <div class="hero">${photoHTML(r, "full")}
      <div class="photo-actions">
        <button id="addPhoto">${own ? "Replace our photo" : "Add our photo"}</button>
        ${own ? `<button id="delPhoto">Use stock photo</button>` : ""}
      </div>
      ${own || r.custom ? "" : `<span class="photo-credit">Sample photo, Unsplash</span>`}
    </div>
    <div class="sheet-inner">
      <div class="d-kicker"><span class="dot ${r.protein}" aria-hidden="true"></span>${PROTEIN_LABEL[r.protein]}, ${MEAL_LABEL[r.meal].toLowerCase()}, ${esc(r.cuisine)}</div>
      <h2 class="d-title" id="sheetTitle">${esc(r.title)}</h2>

      <div class="ticket">
        <div class="t-head"><b>Per serving</b><span>1 serving = ${esc(r.servingLabel)}</span></div>
        <div class="t-macros">
          <div class="big"><strong>${ps.p}g</strong><small>protein</small></div>
          <div><strong>${ps.kcal}</strong><small>calories</small></div>
          <div><strong>${ps.c}g</strong><small>carbs</small></div>
          <div><strong>${ps.f}g</strong><small>fat</small></div>
        </div>
        <div class="who">
          ${who(nameA(), r.sA, r.macrosA)}
          ${who(nameB(), r.sB, r.macrosB)}
        </div>
      </div>

      <p class="d-blurb">${fillNames(r.blurb)}</p>
      <div class="facts">
        <span class="fact">${cookTime(r)}</span>
        <span class="fact">Makes ${r.servings} servings: ${r.custom ? `about ${r.mealsEach} meal${r.mealsEach === 1 ? "" : "s"} each` : r.meal === "snack" ? "4 snacks each" : r.meal === "breakfast" ? "4 mornings each" : r.meal === "lunch" ? "2 lunches each" : "dinner tonight + lunch tomorrow"}</span>
        <span class="fact">About $${Math.round(r.cost)} a batch</span>
        <span class="fact">${r.equipment.map(esc).join(", ")}</span>
        ${r.freezer ? `<span class="fact">Freezes well</span>` : ""}
        <span class="fact">${r.heat === "medium" ? "Medium heat" : "Mild"}</span>
      </div>

      <h3>Ingredients</h3>
      <ul class="ing-list">${r.ingredients.map((i) => { const d = DATA.ingredients[i.k]; return `<li><span><span class="qty">${esc(fmtQty(i.q, d.unit))}</span> ${esc(itemName(d, i.q))}${i.n ? `<span class="note">, ${esc(i.n)}</span>` : ""}</span>${tag(i.k)}</li>`; }).join("")}</ul>

      <h3>Steps</h3>
      <ol class="step-list">${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>

      ${r.prep ? `<div class="callout"><p><b>Prep-day head start</b></p><p>${esc(r.prep)}</p></div>` : ""}
      <div class="callout"><p><b>Storage:</b> ${esc(r.storage)}</p><p><b>Reheat:</b> ${esc(r.reheat)}</p></div>
      ${r.notes ? `<div class="callout"><p>${fillNames(r.notes)}</p></div>` : ""}

      <h3>Split it exactly</h3>
      <p class="lede">Weigh the finished batch (without the container) for exact portions.</p>
      <div class="weigh">
        <label for="wt">Batch weight in grams</label>
        <input id="wt" type="number" inputmode="numeric" min="0" placeholder="e.g. 2400">
      </div>
      <p id="wtOut" class="lede" aria-live="polite" style="margin-top:8px"></p>

      <h3>How did we like it?</h3>
      ${starRow("A", nameA(), rate.A)}${starRow("B", nameB(), rate.B)}
      <label class="sr-only" for="note">Notes</label>
      <textarea id="note" placeholder="Notes for next time: more garlic, double the sauce…">${esc(S.notes[id] || "")}</textarea>

      <div class="btn-row">
        <button class="btn${onWeek(id) ? " ghost" : ""}" id="addWeek">${onWeek(id) ? "On my list (tap to remove)" : "Make this"}</button>
        <button class="btn ghost" id="shareR">Share recipe</button>
        <button class="btn ${removed ? "ghost" : "danger"}" id="removeR">${removed ? "Put back in rotation" : "Remove from rotation"}</button>
      </div>
      ${r.custom ? `<p class="source">${r.source.url ? `Saved from <a href="${esc(r.source.url)}" target="_blank" rel="noopener">${esc(r.source.name)}</a>. ` : ""}One of your own recipes. Macros are estimates from the ingredients the app recognized.</p>
      <div class="btn-row"><button class="btn ghost" id="editR">Edit recipe</button><button class="btn danger" id="delR">Delete recipe</button></div>` :
      `<p class="source">Inspired by <a href="${esc(r.source.url)}" target="_blank" rel="noopener">${esc(r.source.name)}</a>. This version is rewritten for your servings, pantry, and spice rack. Macros are estimates from the ingredients.</p>`}
    </div>`;
  showSheet();
  if (location.hash !== "#r/" + id) history.replaceState(null, "", "#r/" + id);

  $("#wt").addEventListener("input", (e) => {
    const g = parseFloat(e.target.value), one = g / r.servings;
    $("#wtOut").textContent = g > 0 ? `1 serving is ${Math.round(one)} g. ${nameA()}: ${Math.round(one * r.sA)} g per meal. ${nameB()}: ${Math.round(one * r.sB)} g per meal.` : "";
  });
  $("#sheetBody").querySelectorAll(".star").forEach((b) => b.addEventListener("click", () => {
    const w = b.dataset.who, n = +b.dataset.n;
    S.ratings[id] = S.ratings[id] || {};
    S.ratings[id][w] = S.ratings[id][w] === n ? 0 : n; save();
    b.parentElement.querySelectorAll(".star").forEach((s) => { s.classList.toggle("on", +s.dataset.n <= S.ratings[id][w]); s.setAttribute("aria-pressed", +s.dataset.n === S.ratings[id][w]); });
    toast(S.ratings[id][w] ? `${w === "A" ? nameA() : nameB()} gave it ${S.ratings[id][w]} star${S.ratings[id][w] > 1 ? "s" : ""}` : "Rating cleared");
  }));
  $("#note").addEventListener("change", (e) => { S.notes[id] = e.target.value; save(); toast("Note saved"); });
  $("#shareR").addEventListener("click", () => share(r.title, appURL() + "#r/" + id));
  $("#removeR").addEventListener("click", () => {
    if (removed) { S.removed = S.removed.filter((x) => x !== id); toast("Back in rotation"); }
    else { S.removed.push(id); toast("Removed. Bring it back anytime in Settings (top right)."); }
    save(); closeSheet(); refreshCurrent();
  });
  if (r.custom) bindCustomSheet(r);
  $("#addWeek").addEventListener("click", (e) => { const on = toggleWeek(r); e.currentTarget.textContent = on ? "On my list (tap to remove)" : "Make this"; e.currentTarget.classList.toggle("ghost", on); refreshCurrent(); });
  $("#addPhoto").addEventListener("click", () => {
    const inp = $("#photoInput"); inp.value = "";
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        const blob = await shrink(f); await idb.put(id, blob);
        if (PHOTOS[id]) URL.revokeObjectURL(PHOTOS[id]);
        PHOTOS[id] = URL.createObjectURL(blob); toast("Photo saved"); openRecipe(id); refreshCurrent();
      } catch (e) { toast("Couldn't save that photo. Try a different one."); }
    };
    inp.click();
  });
  if (own) $("#delPhoto").addEventListener("click", async () => {
    await idb.del(id).catch(() => {}); URL.revokeObjectURL(PHOTOS[id]); delete PHOTOS[id];
    toast("Back to the stock photo"); openRecipe(id); refreshCurrent();
  });
}
function starRow(w, label, val = 0) {
  return `<div class="rate-row"><span>${esc(label)}</span><div class="stars" role="group" aria-label="${esc(label)}'s rating">
    ${[1, 2, 3, 4, 5].map((n) => `<button class="star ${n <= val ? "on" : ""}" data-who="${w}" data-n="${n}" aria-label="${n} star${n > 1 ? "s" : ""}" aria-pressed="${n === val}">★</button>`).join("")}
  </div></div>`;
}
let lastFocus = null;
function showSheet() {
  const s = $("#sheet");
  if (s.hidden) { lastFocus = document.activeElement; s.hidden = false; document.body.style.overflow = "hidden"; }
  $(".sheet-panel").scrollTop = 0; $(".sheet-close").focus({ preventScroll: true });
}
function closeSheet(fixHash = true) {
  const s = $("#sheet"); if (s.hidden) return;
  s.hidden = true; document.body.style.overflow = "";
  if (fixHash && location.hash.startsWith("#r/")) history.replaceState(null, "", "#" + currentTab());
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
}
/* ---------------- This week: a plain list of recipes, no days attached ---------------- */
const MEALS_PER = { breakfast: 4, lunch: 2, snack: 4, dinner: 2 }; // meals each person gets from one batch
const MEAL_PLURAL = { breakfast: "Breakfasts", lunch: "Lunches", snack: "Snacks", dinner: "Dinners" };
const MEAL_SUB = { breakfast: "Each batch covers 4 mornings for both of you.", lunch: "Each batch covers 2 lunches each.", snack: "Each batch is 4 snacks each.", dinner: "Each one is dinner plus a leftover lunch the next day." };
const FULL_WEEK = { dinner: 5, breakfast: 2, lunch: 1, snack: 1 };
function emptyPlan() { return { created: new Date().toISOString(), ids: [], done: [], mult: {} }; }
const mult = (id) => (S.plan && S.plan.mult && S.plan.mult[id]) || 1;
const mealsOf = (r) => (r.mealsEach ?? MEALS_PER[r.meal]) * mult(r.id); // meals each person gets from this week's batch(es)
const lineup = () => (S.plan ? S.plan.ids.map((id) => R[id]).filter(Boolean) : []);
const onWeek = (id) => !!S.plan && S.plan.ids.includes(id);
const isDone = (id) => !!S.plan && S.plan.done.includes(id);
function updateBadge() { const b = $("#weekCount"); if (!b) return; const n = lineup().length; b.hidden = !n; b.textContent = n; }
function addToWeek(r, quiet = false) {
  if (!S.plan) S.plan = emptyPlan();
  if (onWeek(r.id)) { if (!quiet) toast("Already on My list"); return false; }
  S.plan.ids.push(r.id); save(); updateBadge();
  if (!quiet) toast(`Added to My list`);
  return true;
}
function removeFromWeek(id) {
  if (!S.plan) return;
  S.plan.ids = S.plan.ids.filter((x) => x !== id); S.plan.done = S.plan.done.filter((x) => x !== id); delete S.plan.mult[id];
  save(); updateBadge();
}
function toggleWeek(r) { if (onWeek(r.id)) { removeFromWeek(r.id); toast("Taken off My list"); return false; } return addToWeek(r); }

/* Suggestions lean toward top-rated recipes and meat already in the freezer, and away from recent repeats. */
function meatNeeds(r) { const out = {}; r.ingredients.forEach((i) => { const g = DATA.ingredients[i.k].stock; if (g) out[g] = (out[g] || 0) + i.q; }); return out; }
function weightFor(r, chosen, stockLeft) {
  let w = 1;
  const avg = avgRating(r.id);
  if (avg) w *= avg >= 4.5 ? 2.2 : avg >= 4 ? 1.7 : avg >= 3 ? 1 : avg >= 2 ? 0.4 : 0.15;
  if (S.history.slice(-2).flat().includes(r.id)) w *= 0.25;
  const needs = meatNeeds(r), groups = Object.keys(needs);
  if (groups.length && groups.every((g) => (stockLeft[g] || 0) >= needs[g])) w *= 1.8;
  const same = (k) => chosen.filter((c) => R[c] && R[c][k] === r[k]).length;
  w *= Math.pow(0.55, same("protein")) * Math.pow(0.5, same("cuisine"));
  if (r.cuisine === "Asian" && same("cuisine")) w *= 0.05;
  return w;
}
function pick(pool, avoid, chosen, stockLeft) {
  const cands = pool.filter((r) => !avoid.includes(r.id));
  if (!cands.length) return null;
  const ws = cands.map((r) => weightFor(r, chosen, stockLeft));
  let x = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < cands.length; i++) { x -= ws[i]; if (x <= 0) return cands[i]; }
  return cands[cands.length - 1];
}
function spend(stockLeft, r) { for (const [g, lb] of Object.entries(meatNeeds(r))) stockLeft[g] = (stockLeft[g] || 0) - lb; }
function suggest(meal, exclude = []) {
  const ids = S.plan ? S.plan.ids : [], stockLeft = { ...S.stock };
  lineup().forEach((r) => spend(stockLeft, r));
  return pick(active().filter((r) => r.meal === meal), ids.concat(exclude), ids, stockLeft);
}
function fillWeek() {
  if (!S.plan) S.plan = emptyPlan();
  let added = 0;
  for (const meal of ["dinner", "breakfast", "lunch", "snack"]) {
    while (lineup().filter((r) => r.meal === meal).length < FULL_WEEK[meal]) {
      const r = suggest(meal); if (!r) break;
      S.plan.ids.push(r.id); added++;
    }
  }
  save(); updateBadge(); return added;
}
function swapOut(id) {
  const n = suggest(R[id].meal, [id]); if (!n) return toast("Nothing else to swap in");
  S.plan.ids[S.plan.ids.indexOf(id)] = n.id; S.plan.done = S.plan.done.filter((x) => x !== id); delete S.plan.mult[id];
  save(); toast(`Swapped in ${n.title}`);
}

function weekSummary() {
  const L = lineup(), of = (m) => L.filter((r) => r.meal === m);
  const b = of("breakfast"), mains = [...of("lunch"), ...of("dinner")], sn = of("snack");
  const avgMeal = (rs, w, k) => { const n = rs.reduce((a, r) => a + mealsOf(r), 0); return n ? rs.reduce((a, r) => a + r["macros" + w][k] * mealsOf(r), 0) / n : 0; };
  const day = (w, k) => Math.round(avgMeal(b, w, k) + 2 * avgMeal(mains, w, k) + avgMeal(sn, w, k));
  return {
    mornings: b.reduce((a, r) => a + mealsOf(r), 0),
    mains: mains.reduce((a, r) => a + mealsOf(r), 0),
    snacks: sn.reduce((a, r) => a + mealsOf(r), 0),
    A: { p: day("A", "p"), kcal: day("A", "kcal") }, B: { p: day("B", "p"), kcal: day("B", "kcal") },
    complete: b.length && mains.length,
  };
}
function coverRow(label, have, want) {
  const pct = Math.min(100, Math.round((have / want) * 100));
  return `<div class="meter-row"><span><b>${label}</b></span><span class="small">${have} of ${want}</span>
    <div class="meter-bar"><span class="${pct < 70 ? "low" : ""}" style="width:${pct}%"></span></div></div>`;
}
function meterRow(name, p, target, kcal) {
  const pct = Math.min(100, Math.round((p / target) * 100));
  return `<div class="meter-row"><span><b>${esc(name)}</b> about ${p}g a day <span class="small" style="color:var(--ink-2)">(${kcal} cal)</span></span><span class="small">goal ${target}g</span>
    <div class="meter-bar"><span class="${pct < 90 ? "low" : ""}" style="width:${pct}%"></span></div></div>`;
}
const ICON_SWAP = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h13l-3-3M20 15H7l3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_X = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
const ICON_PLUS = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
function weekRow(r) {
  const done = isDone(r.id), x2 = mult(r.id) === 2;
  return `<div class="batch ${done ? "is-done" : ""}">
    ${photoHTML(r)}
    <div><button class="linkish batch-name" data-open="${r.id}"><i class="dot ${r.protein}" aria-hidden="true"></i> ${esc(r.title)}</button>
      <span class="batch-label">${r.macrosA.p}g protein for ${esc(nameA())}, ${r.macrosB.p}g for ${esc(nameB())} · ${fmtTime(r.total)}${x2 ? ` · <b>double batch, ${mealsOf(r)} ${r.meal === "breakfast" ? "mornings" : "meals"} each</b>` : ""}</span>
    </div>
    <div class="slot-actions">
      <button class="tool" data-done="${r.id}" aria-pressed="${done}" aria-label="${done ? "Made. Tap to undo" : "Mark as made"}: ${esc(r.title)}">${ICON_CHECK}${done ? "Made" : "Made it"}</button>
      <button class="tool" data-mult="${r.id}" aria-pressed="${x2}" aria-label="Double batch of ${esc(r.title)}">×2</button>
      <button class="tool" data-swap="${r.id}" aria-label="Swap ${esc(r.title)} for another ${r.meal}">${ICON_SWAP}Swap</button>
      <button class="tool" data-remove="${r.id}" aria-label="Take ${esc(r.title)} off this week">${ICON_X}Remove</button>
    </div>
  </div>`;
}
function viewWeek() {
  const L = lineup();
  if (!L.length) {
    view().innerHTML = `
      <h1 class="hello">My list</h1>
      <p class="lede">Nothing here yet. Browse recipes and tap <b>Make this</b> on anything you want to cook. There are no days to fill in, and the shopping list builds itself from what's here.</p>
      ${fridgeHTML()}
      <div class="btn-row"><button class="btn" id="fill">Suggest a week for me</button><a class="btn ghost" href="#recipes">Browse recipes</a></div>
      <p class="lede small">Suggestions lean toward your top-rated recipes and the meat already in your freezer, and skip what you made the last two weeks. You can remove or swap anything after.</p>
      <div class="btn-row">${MEALS.map(([m, l]) => `<button class="btn small ghost" data-browse="${m}">${ICON_PLUS}${l}</button>`).join("")}</div>`;
    $("#fill").addEventListener("click", () => { fillWeek(); viewWeek(); toast("Here's a starting point"); });
    bindFridge(viewWeek);
    bindBrowse();
    return;
  }
  const W = weekSummary(), gapA = S.settings.targetA - W.A.p, gapB = S.settings.targetB - W.B.p;
  const doneN = L.filter((r) => isDone(r.id)).length;
  view().innerHTML = `
    <h1 class="hello">My list</h1>
    <p class="lede">${L.length} recipe${L.length === 1 ? "" : "s"}${doneN ? `, ${doneN} made so far` : ""}. Cook them in any order.</p>
    ${fridgeHTML()}

    <section class="panel">
      <h4>How far this gets you</h4>
      <p class="sub">Meals covered for each of you, out of a full week</p>
      <div class="meter">${coverRow("Breakfasts", W.mornings, 7)}${coverRow("Lunches and dinners", W.mains, 14)}${coverRow("Snacks", W.snacks, 7)}</div>
      ${W.complete ? `<h4 style="margin-top:16px">A typical day of these</h4>
      <p class="sub">One breakfast plus two lunch-or-dinner meals${W.snacks ? " and a snack" : ""} from your list</p>
      <div class="meter">${meterRow(nameA(), W.A.p, S.settings.targetA, W.A.kcal)}${meterRow(nameB(), W.B.p, S.settings.targetB, W.B.kcal)}</div>
      ${gapA > 5 || gapB > 5 ? `<p class="small" style="margin:12px 0 0">${[gapA > 5 ? `${esc(nameA())} is about ${gapA}g short` : "", gapB > 5 ? `${esc(nameB())} is about ${gapB}g short` : ""].filter(Boolean).join(", and ")}. A Greek yogurt with a scoop of whey (about 40g) or a cup of cottage cheese (about 25g) closes it.</p>` : ""}` : ""}
    </section>

    ${["breakfast", "lunch", "snack", "dinner"].map((m) => {
      const rs = L.filter((r) => r.meal === m);
      return `<section class="panel">
        <h4>${MEAL_PLURAL[m]}${rs.length ? ` <span class="h-count">${rs.length}</span>` : ""}</h4>
        <p class="sub">${MEAL_SUB[m]}</p>
        ${rs.map(weekRow).join("")}
        <div class="add-row">
          <button class="tool" data-browse="${m}">${ICON_PLUS}Browse ${MEAL_PLURAL[m].toLowerCase()}</button>
          <button class="tool" data-suggest="${m}">${ICON_SWAP}Suggest one</button>
        </div>
      </section>`;
    }).join("")}

    <div class="btn-row">
      <button class="btn" id="fill">Fill out the week</button>
      <button class="btn ghost" id="cooked">Wrap up the week</button>
    </div>
    <p class="lede small">"Fill out the week" tops up to about ${FULL_WEEK.dinner} dinners, ${FULL_WEEK.breakfast} breakfasts, ${FULL_WEEK.lunch} lunch and ${FULL_WEEK.snack} snack without touching what's already here. "Wrap up" clears the list, takes the meat you used off the freezer count, and keeps these out of the next two weeks' suggestions.</p>`;
  $("#fill").addEventListener("click", () => { const n = fillWeek(); viewWeek(); toast(n ? `Added ${n} recipe${n === 1 ? "" : "s"}` : "The week already looks full"); });
  $("#cooked").addEventListener("click", cookedThisWeek);
  view().querySelectorAll("[data-open]").forEach((el) => el.addEventListener("click", () => openRecipe(el.dataset.open)));
  bindBrowse();
  view().querySelectorAll("[data-suggest]").forEach((b) => b.addEventListener("click", () => { const r = suggest(b.dataset.suggest); if (!r) return toast("You've added every one"); addToWeek(r, true); viewWeek(); toast(`Added ${r.title}`); }));
  view().querySelectorAll("[data-swap]").forEach((b) => b.addEventListener("click", () => { swapOut(b.dataset.swap); viewWeek(); }));
  view().querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.remove; removeFromWeek(id); viewWeek();
    toast("Taken off My list");
  }));
  view().querySelectorAll("[data-mult]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.mult; if (mult(id) === 2) delete S.plan.mult[id]; else S.plan.mult[id] = 2;
    save(); viewWeek(); toast(mult(id) === 2 ? "Double batch. The shopping list doubles too." : "Back to a single batch");
  }));
  bindFridge(viewWeek);
  view().querySelectorAll("[data-done]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.done; S.plan.done = isDone(id) ? S.plan.done.filter((x) => x !== id) : [...S.plan.done, id];
    if (isDone(id)) fridgeAdd(R[id], mult(id)); else fridgeUndo(id);
    save(); viewWeek(); toast(isDone(id) ? "Nice. It's off the shopping list now." : "Back on the shopping list");
  }));
}
function bindBrowse() {
  view().querySelectorAll("[data-browse]").forEach((b) => b.addEventListener("click", () => { ui.meal = b.dataset.browse; ui.protein = ui.flavor = ui.cook = "all"; ui.q = ""; location.hash = "#recipes"; }));
}
/* Picker: add or remove several recipes of one meal without leaving the sheet */
function openPicker(meal) {
  $("#sheetBody").innerHTML = `<div class="sheet-inner">
    <h2 class="d-title" id="sheetTitle">Add ${MEAL_PLURAL[meal].toLowerCase()}</h2>
    <p class="lede">Tap to add or take off. Best-rated first.</p>
    <label class="sr-only" for="pickQ">Search</label>
    <input class="search" id="pickQ" type="search" placeholder="Search by name or ingredient" autocomplete="off">
    <ul class="pick-list" id="pickList"></ul></div>`;
  const pool = active().filter((r) => r.meal === meal).sort((a, b) => avgRating(b.id) - avgRating(a.id) || a.title.localeCompare(b.title));
  const draw = () => {
    const q = $("#pickQ").value.trim().toLowerCase();
    const list = q ? pool.filter((r) => haystack(r).includes(q)) : pool;
    $("#pickList").innerHTML = list.length ? list.map((r) => {
      const on = onWeek(r.id), rating = avgRating(r.id);
      return `<li><button class="pick-row" data-pick="${r.id}" aria-pressed="${on}">
        ${photoHTML(r)}
        <span class="pick-text"><b>${esc(r.title)}</b><span>${r.perServing.p}g protein a serving · ${fmtTime(r.total)}${rating ? ` · <span class="stars-inline">${"★".repeat(Math.round(rating))}</span>` : ""}</span></span>
        <span class="pick-state">${on ? ICON_CHECK : ICON_PLUS}</span></button></li>`;
    }).join("") : `<li class="empty">No ${meal} recipes match that.</li>`;
    $("#pickList").querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
      const r = R[b.dataset.pick], on = toggleWeek(r);
      b.setAttribute("aria-pressed", on); b.querySelector(".pick-state").innerHTML = on ? ICON_CHECK : ICON_PLUS;
      refreshCurrent();
    }));
  };
  $("#pickQ").addEventListener("input", draw);
  draw(); showSheet();
}
function cookedThisWeek() {
  if (!S.plan) return;
  const ids = lineup().map((r) => r.id), used = {};
  ids.forEach((id) => { for (const [g, lb] of Object.entries(meatNeeds(R[id]))) used[g] = (used[g] || 0) + lb * mult(id); });
  const take = {}; for (const [g, lb] of Object.entries(used)) take[g] = Math.min(lb, S.stock[g] || 0);
  const summary = Object.entries(take).filter(([, lb]) => lb > 0).map(([g, lb]) => `${fmtQty(lb, "lb")} ${DATA.stock[g].name.toLowerCase()}`).join(", ");
  if (!confirm(`Wrap up this week and clear the list?${summary ? `\n\nThis takes ${summary} off the freezer count.` : ""}\n\nNext week's suggestions will avoid repeating these.`)) return;
  for (const [g, lb] of Object.entries(take)) S.stock[g] = Math.max(0, Math.round(((S.stock[g] || 0) - lb) * 4) / 4);
  S.history.push(ids); S.history = S.history.slice(-6);
  S.plan = null; S.checked = {}; save(); updateBadge(); toast("Nice work. Freezer count updated."); viewWeek();
}

/* ---------------- Leftovers: what's cooked and when to eat it ---------------- */
const pad2 = (n) => String(n).padStart(2, "0");
const isoDay = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
function addDays(iso, n) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return isoDay(d); }
const daysUntil = (iso) => Math.round((new Date(iso + "T12:00:00") - new Date(isoDay() + "T12:00:00")) / 864e5);
const fmtDay = (iso) => new Date(iso + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
function fridgeDays(r) { const m = /fridge\D{0,12}?(\d+)/i.exec(r.storage || ""); return m ? +m[1] : 4; }
function freezerDays(r) { const m = /(\d+)\s*months?/i.exec(r.storage || ""); return m ? +m[1] * 30 : /freez/i.test(r.storage || "") || r.freezer ? 60 : 30; }
function fridgeAdd(r, x = 1) { const t = isoDay(); S.fridge.push({ id: r.id, made: t, by: addDays(t, fridgeDays(r)), frozen: false, x }); }
function fridgeUndo(id) { for (let i = S.fridge.length - 1; i >= 0; i--) if (S.fridge[i].id === id && !S.fridge[i].frozen) { S.fridge.splice(i, 1); return; } }
function fridgeHTML() {
  if (!S.fridge.length) return "";
  const rows = S.fridge.map((f, i) => ({ f, i, r: R[f.id], left: daysUntil(f.by) })).sort((a, b) => a.left - b.left);
  const when = ({ f, left }) => f.frozen ? `Frozen. Good until ${fmtDay(f.by)}` : left < 0 ? "Past its fridge window. Toss it." : left === 0 ? "Eat today, or freeze it now" : left === 1 ? "Eat by tomorrow" : `Eat by ${fmtDay(f.by)}`;
  return `<section class="panel fridge">
    <h4>In the fridge and freezer</h4>
    <p class="sub">What you've cooked and how long it keeps, from each recipe's storage notes</p>
    ${rows.map((x) => `<div class="fr-row ${!x.f.frozen && x.left <= 0 ? "late" : !x.f.frozen && x.left <= 1 ? "soon" : ""}">
      <div><button class="linkish" data-open="${x.r.id}">${esc(x.r.title)}</button>${x.f.x === 2 ? " (double)" : ""}<span class="fr-when">${when(x)}</span><span class="fr-made">Made ${fmtDay(x.f.made)}</span></div>
      <div class="fr-act">${x.f.frozen ? "" : `<button class="tool" data-fz="${x.i}">Froze it</button>`}<button class="tool" data-gone="${x.i}">All gone</button></div>
    </div>`).join("")}
  </section>`;
}
function bindFridge(again) {
  view().querySelectorAll("[data-fz]").forEach((b) => b.addEventListener("click", () => { const f = S.fridge[+b.dataset.fz]; f.frozen = true; f.by = addDays(isoDay(), freezerDays(R[f.id])); save(); again(); toast(`Good in the freezer until ${fmtDay(f.by)}`); }));
  view().querySelectorAll("[data-gone]").forEach((b) => b.addEventListener("click", () => { S.fridge.splice(+b.dataset.gone, 1); save(); again(); toast("Cleared"); }));
  view().querySelectorAll(".fridge [data-open]").forEach((el) => el.addEventListener("click", () => openRecipe(el.dataset.open)));
}

/* ---------------- Stock-up alerts: freezer meat under your target price ---------------- */
const ALERT_DEFAULTS = { groundbeef: 4, breast: 2, thigh: 2.5, turkey: 4 };
const ALERT_KEYS = { groundbeef: ["beef93", "beef90"], breast: ["breast"], thigh: ["thigh"], turkey: ["turkey"] };
function stockAlerts() {
  if (!PRICES) return [];
  const out = [];
  for (const [g, keys] of Object.entries(ALERT_KEYS)) {
    const target = S.settings.alerts[g]; if (!target) continue;
    let best = null;
    for (const k of keys) for (const o of storeOptions(k)) if (o.u <= target && (!best || o.u < best.u)) best = { ...o, k };
    if (best) out.push({ g, target, ...best });
  }
  return out;
}
function alertsHTML(here = false) {
  const A = stockAlerts(); if (!A.length) return "";
  return `<div class="store-plan alerts"><p class="sp-title">Stock-up prices this week</p><ul>${A.map((a) => `<li><b>${STORE_NAMES[a.s]}</b>: ${esc(DATA.ingredients[a.k].name)} at <b>$${a.u.toFixed(2)}/lb</b>${a.sale ? ` <span class="sale">sale</span>` : ""}, under your $${a.target.toFixed(2)} target${a.t ? ` <span class="deal-t">(${esc(a.t)})</span>` : ""}</li>`).join("")}</ul>
    <p class="sp-note">${here ? "Set your target prices under each meat below." : "Change the target prices in Pantry."}</p></div>`;
}

/* ---------------- Shopping list ---------------- */
const shopRecipes = () => lineup().filter((r) => !isDone(r.id));
function buildList() {
  const stockLeft = { ...S.stock };
  const items = {};
  shopRecipes().forEach((r) => r.ingredients.forEach((i) => { const it = items[i.k] || (items[i.k] = { k: i.k, q: 0, from: new Set() }); it.q += i.q * mult(r.id); it.from.add(r.title); }));
  const buy = [], check = [], have = [], freezer = [];
  for (const it of Object.values(items)) {
    const d = DATA.ingredients[it.k];
    if (d.stock) {
      const avail = stockLeft[d.stock] || 0, t = Math.min(avail, it.q);
      stockLeft[d.stock] = avail - t;
      if (t > 0) freezer.push({ ...it, q: t });
      if (it.q - t > 0.01) buy.push({ ...it, q: it.q - t });
      continue;
    }
    const st = S.pantry[it.k];
    (st === "have" ? have : st === "check" ? check : buy).push(it);
  }
  return { buy, check, have, freezer };
}
/* ---------- Store prices (weekly scrape: Walmart + Aldi shelf prices, weekly-ad sales) ---------- */
function storeOptions(k) {
  const P = PRICES && PRICES.items && PRICES.items[k]; if (!P) return [];
  const out = [];
  for (const s of ["walmart", "aldi"]) if (P[s] && P[s].u) out.push({ s, u: P[s].u, n: P[s].n, sale: false });
  const today = new Date().toISOString().slice(0, 10);
  for (const d of P.deals || []) if (d.u && (!d.to || d.to >= today)) out.push({ s: d.s, u: d.u, n: d.n, t: d.t, sale: true });
  return out.sort((a, b) => a.u - b.u);
}
const unitWord = (d) => (d.unit === "each" ? "ea" : d.unit);
function cheapest(k) { return storeOptions(k)[0] || null; }
function itemCost(it) { const c = cheapest(it.k); return it.q * (c ? c.u : DATA.ingredients[it.k].price); }
// Totals for one store, falling back to the cheapest known price for items that store didn't have.
function storePlan(items) {
  const priced = items.filter((it) => storeOptions(it.k).length);
  if (!priced.length) return null;
  const mix = {}; let mixTotal = 0;
  priced.forEach((it) => { const c = cheapest(it.k); mix[c.s] = (mix[c.s] || 0) + it.q * c.u; mixTotal += it.q * c.u; });
  const solo = {};
  for (const s of ["walmart", "aldi"]) {
    let tot = 0, missing = 0;
    priced.forEach((it) => { const o = storeOptions(it.k).find((x) => x.s === s); if (o) tot += it.q * o.u; else { missing++; tot += it.q * cheapest(it.k).u; } });
    solo[s] = { tot, missing };
  }
  return { mix, mixTotal, solo, priced: priced.length, total: items.length };
}
function planHTML(items) {
  const P = storePlan(items); if (!P) return "";
  const stops = Object.entries(P.mix).sort((a, b) => b[1] - a[1]);
  const bestSolo = Object.entries(P.solo).sort((a, b) => a[1].tot - b[1].tot)[0];
  const save = bestSolo[1].tot - P.mixTotal;
  const worth = stops.length > 1 && save >= 8;
  return `<div class="store-plan">
    <p class="sp-title">Where to shop</p>
    ${stops.length === 1 ? `<p>Everything priced is cheapest at <b>${STORE_NAMES[stops[0][0]]}</b>: about $${Math.round(P.mixTotal)}.</p>` :
      `<p>Cheapest split: ${stops.map(([s, v]) => `<b>${STORE_NAMES[s]}</b> $${Math.round(v)}`).join(" + ")} = <b>$${Math.round(P.mixTotal)}</b>.</p>
       <p>All at ${STORE_NAMES[bestSolo[0]]}: about $${Math.round(bestSolo[1].tot)}. ${worth ? `The extra stop saves about <b>$${Math.round(save)}</b>, so it's worth it.` : `The split only saves about $${Math.max(0, Math.round(save))}, so one stop at ${STORE_NAMES[bestSolo[0]]} is fine.`}</p>`}
    <p class="sp-note">Counts the "check you have enough" items too, in case you're out. ${P.priced} of ${P.total} items have store prices (from ${esc(PRICES.updated)}).</p>
  </div>`;
}
function dealsHTML() {
  if (!PRICES || !PRICES.items) return "";
  const today = new Date().toISOString().slice(0, 10), rows = [];
  for (const [k, P] of Object.entries(PRICES.items)) {
    const reg = ["walmart", "aldi"].map((s) => P[s] && P[s].u).filter(Boolean), low = reg.length ? Math.min(...reg) : null;
    for (const d of P.deals || []) {
      if (d.to && d.to < today) continue;
      const beats = d.u && low && d.u < low * 0.9;
      const bogo = /bogo|buy 1/i.test(d.t || "");
      if (beats || (bogo && DATA.ingredients[k].stock)) rows.push({ k, d, beats, pct: beats ? 1 - d.u / low : 0.5 });
    }
  }
  if (!rows.length) return "";
  rows.sort((a, b) => b.pct - a.pct);
  return `<details class="deals"><summary>This week's sales on your ingredients (${rows.length})</summary><ul>${rows.slice(0, 20).map(({ k, d, beats }) => {
    const ing = DATA.ingredients[k];
    return `<li><b>${STORE_NAMES[d.s]}</b>: ${esc(d.n)} <span class="deal-t">${esc(d.t)}</span>${beats ? ` <span class="tag">$${d.u.toFixed(2)}/${esc(unitWord(ing))}</span>` : ""}${ing.stock ? ` <span class="tag">stock the freezer</span>` : ""}${d.to ? `<span class="why">Through ${esc(d.to)}</span>` : ""}</li>`;
  }).join("")}</ul></details>`;
}
function viewList() {
  if (!lineup().length) { view().innerHTML = `<h1 class="hello">Shopping list</h1><p class="lede">Your list builds itself from the recipes you tap <b>Make this</b> on.</p><div class="btn-row"><a class="btn" href="#recipes">Browse recipes</a></div>`; return; }
  const L = buildList(), left = shopRecipes().length, madeN = lineup().length - left;
  const cost = L.buy.reduce((a, it) => a + itemCost(it), 0);
  const byAisle = {}; L.buy.forEach((it) => (byAisle[DATA.ingredients[it.k].aisle] ||= []).push(it));
  const byStore = {}; L.buy.forEach((it) => { const c = cheapest(it.k); (byStore[c ? STORE_NAMES[c.s] : "Any store (no price yet)"] ||= []).push(it); });
  const li = (it, extra = "", free = false) => {
    const d = DATA.ingredients[it.k], key = "w:" + it.k, price = free ? 0 : itemCost(it), c = free ? null : cheapest(it.k);
    const where = c ? `<span class="where">${ui.group === "store" ? "" : `<b>${STORE_NAMES[c.s]}</b> `}$${c.u.toFixed(2)}/${esc(unitWord(d))}${c.sale ? ` <span class="sale">sale</span>` : ""}${storeOptions(it.k).length > 1 ? ` · next: ${STORE_NAMES[storeOptions(it.k)[1].s]} $${storeOptions(it.k)[1].u.toFixed(2)}` : ""}</span>` : "";
    return `<li><label><input type="checkbox" data-check="${esc(key)}" ${S.checked[key] ? "checked" : ""}>
      <span class="what"><b>${esc(fmtQty(it.q, d.unit, true))}</b> ${esc(itemName(d, it.q))}${extra}
      ${where}<span class="why">For ${[...it.from].map(esc).join(", ")}${d.hint ? `. Tip: ${esc(d.hint)}` : ""}</span></span>
      <span class="price">${price >= 0.5 ? "$" + price.toFixed(0) : ""}</span></label></li>`;
  };
  view().innerHTML = `
    <h1 class="hello">Shopping list</h1>
    <p class="lede">For the ${left} recipe${left === 1 ? "" : "s"} you haven't made yet this week${madeN ? `. ${madeN} already made ${madeN === 1 ? "is" : "are"} left off` : ""}.</p>
    <div class="totals"><span>Estimated spend for what's left to buy</span><b>$${Math.round(cost)}</b></div>
    ${alertsHTML()}
    ${PRICES ? planHTML([...L.buy, ...L.check]) : ""}
    ${PRICES ? `<div class="seg seg-sm" role="group" aria-label="Group the list by"><button data-group="aisle" aria-pressed="${ui.group === "aisle"}">By aisle</button><button data-group="store" aria-pressed="${ui.group === "store"}">By cheapest store</button></div>` : ""}
    <div class="btn-row"><button class="btn small ghost" id="copyList">Copy as text</button><button class="btn small ghost" id="clearChecks">Uncheck all</button></div>
    ${dealsHTML()}
    ${L.freezer.length ? `<p class="aisle">Pull from the freezer to thaw</p><ul class="check-list">${L.freezer.map((it) => li(it, "", true)).join("")}</ul>` : ""}
    ${ui.group === "store" && PRICES ? Object.keys(byStore).sort().map((st) => `<p class="aisle">${esc(st)} <span class="aisle-sum">$${Math.round(byStore[st].reduce((a, it) => a + itemCost(it), 0))}</span></p><ul class="check-list">${byStore[st].sort((x, y) => AISLES.indexOf(DATA.ingredients[x.k].aisle) - AISLES.indexOf(DATA.ingredients[y.k].aisle)).map((it) => li(it)).join("")}</ul>`).join("") :
      AISLES.filter((a) => byAisle[a]).map((a) => `<p class="aisle">${a}</p><ul class="check-list">${byAisle[a].sort((x, y) => DATA.ingredients[x.k].name.localeCompare(DATA.ingredients[y.k].name)).map((it) => li(it)).join("")}</ul>`).join("")}
    ${L.check.length ? `<p class="aisle">Check you have enough</p><p class="lede small" style="margin:0 0 6px">You usually keep these around.</p><ul class="check-list">${L.check.map((it) => li(it)).join("")}</ul>` : ""}
    ${L.have.length ? `<p class="lede small" style="margin-top:18px">${L.have.length} pantry staples are hidden (spices, sauces, oils). Change what counts as stocked in Pantry.</p>` : ""}
    ${!L.buy.length && !L.check.length ? `<p class="empty">Nothing left to buy for this week.</p>` : ""}
    <p class="lede small">${PRICES ? `Store prices update every Thursday evening: Walmart (NW 23rd St) and Aldi (NW 13th St) shelf prices, plus weekly-ad sales at Publix and Winn-Dixie in Alachua. Items without a store price use a rough estimate. Last update: ${esc(PRICES.updated)}.` : "Prices are rough local estimates for budgeting."}</p>`;
  view().querySelectorAll("[data-group]").forEach((b) => b.addEventListener("click", () => { ui.group = b.dataset.group; viewList(); }));
  view().querySelectorAll("[data-check]").forEach((c) => c.addEventListener("change", () => { c.checked ? (S.checked[c.dataset.check] = true) : delete S.checked[c.dataset.check]; save(); }));
  $("#clearChecks").addEventListener("click", () => { Object.keys(S.checked).filter((k) => k.startsWith("w:")).forEach((k) => delete S.checked[k]); save(); viewList(); });
  $("#copyList").addEventListener("click", () => {
    const lines = [], add = (title, arr) => { if (!arr.length) return; lines.push("", title); arr.forEach((it) => { const d = DATA.ingredients[it.k]; const c = cheapest(it.k); lines.push(`- ${fmtQty(it.q, d.unit, true)} ${itemName(d, it.q)}${c && ui.group !== "store" ? ` (${STORE_NAMES[c.s]})` : ""}`); }); };
    if (ui.group === "store" && PRICES) Object.keys(byStore).sort().forEach((st) => add(st, byStore[st])); else AISLES.forEach((a) => byAisle[a] && add(a, byAisle[a])); add("Check you have enough", L.check);
    copyText("This week's shopping list" + lines.join("\n"), "List copied");
  });
}

/* ---------------- Pantry ---------------- */
function viewPantry() {
  const byAisle = {};
  for (const [k, d] of Object.entries(DATA.ingredients)) if (!d.stock) (byAisle[d.aisle] ||= []).push(k);
  view().innerHTML = `
    <h1 class="hello">Pantry and freezer</h1>
    <p class="lede">Freezer meat gets used before the list tells you to buy more. Mark staples as stocked and they drop off the shopping list.</p>
    <h3>In the freezer</h3>
    <div id="alertBox">${alertsHTML(true)}</div>
    <div class="stock-grid">
      ${Object.entries(DATA.stock).map(([g, s]) => `<div class="stock"><div class="stock-name">${esc(s.name)} (lb)</div><div class="stock-ctl">
        <button data-step="${g}" data-d="-1" aria-label="Less ${esc(s.name)}">−</button>
        <label class="sr-only" for="st-${g}">${esc(s.name)} in pounds</label>
        <input id="st-${g}" data-stock="${g}" type="number" inputmode="decimal" min="0" step="0.5" value="${S.stock[g] ?? 0}">
        <button data-step="${g}" data-d="1" aria-label="More ${esc(s.name)}">+</button></div>
        ${ALERT_KEYS[g] ? `<label class="stock-alert">Alert under $<input data-alert="${g}" type="number" inputmode="decimal" min="0" step="0.25" value="${S.settings.alerts[g] || ""}" aria-label="Alert price for ${esc(s.name)}, per pound">/lb</label>` : ""}</div>`).join("")}
    </div>
    <h3>Staples</h3>
    <input id="pq" class="search" type="search" placeholder="Find an ingredient" autocomplete="off">
    <p class="lede small" style="margin-top:10px"><b>Stocked</b> never shows on the list. <b>Usually</b> shows under "check you have enough." <b>Buy</b> always shows.</p>
    <div id="plist">${AISLES.filter((a) => byAisle[a]).map((a) => `<p class="aisle">${a}</p><div class="pantry-box">` + byAisle[a].sort((x, y) => DATA.ingredients[x].name.localeCompare(DATA.ingredients[y].name)).map((k) => {
      const st = S.pantry[k] || "buy", n = DATA.ingredients[k].name;
      return `<div class="pantry-row" data-name="${esc(n.toLowerCase())}"><span>${esc(n.charAt(0).toUpperCase() + n.slice(1))}</span>
        <span class="tri" role="group" aria-label="${esc(n)}">${["have", "check", "buy"].map((v) => `<button data-p="${k}" data-v="${v}" aria-pressed="${st === v}">${{ have: "Stocked", check: "Usually", buy: "Buy" }[v]}</button>`).join("")}</span></div>`;
    }).join("") + `</div>`).join("")}</div>`;
  view().querySelectorAll("[data-stock]").forEach((i) => i.addEventListener("change", () => { S.stock[i.dataset.stock] = Math.max(0, parseFloat(i.value) || 0); save(); }));
  view().querySelectorAll("[data-alert]").forEach((i) => i.addEventListener("change", () => { S.settings.alerts[i.dataset.alert] = Math.max(0, parseFloat(i.value) || 0); save(); $("#alertBox").innerHTML = alertsHTML(true); toast("Alert price saved"); }));
  view().querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => { const g = b.dataset.step; S.stock[g] = Math.max(0, (S.stock[g] || 0) + +b.dataset.d); save(); $(`#st-${g}`).value = S.stock[g]; }));
  view().querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.p, v = b.dataset.v; S.pantry[k] = v; save();
    b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === v));
  }));
  $("#pq").addEventListener("input", (e) => {
    const q = e.target.value.toLowerCase();
    view().querySelectorAll(".pantry-row").forEach((r) => (r.hidden = q && !r.dataset.name.includes(q)));
  });
}

/* ---------------- Settings ---------------- */
function viewMore() {
  const removed = S.removed.map((id) => R[id]).filter(Boolean);
  view().innerHTML = `
    <h1 class="hello">Settings</h1>
    <section class="panel">
      <h4>The two of you</h4>
      <p class="sub">${esc(nameA())} eats 2 servings per meal and ${esc(nameB())} eats 1. Protein goals drive the weekly meter.</p>
      <div class="two">
        <label class="field">Name<input data-set="nameA" value="${esc(S.settings.nameA)}"></label>
        <label class="field">Daily protein goal (g)<input data-set="targetA" type="number" inputmode="numeric" value="${S.settings.targetA}"></label>
        <label class="field">Name<input data-set="nameB" value="${esc(S.settings.nameB)}"></label>
        <label class="field">Daily protein goal (g)<input data-set="targetB" type="number" inputmode="numeric" value="${S.settings.targetB}"></label>
      </div>
    </section>
    <section class="panel">
      <h4>Color key</h4>
      <p class="sub">The stripe on each recipe card and the dot next to its name show the main protein.</p>
      ${legendHTML()}
    </section>
    <section class="panel">
      <h4>Snacks that close a protein gap</h4>
      <ul class="tips">
        <li>Greek yogurt (1 cup) with a scoop of whey and berries: about 45g</li>
        <li>Blender shake: almond milk, whey, a banana, and a spoon of peanut butter: about 30g</li>
        <li>Cottage cheese (1 cup) with fruit or everything seasoning: about 25g</li>
        <li>2 hard-boiled eggs and a cheese stick: about 19g</li>
        <li>Leftover shredded chicken or barbacoa straight from the fridge: about 25g per 4 oz</li>
      </ul>
    </section>
    <section class="panel">
      <h4>Share</h4>
      <div class="btn-row">
        <button class="btn" id="shareApp2">Share the app with friends</button>
        <button class="btn ghost" id="syncOut">Send our data to another phone</button>
      </div>
      <p class="sub">Friends get every recipe, with their own blank ratings and pantry. "Send our data" makes a one-time link that copies ratings, notes, pantry, freezer counts, and this week's recipes to another phone, like ${esc(nameB())}'s. Your own recipe photos stay on the phone that took them.</p>
    </section>
    <section class="panel">
      <h4>Your own recipes</h4>
      <p class="sub">Save recipes from TikTok, Instagram, or anywhere. In the TikTok or Instagram app, tap Share, then Copy link. Then in Recipes, tap "Add a recipe", paste the link, and paste the caption or add screenshots of it. Screenshots are read right on this phone. They travel to ${esc(nameB())}'s phone with "Send our data".</p>
      ${Object.values(S.custom).length ? Object.values(S.custom).map((r) => `<div class="pantry-row"><button class="linkish" data-openown="${r.id}">${esc(r.title)}</button><span class="small">${esc(r.source.name)}</span></div>`).join("") : ""}
      <div class="btn-row"><button class="btn small" type="button" data-addown>${ICON_PLUS}Add a recipe</button></div>
    </section>
    <section class="panel">
      <h4>Removed recipes</h4>
      ${removed.length ? removed.map((r) => `<div class="pantry-row"><span>${esc(r.title)}</span><button class="btn small ghost" data-restore="${r.id}">Put back</button></div>`).join("") : `<p class="sub">Nothing removed. If a recipe isn't your thing, open it and tap "Remove from rotation."</p>`}
    </section>
    <section class="panel">
      <h4>About the recipes</h4>
      <p class="sub">Each recipe is our own version of a well-reviewed original, linked at the bottom of the recipe. Sample photos come from Unsplash and show a similar dish, not the exact recipe. Add your own photo from any recipe. Macros and prices are estimates.</p>
      <button class="btn small danger" id="reset">Reset everything on this phone</button>
    </section>`;
  view().querySelectorAll("[data-set]").forEach((i) => i.addEventListener("change", () => { const k = i.dataset.set; S.settings[k] = k.startsWith("target") ? Math.max(1, parseInt(i.value) || 1) : i.value.trim(); save(); toast("Saved"); }));
  view().querySelectorAll("[data-restore]").forEach((b) => b.addEventListener("click", () => { S.removed = S.removed.filter((x) => x !== b.dataset.restore); save(); viewMore(); toast("Back in rotation"); }));
  $("#shareApp2").addEventListener("click", shareApp);
  view().querySelectorAll("[data-openown]").forEach((b) => b.addEventListener("click", () => openRecipe(b.dataset.openown)));
  $("#syncOut").addEventListener("click", () => {
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify({ ...S, checked: {} }))));
    share("Prep Counter data", appURL() + "#sync=" + encodeURIComponent(b64), "Link copied. Open it on the other phone.");
  });
  $("#reset").addEventListener("click", () => { if (confirm("Erase ratings, notes, pantry, freezer counts, and the plan on this phone?")) { localStorage.removeItem(KEY); Object.keys(S.custom || {}).forEach(unregisterRecipe); S = defaultState(); updateBadge(); viewMore(); toast("Reset"); } });
}
function importFromLink(enc) {
  try {
    const data = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(enc)))));
    history.replaceState(null, "", location.pathname + "#week");
    if (confirm("Load ratings, notes, pantry, freezer counts, and plan from this link? It replaces what's on this phone.")) {
      localStorage.setItem(KEY, JSON.stringify(data)); S = load(); save(); toast("Synced");
    }
  } catch (e) { toast("That sync link looks broken. Make a new one."); history.replaceState(null, "", location.pathname); }
  render("week");
}

/* ---------------- Sharing ---------------- */
const appURL = () => location.origin + location.pathname;
async function share(title, url, copiedMsg = "Link copied") {
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === "AbortError") return; } }
  copyText(url, copiedMsg);
}
function shareApp() { share("Prep Counter: high-protein meal prep", appURL()); }
async function copyText(text, msg = "Copied") { try { await navigator.clipboard.writeText(text); toast(msg); } catch (e) { prompt("Copy this:", text); } }

/* ---------------- Boot ---------------- */
async function boot() {
  try { DATA = await (await fetch("data/recipes.json", { cache: "no-cache" })).json(); }
  catch (e) { view().innerHTML = `<p class="empty">Couldn't load the recipes. Check your connection and refresh.</p>`; return; }
  DATA.recipes.forEach((r) => (R[r.id] = r));
  try { const pr = await fetch("data/prices.json", { cache: "no-cache" }); if (pr.ok) PRICES = await pr.json(); } catch (e) {}
  S = load(); save();
  await loadPhotos();
  updateBadge();
  $("#shareApp").addEventListener("click", shareApp);
  $("#sheet").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });
  window.addEventListener("hashchange", route);
  route();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {}); // works in the store with no signal
}
boot();

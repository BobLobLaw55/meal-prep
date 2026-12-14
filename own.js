"use strict";
/* Your own recipes: typed in, or read from a TikTok / Instagram caption or a screenshot of one.
   They're saved on this phone (S.custom) and travel with "Send our data to another phone".
   Loaded before app.js; everything here runs after boot, so it can use app.js helpers. */

const UNIT_ML = { tsp: 4.93, tbsp: 14.79, cup: 236.6 };
const UNIT_G = { lb: 453.6, oz: 28.35 };
const EACH_G = { breast: 230, thigh: 120, potatoes: 210, sweetpot: 200, carrots: 60, sirloin: 280, chuck: 1300, beef93: 113, beef90: 113, turkey: 454, gchicken: 454, shaved: 340 };
const ing = (name, unit, g, kcal, p, c, f, price, aisle, pantry = null) => ({ name, unit, g, kcal, p, c, f, price, aisle, pantry, hint: null });
// Common caption ingredients the built-in list doesn't have. Added to the app only when one of your recipes uses them.
const EXTRA_ING = {
  soy: ing("soy sauce", "tbsp", 16, 53, 8, 5, 0.6, 0.1, "Condiments", "check"),
  sriracha: ing("sriracha", "tbsp", 15, 93, 2, 19, 1, 0.15, "Condiments", "check"),
  mayo: ing("light mayo", "tbsp", 15, 233, 0.5, 7, 23, 0.12, "Condiments", "check"),
  brownsugar: ing("brown sugar", "tbsp", 12.5, 380, 0, 98, 0, 0.05, "Pantry", "have"),
  sugar: ing("sugar", "tbsp", 12.5, 387, 0, 100, 0, 0.04, "Pantry", "have"),
  greenonion: ing("green onions", "each", 15, 32, 1.8, 7, 0.2, 0.12, "Produce"),
  sesameseed: ing("sesame seeds", "tbsp", 9, 573, 17, 23, 50, 0.15, "Spices & Seasonings", "have"),
  gochujang: ing("gochujang", "tbsp", 20, 200, 4, 44, 2, 0.3, "Condiments", "check"),
  flour: ing("all-purpose flour", "cup", 125, 364, 10, 76, 1, 0.25, "Pantry", "have"),
  cornstarch: ing("cornstarch", "tbsp", 8, 381, 0, 91, 0, 0.05, "Pantry", "have"),
  pastareg: ing("pasta, dry", "oz", 28.35, 371, 13, 75, 1.5, 0.12, "Pantry"),
  sourcream: ing("light sour cream", "tbsp", 15, 136, 3.5, 7, 11, 0.1, "Dairy & Eggs"),
  cream: ing("heavy cream", "cup", 238, 340, 2.8, 2.7, 36, 2, "Dairy & Eggs"),
  cookedrice: ing("cooked rice", "cup", 158, 130, 2.7, 28, 0.3, 0.25, "Pantry"),
  bagel: ing("bagel", "each", 100, 250, 10, 49, 1.5, 0.6, "Bakery"),
  bun: ing("burger bun", "each", 55, 270, 9, 49, 4, 0.4, "Bakery"),
  pb: ing("peanut butter", "tbsp", 16, 588, 25, 20, 50, 0.12, "Pantry", "check"),
  pbpowder: ing("powdered peanut butter", "tbsp", 6, 400, 50, 33, 12, 0.15, "Pantry", "check"),
  sweetener: ing("zero-calorie sweetener", "tsp", 4, 0, 0, 0, 0, 0.05, "Pantry", "have"),
  ricevinegar: ing("rice vinegar", "tbsp", 15, 18, 0, 0, 0, 0.08, "Condiments", "check"),
  bouillon: ing("chicken bouillon", "tsp", 5, 200, 10, 20, 8, 0.1, "Spices & Seasonings", "have"),
};

/* Caption words -> ingredient keys. Longer phrases are tried first. */
const ALIASES = [
  ["chicken breasts?|chicken breast fillets?|chicken tenderloins?|chicken tenders", "breast"], ["chicken thighs?", "thigh"], ["ground chicken|chicken mince", "gchicken"],
  ["ground turkey|turkey mince", "turkey"], ["turkey sausage|breakfast sausage", "tsausage"], ["turkey kielbasa|kielbasa|smoked sausage", "kielbasa"], ["turkey bacon|bacon", "tbacon"],
  ["turkey pepperoni|pepperoni", "tpepperoni"], ["deli turkey|turkey breast slices|sliced turkey", "deliturkey"],
  ["sirloin|flank steak|skirt steak|ribeye|rib eye|steak", "sirloin"], ["chuck roast|beef roast|pot roast", "chuck"], ["shaved steak|shaved beef|philly steak", "shaved"],
  ["egg whites?", "whites"], ["eggs?", "eggs"], ["cottage cheese", "cottage"], ["greek yogh?urt|yogh?urt", "yogurt"], ["sliced cheddar|cheddar slices?", "cheddar_sl"],
  ["cheddar|shredded cheese|mexican cheese|colby jack|cheese", "cheddar"], ["mozzarella|mozz", "mozz"], ["provolone", "provolone"], ["parmesan|parm", "parm"], ["feta", "feta"],
  ["cream cheese", "creamcheese"], ["almond milk", "almondmilk"], ["sour cream", "sourcream"], ["heavy cream|whipping cream", "cream"], ["milk", "milk"], ["butter", "butter"],
  ["peanut butter powder|powdered peanut butter|pb2|pbfit", "pbpowder"], ["peanut butter", "pb"],
  ["oats|oatmeal", "oats"], ["pancake mix|kodiak", "kodiak"], ["protein powder|whey", "whey"], ["cooked rice|rice \\(cooked\\)", "cookedrice"], ["rice", "rice"],
  ["protein pasta", "pasta"], ["pasta|noodles|spaghetti|penne|macaroni|rigatoni|orzo|linguine|fettuccine", "pastareg"], ["panko|bread ?crumbs", "panko"],
  ["sweet potato(es)?|yams?", "sweetpot"], ["potato(es)?|russets?|yukon", "potatoes"], ["tortillas?|wraps?", "tortilla"], ["english muffins?", "sdmuffin"], ["bagels?", "bagel"],
  ["buns?|brioche", "bun"], ["sourdough|bread", "sourdough"], ["black beans", "blackbeans"], ["kidney beans", "kidney"], ["crushed tomato(es)?", "crushed"],
  ["fire roasted tomato(es)?", "fireroast"], ["diced tomato(es)?|canned tomato(es)?", "diced"], ["tomato paste", "tpaste"], ["marinara|pasta sauce|tomato sauce", "marinara"],
  ["salsa", "salsa"], ["enchilada sauce", "enchilada"], ["green chiles?|green chilies", "chiles"], ["chipotles?", "chipotle"],
  ["chicken broth|chicken stock|chicken bone broth", "broth"], ["beef broth|beef stock|bone broth", "beefbroth"], ["sun[- ]dried tomato(es)?", "sundried"], ["pesto", "pesto"],
  ["bbq sauce|barbecue sauce", "bbq"], ["sriracha", "sriracha"], ["hot sauce|buffalo sauce|frank'?s", "hotsauce"], ["ketchup", "ketchup"], ["dijon", "dijon"], ["mustard", "mustard"],
  ["worcestershire", "worcester"], ["liquid aminos|coconut aminos", "aminos"], ["soy sauce|tamari", "soy"], ["gochujang", "gochujang"], ["rice vinegar", "ricevinegar"],
  ["apple cider vinegar|acv", "acv"], ["red wine vinegar", "rwv"], ["maple", "maple"], ["honey", "honey"], ["brown sugar", "brownsugar"], ["sugar", "sugar"],
  ["monk fruit|stevia|sweetener|swerve|allulose", "sweetener"], ["lemon juice", "lemonjuice"], ["lime juice", "limejuice"],
  ["garlic powder", "garlicpowder"], ["garlic salt", "garlicsalt"], ["onion powder", "onionpowder"], ["garlic", "garlic"], ["ginger", "ginger"], ["pickles?", "pickles"], ["relish", "relish"],
  ["sesame oil", "sesameoil"], ["sesame seeds", "sesameseed"], ["olive oil|avocado oil|vegetable oil|oil|cooking spray", "oil"], ["chia", "chia"], ["vanilla", "vanilla"],
  ["baking powder", "bakingpowder"], ["cornstarch|corn starch", "cornstarch"], ["flour", "flour"], ["mayo|mayonnaise", "mayo"],
  ["green onions?|scallions?|spring onions?", "greenonion"], ["red onions?", "redonion"], ["onions?|shallots?", "onion"], ["bell peppers?|peppers", "pepper"], ["jalape(n|ñ)os?", "jalapeno"],
  ["spinach", "spinach"], ["zucchini", "zucchini"], ["cucumbers?", "cucumber"], ["cherry tomato(es)?|grape tomato(es)?", "cherrytom"], ["tomato(es)?", "tomato"],
  ["romaine|lettuce", "romaine"], ["carrots?", "carrots"], ["celery", "celery"], ["mushrooms?", "mushrooms"], ["avocados?", "avocado"], ["cilantro", "cilantro"], ["parsley", "parsley"],
  ["limes?", "lime"], ["lemons?", "lemon"], ["bananas?", "banana"], ["coleslaw|cabbage", "slaw"], ["berries|blueberries|strawberries|raspberries", "berries"], ["corn", "corn"],
  ["peas", "peas"], ["broccoli", "broccoli"], ["green beans", "greenbeans"], ["quinoa", "quinoa"], ["gnocchi", "gnocchi"], ["cannellini|white beans|great northern", "whitebeans"],
  ["cranberries|craisins", "craisins"], ["egg roll wrappers|wonton wrappers|rice paper", "wrappers"], ["apples?", "apple"], ["hash ?browns", "hashbrowns"],
  ["chicken bouillon|bouillon", "bouillon"], ["smoked paprika", "smokedpaprika"], ["paprika", "paprika"], ["chili powder", "chilipowder"], ["cumin", "cumin"],
  ["cinnamon", "cinnamon"], ["turmeric", "turmeric"], ["oregano", "oregano"], ["italian seasoning", "italian"], ["cajun", "cajun"], ["ranch", "ranchseason"],
  ["taco seasoning|fajita seasoning", "fajita"], ["red pepper flakes|chili flakes|crushed red pepper", "redpepper"], ["garam masala", "garam"], ["dill", "dill"], ["rosemary", "rosemary"],
  ["salt", "salt"], ["black pepper|pepper", "blackpepper"],
].map(([p, k]) => [new RegExp(`\\b(?:${p})\\b`, "i"), k, p.length]);

function ingDef(k) { return DATA.ingredients[k] || EXTRA_ING[k] || null; }
function matchIng(name) {
  const n = " " + name.toLowerCase().replace(/[’']/g, "'") + " ";
  if (/ground beef|beef mince|minced beef|lean beef|ground sirloin|\bbeef\b/.test(n) && !/broth|stock|bouillon|jerky|roast|steak/.test(n))
    return /9[3-9]\s*%?|9[3-9]\/|\blean\b|ground sirloin/.test(n) && !/\b(80|85)\b/.test(n) ? "beef93" : "beef90";
  let best = null, len = 0; // the longest matching phrase wins: "cream cheese" over "cheese", "egg roll wrappers" over "egg"
  for (const [re, k] of ALIASES) { const m = n.match(re); if (m && m[0].length > len) { best = k; len = m[0].length; } }
  return best;
}

/* ---------- reading one ingredient line ---------- */
const FRAC = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };
const UNIT_WORDS = [
  [/^(?:lbs?|pounds?)\b\.?/i, "w", 453.6], [/^(?:oz|ounces?)\b\.?/i, "w", 28.35], [/^(?:kg|kilos?|kilograms?)\b/i, "w", 1000], [/^(?:g|grams?|gr)\b/i, "w", 1],
  [/^(?:ml|milliliters?|millilitres?)\b/i, "v", 1], [/^(?:l|liters?|litres?)\b/i, "v", 1000], [/^(?:cups?|c)\b\.?/i, "v", 236.6],
  [/^(?:tablespoons?|tbsps?|tbs|tblspns?|tbl|tbsp)\b\.?/i, "v", 14.79], [/^T\b/, "v", 14.79], [/^(?:teaspoons?|tsps?|tspns?)\b\.?/i, "v", 4.93], [/^t\b/, "v", 4.93],
  [/^(?:cloves?)\b/i, "clove", 1], [/^(?:cans?|tins?)\b/i, "can", 1], [/^(?:jars?)\b/i, "can", 1], [/^(?:packages?|pkgs?|packs?|bags?|boxes?|blocks?)\b/i, "pkg", 1],
  [/^(?:slices?)\b/i, "n", 1], [/^(?:scoops?)\b/i, "n", 1], [/^(?:bunch(?:es)?|heads?|stalks?|sprigs?)\b/i, "n", 1], [/^(?:pinch(?:es)?|dash(?:es)?)\b/i, "pinch", 1],
  [/^(?:patt(?:y|ies)|pattie'?s)\b/i, "patty", 1],
];
const SIZE_WORDS = /^(?:large|medium|small|big|whole|fresh|heaping|level|rounded|of|x)\b\s*/i;
function readNumber(t) {
  t = t.replace(/(\d)\s*([½¼¾⅓⅔⅛])/g, (m, d, f) => String(+d + FRAC[f])).replace(/[½¼¾⅓⅔⅛]/g, (f) => String(FRAC[f]));
  let m = t.match(/^(\d+(?:\.\d+)?)\s+(\d+)\/(\d+)\b/); if (m) return [+m[1] + m[2] / m[3], t.slice(m[0].length)];
  m = t.match(/^(\d+)\/(\d+)\b/); if (m) return [m[1] / m[2], t.slice(m[0].length)];
  m = t.match(/^(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?/); if (m) return [m[2] ? (+m[1] + +m[2]) / 2 : +m[1], t.slice(m[0].length)];
  return [null, t];
}
function readUnit(t) {
  t = t.replace(/^\s+/, "");
  for (let i = 0; i < 3; i++) { const s = t.replace(SIZE_WORDS, ""); if (s === t) break; t = s; }
  for (const [re, kind, f] of UNIT_WORDS) { const m = t.match(re); if (m) return [kind, f, t.slice(m[0].length).replace(/^\s*(?:of\s+)?/i, "")]; }
  return [null, 1, t];
}
function parseIngLine(raw) {
  let t = raw.replace(/^[\s\-–•*·▪►✓✔>]+/, "").replace(/^\(?\d+[.)]\s+/, "").trim();
  let [num, rest] = readNumber(t), kind = null, f = 1;
  [kind, f, rest] = readUnit(rest);
  if (num == null) { // "Ground beef 2 lb" or "Tablespoon garlic powder"
    const m = t.match(/(\d+(?:\.\d+)?|\d+\/\d+)\s*(lbs?|oz|g|grams?|kg|cups?|tbsp|tsp|ml)\b/i);
    if (m) { const [n2] = readNumber(m[1]); const [k2, f2] = readUnit(m[2]); num = n2; kind = k2; f = f2; rest = t.replace(m[0], " "); }
    else if (kind) num = 1;
  }
  const name = rest.replace(/\(.*?\)/g, " ").replace(/^[\s,:-]+|[\s,.:;-]+$/g, "").replace(/\s+/g, " ");
  const amt = num == null ? null : { kind: kind || "n", val: num * f };
  return { raw: raw.trim(), name: name || t, amt };
}
/* amount -> quantity in the ingredient's own unit (editable afterwards) */
function toUnitQty(k, amt) {
  const d = ingDef(k); if (!d) return amt ? amt.val : 1;
  if (!amt) return d.unit === "oz" ? 4 : 1;
  let g;
  switch (amt.kind) {
    case "w": g = amt.val; break;
    case "v": if (UNIT_ML[d.unit]) return round2(amt.val / UNIT_ML[d.unit]); g = amt.val; break;
    case "clove": if (k === "garlic") return round2(amt.val / 6); g = amt.val * 5; break;
    case "pinch": if (UNIT_ML[d.unit]) return round2((amt.val * 0.3) / UNIT_ML[d.unit]); g = amt.val * 0.3; break;
    case "can": if (["can", "jar"].includes(d.unit)) return amt.val; g = amt.val * 400; break;
    case "pkg": if (["can", "jar"].includes(d.unit)) return amt.val; g = amt.val * (UNIT_G[d.unit] === 453.6 ? 453.6 : 340); break;
    case "patty": g = amt.val * 113; break;
    default: // plain count: "2 eggs", "3 chicken breasts", "1 onion"
      if (!UNIT_G[d.unit] && !UNIT_ML[d.unit]) return amt.val;
      g = amt.val * (EACH_G[k] || d.g);
  }
  return round2(g / d.g);
}
const round2 = (x) => Math.round(x * 100) / 100;

/* ---------- reading a whole caption ---------- */
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu;
const JUNK = /follow (me|for)|link in (my )?bio|cookbook|save (this|&|and)|pls save|share (this|with)|comment ["“']?\w+|subscribe|tag (a|your|someone)|dm me|giveaway|use code|discount|#\w|^(enjoy|enjoy!)$/i;
const ING_HEAD = /^(?:ingredients?|recipe|what you(?:'|’)?ll need|you(?:'|’)?ll need|shopping list)\b\s*:?\s*(.*)$/i;
const STEP_HEAD = /^(?:directions|instructions|method|steps|how to make(?: it)?)\b\s*:?\s*(.*)$/i;
const VERBS = /^(?:then |next |meanwhile,? |once |while |after |finally,? )?(?:cook|add|mix|stir|bake|preheat|heat|combine|season|serve|boil|simmer|place|pour|top|cover|let|bring|remove|whisk|blend|chop|slice|dice|toss|spread|roll|fold|air ?fry|sear|brown|drain|layer|portion|divide|finish|marinate|grill|flip|transfer|sprinkle|garnish|assemble|wrap|microwave|store|refrigerate|freeze|set|shred|cut|mash|press|spray|line|grease|fill|repeat|reduce|melt|saute|sauté|roast|broil|scramble|whip|dip|coat|enjoy)\b/i;
function looksIng(line) {
  if (line.length > 90) return false;
  const p = parseIngLine(line);
  if (p.amt && p.name.split(" ").length <= 8 && !VERBS.test(p.name)) return true;
  return line.split(" ").length <= 5 && !!matchIng(line) && !VERBS.test(line);
}
function titleCase(s) { return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|With|Of|The|In|On|For|A|To)\b/g, (w) => w.toLowerCase()).replace(/^./, (c) => c.toUpperCase()); }
function parseCaption(text) {
  let t = (text || "").replace(/\r/g, "").replace(EMOJI, " ").replace(/[‼❗]/g, " ")
    .replace(/(\d)\s?0z\b/gi, "$1 oz").replace(/(\d)\s?1b(s?)\b/gi, "$1 lb$2").replace(/\btbs0\b/gi, "tbsp"); // common screenshot misreads: 240z -> 24 oz, 21b -> 2 lb
  t = t.replace(/\s*(ingredients?|directions|instructions|method|steps)\s*:\s*/gi, "\n$1:\n"); // headers on their own line
  let lines = t.split("\n").map((l) => l.trim()).filter(Boolean);
  // flattened captions: "-2lb ground beef -1 chopped onion" or "• a • b"
  lines = lines.flatMap((l) => ((l.match(/(^|\s)[-–•*▪]\s*(?=\S)/g) || []).length >= 2 ? l.split(/(?:^|\s+)[-–•*▪]\s*(?=\S)/) : [l]).map((x) => x.trim()).filter(Boolean));
  lines = lines.flatMap((l) => ((l.match(/(?:^|\s)\d+[.)]\s+[A-Za-z]/g) || []).length >= 2 ? l.split(/(?=(?:^|\s)\d+[.)]\s+[A-Za-z])/) : [l]).map((x) => x.trim()).filter(Boolean));
  const out = { title: "", ings: [], steps: [], servings: null, minutes: null, protein: null };
  const all = t;
  let m = all.match(/(?:makes|into|serves|yields?|divide[sd]?(?:\s+\w+)?\s+(?:into|by|between))\s*(?:about\s*|roughly\s*)?(\d+)\b/i) || all.match(/\b(\d+)\s*(?:servings|portions|meals|bowls|containers|burritos|wraps)\b/i) || all.match(/\(x\s?(\d+)|\bx\s?(\d+)\s*(?:big|bowls|servings|meals)/i);
  if (m) out.servings = +(m[1] || m[2]);
  const mins = [...all.matchAll(/(\d+)\s*(?:-|to)?\s*(?:\d+\s*)?(?:min|mins|minutes)\b/gi)].map((x) => +x[1]).filter((x) => x <= 240);
  const hrs = all.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/i);
  if (mins.length || hrs) out.minutes = Math.max(...mins, 0) + (hrs ? Math.round(+hrs[1] * 60) : 0);
  m = all.match(/(\d+)\s*g\s*(?:of\s*)?protein/i) || all.match(/protein\s*:?\s*(\d+)\s*g/i); if (m) out.protein = +m[1];
  let state = "pre";
  for (let line of lines) {
    if (JUNK.test(line)) continue;
    if (state === "pre" && (/^@?[\w.]+$/.test(line) && /[_.@]/.test(line) || /^(original sound|see translation|translate|more|\d+[smhdw] ago|\d+-\d+)$/i.test(line))) continue; // account name and app labels in screenshots
    if (/^(?:[\d.,]+\s*(?:g|mg)?\s*(?:of\s+)?(?:cals?|calories|kcal|protein|carbs?|fats?|fiber)\b[\s,|/]*)+$/i.test(line) || /^(?:macros|per (?:meal|serving|bowl))\b/i.test(line)) continue;
    let h = line.match(ING_HEAD);
    if (h) { state = "ing"; if (!h[1].trim()) continue; line = h[1].trim(); }
    h = line.match(STEP_HEAD);
    if (h) { state = "steps"; if (!h[1].trim()) continue; line = h[1].trim(); }
    if (/:$/.test(line) && line.split(" ").length <= 5) { if (!STEP_HEAD.test(line) && !VERBS.test(line)) state = "ing"; continue; } // "Korean beef:" sub-heading
    const clean = line.replace(/^[\s\-–•*·▪►✓✔>]+/, "").replace(/^\(?\d+[.)]\s+(?=[A-Za-z])/, "").trim();
    if (!clean) continue;
    if (state === "pre" && !out.title && !(looksIng(line) && parseIngLine(line).amt)) {
      let ttl = clean.replace(/\([^)]*\)?/g, " ").replace(/\b(recipe|save this)\b/gi, " ").replace(/\s+/g, " ").trim();
      const caps = ttl.match(/^([A-Z0-9&'’%/ -]{8,}?)(?=\s+[A-Z]?[a-z])/); // "KOREAN BEEF BOWLS The ingredients…" -> the shouted part
      if (caps) ttl = caps[1];
      ttl = ttl.split(/[.!?:|]|\s[-–]\s/)[0].trim();
      if (ttl.length > 70) ttl = ttl.slice(0, 70).replace(/\s+\S*$/, "");
      out.title = ttl;
      if (looksIng(line) && parseIngLine(line).amt) out.ings.push(parseIngLine(line));
      continue;
    }
    if (state === "steps") {
      const p = parseIngLine(line); // a bullet of ingredients inside the method ("then add: - 20g butter - 1 tbsp garlic")
      if (p.amt && clean.length < 45 && !VERBS.test(clean) && matchIng(p.name)) { out.ings.push(p); continue; }
      out.steps.push(clean); continue;
    }
    const parts = clean.split(/,\s*|\s+and\s+|\s+&\s+|\s*\+\s*/).map((x) => x.trim()).filter(Boolean);
    if (parts.length >= 2 && state !== "steps" && !VERBS.test(clean) && parts.every((x) => matchIng(x) && x.split(" ").length <= 6)) { state = "ing"; parts.forEach((x) => out.ings.push(parseIngLine(x))); continue; }
    if (looksIng(line) && !(state === "ing" && VERBS.test(clean) && clean.length > 30)) {
      const p = parseIngLine(line), k = matchIng(p.name);
      if (!p.amt && state === "pre") continue; // a wrapped sentence that mentions "beef" isn't an ingredient yet
      if (!p.amt && k && out.ings.some((x) => matchIng(x.name) === k)) continue; // "Cooked beef" = the beef from earlier
      state = state === "pre" ? "ing" : state; out.ings.push(p); continue;
    }
    if (VERBS.test(clean)) { state = "steps"; out.steps.push(clean); continue; }
    if (clean.length > 35) continue; // chatty description, not part of the recipe
    if (state === "ing" && clean.split(" ").length >= 2 && clean.split(" ").length <= 6 && /[a-z]{3}/i.test(clean)) out.ings.push(parseIngLine(line));
  }
  if (out.title && out.title === out.title.toUpperCase()) out.title = titleCase(out.title);
  out.title = out.title.replace(/\s{2,}/g, " ").replace(/^[\s,:-]+|[\s,:-]+$/g, "");
  return out;
}
function rowsFrom(ings) {
  return ings.map((p) => { const k = matchIng(p.name) || matchIng(p.raw); return { raw: p.raw, name: p.name, amt: p.amt, key: k || "__other", q: k ? toUnitQty(k, p.amt) : otherQty(p.amt).q, ounit: otherQty(p.amt).unit }; });
}
function otherQty(amt) {
  if (!amt) return { q: 1, unit: "each" };
  if (amt.kind === "w") return amt.val >= 226 ? { q: round2(amt.val / 453.6), unit: "lb" } : { q: round2(amt.val / 28.35), unit: "oz" };
  if (amt.kind === "v") return amt.val >= 59 ? { q: round2(amt.val / 236.6), unit: "cup" } : amt.val >= 14 ? { q: round2(amt.val / 14.79), unit: "tbsp" } : { q: round2(amt.val / 4.93), unit: "tsp" };
  return { q: amt.val, unit: amt.kind === "can" ? "can" : "each" };
}

/* ---------- guesses ---------- */
function autoTitle(rows) {
  const names = [], skip = ["Spices & Seasonings", "Condiments"];
  const order = [...rows].sort((a, b) => (Object.values(MEAT).flat().includes(b.key) ? 1 : 0) - (Object.values(MEAT).flat().includes(a.key) ? 1 : 0));
  for (const r of order) {
    const d = r.key === "__other" ? null : ingDef(r.key); if (!d || skip.includes(d.aisle) || ["oil", "salt", "garlic", "butter", "water"].includes(r.key)) continue;
    const n = d.name.replace(/\(.*?\)|,.*$|\d+\/\d+\s*|\b(lean|boneless skinless|shredded|part-skim|plain nonfat|low-sodium|frozen|sharp|uncooked|old-fashioned rolled|large|baby|minced|yellow)\b\s*/gi, "").replace(/\s+/g, " ").trim();
    if (n && !names.includes(n)) names.push(n); if (names.length === 3) break;
  }
  if (!names.length) return "";
  const t = names.length > 1 ? names.slice(0, -1).join(", ") + " & " + names[names.length - 1] : names[0];
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const MEAT = { Beef: ["beef93", "beef90", "sirloin", "chuck", "shaved"], Chicken: ["breast", "thigh", "gchicken"], Turkey: ["turkey", "tsausage", "kielbasa", "tbacon", "tpepperoni", "deliturkey"] };
function guessProtein(rows) {
  let best = "Dairy", most = 0;
  for (const [p, keys] of Object.entries(MEAT)) { const g = rows.filter((r) => keys.includes(r.key)).reduce((a, r) => a + r.q * (ingDef(r.key).g || 0), 0); if (g > most) { most = g; best = p; } }
  return best;
}
function guessMeal(text) { return /\bsnacks?\b|protein balls?|energy bites|bites\b|dip\b|jerky|roll-?ups?/i.test(text) && !/dinner/i.test(text) ? "snack" : /breakfast|egg bites|overnight oats|pancake|waffle|french toast|omelet|frittata|morning|bagel/i.test(text) ? "breakfast" : /\blunch\b/i.test(text) ? "lunch" : "dinner"; }
function guessCuisine(t) {
  return /gochujang|soy sauce|teriyaki|korean|sesame|asian|stir fry|thai|mongolian|orange chicken|fried rice|bulgogi/i.test(t) ? "Asian" : /taco|burrito|salsa|enchilada|fajita|quesadilla|tex|mexican|chipotle|crunchwrap/i.test(t) ? "Tex-Mex"
    : /marinara|pesto|parm|italian|lasagna|alfredo|pasta/i.test(t) ? "Italian" : /greek|tzatziki|mediterranean|feta|gyro|shawarma/i.test(t) ? "Mediterranean" : /bbq|barbecue|buffalo/i.test(t) ? "BBQ" : "American";
}
function guessEquipment(t) {
  const e = [["air fry", "Air fryer"], ["slow cooker|crock ?pot", "Slow cooker"], ["instant pot|pressure cook", "Instant Pot"], ["oven|bake|roast|broil|sheet pan", "Oven"], ["skillet|pan|stovetop|saute|sauté|stir|simmer|boil|pot\\b", "Stovetop"], ["blend", "Blender"]]
    .filter(([re]) => new RegExp(re, "i").test(t)).map(([, n]) => n);
  return e.length ? e : ["Stovetop"];
}
function sourceName(url) {
  if (!url) return "";
  let host = ""; try { host = new URL(url).hostname.replace(/^www\.|^m\.|^vm\./, ""); } catch (e) { return ""; }
  const site = /tiktok/.test(host) ? "TikTok" : /instagram/.test(host) ? "Instagram" : /youtu/.test(host) ? "YouTube" : /facebook/.test(host) ? "Facebook" : /pinterest/.test(host) ? "Pinterest" : host;
  const h = url.match(/\/@([\w.]+)/) || (site === "Instagram" ? null : null);
  return h ? `${site} (@${h[1]})` : site;
}
const slug = (s) => (s || "recipe").toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 40) || "recipe";

/* ---------- building and registering a recipe ---------- */
function registerRecipe(r) {
  for (const [k, d] of Object.entries(r.ownIng || {})) if (!DATA.ingredients[k]) DATA.ingredients[k] = d;
  const i = DATA.recipes.findIndex((x) => x.id === r.id);
  if (i >= 0) DATA.recipes[i] = r; else DATA.recipes.unshift(r);
  R[r.id] = r;
}
function unregisterRecipe(id) { const i = DATA.recipes.findIndex((x) => x.id === id); if (i >= 0) DATA.recipes.splice(i, 1); delete R[id]; }
function macrosOf(rows) {
  const tot = { kcal: 0, p: 0, c: 0, f: 0 }; let cost = 0, missing = 0;
  for (const row of rows) {
    const d = row.key === "__other" ? null : ingDef(row.key);
    if (!d) { missing++; continue; }
    const g = (+row.q || 0) * d.g; for (const m in tot) tot[m] += (g * d[m]) / 100; cost += (+row.q || 0) * d.price;
  }
  return { tot, cost, missing };
}
function buildRecipe(F, id) {
  const ownIng = {}, ings = [];
  for (const row of F.rows) {
    if (!(+row.q > 0) && row.key !== "__other") continue;
    let k = row.key;
    if (k === "__other") {
      const nm = (row.name || row.raw || "").trim(); if (!nm) continue;
      k = "x-" + slug(nm); const unit = row.ounit || "each";
      ownIng[k] = ing(nm, unit, UNIT_G[unit] || (UNIT_ML[unit] ? UNIT_ML[unit] : 100), 0, 0, 0, 0, 0, "Pantry"); ownIng[k].own = true;
    } else if (!DATA.ingredients[k] && EXTRA_ING[k]) ownIng[k] = EXTRA_ING[k];
    ings.push({ k, q: +row.q || 1, n: row.key === "__other" ? "" : "" });
  }
  const { tot, cost } = macrosOf(F.rows);
  const n = Math.max(1, +F.servings || 6), sA = 2, sB = 1, text = [F.title, F.text, F.steps].join(" ");
  const src = sourceName(F.url);
  return {
    id, title: F.title.trim() || "Our recipe", protein: F.protein, cuisine: guessCuisine(text), active: +F.total || 30, total: +F.total || 30,
    freezer: /freez/i.test(F.storage), equipment: guessEquipment(text), tags: ["Yours", ...(src ? [src.split(" ")[0]] : [])],
    blurb: src ? `Saved from ${src}.` : "One of your own recipes.", steps: F.steps.split("\n").map((s) => s.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, "").trim()).filter(Boolean),
    storage: F.storage.trim() || "Fridge 4 days.", reheat: "Microwave until hot all the way through.", meal: F.meal, heat: "mild", ingredients: ings,
    servings: n, sA, sB, servingLabel: `1/${n} of the batch`, mealsEach: Math.max(1, Math.floor(n / (sA + sB))),
    batch: Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, Math.round(v)])), perServing: Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, Math.round(v / n)])),
    macrosA: Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, Math.round((v / n) * sA)])), macrosB: Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, Math.round((v / n) * sB)])),
    cost: Math.round(cost * 100) / 100, photo: null, thumb: null, source: { name: src || "your own recipe", url: F.url || "" },
    custom: true, ownIng, form: { ...F, editing: null, rows: F.rows.map((r) => ({ ...r })) },
  };
}

/* ---------- the form ---------- */
let F = null;
function blankForm(meal = "dinner") { return { url: "", text: "", title: "", meal, protein: "Beef", servings: 6, total: 30, storage: "Fridge 4 days.", rows: [], steps: "", editing: null }; }
function ingOptions(sel) {
  const groups = {};
  for (const [k, d] of Object.entries(DATA.ingredients)) if (!d.own) (groups[d.aisle] ||= []).push([k, d]);
  for (const [k, d] of Object.entries(EXTRA_ING)) if (!DATA.ingredients[k]) (groups["More"] ||= []).push([k, d]);
  const order = [...AISLES, "More"].filter((a) => groups[a]);
  return `<option value="__other" ${sel === "__other" ? "selected" : ""}>Not in the list (no macros)</option>` + order.map((a) => `<optgroup label="${esc(a)}">${groups[a].sort((x, y) => x[1].name.localeCompare(y[1].name)).map(([k, d]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</optgroup>`).join("");
}
function rowHTML(row, i) {
  const d = row.key === "__other" ? null : ingDef(row.key), unit = d ? d.unit : row.ounit || "each";
  return `<div class="ing-row" data-row="${i}">
    <input class="ing-q" type="number" inputmode="decimal" min="0" step="any" value="${row.q}" aria-label="Amount" data-f="q">
    <span class="ing-u">${esc(unit === "each" ? "×" : unit)}</span>
    <select class="ing-k" data-f="key" aria-label="Ingredient">${ingOptions(row.key)}</select>
    <button type="button" class="ing-x" data-del="${i}" aria-label="Remove this ingredient">${ICON_X}</button>
    ${row.key === "__other" ? `<input class="ing-name" data-f="name" value="${esc(row.name)}" placeholder="Ingredient name" aria-label="Ingredient name">` : ""}
    ${row.raw ? `<span class="ing-raw">From: “${esc(row.raw)}”</span>` : ""}
  </div>`;
}
function macroBoxHTML() {
  const { tot, missing } = macrosOf(F.rows), n = Math.max(1, +F.servings || 1), per = (k) => Math.round(tot[k] / n);
  return `<div class="t-macros mini"><div class="big"><strong>${per("p")}g</strong><small>protein a serving</small></div><div><strong>${per("kcal")}</strong><small>calories</small></div>
    <div><strong>${Math.round((tot.p / n) * 2)}g</strong><small>${esc(nameA())}'s meal</small></div><div><strong>${Math.round(tot.p / n)}g</strong><small>${esc(nameB())}'s meal</small></div></div>
    <p class="sub">${esc(nameA())} eats 2 servings a meal and ${esc(nameB())} eats 1, so ${n} servings is about ${Math.max(1, Math.floor(n / 3))} meal${Math.floor(n / 3) === 1 ? "" : "s"} each.${missing ? ` ${missing} ingredient${missing === 1 ? " isn't" : "s aren't"} counted because ${missing === 1 ? "it's" : "they're"} not in the list.` : ""}</p>`;
}
function openOwnForm(prefill = {}) {
  F = Object.assign(blankForm(), prefill);
  $("#sheetBody").innerHTML = `<div class="sheet-inner own">
    <h2 class="d-title" id="sheetTitle">${F.editing ? "Edit recipe" : "Add a recipe"}</h2>
    <p class="lede">From TikTok or Instagram: tap Share, then Copy link, and paste it here. Then paste the caption, or add screenshots of the recipe and the app reads them.</p>
    <label class="field">Link to the video (optional)
      <span class="with-btn"><input id="fUrl" type="url" inputmode="url" placeholder="https://www.tiktok.com/@…" value="${esc(F.url)}"><button type="button" class="btn small ghost" id="pasteUrl">Paste</button></span></label>
    <label class="field">Recipe text
      <textarea id="fText" rows="6" placeholder="Paste the caption or the recipe: ingredients and steps. Copy it from the post's description, or type it in.">${esc(F.text)}</textarea></label>
    <div class="btn-row">
      <button type="button" class="btn" id="readText">Read the recipe</button>
      <label class="btn ghost" for="shotInput">${ICON_PLUS}Read from screenshots</label>
      <input type="file" id="shotInput" accept="image/*" multiple hidden>
    </div>
    <p class="sub" id="ocrMsg" aria-live="polite"></p>
    <div id="fDetails" ${F.rows.length || F.editing ? "" : "hidden"}>
      <h3>Check it over</h3>
      <label class="field">Name<input id="fTitle" value="${esc(F.title)}" placeholder="e.g. Korean beef rice bowls"></label>
      <span class="flabel">Meal</span>
      <div class="seg seg-sm" role="group" aria-label="Meal">${["breakfast", "lunch", "snack", "dinner"].map((m) => `<button type="button" data-meal="${m}" aria-pressed="${F.meal === m}">${MEAL_LABEL[m]}</button>`).join("")}</div>
      <span class="flabel">Main protein (the card's color)</span>
      <div class="seg seg-sm" role="group" aria-label="Main protein">${PROTEINS.map(([v, l]) => `<button type="button" data-prot="${v}" aria-pressed="${F.protein === v}">${esc(l)}</button>`).join("")}</div>
      <div class="two">
        <label class="field">Servings the batch makes<input id="fServ" type="number" inputmode="numeric" min="1" value="${F.servings}"></label>
        <label class="field">Total time (min)<input id="fTime" type="number" inputmode="numeric" min="1" value="${F.total}"></label>
      </div>
      <div id="macroBox">${macroBoxHTML()}</div>
      <h3>Ingredients</h3>
      <p class="sub">Check each match. The amount is in the unit shown, so the shopping list and macros come out right.</p>
      <div id="rows">${F.rows.map(rowHTML).join("")}</div>
      <button type="button" class="tool" id="addRow">${ICON_PLUS}Add an ingredient</button>
      <h3>Steps</h3>
      <textarea id="fSteps" rows="7" placeholder="One step per line">${esc(F.steps)}</textarea>
      <label class="field">How it keeps<input id="fStore" value="${esc(F.storage)}" placeholder="Fridge 4 days, or freeze up to 2 months."></label>
      <div class="btn-row"><button type="button" class="btn" id="saveOwn">${F.editing ? "Save changes" : "Save recipe"}</button><button type="button" class="btn ghost" data-close>Cancel</button></div>
    </div>
  </div>`;
  showSheet();
  const sync = () => { $("#macroBox").innerHTML = macroBoxHTML(); };
  const drawRows = () => { $("#rows").innerHTML = F.rows.map(rowHTML).join(""); sync(); };
  $("#fUrl").addEventListener("change", (e) => { F.url = e.target.value.trim(); tryOembed(); });
  $("#pasteUrl").addEventListener("click", async () => { try { const t = (await navigator.clipboard.readText()).trim(); const u = (t.match(/https?:\/\/\S+/) || [t])[0]; $("#fUrl").value = F.url = u; if (t !== u && !$("#fText").value) $("#fText").value = F.text = t.replace(u, "").trim(); tryOembed(); } catch (e) { toast("Couldn't read the clipboard. Long-press the box and Paste."); } });
  $("#fText").addEventListener("input", (e) => (F.text = e.target.value));
  $("#readText").addEventListener("click", () => readIntoForm(drawRows));
  $("#shotInput").addEventListener("change", async (e) => {
    const files = [...e.target.files]; if (!files.length) return;
    const msg = $("#ocrMsg");
    try {
      msg.textContent = "Getting the text reader ready (the first time takes a few seconds)…";
      const text = await readScreenshots(files, (i, p) => (msg.textContent = `Reading screenshot ${i + 1} of ${files.length}… ${Math.round(p * 100)}%`));
      $("#fText").value = F.text = (F.text ? F.text + "\n" : "") + text;
      readIntoForm(drawRows, "Read your screenshot. Check the matches below, and fix the text above and tap Read the recipe again if anything came out garbled.");
    } catch (err) { msg.textContent = "Couldn't read that screenshot here. Paste or type the recipe instead."; }
    e.target.value = "";
  });
  const det = $("#fDetails");
  det.addEventListener("input", (e) => {
    const el = e.target;
    if (el.id === "fTitle") F.title = el.value; else if (el.id === "fServ") { F.servings = el.value; sync(); } else if (el.id === "fTime") F.total = el.value;
    else if (el.id === "fSteps") F.steps = el.value; else if (el.id === "fStore") F.storage = el.value;
    else if (el.dataset.f === "q") { F.rows[+el.closest("[data-row]").dataset.row].q = el.value; sync(); }
    else if (el.dataset.f === "name") F.rows[+el.closest("[data-row]").dataset.row].name = el.value;
  });
  det.addEventListener("change", (e) => {
    const el = e.target; if (el.dataset.f !== "key") return;
    const row = F.rows[+el.closest("[data-row]").dataset.row]; row.key = el.value;
    if (row.key !== "__other") row.q = row.amt ? toUnitQty(row.key, row.amt) : 1; else { const o = otherQty(row.amt); row.q = o.q; row.ounit = o.unit; }
    drawRows();
  });
  det.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.del != null) { F.rows.splice(+b.dataset.del, 1); drawRows(); }
    else if (b.dataset.meal) { F.meal = b.dataset.meal; det.querySelectorAll("[data-meal]").forEach((x) => x.setAttribute("aria-pressed", x === b)); }
    else if (b.dataset.prot) { F.protein = b.dataset.prot; det.querySelectorAll("[data-prot]").forEach((x) => x.setAttribute("aria-pressed", x === b)); }
    else if (b.id === "addRow") { F.rows.push({ raw: "", name: "", amt: null, key: "__other", q: 1, ounit: "each" }); drawRows(); const sel = $("#rows").lastElementChild.querySelector("select"); sel && sel.focus(); }
    else if (b.id === "saveOwn") saveOwn();
  });
}
function readIntoForm(drawRows, note = "") {
  const text = $("#fText").value; F.text = text;
  if (!text.trim()) return toast("Paste the recipe text first");
  const P = parseCaption(text);
  F.rows = rowsFrom(P.ings);
  F.title = P.title && P.title.split(" ").length <= 8 ? P.title : autoTitle(F.rows) || P.title;
  F.steps = P.steps.join("\n");
  F.meal = guessMeal(text); F.protein = guessProtein(F.rows);
  F.servings = P.servings || (["breakfast", "snack"].includes(F.meal) ? 12 : 6);
  F.total = P.minutes || 30;
  if (/freez/i.test(text)) F.storage = "Fridge 4 days, or freeze up to 2 months.";
  const keep = { url: $("#fUrl").value.trim(), text, editing: F.editing };
  openOwnForm({ ...F, ...keep });
  if (note) $("#ocrMsg").textContent = note;
  $("#fDetails").scrollIntoView({ behavior: "smooth", block: "start" });
  const n = F.rows.length, other = F.rows.filter((r) => r.key === "__other").length;
  toast(n ? `Found ${n} ingredient${n === 1 ? "" : "s"}${other ? `, ${other} to check` : ""} and ${F.steps.split("\n").filter(Boolean).length} steps` : "Couldn't spot ingredients. Add them below.");
}
async function tryOembed() {
  // TikTok sometimes shares the caption with apps. If it does, fill it in; if not, nothing changes.
  if (!/tiktok\.com/.test(F.url) || ($("#fText") && $("#fText").value.trim())) return;
  try {
    const j = await (await fetch("https://www.tiktok.com/oembed?url=" + encodeURIComponent(F.url))).json();
    if (j && j.title && $("#fText") && !$("#fText").value.trim()) { $("#fText").value = F.text = j.title; toast("Got the caption from TikTok. Tap Read the recipe."); }
  } catch (e) {}
}
function saveOwn() {
  if (!F.title.trim()) { toast("Give it a name"); $("#fTitle").focus(); return; }
  if (!F.rows.length) { toast("Add at least one ingredient"); return; }
  let id = F.editing;
  if (!id) { id = "own-" + slug(F.title); let n = 2; while (R[id]) id = "own-" + slug(F.title) + "-" + n++; }
  const r = buildRecipe(F, id);
  S.custom[id] = r; registerRecipe(r);
  for (const k of Object.keys(r.ownIng)) if (!(k in S.pantry) && r.ownIng[k].pantry) S.pantry[k] = r.ownIng[k].pantry;
  save(); toast(F.editing ? "Recipe updated" : "Recipe saved. It's at the top of Recipes."); F = null;
  openRecipe(id); refreshCurrent();
}
function bindCustomSheet(r) {
  const ed = $("#editR"), del = $("#delR");
  ed && ed.addEventListener("click", () => openOwnForm({ ...r.form, rows: r.form.rows.map((x) => ({ ...x })), editing: r.id }));
  del && del.addEventListener("click", () => {
    if (!confirm(`Delete "${r.title}"? This can't be undone.`)) return;
    delete S.custom[r.id]; removeFromWeek(r.id); S.fridge = S.fridge.filter((f) => f.id !== r.id); S.removed = S.removed.filter((x) => x !== r.id);
    unregisterRecipe(r.id); save(); closeSheet(); refreshCurrent(); toast("Deleted");
  });
}

/* ---------- reading screenshots (text recognition runs on the phone; nothing is uploaded) ---------- */
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
async function prepImage(file) {
  // grayscale, and flip light-on-dark screenshots (TikTok captions) to dark-on-light, which reads much better
  const img = await createImageBitmap(file), k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext("2d"); x.drawImage(img, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data; let sum = 0;
  for (let i = 0; i < p.length; i += 4) { const v = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; p[i] = p[i + 1] = p[i + 2] = v; sum += v; }
  if (sum / (p.length / 4) < 120) for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 255 - p[i];
  x.putImageData(d, 0, 0); return c;
}
async function readScreenshots(files, progress) {
  if (!window.Tesseract) await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js");
  let cur = 0, worker = null, quit;
  // a failed download inside the reader doesn't always surface on its own, so give up cleanly after a while
  const failed = new Promise((_, rej) => { quit = rej; setTimeout(() => rej(new Error("timed out")), 150000); });
  try {
    worker = await Promise.race([Tesseract.createWorker("eng", 1, { logger: (m) => m.status === "recognizing text" && progress(cur, m.progress), errorHandler: (e) => quit(e), ...(window.PC_OCR_PATHS || {}) }), failed]);
    const out = [];
    for (cur = 0; cur < files.length; cur++) { const { data } = await Promise.race([worker.recognize(await prepImage(files[cur])), failed]); out.push(data.text); }
    return out.join("\n").replace(/[|]/g, "I").replace(/\n{3,}/g, "\n\n");
  } finally { if (worker) worker.terminate().catch(() => {}); }
}

document.addEventListener("click", (e) => { if (e.target.closest("[data-addown]")) openOwnForm(); });

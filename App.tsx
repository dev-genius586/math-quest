/**
 * MathQuest — single-file app. Replace C:\dev\mathquest\App.tsx with this file.
 * Uses only libraries you already installed: expo, react-native, @react-native-async-storage/async-storage, mathjs.
 *
 * SERVER NOTES (for later). Set SERVER_URL below, then implement:
 *   POST /account {name,code}   POST /restore {code} -> {data}   POST /sync {code,data}
 *   WebSocket /duel  (protocol documented above OnlineDuel)
 * Sync payload is small JSON (a few KB per player), so a 500 MB free database holds tens of thousands of players.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Linking, Platform, Pressable, SafeAreaView, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create, all } from "mathjs";

const RENDER_URL: string = "https://math-quest-mcbs.onrender.com/" as string; // e.g. "https://mathquest.onrender.com" (needed for the APK / GitHub Pages). On the web it is auto-detected when the site is served by your Render server.
const SERVER_URL: string = RENDER_URL || (Platform.OS === "web" && typeof window !== "undefined" && /onrender\.com$/.test(window.location.hostname) ? window.location.origin : "");
const GEMMA_PAGE = "https://ai.google.dev/gemma";
const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash"];
const math = create(all, {});
const ND = Platform.OS !== "web";
const KEY = "mq.save.v2";

type Q = { q: string; opts: string[]; a: number; why: string; topic: string; v?: boolean; src?: string };

/* ============================== DATA ============================== */
const LIGHT: any = { bg: "#FFFBF2", card: "#FFFFFF", alt: "#F3EFE6", ink: "#16202A", mute: "#52606D", pri: "#1E88E5", priD: "#1565C0", ok: "#2E7D32", okD: "#1B5E20", bad: "#D32F2F", badD: "#9A0007", gold: "#F59E0B", goldD: "#B45309", fox: "#FF6B2B", foxD: "#C2410C", line: "#E2DDD2", vio: "#6D28D9", vioD: "#4C1D95" };
const CB: any = { ...LIGHT, pri: "#0072B2", priD: "#004C78", ok: "#009E73", okD: "#00694D", bad: "#D55E00", badD: "#8E3E00", gold: "#E69F00", goldD: "#9A6A00" };

const REALMS = [
  { n: "Number Valley", e: "🌱", c: "#DDF3D2", a: "#2E7D32" },
  { n: "Algebra Peaks", e: "⛰️", c: "#D8E8FB", a: "#1E5FAF" },
  { n: "Geometry Isles", e: "🏝️", c: "#FDEBCB", a: "#B45309" },
  { n: "Trig Tundra", e: "❄️", c: "#E4E1F8", a: "#5B3FC4" },
  { n: "Data & Chance Bay", e: "🎲", c: "#D3F1F3", a: "#0E7C86" },
  { n: "Precalc Plateau", e: "🏜️", c: "#F8DDEA", a: "#B0245F" },
  { n: "Calculus Citadel", e: "🏰", c: "#FBDAD3", a: "#C0392B" },
  { n: "Beyond Summit", e: "🌌", c: "#D9DAF0", a: "#2B2D6E" },
];
const STG: [number, string, string][] = [
  [0, "Counting & Place Value", "arith"], [0, "Add & Subtract", "arith"], [0, "Multiply & Divide", "arith"], [0, "Fractions", "frac"], [0, "Decimals", "dec"], [0, "Percents", "pct"],
  [0, "Ratios & Rates", "ratio"], [0, "Order of Operations", "order"], [0, "Negative Numbers", "neg"], [0, "Exponents & Roots", "exp"], [0, "Primes, GCD & LCM", "prime"],
  [1, "Algebraic Expressions", "expr"], [1, "Linear Equations", "lin"], [1, "Inequalities", "ineq"], [1, "Systems of Equations", "sys"], [1, "Functions & Slope", "slope"], [1, "Polynomials", "poly"],
  [1, "Factoring", "fact"], [1, "Quadratics", "quad"], [1, "Exponentials & Logs", "log"],
  [2, "Angles & Triangles", "angle"], [2, "Pythagorean Theorem", "pyth"], [2, "Perimeter & Area", "area"], [2, "Circles", "circ"], [2, "Surface Area", "sa"], [2, "Volume", "vol"],
  [2, "Composite Solids", "comp"], [2, "Coordinate Geometry", "coord"],
  [3, "Right-Triangle Trig", "trig"], [3, "Unit Circle", "uc"], [3, "Radians", "rad"], [3, "Trig Identities", "ident"], [3, "Law of Sines & Cosines", "law"], [3, "Complex Numbers", "cx"],
  [4, "Mean, Median & Mode", "stat"], [4, "Counting Principles", "comb"], [4, "Probability", "prob"], [4, "Conditional Probability", "cprob"], [4, "Distributions", "dist"], [4, "Regression", "reg"],
  [5, "Function Transformations", "transf"], [5, "Sequences & Series", "seq"], [5, "Conic Sections", "conic"], [5, "Vectors", "vec"], [5, "Matrices", "mat"], [5, "Limits (Intro)", "lim0"],
  [6, "Limits & Continuity", "limit"], [6, "Derivatives", "deriv"], [6, "Chain Rule & Implicit", "chain"], [6, "Optimization & Related Rates", "opt"], [6, "Integrals", "integ"],
  [6, "Area & Volume by Integration", "area_int"], [6, "Series & Taylor", "taylor"],
  [7, "Partial Derivatives", "partial"], [7, "Multiple Integrals", "multi"], [7, "Linear Algebra", "linalg"], [7, "Differential Equations", "ode"], [7, "Discrete Math & Logic", "logic"],
];
const DIFF = ["Easy", "Medium", "Hard", "Insane"];
const ALIAS: any = { dec: "frac", expr: "lin", sys: "lin", slope: "lin", poly: "quad", fact: "quad", log: "exp", angle: "arith", coord: "pyth", comp: "vol", uc: "trig", rad: "trig", ident: "trig", law: "trig", cx: "arith", cprob: "prob", dist: "stat", reg: "stat", transf: "lin", conic: "circ", lim0: "limit", chain: "deriv", opt: "deriv", area_int: "integ", taylor: "seq", partial: "deriv", multi: "integ", linalg: "mat", ode: "integ", logic: "prime" };
const ABIL: any[] = [
  { k: "fifty", n: "50/50", e: "✂️", d: "Removes two wrong answers", p: 30, c: "coins" },
  { k: "freeze", n: "Time Freeze", e: "❄️", d: "Stops the timer for one question", p: 40, c: "coins" },
  { k: "shield", n: "Shield", e: "🛡️", d: "Blocks the next monster hit", p: 50, c: "coins" },
  { k: "double", n: "Double Strike", e: "💥", d: "Next correct answer deals 2× damage", p: 60, c: "coins" },
  { k: "heal", n: "Healing Potion", e: "🧪", d: "Restore 40 HP", p: 5, c: "gems" },
  { k: "skip", n: "Skip Scroll", e: "📜", d: "Swap the question, no penalty", p: 3, c: "gems" },
];
const BLD: any = {
  house: { n: "House", e: "🏠", cost: { brick: 4, wood: 3, paint: 2 }, pop: 4, inc: 2, hap: 0 },
  tank: { n: "Water Tank", e: "🛢️", cost: { concrete: 4, steel: 2 }, pop: 0, inc: 1, hap: 2 },
  silo: { n: "Grain Silo", e: "🌾", cost: { concrete: 3, steel: 3 }, pop: 0, inc: 4, hap: 0 },
  dome: { n: "Observatory", e: "🔭", cost: { glass: 5, steel: 3 }, pop: 0, inc: 3, hap: 6 },
  pyramid: { n: "Pyramid Museum", e: "🔺", cost: { brick: 8, glass: 2 }, pop: 0, inc: 6, hap: 8 },
  park: { n: "Park", e: "🌳", cost: { wood: 3, paint: 1 }, pop: 0, inc: 0, hap: 10 },
};
const RES: any = { brick: ["🧱", "Bricks", 8], concrete: ["⬜", "Concrete", 12], paint: ["🎨", "Paint", 10], glass: ["🪟", "Glass", 15], steel: ["🔩", "Steel", 18], wood: ["🪵", "Wood", 6] };
const AVP: any = { hair3: 30, hair4: 30, acc1: 20, acc2: 30, acc3: 60, shirt5: 15, shirt6: 15, shirt7: 15, face2: 20, face3: 20 };
const SKIN = ["#FDE0C8", "#F5C9A0", "#E0A878", "#C68642", "#8D5524", "#5C3A1E"];
const HAIRC = ["#1F1B16", "#5A3A22", "#B5651D", "#E8C547", "#C0392B", "#6D28D9"];
const SHIRT = ["#1E88E5", "#2E7D32", "#F59E0B", "#D32F2F", "#6D28D9", "#0E7C86", "#FF6B2B", "#EC4899"];
const T: any = {
  en: { quests: "Quests", practice: "Practice", duels: "Duels", city: "City", pi: "Pi", profile: "Profile", more: "More", lab: "Lab" },
  hi: { quests: "क्वेस्ट", practice: "अभ्यास", duels: "द्वंद्व", city: "शहर", pi: "पाई", profile: "प्रोफ़ाइल", more: "और", lab: "प्रयोगशाला" },
};

const DEF: any = {
  name: "", code: "", acct: false, xp: 0, coins: 120, gems: 20, streak: 0, lastDay: null,
  key: "", model: MODELS[0], prov: "gemini", gUrl: "http://localhost:11434", gModel: "gemma3",
  stats: {}, stage: 0, stars: {}, lessons: {}, inv: { fifty: 2, heal: 1 }, hpUp: 0, lb: [], best: 0, dBest: 0, wins: 0, trophies: 0,
  av: { skin: 1, hair: 1, hairC: 1, shirt: 0, acc: 0, face: 0, own: [] },
  city: { tiles: {}, bp: [], res: { brick: 6, wood: 4, paint: 3, concrete: 4, glass: 2, steel: 2 }, likes: 0, visitors: 0, last: 0, done: 0, f: 0, v: 0 },
  miss: [], dq: { d: "", ans: 0, ok: 0, stg: 0, duel: 0, cont: 0, floor: 0, cl: {} }, pz: { d: "", q: null, done: false, pick: null }, spd: 0,
  lab: { pet: { sp: "", t: 0, fed: 0, nm: "Buddy", gift: "" }, boss: { d: "", x: 0, cl: false }, hi: {} }, outfits: [], dlb: [], theme: 0, lg: { d: "", n: 0 }, fc: 0,
  chat: [], notes: [], lang: "en", cb: false, rm: false, dys: false,
};

/* ============================== HELPERS ============================== */
const rnd = Math.random;
const ri = (a: number, b: number) => Math.floor(rnd() * (b - a + 1)) + a;
const pk = (a: any[]) => a[Math.floor(rnd() * a.length)];
const sh = (a: any[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const fm = (x: number) => String(Math.round(x * 1000) / 1000);
const sg = (n: number) => (n < 0 ? `− ${-n}` : `+ ${n}`);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayGap = (a: string, b: string) => { const f = (x: string) => { const [y, m, d] = x.split("-").map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((f(b) - f(a)) / 864e5); };
const accOf = (s: any) => { let c = 0, t = 0; for (const k in s.stats) { c += s.stats[k].c; t += s.stats[k].t; } return t ? c / t : 0.5; };
const msOf = (s: any) => { let m = 0, t = 0; for (const k in s.stats) { m += s.stats[k].ms * s.stats[k].t; t += s.stats[k].t; } return t ? m / t : 9000; };
const hasAI = (s: any) => s.prov === "gemma" || !!String(s.key).trim();
const evalNum = (t: string) => { try { const v = Number(math.evaluate(String(t).replace(/π/g, "pi").replace(/×/g, "*").replace(/÷/g, "/").replace(/,/g, ""))); return isFinite(v) ? v : NaN; } catch { return NaN; } };
function gain(up: any, xp = 0, coins = 0, gems = 0) {
  up((x: any) => { const t = today(); let st = x.streak, ld = x.lastDay; if (ld !== t) { st = ld && dayGap(ld, t) === 1 ? st + 1 : 1; ld = t; } return { xp: x.xp + xp, coins: x.coins + coins, gems: x.gems + gems, streak: st, lastDay: ld }; });
}
const dq0 = (x: any) => (x.dq && x.dq.d === today() ? x.dq : { d: today(), ans: 0, ok: 0, stg: 0, duel: 0, cont: 0, floor: 0, cl: {} });
function bump(up: any, k: string) { up((x: any) => { const d = dq0(x); return { dq: { ...d, [k]: (d[k] || 0) + 1 } }; }); }
function rec(up: any, kind: string, ok: boolean, ms: number, q?: any) {
  up((x: any) => { const d = dq0(x), o = x.stats[kind] || { c: 0, t: 0, ms: 0 }, miss = q && !ok ? [q, ...(x.miss || []).filter((m: any) => m.q !== q.q)].slice(0, 30) : x.miss || []; return { miss, dq: { ...d, ans: d.ans + 1, ok: d.ok + (ok ? 1 : 0) }, stats: { ...x.stats, [kind]: { c: o.c + (ok ? 1 : 0), t: o.t + 1, ms: Math.round((o.ms * o.t + ms) / (o.t + 1)) } } }; });
}
const syncPayload = (s: any) => { const { lessons, chat, ...r } = s; return r; };
async function api(path: string, body: any) {
  if (!SERVER_URL) return null;
  try { const r = await fetch(SERVER_URL + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return await r.json(); } catch { return null; }
}
const mkCode = () => { const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; const g = () => Array.from({ length: 4 }, () => A[Math.floor(rnd() * A.length)]).join(""); return `MQ-${g()}-${g()}-${g()}`; };

/* ======================= LOCAL QUESTION GENERATORS ======================= */
function mk(q: string, ans: string, wr: string[], why: string, topic: string): Q {
  const w = [...new Set(wr.filter((x) => x !== ans))];
  const n = Number(ans); let k = 1;
  while (w.length < 3) {
    const c = ans.trim() !== "" && isFinite(n) ? fm(n + (k % 2 ? k : -k) * (Math.abs(n) > 20 ? Math.ceil(Math.abs(n) / 10) : 1)) : ans + " " + "′".repeat(k);
    if (c !== ans && !w.includes(c)) w.push(c); k++;
  }
  const o = sh([ans, ...w.slice(0, 3)]);
  return { q, opts: o, a: o.indexOf(ans), why, topic, src: "local" };
}
const nm = (q: string, n: number, why: string, topic: string) => { const s = Math.max(1, Math.round(Math.abs(n) * 0.1)); return mk(q, fm(n), [fm(n + s), fm(n - s), fm(n + 2 * s), fm(n * 2), fm(-n)], why, topic); };
const GEN: Record<string, (d: number) => Q> = {
  arith: (d) => {
    const m = [9, 50, 200, 999][d], a = ri(2, m), b = ri(2, m), o = pk(["+", "−", "×", "÷"]);
    if (o === "+") return nm(`${a} + ${b} = ?`, a + b, `${a} + ${b} = ${a + b}.`, "arith");
    if (o === "−") return nm(`${a} − ${b} = ?`, a - b, `${a} − ${b} = ${a - b}.`, "arith");
    if (o === "×") { const x = ri(2, [9, 15, 25, 40][d]); return nm(`${a} × ${x} = ?`, a * x, `${a} × ${x} = ${a * x}.`, "arith"); }
    const x = ri(2, [9, 12, 15, 25][d]), y = ri(2, [9, 20, 40, 90][d]); return nm(`${x * y} ÷ ${x} = ?`, y, `${x * y} ÷ ${x} = ${y}.`, "arith");
  },
  frac: () => {
    const b = pk([2, 3, 4, 5, 6, 8]), c = pk([2, 3, 4, 5, 6, 8, 10]), a = ri(1, b - 1), e = ri(1, c - 1), L = (b * c) / gcd(b, c), n = a * (L / b) + e * (L / c), g = gcd(n, L), ans = `${n / g}/${L / g}`;
    return mk(`${a}/${b} + ${e}/${c} = ?`, ans, [`${a + e}/${b + c}`, `${n}/${L * 2}`, `${a * e}/${b * c}`, `${n / g + 1}/${L / g}`], `Common denominator ${L}: ${a * (L / b)}/${L} + ${e * (L / c)}/${L} = ${n}/${L} = ${ans}.`, "frac");
  },
  pct: (d) => { const p = pk([5, 10, 12, 15, 20, 25, 30, 40, 50, 60, 75]), b = ri(1, [5, 10, 25, 50][d]) * 20; return nm(`What is ${p}% of ${b}?`, (p * b) / 100, `${p}% of ${b} = ${p}/100 × ${b} = ${(p * b) / 100}.`, "pct"); },
  ratio: (d) => { const a = ri(1, 5), b = ri(a + 1, 9), k = ri(2, [5, 9, 15, 25][d]); return nm(`Two numbers are in ratio ${a}:${b} and add up to ${(a + b) * k}. What is the smaller number?`, a * k, `Total parts = ${a + b}; one part = ${k}; smaller = ${a} × ${k} = ${a * k}.`, "ratio"); },
  order: (d) => { const a = ri(2, 9), b = ri(2, 9), c = ri(2, 9), e = ri(1, 9); return d < 2 ? nm(`${a} + ${b} × ${c} − ${e} = ?`, a + b * c - e, `Multiply first: ${b}×${c}=${b * c}; then ${a}+${b * c}−${e} = ${a + b * c - e}.`, "order") : nm(`(${a} + ${b}) × ${c} − ${e}² = ?`, (a + b) * c - e * e, `Brackets ${a + b}; × ${c} = ${(a + b) * c}; minus ${e}² = ${e * e}.`, "order"); },
  neg: () => { const a = ri(-9, 9), b = ri(1, 12), c = ri(1, 12); return nm(`${a} − (−${b}) + (−${c}) = ?`, a + b - c, `Subtracting a negative adds: ${a} + ${b} − ${c} = ${a + b - c}.`, "neg"); },
  exp: () => { const t = ri(0, 2); if (t === 0) { const x = ri(3, 15); return nm(`${x}² = ?`, x * x, `${x} × ${x} = ${x * x}.`, "exp"); } if (t === 1) { const x = ri(3, 20); return nm(`√${x * x} = ?`, x, `${x}² = ${x * x}, so the root is ${x}.`, "exp"); } const n = ri(3, 10); return nm(`2^${n} = ?`, 2 ** n, `Double ${n} times: ${2 ** n}.`, "exp"); },
  prime: () => { const g = ri(2, 12), [p, q] = sh([2, 3, 5, 7]).slice(0, 2), lcm = ri(0, 1); return lcm ? nm(`LCM of ${g * p} and ${g * q} = ?`, g * p * q, `Common factor ${g}, so LCM = ${g}×${p}×${q} = ${g * p * q}.`, "prime") : nm(`GCD of ${g * p} and ${g * q} = ?`, g, `${g * p} = ${g}×${p}, ${g * q} = ${g}×${q}; coprime parts, so GCD = ${g}.`, "prime"); },
  lin: () => { const x = ri(-9, 12), a = ri(2, 9), b = ri(-20, 20), c = a * x + b; return nm(`${a}x ${sg(b)} = ${c}. Find x.`, x, `Subtract ${b}: ${a}x = ${c - b}; divide by ${a}: x = ${x}.`, "lin"); },
  ineq: () => { const x = ri(-6, 9), a = ri(2, 7), b = ri(-10, 10), c = a * x + b; return mk(`Solve: ${a}x ${sg(b)} > ${c}`, `x > ${x}`, [`x < ${x}`, `x ≥ ${x}`, `x > ${-x}`], `${a}x > ${c - b}, divide by positive ${a}: x > ${x}.`, "ineq"); },
  quad: () => { let p = 0, q = 0; while (!p || !q || p === q || p + q === 0) { p = ri(-7, 8); q = ri(-7, 8); } const [lo, hi] = [Math.min(p, q), Math.max(p, q)]; return mk(`Solve x² ${sg(-(p + q))}x ${sg(p * q)} = 0`, `x = ${lo} or x = ${hi}`, [`x = ${-lo} or x = ${-hi}`, `x = ${lo} or x = ${-hi}`, `x = ${-lo} or x = ${hi}`], `Factor as (x − ${p})(x − ${q}) = 0, so x = ${lo} or ${hi}.`, "quad"); },
  pyth: () => { const [a, b, c] = pk([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29]]), k = ri(1, 4), leg = ri(0, 1); return leg ? nm(`A right triangle has hypotenuse ${c * k} and one leg ${a * k}. Find the other leg.`, b * k, `${c * k}² − ${a * k}² = ${(b * k) ** 2}, so the leg is ${b * k}.`, "pyth") : nm(`A right triangle has legs ${a * k} and ${b * k}. Find the hypotenuse.`, c * k, `√(${a * k}² + ${b * k}²) = ${c * k}.`, "pyth"); },
  area: (d) => { const a = ri(3, 15), b = ri(3, 15), c = ri(2, 12); if (d === 0) return nm(`Area of a ${a} by ${b} rectangle?`, a * b, `${a} × ${b} = ${a * b}.`, "area"); if (d === 1) return nm(`Area of a triangle with base ${a * 2} and height ${b}?`, a * b, `½ × ${a * 2} × ${b} = ${a * b}.`, "area"); if (d === 2) return nm(`Area of a trapezoid with parallel sides ${a} and ${b}, height ${c * 2}?`, (a + b) * c, `½(${a}+${b}) × ${c * 2} = ${(a + b) * c}.`, "area"); return nm(`A ${a}×${b} rectangle has a right triangle (base ${b}, height ${c * 2}) attached on one ${b}-side. Total area?`, a * b + b * c, `${a * b} + ½×${b}×${c * 2} = ${a * b + b * c}.`, "area"); },
  circ: () => { const r = ri(2, 12), t = ri(0, 1); return t ? mk(`Circumference of a circle with radius ${r}?`, `${2 * r}π`, [`${r}π`, `${r * r}π`, `${4 * r}π`], `C = 2πr = ${2 * r}π.`, "circ") : mk(`Area of a circle with radius ${r}?`, `${r * r}π`, [`${2 * r}π`, `${r}π`, `${2 * r * r}π`], `A = πr² = ${r * r}π.`, "circ"); },
  sa: (d) => { if (d < 2) { const l = ri(3, 12), w = ri(2, 10), h = ri(2, 10); return nm(`Total surface area of a ${l}×${w}×${h} box?`, 2 * (l * w + l * h + w * h), `2(lw+lh+wh) = 2(${l * w}+${l * h}+${w * h}) = ${2 * (l * w + l * h + w * h)}.`, "sa"); } const r = ri(2, 9), h = ri(3, 12); return mk(`Total surface area of a cylinder, radius ${r}, height ${h}?`, `${2 * r * (r + h)}π`, [`${r * r * h}π`, `${2 * r * h}π`, `${r * (r + h)}π`], `2πr(r+h) = 2π·${r}·${r + h} = ${2 * r * (r + h)}π.`, "sa"); },
  vol: (d) => { const t = ri(0, d > 1 ? 3 : 1); if (t === 0) { const r = ri(2, 12), h = ri(3, 20); return mk(`Volume of a cylinder with radius ${r}, height ${h}?`, `${r * r * h}π`, [`${2 * r * h}π`, `${r * h}π`, `${r * r * h * 2}π`], `V = πr²h = ${r * r * h}π.`, "vol"); } if (t === 1) { const l = ri(2, 12), w = ri(2, 12), h = ri(2, 12); return nm(`Volume of a ${l}×${w}×${h} box?`, l * w * h, `lwh = ${l * w * h}.`, "vol"); } if (t === 2) { const r = ri(2, 9), h = ri(1, 6) * 3; return mk(`Volume of a cone with radius ${r}, height ${h}?`, `${(r * r * h) / 3}π`, [`${r * r * h}π`, `${(r * h) / 3}π`, `${(2 * r * r * h) / 3}π`], `V = ⅓πr²h = ${(r * r * h) / 3}π.`, "vol"); } const r = ri(1, 5) * 3; return mk(`Volume of a sphere with radius ${r}?`, `${(4 * r ** 3) / 3}π`, [`${(r ** 3) / 3}π`, `${4 * r * r}π`, `${(2 * r ** 3) / 3}π`], `V = 4/3 πr³ = ${(4 * r ** 3) / 3}π.`, "vol"); },
  trig: () => { const a = pk([30, 45, 60]), f = pk(["sin", "cos", "tan"]); const T2: any = { sin: { 30: "1/2", 45: "√2/2", 60: "√3/2" }, cos: { 30: "√3/2", 45: "√2/2", 60: "1/2" }, tan: { 30: "√3/3", 45: "1", 60: "√3" } }; return mk(`${f} ${a}° = ?`, T2[f][a], ["1/2", "√2/2", "√3/2", "1", "√3", "√3/3"], `Special-angle value: ${f} ${a}° = ${T2[f][a]}.`, "trig"); },
  stat: () => { const m = ri(5, 30), dv = [ri(-4, 4), ri(-4, 4), ri(-4, 4), ri(-4, 4)]; const xs = [...dv.map((v) => m + v), m - dv.reduce((a, b) => a + b, 0)]; return nm(`Mean of ${xs.join(", ")}?`, m, `Sum = ${xs.reduce((a, b) => a + b, 0)}; ÷5 = ${m}.`, "stat"); },
  comb: () => { const n = ri(5, 9), k = ri(2, 3); let c = 1; for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1); return nm(`How many ways to choose ${k} items from ${n}?`, c, `C(${n},${k}) = ${c}.`, "comb"); },
  prob: () => { const r = ri(1, 7), b = ri(1, 7), g = gcd(r, r + b); return mk(`A bag has ${r} red and ${b} blue marbles. P(red)?`, `${r / g}/${(r + b) / g}`, [`${b}/${r + b}`, `${r}/${b}`, `${r / g + 1}/${(r + b) / g}`], `Favourable ${r} out of ${r + b} total = ${r / g}/${(r + b) / g}.`, "prob"); },
  seq: (d) => { const a = ri(1, 9), df = ri(2, 7), n = ri(6, 14); return d < 2 ? nm(`Arithmetic sequence: first term ${a}, common difference ${df}. Find term ${n}.`, a + (n - 1) * df, `a + (n−1)d = ${a} + ${n - 1}×${df} = ${a + (n - 1) * df}.`, "seq") : nm(`Sum of the first ${n} terms with first term ${a}, difference ${df}?`, (n * (2 * a + (n - 1) * df)) / 2, `S = n/2 (2a + (n−1)d) = ${(n * (2 * a + (n - 1) * df)) / 2}.`, "seq"); },
  deriv: (d) => { const a = ri(2, 8), n = ri(2, 6); const f = (x: number, y: number) => `${x}x${y === 1 ? "" : "^" + y}`; if (d < 2) return mk(`d/dx of ${a}x^${n} = ?`, f(a * n, n - 1), [f(a, n - 1), f(a * n, n), f(a * (n - 1), n - 1), f(a * n, n + 1)], `Power rule: bring down ${n}, reduce the exponent: ${f(a * n, n - 1)}.`, "deriv"); const c = ri(1, 3); return nm(`If f(x) = ${a}x^${n}, find f′(${c}).`, a * n * c ** (n - 1), `f′(x) = ${a * n}x^${n - 1}; at x=${c}: ${a * n * c ** (n - 1)}.`, "deriv"); },
  integ: () => { const n = ri(1, 5), k = ri(1, 6), a = k * (n + 1), f = (x: number, y: number) => `${x === 1 ? "" : x}x^${y} + C`; return mk(`∫ ${a}x^${n} dx = ?`, f(k, n + 1), [f(a * n, n - 1), f(k, n), f(a, n + 1), f(k + 1, n + 1)], `Raise the power to ${n + 1} and divide by it: ${a}/${n + 1} = ${k}.`, "integ"); },
  limit: () => { const a = ri(1, 9); return mk(`lim x→${a} of (x² − ${a * a})/(x − ${a}) = ?`, `${2 * a}`, [`${a}`, `0`, `${a * a}`, "does not exist"], `Factor: (x−${a})(x+${a})/(x−${a}) = x+${a} → ${2 * a}.`, "limit"); },
  vec: () => { const [a, b, c, d] = [ri(-5, 6), ri(-5, 6), ri(-5, 6), ri(-5, 6)]; return nm(`Dot product of (${a}, ${b}) and (${c}, ${d})?`, a * c + b * d, `${a}·${c} + ${b}·${d} = ${a * c + b * d}.`, "vec"); },
  mat: () => { const [a, b, c, d] = [ri(-4, 7), ri(-4, 7), ri(-4, 7), ri(-4, 7)]; return nm(`Determinant of [[${a}, ${b}], [${c}, ${d}]]?`, a * d - b * c, `ad − bc = ${a * d} − ${b * c} = ${a * d - b * c}.`, "mat"); },
};
function localQ(kind: string, d: number): Q { const q = (GEN[ALIAS[kind] || kind] || GEN.arith)(d); return { ...q, topic: kind }; }

/* ============================== AI CLIENT ============================== */
async function llm(s: any, msgs: { r: string; t: string }[], o: { sys?: string; json?: boolean; max?: number; temp?: number } = {}): Promise<string> {
  if (s.prov === "gemma") {
    const r = await fetch(`${String(s.gUrl).replace(/\/$/, "")}/api/chat`, { method: "POST", body: JSON.stringify({ model: s.gModel, stream: false, format: o.json ? "json" : undefined, messages: [...(o.sys ? [{ role: "system", content: o.sys }] : []), ...msgs.map((m) => ({ role: m.r === "u" ? "user" : "assistant", content: m.t }))] }) });
    if (!r.ok) throw new Error("GEMMA" + r.status);
    return (await r.json()).message?.content || "";
  }
  if (!String(s.key).trim()) throw new Error("NOKEY");
  const body = { ...(o.sys ? { systemInstruction: { parts: [{ text: o.sys }] } } : {}), contents: msgs.map((m) => ({ role: m.r === "u" ? "user" : "model", parts: [{ text: m.t }] })), generationConfig: { temperature: o.temp ?? 0.7, maxOutputTokens: o.max ?? 2048, ...(o.json ? { responseMimeType: "application/json" } : {}) } };
  let last: any = new Error("FAIL");
  for (const m of [...new Set([s.model, ...MODELS].filter(Boolean))]) {
    for (let t = 0; t < 2; t++) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": String(s.key).trim() }, body: JSON.stringify(body) });
        if (r.status === 404) { last = new Error("MODEL"); break; }
        if (r.status === 400 || r.status === 401 || r.status === 403) throw new Error("KEY" + r.status);
        if (r.status === 429 || r.status >= 500) { last = new Error("RATE"); await new Promise((z) => setTimeout(z, 1200 * (t + 1))); continue; }
        if (!r.ok) throw new Error("HTTP" + r.status);
        const j = await r.json();
        const txt = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
        if (!txt) throw new Error("EMPTY");
        return txt;
      } catch (e: any) {
        if (String(e.message).startsWith("KEY")) throw e;
        if (e.name === "TypeError") throw new Error("NET");
        last = e; if (e.message === "EMPTY") break;
      }
    }
  }
  throw last;
}
function errText(e: any) {
  const m = String(e?.message || e);
  if (m === "NOKEY") return "Add your Gemini API key in Profile (or switch to a local Gemma server).";
  if (m.startsWith("KEY")) return "Gemini rejected the key. Check that it is copied fully and enabled in Google AI Studio.";
  if (m === "RATE") return "The free tier is rate-limited right now. Wait a minute and try again.";
  if (m === "NET") return "Can't reach the AI service (offline, blocked, or the local Gemma server isn't running).";
  if (m === "MODEL") return "That model name wasn't found. Change the model name in Profile.";
  if (m.startsWith("GEMMA")) return "The local Gemma server answered with an error. Is the model name right?";
  return "Something went wrong (" + m + ").";
}
function cleanQ(x: any, topic: string): Q | null {
  if (!x || typeof x.q !== "string" || !Array.isArray(x.opts) || x.opts.length !== 4) return null;
  const opts = x.opts.map((o: any) => String(o));
  if (new Set(opts).size < 4) return null;
  let a = Number(x.a); if (!Number.isInteger(a) || a < 0 || a > 3) a = -1;
  let v = false;
  if (typeof x.expr === "string" && x.expr.trim()) {
    const val = evalNum(x.expr), ns = opts.map((o: string) => Number(o.replace(/,/g, "").trim()));
    if (isFinite(val) && ns.every((n: number) => isFinite(n))) {
      const hit = ns.map((n: number, i: number) => (Math.abs(n - val) <= 1e-6 + Math.abs(val) * 1e-3 ? i : -1)).filter((i: number) => i >= 0);
      if (hit.length !== 1) return null;
      a = hit[0]; v = true;
    }
  }
  if (a < 0) return null;
  return { q: x.q, opts, a, why: String(x.why || ""), topic, v, src: "ai" };
}
async function genQs(s: any, title: string, kind: string, d: number, n: number): Promise<Q[]> {
  const loc = () => Array.from({ length: n }, () => localQ(kind, d));
  if (!hasAI(s)) return loc();
  try {
    const lv = ["school basics", "solid school level", "challenging, multi-step, exam level", "very hard: olympiad / university level, multi-step"][d];
    const txt = await llm(s, [{ r: "u", t: `Create ${n + 2} multiple-choice math questions on "${title}". Level: ${lv}. Vary the numbers and contexts; make wrong options plausible mistakes. Return ONLY a JSON array: [{"q":"question in plain unicode math (x², √, π)","opts":["A","B","C","D"],"a":0,"expr":"mathjs expression for the numeric answer or empty string","why":"2-3 sentence worked explanation"}]. Exactly 4 distinct options, exactly one correct, "a" is its 0-based index. If the answer is a plain number, options must be plain numbers only (no units).` }], { json: true, max: 4096, temp: 0.9 });
    const m = /\[[\s\S]*\]/.exec(txt), arr = JSON.parse(m ? m[0] : txt);
    const out = (Array.isArray(arr) ? arr : []).map((x: any) => cleanQ(x, kind)).filter(Boolean) as Q[];
    while (out.length < n) out.push(localQ(kind, d));
    return out.slice(0, n);
  } catch { return loc(); }
}
async function genLesson(s: any, title: string, realm: string): Promise<{ t: string; ok: boolean }> {
  const fb = `## ${title}\nAI lessons need a Gemini API key (Profile) or a local Gemma server.\n\nUntil then, try the 5 questions — every answer comes with a worked explanation.`;
  if (!hasAI(s)) return { t: fb, ok: false };
  try {
    const t = await llm(s, [{ r: "u", t: `Teach "${title}" (from the "${realm}" part of a maths course) as a friendly, detailed lesson. Use markdown: ## headings, **bold**, - bullets. Sections: ## Big idea (intuition), ## Key rules & formulas (plain unicode math), ## Worked example 1, ## Worked example 2 (harder), ## Common mistakes, ## Quick recap. About 400-500 words. No LaTeX.` }], { max: 2048, temp: 0.6 });
    return { t, ok: true };
  } catch (e) { return { t: fb + "\n\n_" + errText(e) + "_", ok: false }; }
}

/* ============================== UI KIT ============================== */
const Ctx = React.createContext<any>(null);
const useC = () => React.useContext(Ctx);
const MONO = Platform.OS === "ios" ? "Menlo" : "monospace";

function Tx({ style, ...p }: any) { const { P, dys } = useC(); return <Text {...p} style={[{ color: P.ink, fontSize: 14 }, dys && { letterSpacing: 0.7, lineHeight: 22 }, style]} />; }
function Btn({ l, onPress, c = "pri", dis, sm, style }: any) {
  const { P, rm } = useC(); const sc = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(sc, { toValue: v, useNativeDriver: ND, speed: 40, bounciness: 6 }).start();
  return (
    <Pressable disabled={dis} onPress={onPress} onPressIn={() => !rm && to(0.95)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={l}>
      <Animated.View style={[{ backgroundColor: dis ? "#CBD2D9" : P[c], borderBottomColor: dis ? "#9AA5B1" : P[c + "D"], borderBottomWidth: 4, borderRadius: 14, paddingVertical: sm ? 7 : 11, paddingHorizontal: sm ? 12 : 18, alignItems: "center", transform: [{ scale: sc }] }, style]}>
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: sm ? 12 : 14 }}>{l}</Text>
      </Animated.View>
    </Pressable>
  );
}
function Chip({ l, on, onPress, style }: any) {
  const { P, rm } = useC(); const sc = useRef(new Animated.Value(1)).current, pop = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { if (rm) return; Animated.spring(pop, { toValue: on ? 1 : 0, useNativeDriver: ND, friction: 4, tension: 140 }).start(); }, [on]);
  const to = (v: number) => !rm && Animated.spring(sc, { toValue: v, useNativeDriver: ND, speed: 50, bounciness: 8 }).start();
  const web: any = Platform.OS === "web" ? { transitionProperty: "background-color,border-color", transitionDuration: "220ms", cursor: "pointer" } : {};
  return (<Pressable onPress={onPress} onPressIn={() => to(0.92)} onPressOut={() => to(1)}><Animated.View style={[{ paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, borderWidth: 1.5, borderColor: on ? P.priD : P.line, backgroundColor: on ? P.pri : P.alt, transform: [{ scale: Animated.multiply(sc, pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] })) }] }, web, style]}><Text style={{ fontSize: 12, fontWeight: "700", color: on ? "#fff" : P.ink }}>{l}</Text></Animated.View></Pressable>);
}
function Card({ children, style }: any) {
  const { P, rm } = useC(); const v = useRef(new Animated.Value(rm ? 1 : 0)).current;
  useEffect(() => { if (!rm) Animated.timing(v, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start(); }, []);
  const web: any = Platform.OS === "web" ? { boxShadow: "0 2px 12px rgba(20,30,50,.07)", transitionProperty: "box-shadow,border-color", transitionDuration: "250ms" } : { elevation: 1 };
  return <Animated.View style={[{ backgroundColor: P.card, borderColor: P.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] }) }] }, web, style]}>{children}</Animated.View>;
}
function Fade({ children, d = 0, style }: any) {
  const { rm } = useC(); const v = useRef(new Animated.Value(rm ? 1 : 0)).current;
  useEffect(() => { if (!rm) Animated.timing(v, { toValue: 1, duration: 320, delay: d, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start(); }, []);
  return <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }, style]}>{children}</Animated.View>;
}
function Bar({ v, c = "pri", h = 10 }: any) {
  const { P, rm } = useC(); const a = useRef(new Animated.Value(v)).current;
  useEffect(() => { Animated.timing(a, { toValue: clamp(v, 0, 1), duration: rm ? 0 : 300, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [v]);
  return (<View style={{ height: h, borderRadius: h, backgroundColor: P.alt, overflow: "hidden" }}><Animated.View style={{ height: h, borderRadius: h, backgroundColor: P[c], width: a.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }} /></View>);
}
const Hearts = ({ n, max = 5 }: any) => <Text style={{ fontSize: 16 }}>{Array.from({ length: max }, (_, i) => (i < n ? "❤️" : "🖤")).join("")}</Text>;
function Spin({ t }: any) { const { P } = useC(); return (<View style={{ alignItems: "center", gap: 8, padding: 18 }}><ActivityIndicator color={P.pri} /><Tx style={{ color: P.mute }}>{t}</Tx></View>); }
function Dots() {
  const { P } = useC(); const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { const l = Animated.loop(Animated.timing(v, { toValue: 3, duration: 1100, easing: Easing.linear, useNativeDriver: false })); l.start(); return () => l.stop(); }, []);
  return (<View style={{ flexDirection: "row", gap: 5, padding: 4 }}>{[0, 1, 2].map((i) => <Animated.View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: P.mute, opacity: v.interpolate({ inputRange: [i, i + 0.5, i + 1, 3], outputRange: [0.3, 1, 0.3, 0.3], extrapolate: "clamp" }) }} />)}</View>);
}

function inl(t: string, P: any) {
  return t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) => p.length > 4 && p.startsWith("**") && p.endsWith("**") ? <Text key={i} style={{ fontWeight: "800" }}>{p.slice(2, -2)}</Text> : p.length > 2 && p.startsWith("`") && p.endsWith("`") ? <Text key={i} style={{ fontFamily: MONO, backgroundColor: P.alt }}>{p.slice(1, -1)}</Text> : p);
}
function Md({ t, st }: any) {
  const { P } = useC(); let code = false;
  return (
    <View style={{ gap: 4 }}>
      {String(t).split("\n").map((l, i) => {
        if (l.trim().startsWith("```")) { code = !code; return null; }
        if (code) return <Text key={i} style={{ fontFamily: MONO, fontSize: 12, backgroundColor: P.alt, color: P.ink, padding: 2 }}>{l}</Text>;
        const h = /^#{1,4}\s+(.*)/.exec(l), b = /^\s*([-*•]|\d+[.)])\s+(.*)/.exec(l);
        if (h) return <Tx key={i} style={[{ fontWeight: "800", fontSize: 16, marginTop: 8 }, st]}>{inl(h[1], P)}</Tx>;
        if (b) return <View key={i} style={{ flexDirection: "row", gap: 6, paddingLeft: 4 }}><Tx style={st}>{/^\d/.test(b[1]) ? b[1] : "•"}</Tx><Tx style={[{ flex: 1 }, st]}>{inl(b[2], P)}</Tx></View>;
        if (!l.trim()) return <View key={i} style={{ height: 4 }} />;
        return <Tx key={i} style={st}>{inl(l, P)}</Tx>;
      })}
    </View>
  );
}
function Typer({ t, go, onTick }: any) {
  const { rm } = useC(); const [n, setN] = useState(go && !rm ? 0 : t.length);
  useEffect(() => {
    if (!go || rm) { setN(t.length); return; }
    const id = setInterval(() => setN((x: number) => { const y = Math.min(t.length, x + 4); if (y >= t.length) clearInterval(id); return y; }), 16);
    return () => clearInterval(id);
  }, [t]);
  useEffect(() => { onTick && onTick(); }, [n]);
  return <Pressable onPress={() => setN(t.length)}><Md t={t.slice(0, n)} /></Pressable>;
}

/* ====================== ISOMETRIC 3D CITY RENDERER (web canvas) ====================== */
function drawCity(cv: any, tiles: any, sel: any, N: number, hw: number, HEAD: number) {
  const g = cv.getContext("2d"); if (!g) return;
  const hh = hw / 2, ox = cv.width / 2;
  g.clearRect(0, 0, cv.width, cv.height);
  const poly = (pts: number[][], fill: string, stroke?: string) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); } };
  for (let s = 0; s < 2 * N - 1; s++) for (let x = 0; x < N; x++) {
    const y = s - x; if (y < 0 || y >= N) continue;
    const sx = ox + (x - y) * hw, sy = HEAD + (x + y) * hh, key = x + "," + y;
    poly([[sx, sy], [sx + hw, sy + hh], [sx, sy + 2 * hh], [sx - hw, sy + hh]], (x + y) % 2 ? "#B7DE9B" : "#AAD58C", sel === key ? "#ffffff" : undefined);
    const b = tiles[key]; if (b) drawB(g, b, sx, sy + hh, hw * 0.74, poly);
  }
}
function drawB(g: any, b: any, cx: number, cy: number, r: number, poly: any) {
  const d = b.d, rh = r / 2, H = (v: number, k: number) => Math.max(18, Math.min(88, v * k));
  const box = (h: number, t: string, l: string, rr: string) => { poly([[cx - r, cy - h], [cx, cy + rh - h], [cx, cy + rh], [cx - r, cy]], l); poly([[cx + r, cy - h], [cx, cy + rh - h], [cx, cy + rh], [cx + r, cy]], rr); poly([[cx, cy - rh - h], [cx + r, cy - h], [cx, cy + rh - h], [cx - r, cy - h]], t); };
  const cyl = (h: number, rad: number, c: string, top: string, y0 = 0) => { g.fillStyle = c; g.fillRect(cx - rad, cy - y0 - h, 2 * rad, h); g.beginPath(); g.ellipse(cx, cy - y0, rad, rad / 2, 0, 0, Math.PI); g.fill(); g.beginPath(); g.ellipse(cx, cy - y0 - h, rad, rad / 2, 0, 0, 2 * Math.PI); g.fillStyle = top; g.fill(); };
  const cone = (h: number, rad: number, c: string, y0: number) => { g.fillStyle = c; g.beginPath(); g.moveTo(cx - rad, cy - y0); g.lineTo(cx, cy - y0 - h); g.lineTo(cx + rad, cy - y0); g.closePath(); g.fill(); g.beginPath(); g.ellipse(cx, cy - y0, rad, rad / 2, 0, 0, Math.PI); g.fill(); };
  const pyr = (h: number, c1: string, c2: string, y0: number) => { poly([[cx - r, cy - y0], [cx, cy + rh - y0], [cx, cy - y0 - h]], c1); poly([[cx + r, cy - y0], [cx, cy + rh - y0], [cx, cy - y0 - h]], c2); };
  if (b.t === "house") { const h = H(d[2], 4); box(h, "#F4E3C1", "#E6C98F", "#D9B574"); poly([[cx - r * 0.7, cy - h * 0.55], [cx - r * 0.35, cy - h * 0.4], [cx - r * 0.35, cy - h * 0.1], [cx - r * 0.7, cy - h * 0.25]], "#7FB6E8"); pyr(20, "#B5483A", "#9C3A2F", h); }
  else if (b.t === "tank") cyl(H(d[1], 4), r * 0.85, "#8FA3B8", "#B7C7D8");
  else if (b.t === "silo") { const h = H(d[1], 3); cyl(h, r * 0.7, "#D8C27A", "#EDDDA0"); cone(H(d[2], 3), r * 0.7, "#B8453A", h); }
  else if (b.t === "dome") { cyl(12, r * 0.85, "#9AA0B5", "#B9BED0"); g.fillStyle = "#DDE3F2"; g.beginPath(); g.ellipse(cx, cy - 12, r * 0.85, r * 0.85, 0, Math.PI, 2 * Math.PI); g.fill(); g.fillStyle = "#6B7390"; g.fillRect(cx - 2, cy - 12 - r * 0.85, 4, r * 0.6); }
  else if (b.t === "pyramid") pyr(H(d[1], 3.2), "#E8C26A", "#CFA54B", 0);
  else { for (const [dx, dy] of [[-0.45, -0.1], [0.4, 0.05], [0, 0.28]]) { g.fillStyle = "#8B5A2B"; g.fillRect(cx + dx * r - 2, cy + dy * rh - 10, 4, 10); g.fillStyle = "#2E8B3A"; g.beginPath(); g.arc(cx + dx * r, cy + dy * rh - 16, 11, 0, 2 * Math.PI); g.fill(); } }
}
function CityCanvas({ tiles, sel, onTap, w }: any) {
  const ref = useRef<any>(null), N = 8, hw = w / (2 * N), HEAD = 110, H = Math.round(HEAD + N * hw + 8);
  useEffect(() => { if (ref.current) drawCity(ref.current, tiles, sel, N, hw, HEAD); }, [tiles, sel, w]);
  const click = (e: any) => {
    const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) * (w / r.width), y = (e.clientY - r.top) * (H / r.height);
    const a = (x - w / 2) / hw, b = (y - HEAD) / (hw / 2), gx = Math.floor((a + b) / 2), gy = Math.floor((b - a) / 2);
    if (gx >= 0 && gy >= 0 && gx < N && gy < N) onTap(gx, gy);
  };
  return React.createElement("canvas", { ref, width: w, height: H, onClick: click, style: { width: w, height: H, borderRadius: 16, background: "#9ED7F0", cursor: "pointer" } });
}
function CityGrid({ tiles, sel, onTap }: any) {
  return (<View style={{ flexDirection: "row", flexWrap: "wrap", width: 8 * 38 }}>{Array.from({ length: 64 }, (_, i) => { const x = i % 8, y = Math.floor(i / 8), k = x + "," + y, b = tiles[k]; return (<Pressable key={k} onPress={() => onTap(x, y)} style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center", backgroundColor: sel === k ? "#fff" : (x + y) % 2 ? "#B7DE9B" : "#AAD58C" }}><Text style={{ fontSize: 22 }}>{b ? BLD[b.t].e : ""}</Text></Pressable>); })}</View>);
}

/* ============================== SHARED QUESTION UI ============================== */
function Opts({ q, pick, onPick, hide = [] }: any) {
  const { P } = useC(); const done = pick !== null && pick !== undefined;
  return (
    <View style={{ gap: 8 }}>
      {q.opts.map((o: string, j: number) => {
        if (hide.includes(j)) return null;
        const good = done && j === q.a, bad = done && j === pick && j !== q.a;
        return (<Pressable key={j} disabled={done} onPress={() => onPick(j)} style={{ padding: 13, borderRadius: 14, borderWidth: 2, borderColor: good ? P.ok : bad ? P.bad : P.line, backgroundColor: good ? P.ok + "22" : bad ? P.bad + "22" : P.card }}><Tx style={{ fontWeight: "700" }}>{String.fromCharCode(65 + j)}.  {o}</Tx></Pressable>);
      })}
    </View>
  );
}
function QCard({ q, tag }: any) {
  const { P } = useC();
  return (<Card><View style={{ flexDirection: "row", gap: 6 }}>{tag ? <Tx style={{ fontSize: 11, fontWeight: "800", color: P.pri }}>{tag}</Tx> : null}<Tx style={{ fontSize: 11, fontWeight: "700", color: P.mute }}>{q.src === "ai" ? (q.v ? "✨ AI • answer verified" : "✨ AI-generated") : "📴 offline question"}</Tx></View><Tx style={{ fontSize: 18, fontWeight: "800" }}>{q.q}</Tx></Card>);
}
function Why({ q, ok, go }: any) {
  const { P } = useC();
  return (<Fade><Card style={{ borderColor: ok ? P.ok : P.bad }}><Tx style={{ fontWeight: "800", color: ok ? P.ok : P.bad }}>{ok ? "Correct! 🎉" : "Not quite — answer: " + q.opts[q.a]}</Tx><Md t={q.why || "Check each step carefully."} />{go && <Btn sm c="vio" l="Ask Pi to explain more" onPress={() => go("pi", `Explain this question step by step and why "${q.opts[q.a]}" is correct:\n${q.q}`)} />}</Card></Fade>);
}

/* ============================== QUESTS ============================== */
const ROW = 96, HDR = 120;
const LAY = (() => { let y = 20; const st: number[] = [], hd: number[] = []; STG.forEach((g, i) => { if (i === 0 || STG[i - 1][0] !== g[0]) { hd[g[0]] = y; y += HDR; } st[i] = y; y += ROW; }); return { st, hd, H: y + 80 }; })();

function Stage({ i, close, go }: any) {
  const { s, up, P } = useC(); const [r0, title, kind] = STG[i];
  const [ph, setPh] = useState("learn"), [les, setLes] = useState<string>(s.lessons[i] || ""), [qs, setQs] = useState<Q[] | null>(null), [k, setK] = useState(0), [pick, setPick] = useState<number | null>(null), [good, setGood] = useState(0), t0 = useRef(Date.now());
  useEffect(() => {
    let on = true;
    (async () => {
      const d = Math.min(3, Math.floor(i / 12) + ((s.stars[i] || 0) >= 3 ? 1 : 0));
      const lp = s.lessons[i] ? Promise.resolve({ t: s.lessons[i], ok: true }) : genLesson(s, title, REALMS[r0].n);
      const [l, q] = await Promise.all([lp, genQs(s, title, kind, d, 5)]);
      if (!on) return;
      if (l.ok && !s.lessons[i]) up((z: any) => ({ lessons: { ...z.lessons, [i]: l.t } }));
      setLes(l.t); setQs(q);
    })();
    return () => { on = false; };
  }, []);
  const stars = good >= 5 ? 3 : good >= 4 ? 2 : good >= 3 ? 1 : 0;
  const choose = (j: number) => { if (pick !== null || !qs) return; setPick(j); const ok = j === qs[k].a; rec(up, kind, ok, Date.now() - t0.current, qs[k]); if (ok) setGood((g) => g + 1); };
  const next = () => {
    if (!qs) return;
    if (k + 1 < qs.length) { setK(k + 1); setPick(null); t0.current = Date.now(); return; }
    up((z: any) => ({ stars: { ...z.stars, [i]: Math.max(z.stars[i] || 0, stars) }, stage: stars > 0 && z.stage === i ? i + 1 : z.stage }));
    if (stars > 0) bump(up, "stg");
    if (stars > 0) gain(up, 15 + 10 * stars, 8 * stars, stars === 3 ? 2 : 0);
    setPh("done");
  };
  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12 }}>
        <Pressable onPress={close} accessibilityLabel="Close"><Tx style={{ fontSize: 22 }}>✕</Tx></Pressable>
        <View style={{ flex: 1 }}><Bar c="ok" v={ph === "learn" ? 0 : ph === "done" ? 1 : (k + (pick !== null ? 1 : 0)) / 5} /></View>
        <Tx style={{ fontWeight: "800", color: REALMS[r0].a }}>{REALMS[r0].e}</Tx>
      </View>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" }}>
        {ph === "learn" && (<Fade><Card><Tx style={{ fontSize: 20, fontWeight: "800" }}>{title}</Tx>{!les ? <Spin t="Pi is writing your lesson…" /> : <Md t={les} />}</Card><View style={{ height: 10 }} /><Btn l={qs ? "Start the 5 questions" : "Preparing questions…"} dis={!qs || !les} onPress={() => { setPh("quiz"); t0.current = Date.now(); }} /></Fade>)}
        {ph === "quiz" && qs && (<>
          <QCard q={qs[k]} tag={`QUESTION ${k + 1}/5`} />
          <Opts q={qs[k]} pick={pick} onPick={choose} />
          {pick !== null && <><Why q={qs[k]} ok={pick === qs[k].a} go={go} /><Btn l={k + 1 < qs.length ? "Next" : "Finish"} c="ok" onPress={next} /></>}
        </>)}
        {ph === "done" && (<Fade><Card style={{ alignItems: "center" }}><Tx style={{ fontSize: 42 }}>{stars ? "🎉" : "💪"}</Tx><Tx style={{ fontSize: 22, fontWeight: "800" }}>{stars ? "Stage complete!" : "Almost there"}</Tx><Tx style={{ fontSize: 28 }}>{"⭐".repeat(stars) || "—"}</Tx><Tx>{good}/5 correct{stars ? `  •  +${15 + 10 * stars} XP  •  +${8 * stars} 🪙${stars === 3 ? "  •  +2 💎" : ""}` : "  •  get 3+ right to pass"}</Tx></Card><View style={{ height: 10 }} /><Btn l="Back to the roadmap" onPress={close} /></Fade>)}
      </ScrollView>
    </View>
  );
}

/* ============================== PRACTICE ============================== */
const HOW = [
  "You start with 5 ❤️. A wrong answer or running out of time costs one heart — at 0 the run ends.",
  "Answer before the timer bar empties. Faster answers earn bonus points.",
  "Chain correct answers for a combo bonus (up to +100 per answer).",
  "Higher difficulty = tougher AI-generated questions, less time, more points.",
  "When the run ends your score goes on the leaderboard and earns 🪙 coins and XP.",
  "Every answer shows a worked explanation — tap 'Ask Pi' to dig deeper.",
  "No API key? You still get offline questions. Add a key in Profile for fresh AI challenges.",
];
function Practice({ go }: any) {
  const { s, up, P } = useC();
  const [mode, setMode] = useState("menu"), [d, setD] = useState(1), [rl, setRl] = useState(-1), [how, setHow] = useState(true);
  const [run, setRun] = useState<any>(null), [tl, setTl] = useState(0), qr = useRef<Q[]>([]), busy = useRef(false), t0 = useRef(0);
  const TT = [30, 25, 20, 14][d];
  const pool = () => (rl < 0 ? STG : STG.filter((g) => g[0] === rl));
  const refill = async () => { if (busy.current) return; busy.current = true; const e = pk(pool()); const b = await genQs(s, e[1], e[2], d, 5); qr.current.push(...b); busy.current = false; };
  const nextQ = () => { let q = qr.current.shift(); if (!q) { const e = pk(pool()); q = localQ(e[2], d); } if (qr.current.length < 3) refill(); return q; };
  const start = async () => {
    setMode("load"); qr.current = []; busy.current = false;
    const e = pk(pool()), b = await genQs(s, e[1], e[2], d, 5); qr.current = b.slice(1);
    setRun({ lives: 5, score: 0, combo: 0, maxC: 0, n: 0, ok: 0, q: b[0], pick: null, pts: 0 }); setTl(TT); t0.current = Date.now(); setMode("run");
  };
  useEffect(() => { if (mode !== "run" || !run || run.pick !== null) return; const id = setInterval(() => setTl((t) => Math.max(0, t - 0.1)), 100); return () => clearInterval(id); }, [mode, run?.q, run?.pick]);
  useEffect(() => { if (mode === "run" && run && run.pick === null && tl <= 0) answer(-1); }, [tl]);
  const answer = (j: number) => {
    if (!run || run.pick !== null) return;
    const ok = j === run.q.a, cb = ok ? run.combo + 1 : 0, pts = ok ? Math.round(100 * (1 + 0.5 * d) + 50 * (tl / TT) + 10 * Math.min(cb, 10)) : 0;
    rec(up, run.q.topic, ok, Date.now() - t0.current, run.q);
    setRun({ ...run, pick: j, lives: run.lives - (ok ? 0 : 1), combo: cb, maxC: Math.max(run.maxC, cb), score: run.score + pts, n: run.n + 1, ok: run.ok + (ok ? 1 : 0), pts });
  };
  const finish = () => {
    const e = { name: s.name || "Player", score: run.score, diff: DIFF[d], date: today() };
    up({ lb: [...s.lb, e].sort((a: any, b: any) => b.score - a.score).slice(0, 10), best: Math.max(s.best, run.score) });
    gain(up, Math.floor(run.score / 20), Math.floor(run.score / 50), run.score > 1500 ? 1 : 0); setMode("over");
  };
  const adv = () => { if (run.lives <= 0) return finish(); setRun({ ...run, q: nextQ(), pick: null }); setTl(TT); t0.current = Date.now(); };
  const pad = { padding: 14, gap: 12, paddingBottom: 40, maxWidth: 560, width: "100%" as any, alignSelf: "center" as any };
  if (mode === "load") return <Spin t="Generating your challenge…" />;
  if (mode === "run" && run) return (
    <ScrollView contentContainerStyle={pad}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Hearts n={run.lives} /><Tx style={{ fontWeight: "800" }}>Score {run.score}</Tx><Tx style={{ fontWeight: "800", color: P.fox }}>🔥 x{run.combo}</Tx></View>
      <Bar c={tl < 5 ? "bad" : "pri"} v={tl / TT} h={12} />
      <QCard q={run.q} tag={DIFF[d].toUpperCase()} />
      <Opts q={run.q} pick={run.pick} onPick={answer} />
      {run.pick !== null && <><Why q={run.q} ok={run.pick === run.q.a} go={go} /><Tx style={{ textAlign: "center", fontWeight: "800" }}>{run.pick === run.q.a ? `+${run.pts} points` : run.lives <= 0 ? "No hearts left!" : "−1 heart"}</Tx><Btn l={run.lives <= 0 ? "See results" : "Next question"} c={run.lives <= 0 ? "bad" : "ok"} onPress={adv} /></>}
    </ScrollView>
  );
  if (mode === "over" && run) return (
    <ScrollView contentContainerStyle={pad}><Fade><Card style={{ alignItems: "center" }}><Tx style={{ fontSize: 40 }}>🏁</Tx><Tx style={{ fontSize: 24, fontWeight: "800" }}>Run over</Tx><Tx style={{ fontSize: 30, fontWeight: "800", color: P.pri }}>{run.score}</Tx><Tx>{run.ok}/{run.n} correct • best combo x{run.maxC}</Tx><Tx>+{Math.floor(run.score / 50)} 🪙  +{Math.floor(run.score / 20)} XP</Tx></Card><View style={{ height: 10 }} /><Btn l="Play again" onPress={start} /><View style={{ height: 8 }} /><Btn l="Back to menu" c="gold" onPress={() => setMode("menu")} /></Fade></ScrollView>
  );
  return (
    <ScrollView contentContainerStyle={pad}>
      <Fade><Card>
        <Pressable onPress={() => setHow(!how)}><Tx style={{ fontSize: 17, fontWeight: "800" }}>📖 How to play {how ? "▾" : "▸"}</Tx></Pressable>
        {how && HOW.map((h, i) => <View key={i} style={{ flexDirection: "row", gap: 8 }}><Tx style={{ fontWeight: "800", color: P.pri }}>{i + 1}.</Tx><Tx style={{ flex: 1 }}>{h}</Tx></View>)}
      </Card></Fade>
      <Fade d={80}><Card>
        <Tx style={{ fontWeight: "800" }}>Difficulty</Tx>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>{DIFF.map((n, i) => <Chip key={n} l={n} on={d === i} onPress={() => setD(i)} />)}</View>
        <Tx style={{ fontSize: 12, color: P.mute }}>{TT}s per question • {["×1", "×1.5", "×2", "×2.5"][d]} base points</Tx>
        <Tx style={{ fontWeight: "800" }}>Topic</Tx>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}><Chip l="🎲 Mixed" on={rl < 0} onPress={() => setRl(-1)} />{REALMS.map((r, i) => <Chip key={i} l={r.e + " " + r.n.split(" ")[0]} on={rl === i} onPress={() => setRl(i)} />)}</View>
        <Btn l="▶ Start run" onPress={start} />
      </Card></Fade>
      <Fade d={160}><Card>
        <Tx style={{ fontSize: 17, fontWeight: "800" }}>🏆 Leaderboard</Tx>
        {s.lb.length === 0 ? <Tx style={{ color: P.mute }}>No runs yet — be the first!</Tx> : s.lb.map((e: any, i: number) => <View key={i} style={{ flexDirection: "row", gap: 8 }}><Tx style={{ width: 24, fontWeight: "800" }}>{i + 1}</Tx><Tx style={{ flex: 1 }}>{e.name} · {e.diff}</Tx><Tx style={{ fontWeight: "800" }}>{e.score}</Tx></View>)}
        <Tx style={{ fontSize: 11, color: P.mute }}>{SERVER_URL ? "🌍 Global board connected" : "Local board for this device. A global board unlocks when the server is connected."}</Tx>
      </Card></Fade>
    </ScrollView>
  );
}

/* ============================== DUELS / DUNGEON / SHOP ============================== */
function Duels({ go }: any) {
  const [sub, setSub] = useState("duel");
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", gap: 6, padding: 10, justifyContent: "center" }}>{[["duel", "⚔️ Duels"], ["dungeon", "🏰 Dungeon"], ["shop", "🛒 Shop"]].map(([k, l]) => <Chip key={k} l={l} on={sub === k} onPress={() => setSub(k)} />)}</View>
      {sub === "duel" ? <Duel go={go} /> : sub === "dungeon" ? <Dungeon go={go} /> : <Shop />}
    </View>
  );
}
const dpad: any = { padding: 14, gap: 12, paddingBottom: 40, maxWidth: 560, width: "100%", alignSelf: "center" };

function Duel({ go }: any) {
  const { s, up, P } = useC();
  const [mode, setMode] = useState("ai"), [d, setD] = useState(1), [st, setSt] = useState("setup"), [qs, setQs] = useState<Q[]>([]), [i, setI] = useState(0), [tot, setTot] = useState([0, 0]), [rs, setRs] = useState<any[]>([null, null]), [who, setWho] = useState(0), [pick, setPick] = useState<number | null>(null), [tl, setTl] = useState(20), [opp, setOpp] = useState<any>(null), t0 = useRef(0);
  const TT = 20, NR = 5, names = ["You", mode === "ai" ? opp?.name || "Bot" : "Player 2"];
  const sc = (ok: boolean, t: number) => (ok ? 100 + Math.round((50 * t) / TT) : -20);
  const start = async () => {
    setSt("load"); const e = pk(STG), q = await genQs(s, e[1], e[2], d, NR);
    const a = accOf(s); setOpp({ name: pk(["Byte", "Nova", "Quark", "Zed", "Pixel", "Echo"]) + "-bot", p: clamp(0.3 + 0.62 * a, 0.25, 0.93), avg: clamp(msOf(s), 3000, 18000) / 1000 });
    setQs(q); setI(0); setTot([0, 0]); setRs([null, null]); setWho(0); setPick(null); setTl(TT); t0.current = Date.now(); setSt("play");
  };
  useEffect(() => { if (st !== "play" || pick !== null) return; const id = setInterval(() => setTl((t) => Math.max(0, t - 0.1)), 100); return () => clearInterval(id); }, [st, pick, i, who]);
  useEffect(() => { if (st === "play" && pick === null && tl <= 0) answer(-1); }, [tl]);
  const settle = (a: any, b: any) => { const bn = a.ok && b.ok ? (a.t > b.t ? [30, 0] : [0, 30]) : [0, 0], A = { ...a, pts: a.pts + bn[0] }, B = { ...b, pts: b.pts + bn[1] }; setRs([A, B]); setTot([tot[0] + A.pts, tot[1] + B.pts]); setSt("rev"); };
  const answer = (j: number) => {
    if (pick !== null) return; const ok = j === qs[i].a, me = { ok, t: tl, pts: sc(ok, tl) }; rec(up, qs[i].topic, ok, Date.now() - t0.current, qs[i]); setPick(j);
    if (mode === "ai") {
      const pp = clamp(opp.p * (0.8 + rnd() * 0.4) + (rnd() - 0.5) * 0.1, 0.1, 0.97), took = clamp(opp.avg * Math.exp((rnd() + rnd() + rnd() - 1.5) * 0.9) * (0.8 + rnd() * 0.5), 1.5, 40), oo = rnd() < pp && took < TT, ot = Math.max(0, TT - took);
      settle(me, { ok: oo, t: ot, pts: sc(oo, ot) });
    } else if (who === 0) { setRs([me, null]); setWho(1); setSt("pass"); }
    else settle(rs[0], me);
  };
  const nextR = () => {
    if (i + 1 < NR) { setI(i + 1); setRs([null, null]); setWho(0); setPick(null); setTl(TT); t0.current = Date.now(); setSt("play"); return; }
    if (mode === "ai") { const w = tot[0] > tot[1]; if (w) { bump(up, "duel"); gain(up, 40, 60, 2); up({ wins: s.wins + 1, trophies: s.trophies + 1 }); } else gain(up, 10, 10, 0); }
    setSt("end");
  };
  if (mode === "online" && st === "setup") return (<ScrollView contentContainerStyle={dpad}><View style={{ flexDirection: "row", gap: 6 }}>{["ai", "pass", "online"].map((m) => <Chip key={m} l={m === "ai" ? "🤖 vs AI" : m === "pass" ? "👥 Pass & Play" : "🌐 Online"} on={mode === m} onPress={() => setMode(m)} />)}</View><OnlineDuel /></ScrollView>);
  if (st === "load") return <Spin t="Preparing the arena…" />;
  if (st === "setup") return (
    <ScrollView contentContainerStyle={dpad}>
      <Fade><Card><Tx style={{ fontSize: 18, fontWeight: "800" }}>⚔️ Math Duel  ·  {s.trophies} 🏆  ·  {s.wins} wins</Tx>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>{["ai", "pass", "online"].map((m) => <Chip key={m} l={m === "ai" ? "🤖 vs AI" : m === "pass" ? "👥 Pass & Play" : "🌐 Online"} on={mode === m} onPress={() => setMode(m)} />)}</View>
        <Tx style={{ color: P.mute, fontSize: 12 }}>{mode === "ai" ? "The AI's accuracy and speed are drawn from YOUR practice and quest stats, then randomised — so every duel feels different." : "Two players, one device: both answer the same question, then hand over. Great for friends in the same room."}</Tx>
        <Tx style={{ fontWeight: "800" }}>Difficulty</Tx><View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>{DIFF.map((n, k) => <Chip key={n} l={n} on={d === k} onPress={() => setD(k)} />)}</View>
        <Tx style={{ fontSize: 12, color: P.mute }}>Best of 5 rounds • correct = 100 + speed bonus (up to 50) • wrong = −20 • first correct when both are right = +30. {mode === "ai" ? "Win = 🪙60 💎2 🏆1." : ""}</Tx>
        <Btn l="⚔️ Start duel" onPress={start} />
      </Card></Fade>
    </ScrollView>
  );
  if (st === "end") { const w = tot[0] === tot[1] ? "Draw" : tot[0] > tot[1] ? names[0] : names[1]; return (<ScrollView contentContainerStyle={dpad}><Fade><Card style={{ alignItems: "center" }}><Tx style={{ fontSize: 42 }}>{w === "Draw" ? "🤝" : "🏆"}</Tx><Tx style={{ fontSize: 24, fontWeight: "800" }}>{w === "Draw" ? "It's a draw!" : `${w} wins!`}</Tx><Tx style={{ fontSize: 18 }}>{names[0]} {tot[0]} — {tot[1]} {names[1]}</Tx>{mode === "ai" && tot[0] > tot[1] && <Tx>+60 🪙  +2 💎  +1 🏆</Tx>}</Card><View style={{ height: 10 }} /><Btn l="Rematch" onPress={start} /><View style={{ height: 8 }} /><Btn c="gold" l="Back" onPress={() => setSt("setup")} /></Fade></ScrollView>); }
  if (st === "pass") return (<ScrollView contentContainerStyle={dpad}><Card style={{ alignItems: "center" }}><Tx style={{ fontSize: 36 }}>🙈</Tx><Tx style={{ fontSize: 18, fontWeight: "800" }}>Player 1 locked in an answer</Tx><Tx style={{ color: P.mute }}>Hand the device to Player 2. Don't peek!</Tx></Card><Btn l="I'm Player 2 — go!" onPress={() => { setPick(null); setTl(TT); t0.current = Date.now(); setSt("play"); }} /></ScrollView>);
  return (
    <ScrollView contentContainerStyle={dpad}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Tx style={{ fontWeight: "800" }}>{names[0]} {tot[0]}</Tx><Tx style={{ fontWeight: "800" }}>Round {i + 1}/{NR}</Tx><Tx style={{ fontWeight: "800" }}>{tot[1]} {names[1]}</Tx></View>
      {st === "play" && <><Bar c={tl < 5 ? "bad" : "pri"} v={tl / TT} h={12} />{mode === "pass" && <Tx style={{ textAlign: "center", fontWeight: "800", color: P.fox }}>{who === 0 ? "Player 1's turn" : "Player 2's turn"}</Tx>}</>}
      <QCard q={qs[i]} />
      <Opts q={qs[i]} pick={pick} onPick={answer} />
      {st === "rev" && rs[0] && rs[1] && (<>
        <Fade><Card>{[0, 1].map((p) => <View key={p} style={{ flexDirection: "row", justifyContent: "space-between" }}><Tx style={{ fontWeight: "800" }}>{names[p]}</Tx><Tx>{rs[p].ok ? "✅ correct" : "❌ wrong"} • {rs[p].pts > 0 ? "+" : ""}{rs[p].pts}</Tx></View>)}</Card></Fade>
        <Why q={qs[i]} ok={rs[0].ok} go={go} /><Btn l={i + 1 < NR ? "Next round" : "Final result"} c="ok" onPress={nextR} />
      </>)}
    </ScrollView>
  );
}

/* Online duel client. The server (built later) must speak this WebSocket protocol at  SERVER_URL + "/duel":
 *  client→server  {t:"join",room,name,acc}   {t:"ans",i,c,ms}
 *  server→client  {t:"start",opp}  {t:"q",i,q,opts,T}  {t:"res",i,a,why,you:{ok,pts},opp:{ok,pts},total:[you,opp]}  {t:"end",win}
 * The server picks the questions, knows the answers, and computes scores (so nobody can cheat). */
function OnlineDuel() {
  const { s, P } = useC();
  const [room, setRoom] = useState(""), [msg, setMsg] = useState("Enter a room code and share it with your friend."), [q, setQ] = useState<any>(null), [res, setRes] = useState<any>(null), [pick, setPick] = useState<number | null>(null), [tot, setTot] = useState([0, 0]), [end, setEnd] = useState<any>(null), ws = useRef<any>(null), t0 = useRef(0);
  useEffect(() => () => ws.current?.close?.(), []);
  if (!SERVER_URL) return (<Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>🌐 Online duels</Tx><Tx>The game client for online duels is built in. It switches on when you set <Tx style={{ fontFamily: MONO }}>SERVER_URL</Tx> at the top of this file to your server. Until then, play vs the AI or Pass & Play.</Tx></Card>);
  const join = () => {
    try {
      const w = new WebSocket(SERVER_URL.replace(/^http/, "ws") + "/duel"); ws.current = w;
      w.onopen = () => { w.send(JSON.stringify({ t: "join", room: room.trim().toUpperCase(), name: s.name || "Player", acc: accOf(s) })); setMsg("Waiting for an opponent…"); };
      w.onmessage = (e: any) => { const m = JSON.parse(e.data); if (m.t === "start") setMsg("Duel vs " + m.opp); if (m.t === "q") { setQ(m); setPick(null); setRes(null); t0.current = Date.now(); } if (m.t === "res") { setRes(m); setTot(m.total); } if (m.t === "end") setEnd(m); };
      w.onclose = () => setMsg("Disconnected."); w.onerror = () => setMsg("Could not reach the server.");
    } catch { setMsg("Could not connect."); }
  };
  const ans = (j: number) => { setPick(j); ws.current?.send(JSON.stringify({ t: "ans", i: q.i, c: j, ms: Date.now() - t0.current })); };
  return (<Card><Tx style={{ fontWeight: "800" }}>{msg}</Tx>
    {!q && <><TextInput value={room} onChangeText={setRoom} placeholder="Room code (e.g. PI42)" autoCapitalize="characters" style={{ borderWidth: 1.5, borderColor: P.line, borderRadius: 12, padding: 10, color: P.ink }} /><Btn l="Join / create room" onPress={join} /></>}
    {q && !end && <><Tx>You {tot[0]} — {tot[1]} Opponent</Tx><QCard q={q} /><Opts q={{ ...q, a: res ? res.a : -1 }} pick={pick} onPick={ans} />{res && <Md t={res.why || ""} />}</>}
    {end && <Tx style={{ fontSize: 20, fontWeight: "800" }}>{end.win ? "🏆 You won!" : "Good game!"}</Tx>}</Card>);
}

const MON = ["🐀 Rat", "🦇 Bat", "🕷️ Spider", "🐍 Serpent", "🧟 Zombie", "🐺 Wolf", "👻 Ghost", "🦂 Scorpion", "🐉 Drake"];
function Shop() {
  const { s, up, P } = useC(); const hpCost = 150 + 100 * (s.hpUp || 0);
  const buy = (a: any) => { if (s[a.c] < a.p) return; up((x: any) => ({ [a.c]: x[a.c] - a.p, inv: { ...x.inv, [a.k]: (x.inv[a.k] || 0) + 1 } })); };
  return (
    <ScrollView contentContainerStyle={dpad}>
      <Tx style={{ fontWeight: "800", fontSize: 18 }}>🛒 Ability Shop  ·  🪙 {s.coins}  💎 {s.gems}</Tx>
      {ABIL.map((a, k) => (<Fade key={a.k} d={k * 50}><Card style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Tx style={{ fontSize: 28 }}>{a.e}</Tx><View style={{ flex: 1 }}><Tx style={{ fontWeight: "800" }}>{a.n}  <Tx style={{ color: P.mute, fontWeight: "400" }}>(own {s.inv[a.k] || 0})</Tx></Tx><Tx style={{ fontSize: 12, color: P.mute }}>{a.d}</Tx></View><Btn sm c="gold" dis={s[a.c] < a.p} l={`${a.p} ${a.c === "coins" ? "🪙" : "💎"}`} onPress={() => buy(a)} /></Card></Fade>))}
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Tx style={{ fontSize: 28 }}>❤️‍🔥</Tx><View style={{ flex: 1 }}><Tx style={{ fontWeight: "800" }}>Max HP +20 (permanent)</Tx><Tx style={{ fontSize: 12, color: P.mute }}>Level {s.hpUp || 0} • helps you survive deeper floors</Tx></View><Btn sm c="gold" dis={s.coins < hpCost} l={`${hpCost} 🪙`} onPress={() => up((x: any) => ({ coins: x.coins - hpCost, hpUp: (x.hpUp || 0) + 1 }))} /></Card>
      <Tx style={{ fontSize: 12, color: P.mute }}>Earn 🪙 and 💎 from quests, practice runs, duels, dungeon floors and your growing city.</Tx>
    </ScrollView>
  );
}

/* ============================== CITY (MathPolis) ============================== */
const PI = Math.PI;
const SHAPES: any = {
  cuboid: { dims: ["length", "width", "height"], V: (a: number, b: number, c: number) => a * b * c, S: (a: number, b: number, c: number) => 2 * (a * b + a * c + b * c), fv: "V = l × w × h", fs: "SA = 2(lw + lh + wh)" },
  cylinder: { dims: ["radius", "height"], V: (r: number, h: number) => PI * r * r * h, S: (r: number, h: number) => 2 * PI * r * (r + h), fv: "V = πr²h", fs: "SA = 2πr(r + h)" },
  cone: { dims: ["radius", "height"], V: (r: number, h: number) => (PI * r * r * h) / 3, S: (r: number, h: number) => PI * r * (r + Math.sqrt(r * r + h * h)), fv: "V = ⅓πr²h", fs: "SA = πr(r + √(r² + h²))" },
  sphere: { dims: ["radius"], V: (r: number) => (4 / 3) * PI * r ** 3, S: (r: number) => 4 * PI * r * r, fv: "V = 4/3 πr³", fs: "SA = 4πr²" },
  pyramid: { dims: ["base side", "height"], V: (b: number, h: number) => (b * b * h) / 3, S: (b: number, h: number) => b * b + 2 * b * Math.sqrt(h * h + (b * b) / 4), fv: "V = ⅓b²h", fs: "SA = b² + 2b√(h² + b²/4)" },
};
function cityMeters(tiles: any) {
  let pop = 0, hap = 40, inc = 0, n = 0;
  for (const k in tiles) { const b = BLD[tiles[k].t]; pop += b.pop; hap += b.hap; inc += b.inc; n++; }
  hap = clamp(hap - Math.max(0, pop - 12) * 1.5, 0, 100);
  return { pop, hap: Math.round(hap), inc: Math.round(inc * (0.5 + hap / 100) * 10) / 10, vis: (n * 0.3 * hap) / 100, n };
}
function mkContract(t: string, n: number): any {
  const k = 1 + Math.floor(n / 3), r = ri(2, 4 + k), h = ri(3, 6 + 2 * k), l = ri(4, 8 + 2 * k), w = ri(3, 7 + k), R = (x: number) => Math.round(x * 100) / 100;
  if (t === "house") { const a = 2 * (l + w) * h - 3; return { t, d: [l, w, h], ans: a, unit: "m²", q: `A house is ${l} m × ${w} m × ${h} m. Paint the 4 outer walls (not roof or floor); 2 windows of 1.5 m² each stay unpainted. How many m² of paint to order?`, why: `Walls: 2(${l}+${w})×${h} = ${2 * (l + w) * h} m²; minus windows 3 m² → ${a} m².` }; }
  if (t === "tank") { const lit = rnd() < 0.5, v = PI * r * r * h; return { t, d: [r, h], ans: R(lit ? v * 1000 : v), unit: lit ? "L" : "m³", q: `Cylindrical water tank: radius ${r} m, height ${h} m. How much does it hold, in ${lit ? "litres (1 m³ = 1000 L)" : "m³"}?`, why: `V = πr²h = π×${r}²×${h} = ${R(v)} m³${lit ? ` = ${R(v * 1000)} L` : ""}.` }; }
  if (t === "silo") { const c = ri(2, 5), v = PI * r * r * h + (PI * r * r * c) / 3; return { t, d: [r, h, c], ans: R(v), unit: "m³", q: `Grain silo: a cylinder (radius ${r} m, height ${h} m) topped by a cone (same radius, height ${c} m). Total volume in m³?`, why: `πr²h + ⅓πr²c = ${R(PI * r * r * h)} + ${R((PI * r * r * c) / 3)} = ${R(v)} m³.` }; }
  if (t === "dome") { const a = 2 * PI * r * r; return { t, d: [r], ans: R(a), unit: "m²", q: `A hemispherical observatory dome has radius ${r} m. Glass needed for the curved surface, in m²?`, why: `Curved area of a hemisphere = 2πr² = ${R(a)} m².` }; }
  if (t === "pyramid") { const v = (l * l * h) / 3; return { t, d: [l, h], ans: R(v), unit: "m³", q: `Pyramid museum: square base ${l} m × ${l} m, height ${h} m. Volume of fill in m³?`, why: `V = ⅓b²h = ⅓×${l}²×${h} = ${R(v)} m³.` }; }
  const p = 2 * (l + w); return { t: "park", d: [l, w], ans: p, unit: "m", q: `A park is ${l} m by ${w} m. How many metres of fence go around it?`, why: `Perimeter = 2(${l}+${w}) = ${p} m.` };
}
function City() {
  const { s, up, P } = useC(); const { width } = useWindowDimensions(); const W = Math.min(width - 28, 520), c = s.city, M = cityMeters(c.tiles);
  const [sub, setSub] = useState("build"), [sel, setSel] = useState(-1), [tile, setTile] = useState<string | null>(null), [ct, setCt] = useState<any>(null), [inp, setInp] = useState(""), [msg, setMsg] = useState(""), [tries, setTries] = useState(0), [shape, setShape] = useState("cuboid"), [dm, setDm] = useState(["3", "4", "5"]);
  useEffect(() => {
    const tick = () => up((x: any) => {
      const cc = x.city, now = Date.now(), dt = Math.min(now - (cc.last || now), 8 * 36e5); if (dt < 4000) return { city: { ...cc, last: cc.last || now } };
      const m = cityMeters(cc.tiles), mins = dt / 6e4, inc = m.inc * mins + (cc.f || 0), vis = m.vis * mins + (cc.v || 0), wc = Math.floor(inc), wv = Math.floor(vis);
      return { coins: x.coins + wc + 2 * wv, city: { ...cc, last: now, f: inc - wc, v: vis - wv, visitors: cc.visitors + wv, likes: cc.likes + Math.floor(wv * 0.35) } };
    });
    tick(); const id = setInterval(tick, 5000); return () => clearInterval(id);
  }, []);
  const tap = (x: number, y: number) => {
    const k = x + "," + y, b = c.tiles[k];
    if (sel >= 0) {
      if (b) return setMsg("That tile is taken.");
      const bp = c.bp[sel], need = BLD[bp.t].cost; for (const r in need) if ((c.res[r] || 0) < need[r]) return setMsg(`Not enough ${RES[r][1]} — buy more in the Resource Shop.`);
      const res = { ...c.res }; for (const r in need) res[r] -= need[r];
      up({ city: { ...c, tiles: { ...c.tiles, [k]: bp }, bp: c.bp.filter((_: any, i: number) => i !== sel), res } }); setSel(-1); setMsg(`${BLD[bp.t].e} ${BLD[bp.t].n} built!`); gain(up, 5);
    } else setTile(b ? k : null);
  };
  const submit = () => {
    const v = evalNum(inp); if (!isFinite(v) || v <= 0) return setMsg("Enter a positive number (π is allowed: 3*pi).");
    if (v < ct.ans * 0.98) { setTries(tries + 1); return setMsg(`🚫 Inspector: ${fm(v)} ${ct.unit} is not enough — construction stalls. Recalculate!`); }
    const over = v / ct.ans - 1, stars = over <= 0.05 ? 3 : over <= 0.2 ? 2 : 1, waste = over > 0.05 ? Math.round((v - ct.ans) * 2) : 0, reward = Math.max(5, 15 * stars + 10 - waste);
    up({ city: { ...c, bp: [...c.bp, { t: ct.t, d: ct.d }], done: c.done + 1 } }); gain(up, 10 * stars, reward); bump(up, "cont");
    setMsg(`${"⭐".repeat(stars)} Approved! +${reward} 🪙${waste ? ` (over-ordering wasted ${waste} 🪙)` : ""}. A ${BLD[ct.t].n} blueprint was added — place it in Build.`); setCt(null); setInp(""); setTries(0);
  };
  const buyR = (r: string, n: number) => { const cost = RES[r][2] * n; if (s.coins < cost) return; up((x: any) => ({ coins: x.coins - cost, city: { ...x.city, res: { ...x.city.res, [r]: (x.city.res[r] || 0) + n } } })); };
  const sh2 = SHAPES[shape], dv = sh2.dims.map((_: any, i: number) => Number(dm[i]) || 0);
  const tb = tile && c.tiles[tile];
  return (
    <ScrollView contentContainerStyle={dpad}>
      <Card style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{[["👥", "Pop", M.pop], ["😊", "Happy", M.hap + "%"], ["🪙", "/min", M.inc], ["🚶", "Visitors", c.visitors], ["👍", "Likes", c.likes]].map(([e, l, v]: any) => <View key={l} style={{ alignItems: "center", minWidth: 54 }}><Tx style={{ fontSize: 18 }}>{e}</Tx><Tx style={{ fontWeight: "800" }}>{v}</Tx><Tx style={{ fontSize: 10, color: P.mute }}>{l}</Tx></View>)}</Card>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>{[["build", "🏗️ Build"], ["contracts", "📐 Contracts"], ["shop", "🧱 Resources"], ["lab", "🔬 Lab"]].map(([k, l]) => <Chip key={k} l={l} on={sub === k} onPress={() => { setSub(k); setMsg(""); }} />)}</View>
      {!!msg && <Fade><Card><Tx style={{ fontWeight: "700" }}>{msg}</Tx></Card></Fade>}
      {sub === "build" && (<>
        <View style={{ alignItems: "center" }}>{Platform.OS === "web" ? <CityCanvas tiles={c.tiles} sel={sel >= 0 ? null : tile} onTap={tap} w={W} /> : <CityGrid tiles={c.tiles} sel={tile} onTap={tap} />}</View>
        <Card><Tx style={{ fontWeight: "800" }}>Blueprints {c.bp.length ? "— tap one, then tap a tile" : ""}</Tx>
          {c.bp.length === 0 ? <Tx style={{ color: P.mute }}>None yet. Solve a measurement contract to earn a blueprint.</Tx> : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{c.bp.map((b: any, i: number) => <Chip key={i} on={sel === i} l={`${BLD[b.t].e} ${BLD[b.t].n} ${b.d.join("×")}`} onPress={() => { setSel(sel === i ? -1 : i); setTile(null); }} />)}</View>}
          {sel >= 0 && <Tx style={{ fontSize: 12, color: P.mute }}>Costs: {Object.entries(BLD[c.bp[sel].t].cost).map(([r, n]: any) => `${RES[r][0]}${n}`).join("  ")}</Tx>}
        </Card>
        {tb && <Card><Tx style={{ fontWeight: "800" }}>{BLD[tb.t].e} {BLD[tb.t].n} — dimensions {tb.d.join(" × ")} m</Tx><Tx style={{ fontSize: 12 }}>👥 +{BLD[tb.t].pop}  😊 +{BLD[tb.t].hap}  🪙 {BLD[tb.t].inc}/min</Tx></Card>}
        <Card><Tx style={{ fontSize: 12, color: P.mute }}>Resources: {Object.keys(RES).map((r) => `${RES[r][0]}${c.res[r] || 0}`).join("  ")}</Tx>
          <Btn sm c="gold" dis={c.daily === today()} l={c.daily === today() ? "Daily visitors claimed ✔" : "🎁 Claim daily visitor bonus"} onPress={() => { up({ city: { ...c, daily: today(), visitors: c.visitors + 5, likes: c.likes + 2 } }); gain(up, 5, 25); }} /></Card>
      </>)}
      {sub === "contracts" && (<Card>
        <Tx style={{ fontWeight: "800" }}>Citizens need measurements. Pick a job:</Tx>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{Object.keys(BLD).map((t) => <Chip key={t} l={`${BLD[t].e} ${BLD[t].n}`} onPress={() => { setCt(mkContract(t, c.done)); setInp(""); setMsg(""); setTries(0); }} />)}</View>
        {ct && <><Tx style={{ fontSize: 16, fontWeight: "700" }}>{ct.q}</Tx><Tx style={{ fontSize: 12, color: P.mute }}>Order too little and construction stalls. Too much wastes coins. Within 5% earns ⭐⭐⭐.</Tx>
          <TextInput value={inp} onChangeText={setInp} placeholder={`Amount in ${ct.unit}`} keyboardType="numeric" style={{ borderWidth: 1.5, borderColor: P.line, borderRadius: 12, padding: 10, color: P.ink, backgroundColor: P.card }} />
          <Btn l="Submit to Inspector" onPress={submit} />
          {tries >= 2 && <><Md t={"**Inspector's working:** " + ct.why} /><Btn sm c="gold" l="New contract" onPress={() => { setCt(null); setTries(0); }} /></>}</>}
      </Card>)}
      {sub === "shop" && (<Card><Tx style={{ fontWeight: "800" }}>Resource shop  ·  🪙 {s.coins}</Tx>
        {Object.keys(RES).map((r) => <View key={r} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Tx style={{ fontSize: 22 }}>{RES[r][0]}</Tx><Tx style={{ flex: 1 }}>{RES[r][1]} (have {c.res[r] || 0})</Tx><Btn sm c="gold" dis={s.coins < RES[r][2]} l={`×1 · ${RES[r][2]}🪙`} onPress={() => buyR(r, 1)} /><Btn sm c="gold" dis={s.coins < RES[r][2] * 5} l={`×5 · ${RES[r][2] * 5}🪙`} onPress={() => buyR(r, 5)} /></View>)}
        <Tx style={{ fontSize: 12, color: P.mute }}>Your city earns 🪙 on its own: buildings give income, and visitors pay and leave likes.</Tx></Card>)}
      {sub === "lab" && (<Card><Tx style={{ fontWeight: "800" }}>Sandbox: formulas for any solid</Tx>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{Object.keys(SHAPES).map((k) => <Chip key={k} l={k} on={shape === k} onPress={() => setShape(k)} />)}</View>
        <View style={{ flexDirection: "row", gap: 8 }}>{sh2.dims.map((n: string, i: number) => <TextInput key={n} value={dm[i]} onChangeText={(v) => setDm(dm.map((x, j) => (j === i ? v : x)))} placeholder={n} keyboardType="numeric" style={{ flex: 1, borderWidth: 1.5, borderColor: P.line, borderRadius: 12, padding: 8, color: P.ink, backgroundColor: P.card }} />)}</View>
        <Tx>{sh2.fv}  →  <Tx style={{ fontWeight: "800" }}>{fm(sh2.V(...dv))}</Tx> units³</Tx><Tx>{sh2.fs}  →  <Tx style={{ fontWeight: "800" }}>{fm(sh2.S(...dv))}</Tx> units²</Tx>
        <Tx style={{ fontSize: 12, color: P.mute }}>Tip: 1 m³ = 1000 litres • 1 m² = 10 000 cm²</Tx></Card>)}
    </ScrollView>
  );
}

/* ============================== PI (AI CHAT) ============================== */
const SUGG = ["Explain derivatives like I'm new to calculus", "Give me 5 tough probability questions", "Solve 2x² − 5x + 3 = 0 step by step", "Quiz me on geometry", "Teach me something cool about prime numbers"];
function PiChat({ draft, clear }: any) {
  const { s, up, P } = useC(); const chat = s.chat;
  const [txt, setTxt] = useState(""), [busy, setBusy] = useState(false), [nb, setNb] = useState(false), sc = useRef<any>(null), anim = useRef(0);
  const weak = Object.entries(s.stats).filter(([, v]: any) => v.t >= 3).sort((a: any, b: any) => a[1].c / a[1].t - b[1].c / b[1].t).slice(0, 3).map(([k, v]: any) => `${k} ${Math.round((100 * v.c) / v.t)}%`).join(", ");
  const sys = `You are Pi, a warm, brilliant AI assistant (a friendly fox). You can chat about anything and help with any request. You are especially excellent at mathematics: explain concepts clearly with intuition and examples, create practice questions, and solve problems step by step. Format with markdown (## headings, **bold**, - bullets, code blocks). Write maths in plain unicode (x², √, π, ∫), not LaTeX. Be conversational and interactive: when useful, end with a short follow-up question or offer.${weak ? ` The learner's weakest topics so far: ${weak}.` : ""}${s.name ? ` Their name is ${s.name}.` : ""}`;
  const push = (m: any) => up((x: any) => ({ chat: [...x.chat, m].slice(-60) }));
  const send = async (t: string) => {
    t = t.trim(); if (!t || busy) return; setTxt(""); const hist = [...chat, { r: "u", t, id: Date.now() }]; up({ chat: hist.slice(-60) }); setBusy(true);
    try { const reply = await llm(s, hist.filter((m: any) => m.t).slice(-14).map((m: any) => ({ r: m.r, t: m.t })), { sys, max: 2048, temp: 0.7 }); const id = Date.now(); anim.current = id; push({ r: "m", t: reply, id }); }
    catch (e) { push({ r: "m", t: "⚠️ " + errText(e), id: Date.now(), err: true }); }
    setBusy(false);
  };
  const quiz = async () => { if (busy) return; setBusy(true); const e = STG[ri(0, Math.min(s.stage, STG.length - 1))], q = (await genQs(s, e[1], e[2], 1, 1))[0]; push({ r: "m", t: "", quiz: q, id: Date.now() }); setBusy(false); };
  const answerQ = (id: number, j: number) => { const m = chat.find((x: any) => x.id === id); if (!m || m.pick !== undefined) return; const ok = j === m.quiz.a; rec(up, m.quiz.topic, ok, 8000, m.quiz); if (ok) gain(up, 3, 1); up((x: any) => ({ chat: x.chat.map((y: any) => (y.id === id ? { ...y, pick: j } : y)) })); };
  useEffect(() => { if (draft) { send(draft); clear(); } }, [draft]);
  const scroll = () => sc.current?.scrollToEnd?.({ animated: true });
  const acts = [["💡 Explain simpler", "Explain that again more simply, with an everyday analogy."], ["➕ Another example", "Give me another worked example, a bit harder."], ["📝 Practice questions", "Give me 3 practice questions on this (with answers hidden at the end)."], ["🧮 Solve step by step", "Now solve it fully, step by step."]];
  return (
    <View style={{ flex: 1, maxWidth: 640, width: "100%", alignSelf: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderBottomWidth: 1, borderColor: P.line }}>
        <Tx style={{ fontSize: 28 }}>🦊</Tx><View style={{ flex: 1 }}><Tx style={{ fontWeight: "800", fontSize: 16 }}>Pi</Tx><Tx style={{ fontSize: 11, color: hasAI(s) ? P.ok : P.bad }}>{hasAI(s) ? "● " + (s.prov === "gemma" ? "Gemma (local)" : s.model) : "● No API key — add one in Profile"}</Tx></View>
        <Chip l={nb ? "💬 Chat" : `📓 Notes (${s.notes.length})`} onPress={() => setNb(!nb)} /><Chip l="🗑" onPress={() => up({ chat: [] })} />
      </View>
      {nb ? (<ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>{s.notes.length === 0 && <Tx style={{ color: P.mute }}>Tap 💾 Save under any Pi answer to keep it here.</Tx>}{s.notes.map((n: any) => <Card key={n.id}><Md t={n.t} /><Btn sm c="bad" l="Delete" onPress={() => up({ notes: s.notes.filter((x: any) => x.id !== n.id) })} /></Card>)}</ScrollView>) : (
        <ScrollView ref={sc} contentContainerStyle={{ padding: 12, gap: 12, flexGrow: 1 }} onContentSizeChange={scroll}>
          {chat.length === 0 && (<Fade style={{ alignItems: "center", gap: 10, paddingTop: 20 }}><Tx style={{ fontSize: 54 }}>🦊</Tx><Tx style={{ fontSize: 20, fontWeight: "800" }}>Hi{s.name ? " " + s.name : ""}, I'm Pi!</Tx><Tx style={{ color: P.mute, textAlign: "center" }}>Ask me anything — math concepts, problems, quizzes, or just chat.</Tx>{SUGG.map((q) => <Chip key={q} l={q} onPress={() => send(q)} />)}</Fade>)}
          {chat.map((m: any, i: number) => m.r === "u" ? (
            <View key={m.id} style={{ alignSelf: "flex-end", maxWidth: "85%", backgroundColor: P.pri, borderRadius: 18, borderBottomRightRadius: 4, padding: 12 }}><Text style={{ color: "#fff", fontSize: 14 }}>{m.t}</Text></View>
          ) : (
            <Fade key={m.id} style={{ alignSelf: "flex-start", maxWidth: "92%", gap: 6 }}>
              <View style={{ backgroundColor: P.card, borderWidth: 1, borderColor: m.err ? P.bad : P.line, borderRadius: 18, borderBottomLeftRadius: 4, padding: 12 }}>
                {m.quiz ? (<View style={{ gap: 8 }}><Tx style={{ fontWeight: "800" }}>🧠 Quick quiz</Tx><Tx style={{ fontSize: 16, fontWeight: "700" }}>{m.quiz.q}</Tx><Opts q={m.quiz} pick={m.pick} onPick={(j: number) => answerQ(m.id, j)} />{m.pick !== undefined && <Md t={(m.pick === m.quiz.a ? "✅ Correct! " : "❌ Answer: " + m.quiz.opts[m.quiz.a] + ". ") + m.quiz.why} />}</View>)
                  : <Typer t={m.t} go={m.id === anim.current} onTick={scroll} />}
              </View>
              {i === chat.length - 1 && !busy && !m.err && (<View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{!m.quiz && acts.map(([l, p]) => <Chip key={l} l={l} onPress={() => send(p)} />)}<Chip l="🧠 Quiz me" onPress={quiz} />{!m.quiz && <Chip l="💾 Save" onPress={() => up({ notes: [{ id: Date.now(), t: m.t }, ...s.notes] })} />}</View>)}
            </Fade>
          ))}
          {busy && <View style={{ alignSelf: "flex-start", backgroundColor: P.card, borderRadius: 18, padding: 10, borderWidth: 1, borderColor: P.line }}><Dots /></View>}
        </ScrollView>
      )}
      {!nb && <View style={{ flexDirection: "row", gap: 8, padding: 10, alignItems: "flex-end", borderTopWidth: 1, borderColor: P.line, backgroundColor: P.card }}>
        <TextInput value={txt} onChangeText={setTxt} multiline placeholder="Message Pi…" placeholderTextColor={P.mute} onKeyPress={(e: any) => { if (Platform.OS === "web" && e.nativeEvent.key === "Enter" && !e.nativeEvent.shiftKey) { e.preventDefault?.(); send(txt); } }} style={{ flex: 1, maxHeight: 120, borderWidth: 1.5, borderColor: P.line, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, color: P.ink, backgroundColor: P.bg }} />
        <Btn l="➤" dis={busy || !txt.trim()} onPress={() => send(txt)} style={{ paddingHorizontal: 16 }} />
      </View>}
    </View>
  );
}

/* ============================== PROFILE ============================== */
function Profile() {
  const [studio, setStudio] = useState(false);
  const { s, up, P } = useC();
  const [nm, setNm] = useState(s.name), [exp, setExp] = useState(""), [imp, setImp] = useState(""), [note, setNote] = useState(""), [rc, setRc] = useState(""), [test, setTest] = useState("");
  const av = s.av;
  const setAv = (g: string, i: number) => { const k = g + i, p = AVP[k]; if (p && !av.own.includes(k)) { if (s.gems < p) return setNote(`Need ${p} 💎 for that item.`); up({ gems: s.gems - p, av: { ...av, [g]: i, own: [...av.own, k] } }); } else up({ av: { ...av, [g]: i } }); };
  const Sw = ({ g, cols }: any) => <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>{cols.map((c: string, i: number) => { const k = g + i, lock = AVP[k] && !av.own.includes(k); return <Pressable key={i} onPress={() => setAv(g, i)} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: av[g] === i ? 3 : 1, borderColor: av[g] === i ? P.ink : P.line, alignItems: "center", justifyContent: "center" }}>{lock ? <Text style={{ fontSize: 12 }}>🔒</Text> : null}</Pressable>; })}</View>;
  const Ch = ({ g, labels }: any) => <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>{labels.map((l: string, i: number) => { const k = g + i, p = AVP[k], lock = p && !av.own.includes(k); return <Chip key={i} on={av[g] === i} l={lock ? `${l} 🔒${p}💎` : l} onPress={() => setAv(g, i)} />; })}</View>;
  const copy = (t: string) => { try { (navigator as any).clipboard?.writeText(t); setNote("Copied!"); } catch { setNote("Select the text and copy it."); } };
  const create = async () => { const n = nm.trim(); if (n.length < 3) return setNote("Pick a username with 3+ characters."); const code = mkCode(); up({ name: n, code, acct: true }); await api("/account", { name: n, code }); setNote("Account created! Save your recovery code."); };
  const restore = async () => { const r = await api("/restore", { code: rc.trim() }); if (r?.data) { up({ ...r.data, code: rc.trim(), acct: true }); setNote("Progress restored."); } else setNote(SERVER_URL ? "Code not found." : "Server not connected yet — use Import (below) to move progress for now."); };
  const doImport = () => { try { const o = JSON.parse(imp); up({ ...o, av: { ...DEF.av, ...o.av }, city: { ...DEF.city, ...o.city } }); setNote("Imported!"); setImp(""); } catch { setNote("That backup text isn't valid."); } };
  const testAI = async () => { setTest("Testing…"); try { const r = await llm(s, [{ r: "u", t: "Reply with the single word: OK" }], { max: 20, temp: 0 }); setTest("✅ Connected: " + r.trim().slice(0, 30)); } catch (e) { setTest("❌ " + errText(e)); } };
  const ti = (v: string, f: any, ph: string, sec?: boolean) => <TextInput value={v} onChangeText={f} placeholder={ph} secureTextEntry={sec} autoCapitalize="none" autoCorrect={false} style={{ borderWidth: 1.5, borderColor: P.line, borderRadius: 12, padding: 10, color: P.ink, backgroundColor: P.card }} />;
  const topics = Object.entries(s.stats).filter(([, v]: any) => v.t >= 2).sort((a: any, b: any) => b[1].t - a[1].t).slice(0, 6);
  if (studio) return <Studio close={() => setStudio(false)} />;
  return (
    <ScrollView contentContainerStyle={dpad}>
      {!!note && <Card><Tx style={{ fontWeight: "700" }}>{note}</Tx></Card>}
      <Card style={{ alignItems: "center" }}><Avatar av={av} size={200} full anim /><Tx style={{ fontSize: 18, fontWeight: "800" }}>{s.name || "Guest"}</Tx><Tx style={{ color: P.mute }}>⚡ {s.xp} XP • 🔥 {s.streak}d • 🏆 {s.trophies} • 🏰 floor {s.dBest}</Tx></Card>
      <Btn l="🎨 Open Avatar Studio (hats, outfits, colours, emotes…)" onPress={() => setStudio(true)} />
      <Card><Tx style={{ fontWeight: "800" }}>👤 Account (no email needed)</Tx>
        {s.acct ? <><Tx>Username: <Tx style={{ fontWeight: "800" }}>{s.name}</Tx></Tx><Tx>Recovery code: <Tx style={{ fontFamily: MONO, fontWeight: "800" }}>{s.code}</Tx></Tx><Btn sm l="Copy code" onPress={() => copy(s.code)} /><Btn sm c="gold" l="Switch account / restore another" onPress={() => { up({ acct: false }); setNote("Enter a recovery code below to load another account. Your current code was: " + s.code + " — save it first!"); }} /><Tx style={{ fontSize: 12, color: P.mute }}>{SERVER_URL ? "Progress syncs automatically." : "Progress is saved on this device. It will sync to the server once one is connected."}</Tx></>
          : <>{ti(nm, setNm, "Choose a username")}<Btn l="Create account" onPress={create} />{ti(rc, setRc, "…or enter a recovery code")}<Btn sm c="gold" l="Restore progress" onPress={restore} /></>}</Card>
      <Card><Tx style={{ fontWeight: "800" }}>🤖 AI settings</Tx>
        <View style={{ flexDirection: "row", gap: 6 }}><Chip l="☁️ Gemini (cloud)" on={s.prov === "gemini"} onPress={() => up({ prov: "gemini" })} /><Chip l="💻 Gemma (local)" on={s.prov === "gemma"} onPress={() => up({ prov: "gemma" })} /></View>
        {s.prov === "gemini" ? <>{ti(s.key, (v: string) => up({ key: v }), "Gemini API key", true)}{ti(s.model, (v: string) => up({ model: v }), "Model, e.g. gemini-3.5-flash")}<Tx style={{ fontSize: 11, color: P.mute }}>Get a free key at aistudio.google.com. Stored only on this device. If a model name fails, the app automatically tries other Gemini models. Free-tier prompts may be used by Google to improve its products — don't type personal info.</Tx></>
          : <>{ti(s.gUrl, (v: string) => up({ gUrl: v }), "Local server URL")}{ti(s.gModel, (v: string) => up({ gModel: v }), "Gemma model name")}<Tx style={{ fontSize: 12, color: P.mute }}>1) Download Gemma from the official page below. 2) Run it with Ollama (e.g. "ollama run gemma3"). 3) For browser use, start Ollama with OLLAMA_ORIGINS="*". Pi then talks to it automatically.</Tx></>}
        <Btn sm c="vio" l="⬇ Download Gemma (official page)" onPress={() => Linking.openURL(GEMMA_PAGE)} /><Btn sm l="Test connection" onPress={testAI} />{!!test && <Tx>{test}</Tx>}</Card>
      <Card><Tx style={{ fontWeight: "800" }}>⚙️ Settings</Tx><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <Chip l={"Language: " + s.lang.toUpperCase()} onPress={() => up({ lang: s.lang === "en" ? "hi" : "en" })} /><Chip l={"Colour-blind palette: " + (s.cb ? "ON" : "OFF")} onPress={() => up({ cb: !s.cb })} /><Chip l={"Reduce motion: " + (s.rm ? "ON" : "OFF")} onPress={() => up({ rm: !s.rm })} /><Chip l={"Dyslexia spacing: " + (s.dys ? "ON" : "OFF")} onPress={() => up({ dys: !s.dys })} /></View></Card>
      <Card><Tx style={{ fontWeight: "800" }}>📊 Your skills</Tx>{topics.length === 0 ? <Tx style={{ color: P.mute }}>Play quests and practice to see your stats. Duel AIs use these.</Tx> : topics.map(([k, v]: any) => <View key={k} style={{ gap: 3 }}><Tx style={{ fontSize: 12 }}>{k} — {Math.round((100 * v.c) / v.t)}% of {v.t} • {(v.ms / 1000).toFixed(1)}s avg</Tx><Bar c="ok" v={v.c / v.t} h={6} /></View>)}</Card>
      <Card><Tx style={{ fontWeight: "800" }}>💾 Backup</Tx><Btn sm l="Show backup text" onPress={() => setExp(JSON.stringify(syncPayload(s)))} />{!!exp && <><TextInput value={exp} editable={false} multiline selectTextOnFocus style={{ maxHeight: 90, borderWidth: 1, borderColor: P.line, borderRadius: 10, padding: 8, fontSize: 10, color: P.ink }} /><Btn sm c="gold" l="Copy" onPress={() => copy(exp)} /></>}{ti(imp, setImp, "Paste backup text to import")}<Btn sm c="gold" dis={!imp} l="Import" onPress={doImport} /></Card>
    </ScrollView>
  );
}

/* ============================== APP ============================== */
function useSave() {
  const [s, setS] = useState<any>(DEF), [ready, setReady] = useState(false), ref = useRef<any>(DEF);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((r) => {
      if (r) { try { const o = JSON.parse(r), n = { ...DEF, ...o, av: { ...DEF.av, ...o.av }, city: { ...DEF.city, ...o.city } }; if (n.lastDay && dayGap(n.lastDay, today()) > 1) n.streak = 0; ref.current = n; setS(n); } catch {} }
      setReady(true);
    }).catch(() => setReady(true));
  }, []);
  const up = useCallback((p: any) => { const n = { ...ref.current, ...(typeof p === "function" ? p(ref.current) : p) }; ref.current = n; setS(n); }, []);
  useEffect(() => { if (!ready) return; const t = setTimeout(() => { AsyncStorage.setItem(KEY, JSON.stringify(ref.current)).catch(() => {}); }, 400); return () => clearTimeout(t); }, [s, ready]);
  return { s, up, ready };
}
function TabBtn({ e, on, label, onPress }: any) {
  const { P, rm } = useC(); const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { Animated.spring(v, { toValue: on ? 1 : 0, useNativeDriver: ND, friction: 5, tension: 120 }).start(); }, [on]);
  return (<Pressable onPress={onPress} accessibilityLabel={label} style={{ flex: 1, alignItems: "center", paddingVertical: 5, borderRadius: 12, backgroundColor: on ? P.alt : "transparent" }}><Animated.Text style={{ fontSize: 20, transform: [{ scale: rm ? 1 : v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) }, { translateY: rm ? 0 : v.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) }] }}>{e}</Animated.Text><Text style={{ fontSize: 10, fontWeight: "700", color: on ? P.pri : P.mute }}>{label}</Text></Pressable>);
}
const TABS: [string, string][] = [["quests", "🗺️"], ["practice", "🎯"], ["duels", "⚔️"], ["city", "🏙️"], ["pi", "🦊"], ["lab", "🧪"], ["more", "⭐"], ["profile", "🙂"]];
export default function App() {
  const { s, up, ready } = useSave(); const [tab, setTab] = useState("quests"), [draft, setDraft] = useState(""), fade = useRef(new Animated.Value(1)).current;
  const P = { ...(s.cb ? CB : LIGHT), ...((THEMES[s.theme || 0] || THEMES[0]).p) }, t = T[s.lang] || T.en;
  const go = useCallback((tb: string, d?: string) => { if (d) setDraft(d); setTab(tb); }, []);
  useEffect(() => { if (s.rm) return; fade.setValue(0); Animated.timing(fade, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start(); }, [tab]);
  useEffect(() => { if (!SERVER_URL || !s.acct) return; const id = setTimeout(() => api("/sync", { code: s.code, data: syncPayload(s) }), 8000); return () => clearTimeout(id); }, [s]);
  const ctx = useMemo(() => ({ s, up, P, rm: s.rm, dys: s.dys }), [s, P]);
  if (!ready) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: LIGHT.bg }}><ActivityIndicator /></View>;
  return (
    <Ctx.Provider value={ctx}>
      <SafeAreaView style={{ flex: 1, backgroundColor: P.bg, ...(Platform.OS === "web" ? ({ backgroundImage: `radial-gradient(${P.line} 1px, transparent 1px)`, backgroundSize: "18px 18px" } as any) : {}) }}>
        <View style={{ paddingHorizontal: 12, paddingVertical: 8, backgroundColor: P.card, borderBottomWidth: 1, borderColor: P.line, ...(Platform.OS === "web" ? ({ boxShadow: "0 2px 14px rgba(20,30,50,.07)" } as any) : { elevation: 2 }) }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Pressable onPress={() => setTab("profile")} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Avatar av={s.av} size={42} ring={ringC(lvlOf(s.xp))} /><View><Text style={{ color: P.fox, fontWeight: "900", fontSize: 16 }} numberOfLines={1}>{s.name || "MathQuest"}</Text><Text style={{ color: P.mute, fontSize: 11, fontWeight: "700" }}>Lv {lvlOf(s.xp)} · {lvT(lvlOf(s.xp))}</Text></View></Pressable>
            <View style={{ flexDirection: "row", gap: 6 }}>{[["🔥", s.streak], ["🪙", s.coins], ["💎", s.gems]].map(([e, v]: any) => <View key={e} style={{ flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: P.alt, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}><Text style={{ fontSize: 12 }}>{e}</Text><Text style={{ color: P.ink, fontWeight: "800", fontSize: 12 }}>{v}</Text></View>)}</View>
          </View>
        </View>
        <View style={{ height: 3, backgroundColor: P.alt }}><View style={{ height: 3, width: `${Math.round(100 * (s.xp - 40 * (lvlOf(s.xp) - 1) ** 2) / (40 * lvlOf(s.xp) ** 2 - 40 * (lvlOf(s.xp) - 1) ** 2))}%` as any, backgroundColor: P.fox }} /></View>
        <Animated.View style={{ flex: 1, opacity: fade }}>
          {tab === "quests" && <Quests go={go} />}{tab === "practice" && <Practice go={go} />}{tab === "duels" && <Duels go={go} />}{tab === "city" && <City />}{tab === "pi" && <PiChat draft={draft} clear={() => setDraft("")} />}{tab === "lab" && <Lab go={go} />}{tab === "more" && <More go={go} />}{tab === "profile" && <Profile />}
        </Animated.View>
        <View style={{ flexDirection: "row", margin: 8, marginTop: 2, borderRadius: 24, borderWidth: 1, borderColor: P.line, backgroundColor: P.card, paddingVertical: 4, paddingHorizontal: 4, ...(Platform.OS === "web" ? ({ boxShadow: "0 6px 24px rgba(20,30,50,.14)" } as any) : { elevation: 6 }) }}>
          {TABS.map(([k, e]) => <TabBtn key={k} k={k} e={e} on={tab === k} label={t[k]} onPress={() => setTab(k)} />)}
        </View>
      </SafeAreaView>
    </Ctx.Provider>
  );
}

/* ============================== MORE: extras ============================== */
const DQ: any[] = [
  { k: "ans", n: "Answer 15 questions", g: 15, r: [25, 15, 0] }, { k: "ok", n: "Get 10 answers right", g: 10, r: [30, 15, 0] }, { k: "stg", n: "Complete a roadmap stage", g: 1, r: [30, 20, 1] },
  { k: "duel", n: "Win a duel", g: 1, r: [30, 25, 1] }, { k: "floor", n: "Clear 2 dungeon floors", g: 2, r: [30, 25, 0] }, { k: "cont", n: "Finish a city contract", g: 1, r: [25, 30, 0] },
];
const totOk = (s: any) => Object.values(s.stats).reduce((a: number, v: any) => a + v.c, 0) as number;
const ACH: any[] = [
  { n: "First steps", e: "🐣", d: "Answer a question", f: (s: any) => Object.keys(s.stats).length > 0 }, { n: "Sharp mind", e: "🎯", d: "100 correct answers", f: (s: any) => totOk(s) >= 100 },
  { n: "On fire", e: "🔥", d: "3-day streak", f: (s: any) => s.streak >= 3 }, { n: "Week warrior", e: "🗓️", d: "7-day streak", f: (s: any) => s.streak >= 7 },
  { n: "Roadrunner", e: "🗺️", d: "Reach stage 10", f: (s: any) => s.stage >= 10 }, { n: "Climber", e: "⛰️", d: "Reach stage 25", f: (s: any) => s.stage >= 25 }, { n: "Summit", e: "🌌", d: "Reach the last realm", f: (s: any) => s.stage >= 52 },
  { n: "Perfectionist", e: "⭐", d: "3 stars on a stage", f: (s: any) => Object.values(s.stars).some((v: any) => v >= 3) }, { n: "Duelist", e: "⚔️", d: "Win a duel", f: (s: any) => s.wins >= 1 }, { n: "Champion", e: "🏆", d: "Win 10 duels", f: (s: any) => s.wins >= 10 },
  { n: "Delver", e: "🏰", d: "Dungeon floor 5", f: (s: any) => s.dBest >= 5 }, { n: "Deep diver", e: "🐉", d: "Dungeon floor 10", f: (s: any) => s.dBest >= 10 },
  { n: "Architect", e: "🏗️", d: "Build 5 buildings", f: (s: any) => Object.keys(s.city.tiles).length >= 5 }, { n: "Popular", e: "👥", d: "50 city visitors", f: (s: any) => s.city.visitors >= 50 },
  { n: "Stylish", e: "🎨", d: "Unlock 3 avatar items", f: (s: any) => s.av.own.length >= 3 }, { n: "Scholar", e: "📓", d: "Save 3 notes", f: (s: any) => s.notes.length >= 3 }, { n: "Leveled up", e: "🎖️", d: "Reach level 10", f: (s: any) => lvlOf(s.xp) >= 10 },
];
const lvlOf = (xp: number) => Math.floor(Math.sqrt(xp / 40)) + 1;
const VAULT: any[] = [
  { n: "Area of a circle", f: "A = πr²", d: ["r"], v: [5], c: (r: number) => PI * r * r }, { n: "Circumference", f: "C = 2πr", d: ["r"], v: [5], c: (r: number) => 2 * PI * r },
  { n: "Triangle area", f: "A = ½ b h", d: ["b", "h"], v: [6, 4], c: (b: number, h: number) => (b * h) / 2 }, { n: "Pythagoras", f: "c = √(a² + b²)", d: ["a", "b"], v: [3, 4], c: (a: number, b: number) => Math.hypot(a, b) },
  { n: "Quadratic formula", f: "x = (−b ± √(b² − 4ac)) / 2a", d: ["a", "b", "c"], v: [1, -3, 2], c: (a: number, b: number, c: number) => { const D = b * b - 4 * a * c; return !a ? "not quadratic" : D < 0 ? "no real roots" : `${fm((-b + Math.sqrt(D)) / (2 * a))}  or  ${fm((-b - Math.sqrt(D)) / (2 * a))}`; } },
  { n: "Slope", f: "m = (y₂ − y₁)/(x₂ − x₁)", d: ["x₁", "y₁", "x₂", "y₂"], v: [0, 1, 3, 7], c: (a: number, b: number, c: number, d: number) => (c === a ? "undefined" : (d - b) / (c - a)) },
  { n: "Distance", f: "d = √((x₂−x₁)² + (y₂−y₁)²)", d: ["x₁", "y₁", "x₂", "y₂"], v: [0, 0, 6, 8], c: (a: number, b: number, c: number, d: number) => Math.hypot(c - a, d - b) },
  { n: "Compound interest", f: "A = P(1 + r/n)^(nt)", d: ["P", "r %", "n", "t yrs"], v: [1000, 5, 12, 10], c: (p: number, r: number, n: number, t: number) => p * (1 + r / 100 / n) ** (n * t) },
  { n: "Arithmetic series sum", f: "S = n/2 · (2a + (n−1)d)", d: ["a", "d", "n"], v: [2, 3, 10], c: (a: number, d: number, n: number) => (n / 2) * (2 * a + (n - 1) * d) },
  { n: "Combinations", f: "C(n,k) = n! / (k!(n−k)!)", d: ["n", "k"], v: [10, 3], c: (n: number, k: number) => { let r = 1; for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1); return Math.round(r); } },
  { n: "Derivative of axⁿ", f: "d/dx (axⁿ) = a·n·xⁿ⁻¹", d: ["a", "n", "x"], v: [3, 4, 2], c: (a: number, n: number, x: number) => a * n * x ** (n - 1) }, { n: "Integral of axⁿ from 0 to x", f: "∫ a tⁿ dt = a·xⁿ⁺¹/(n+1)", d: ["a", "n", "x"], v: [3, 2, 4], c: (a: number, n: number, x: number) => (a * x ** (n + 1)) / (n + 1) },
  ...Object.entries(SHAPES).flatMap(([k, sh]: any) => [{ n: `Volume of a ${k}`, f: sh.fv, d: sh.dims, v: sh.dims.map(() => 3), c: sh.V }, { n: `Surface area of a ${k}`, f: sh.fs, d: sh.dims, v: sh.dims.map(() => 3), c: sh.S }]),
];
function More({ go }: any) {
  const [sub, setSub] = useState("daily");
  const tabs = [["daily", "📅 Daily"], ["badges", "🏅 Badges"], ["vault", "📚 Formulas"], ["miss", "❌ Mistakes"], ["speed", "⚡ Speed"], ["sheet", "🖨️ Worksheet"], ["calc", "🧮 Calc"], ["graph", "📈 Graph"], ["units", "📏 Units"], ["g24", "🃏 24 Game"], ["match", "🧠 Match"], ["focus", "⏳ Focus"], ["stats", "📊 Stats"], ["themes", "🎨 Themes"], ["avatar", "👤 Avatar"]];
  return (<View style={{ flex: 1, width: "100%", maxWidth: 640, minWidth: 0, alignSelf: "center", overflow: "hidden" }}><ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0, minHeight: 54 }} contentContainerStyle={{ gap: 6, padding: 10, alignItems: "center" }} showsHorizontalScrollIndicator={false}>{tabs.map(([k, l]) => <Chip key={k} l={l} on={sub === k} onPress={() => setSub(k)} />)}</ScrollView>
    <Fade key={sub} style={{ flex: 1 }}>{sub === "daily" ? <Daily go={go} /> : sub === "badges" ? <Badges /> : sub === "vault" ? <Vault /> : sub === "miss" ? <Mistakes go={go} /> : sub === "speed" ? <Speed /> : sub === "sheet" ? <Sheet /> : sub === "calc" ? <Calc /> : sub === "graph" ? <Graph /> : sub === "units" ? <Units /> : sub === "g24" ? <Game24 /> : sub === "match" ? <Match /> : sub === "focus" ? <Focus /> : sub === "stats" ? <Stats go={go} /> : sub === "avatar" ? <Studio /> : <Themes />}</Fade></View>);
}
function Daily({ go }: any) {
  const { s, up, P } = useC(); const fresh = s.dq.d === today(), dq = fresh ? s.dq : { ans: 0, ok: 0, stg: 0, duel: 0, cont: 0, floor: 0, cl: {} }, pz = s.pz, [ld, setLd] = useState(false);
  useEffect(() => { if (pz.d === today() || ld) return; setLd(true); genQs(s, "a challenging puzzle-style problem", pk(STG)[2], 3, 1).then((q) => { up({ pz: { d: today(), q: q[0], done: false, pick: null } }); setLd(false); }); }, [pz.d]);
  const claim = (q: any) => { up((x: any) => { const base = x.dq.d === today() ? x.dq : { d: today(), ans: 0, ok: 0, stg: 0, duel: 0, cont: 0, floor: 0, cl: {} }; return { dq: { ...base, cl: { ...base.cl, [q.k]: true } } }; }); gain(up, q.r[0], q.r[1], q.r[2]); };
  const pick = (j: number) => { if (pz.pick !== null) return; const ok = j === pz.q.a; rec(up, pz.q.topic, ok, 15000, pz.q); up({ pz: { ...pz, pick: j, done: true } }); if (ok) gain(up, 40, 25, 2); };
  return (
    <ScrollView contentContainerStyle={dpad}>
      <LoginCal />
      <Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>📅 Daily quests</Tx>{DQ.map((q) => { const v = Math.min(q.g, dq[q.k] || 0), done = v >= q.g, cl = dq.cl && dq.cl[q.k]; return (<View key={q.k} style={{ gap: 4 }}><View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Tx style={{ flex: 1, fontWeight: "700" }}>{q.n} ({v}/{q.g})</Tx><Btn sm c={cl ? "pri" : "ok"} dis={!done || cl} l={cl ? "Claimed" : `+${q.r[0]}XP +${q.r[1]}🪙${q.r[2] ? " +" + q.r[2] + "💎" : ""}`} onPress={() => claim(q)} /></View><Bar c="ok" v={v / q.g} h={6} /></View>); })}<Tx style={{ fontSize: 11, color: P.mute }}>Quests reset every day.</Tx></Card>
      <Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>🧩 Daily puzzle</Tx>{!pz.q || pz.d !== today() ? <Spin t="Cooking up today's puzzle…" /> : <><Tx style={{ fontSize: 16, fontWeight: "700" }}>{pz.q.q}</Tx><Opts q={pz.q} pick={pz.pick} onPick={pick} />{pz.pick !== null && <Why q={pz.q} ok={pz.pick === pz.q.a} go={go} />}{pz.pick !== null && <Tx style={{ fontSize: 12, color: P.mute }}>{pz.pick === pz.q.a ? "+40 XP +25 🪙 +2 💎 earned. " : ""}Come back tomorrow for a new one.</Tx>}</>}</Card>
    </ScrollView>
  );
}
function Badges() {
  const { s, P } = useC(); const n = ACH.filter((a) => a.f(s)).length;
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>🎖️ Level {lvlOf(s.xp)}  ·  {n}/{ACH.length} badges</Tx><Bar v={(s.xp - 40 * (lvlOf(s.xp) - 1) ** 2) / (40 * lvlOf(s.xp) ** 2 - 40 * (lvlOf(s.xp) - 1) ** 2)} /><Tx style={{ fontSize: 11, color: P.mute }}>{40 * lvlOf(s.xp) ** 2 - s.xp} XP to level {lvlOf(s.xp) + 1}</Tx></Card>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{ACH.map((a) => { const on = a.f(s); return <View key={a.n} style={{ width: "47%", flexGrow: 1, opacity: on ? 1 : 0.45 }}><Card style={{ alignItems: "center", padding: 10 }}><Tx style={{ fontSize: 30 }}>{on ? a.e : "🔒"}</Tx><Tx style={{ fontWeight: "800", textAlign: "center" }}>{a.n}</Tx><Tx style={{ fontSize: 11, color: P.mute, textAlign: "center" }}>{a.d}</Tx></Card></View>; })}</View></ScrollView>);
}
function Vault() {
  const { P } = useC(); const [q, setQ] = useState(""), [o, setO] = useState(-1), [vals, setVals] = useState<any>({});
  const list = VAULT.map((v, i) => ({ v, i })).filter(({ v }) => (v.n + v.f).toLowerCase().includes(q.toLowerCase()));
  return (<ScrollView contentContainerStyle={dpad}><TextInput value={q} onChangeText={setQ} placeholder="Search formulas (e.g. cone, slope, interest)" placeholderTextColor={P.mute} style={{ borderWidth: 1.5, borderColor: P.line, borderRadius: 12, padding: 10, color: P.ink, backgroundColor: P.card }} />
    {list.map(({ v, i }) => { const cur = (vals[i] || v.v) as number[]; let r: any; try { r = v.c(...cur); r = typeof r === "number" ? fm(r) : r; } catch { r = "—"; }
      return (<Card key={i}><Pressable onPress={() => setO(o === i ? -1 : i)}><Tx style={{ fontWeight: "800" }}>{v.n} {o === i ? "▾" : "▸"}</Tx><Tx style={{ fontFamily: MONO, color: P.pri }}>{v.f}</Tx></Pressable>
        {o === i && <>{v.d.map((nme: string, k: number) => <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Tx style={{ width: 64 }}>{nme}</Tx><Btn sm c="gold" l="−" onPress={() => setVals({ ...vals, [i]: cur.map((x, j) => (j === k ? x - 1 : x)) })} /><Tx style={{ width: 50, textAlign: "center", fontWeight: "800" }}>{cur[k]}</Tx><Btn sm c="gold" l="+" onPress={() => setVals({ ...vals, [i]: cur.map((x, j) => (j === k ? x + 1 : x)) })} /></View>)}<Tx style={{ fontSize: 16, fontWeight: "800" }}>= {r}</Tx></>}</Card>); })}</ScrollView>);
}
function Mistakes({ go }: any) {
  const { s, up, P } = useC(); const [i, setI] = useState<number | null>(null), [pick, setPick] = useState<number | null>(null); const cur = i !== null ? s.miss[i] : null;
  const ans = (j: number) => { setPick(j); if (j === cur.a) { gain(up, 10, 2); up({ miss: s.miss.filter((_: any, k: number) => k !== i) }); } };
  if (cur) return (<ScrollView contentContainerStyle={dpad}><Tx style={{ fontWeight: "800" }}>Retry round • double XP</Tx><QCard q={cur} /><Opts q={cur} pick={pick} onPick={ans} />{pick !== null && <><Why q={cur} ok={pick === cur.a} go={go} /><Btn l={s.miss.length ? "Next mistake" : "Done"} onPress={() => { setPick(null); setI(pick === cur.a ? (s.miss.length ? 0 : null) : (i! + 1 < s.miss.length ? i! + 1 : null)); }} /></>}</ScrollView>);
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>❌ Mistake bank ({s.miss.length})</Tx><Tx style={{ color: P.mute }}>Every question you get wrong lands here. Answer it correctly to clear it and earn double XP.</Tx><Btn dis={!s.miss.length} l="Retry my mistakes" onPress={() => { setI(0); setPick(null); }} /></Card>{s.miss.slice(0, 8).map((m: any, k: number) => <Card key={k}><Tx style={{ fontSize: 12 }}>{m.q}</Tx></Card>)}</ScrollView>);
}
function Speed() {
  const { s, up, P } = useC(); const [run, setRun] = useState<any>(null), [tl, setTl] = useState(60); const K = ["arith", "pct", "neg", "exp", "order"];
  const mkq = (n: number) => localQ(pk(K), n >= 16 ? 2 : n >= 8 ? 1 : 0);
  useEffect(() => { if (!run || run.over) return; const id = setInterval(() => setTl((t) => Math.max(0, t - 0.1)), 100); return () => clearInterval(id); }, [run?.over, !!run]);
  useEffect(() => { if (run && !run.over && tl <= 0) { gain(up, run.ok * 3, run.ok * 2, run.ok >= 15 ? 1 : 0); up({ spd: Math.max(s.spd || 0, run.ok) }); setRun({ ...run, over: true }); } }, [tl]);
  const ans = (j: number) => { const ok = j === run.q.a; rec(up, run.q.topic, ok, 3000, run.q); const n = run.ok + (ok ? 1 : 0); setRun({ ...run, ok: n, n: run.n + 1, q: mkq(n) }); };
  if (!run) return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>⚡ Speed round</Tx><Tx style={{ color: P.mute }}>60 seconds of mental maths. Score as many as you can. Reward: 3 XP and 2 🪙 per correct answer. Best: {s.spd || 0}</Tx><Btn l="Go!" onPress={() => { setRun({ ok: 0, n: 0, q: mkq(0) }); setTl(60); }} /></Card></ScrollView>);
  if (run.over) return (<ScrollView contentContainerStyle={dpad}><Card style={{ alignItems: "center" }}><Tx style={{ fontSize: 40 }}>⚡</Tx><Tx style={{ fontSize: 24, fontWeight: "800" }}>{run.ok} correct of {run.n}</Tx><Tx>+{run.ok * 3} XP  +{run.ok * 2} 🪙</Tx></Card><Btn l="Again" onPress={() => { setRun({ ok: 0, n: 0, q: mkq(0) }); setTl(60); }} /><Btn c="gold" l="Back" onPress={() => setRun(null)} /></ScrollView>);
  return (<ScrollView contentContainerStyle={dpad}><View style={{ flexDirection: "row", justifyContent: "space-between" }}><Tx style={{ fontWeight: "800" }}>⏱ {Math.ceil(tl)}s</Tx><Tx style={{ fontWeight: "800" }}>✅ {run.ok}</Tx></View><Bar c="bad" v={tl / 60} h={10} /><Card><Tx style={{ fontSize: 22, fontWeight: "800" }}>{run.q.q}</Tx></Card><Opts key={run.n} q={run.q} pick={null} onPick={ans} /></ScrollView>);
}

/* ============================== SCENERY + QUESTS ============================== */
const gr = (a: string, b: string): any => (Platform.OS === "web" ? { backgroundImage: `linear-gradient(${a},${b})` } : { backgroundColor: b });
const rn = (i: number, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const Tri = ({ x, w, h, c, b = 0, o = 1 }: any) => <View pointerEvents="none" style={{ position: "absolute", left: x, bottom: b, width: 0, height: 0, borderLeftWidth: w / 2, borderRightWidth: w / 2, borderBottomWidth: h, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: c, opacity: o }} />;
const Blob = ({ x, w, h = w, c, b, t, o = 1, rr }: any) => <View pointerEvents="none" style={{ position: "absolute", left: x, width: w, height: h, borderRadius: rr ?? w / 2, backgroundColor: c, opacity: o, ...(t !== undefined ? { top: t } : { bottom: b || 0 }) }} />;
const Peak = ({ x, w, h, c, cap, b = 0 }: any) => (<><Tri x={x} w={w} h={h} c={c} b={b} />{cap && <Tri x={x + (w * 0.64) / 2} w={w * 0.36} h={h * 0.36} c={cap} b={b + h * 0.64} />}</>);
function useLoop(dur: number, delay = 0) {
  const { rm } = useC(); const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (rm) return; const l = Animated.loop(Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: dur, easing: Easing.linear, useNativeDriver: ND })])); l.start(); return () => l.stop(); }, [rm]);
  return v;
}
function Drift({ W, y, dur = 40000, delay = 0, children, rev }: any) {
  const v = useLoop(dur, delay);
  return <Animated.View pointerEvents="none" style={{ position: "absolute", top: y, left: 0, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: rev ? [W + 40, -160] : [-160, W + 40] }) }] }}>{children}</Animated.View>;
}
function Bob({ x, y, dur = 2600, amp = 8, children, delay = 0 }: any) {
  const { rm } = useC(); const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (rm) return; const l = Animated.loop(Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: dur, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }), Animated.timing(v, { toValue: 0, duration: dur, easing: Easing.inOut(Easing.sin), useNativeDriver: ND })])); l.start(); return () => l.stop(); }, [rm]);
  return <Animated.View pointerEvents="none" style={{ position: "absolute", left: x, top: y, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, amp] }) }] }}>{children}</Animated.View>;
}
function Twinkle({ x, y, s, dur, delay }: any) {
  const v = useLoop(dur, delay);
  return <Animated.View pointerEvents="none" style={{ position: "absolute", left: x, top: y, width: s, height: s, borderRadius: s, backgroundColor: "#fff", opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.15, 1, 0.15] }) }} />;
}
function Flake({ x, W, H, s, dur, delay }: any) {
  const v = useLoop(dur, delay);
  return <Animated.View pointerEvents="none" style={{ position: "absolute", left: x, top: -10, width: s, height: s, borderRadius: s, backgroundColor: "#fff", opacity: 0.85, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, H] }) }, { translateX: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 14, -6] }) }] }} />;
}
function Pulse({ children, dur = 3000, lo = 0.35, hi = 0.8, style }: any) {
  const v = useLoop(dur);
  return <Animated.View pointerEvents="none" style={[style, { opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [lo, hi, lo] }) }]}>{children}</Animated.View>;
}
const Cloud = ({ s = 1, o = 0.9 }: any) => (<View style={{ width: 110 * s, height: 44 * s, opacity: o }}><Blob x={0} b={0} w={60 * s} h={28 * s} c="#fff" rr={20 * s} /><Blob x={24 * s} b={8 * s} w={50 * s} h={36 * s} c="#fff" rr={20 * s} /><Blob x={56 * s} b={0} w={54 * s} h={26 * s} c="#fff" rr={20 * s} /></View>);
const Sun = ({ x, t, s = 70, c = "#FFE066" }: any) => (<><Blob x={x - s * 0.4} t={t - s * 0.4} w={s * 1.8} c={c} o={0.18} /><Blob x={x} t={t} w={s} c={c} /></>);
const Tree = ({ x, b, s = 1, c = "#2F7D32" }: any) => (<><View pointerEvents="none" style={{ position: "absolute", left: x + 9 * s, bottom: b, width: 6 * s, height: 14 * s, backgroundColor: "#6B4423" }} /><Tri x={x} w={24 * s} h={26 * s} c={c} b={b + 10 * s} /><Tri x={x + 3 * s} w={18 * s} h={20 * s} c={c} b={b + 24 * s} /></>);

const SCENES: ((W: number, H: number) => any)[] = [
  (W, H) => (<>{/* Number Valley: rolling hills, sun, clouds, trees */}
    <Sun x={W * 0.72} t={H * 0.1} /><Drift W={W} y={H * 0.08} dur={52000}><Cloud s={1.1} /></Drift><Drift W={W} y={H * 0.2} dur={70000} delay={9000}><Cloud s={0.8} o={0.8} /></Drift>
    <Blob x={-W * 0.4} w={W * 1.3} c="#B8E39A" b={-W * 0.78} /><Blob x={W * 0.2} w={W * 1.4} c="#9BD67A" b={-W * 0.85} /><Blob x={-W * 0.2} w={W * 1.2} c="#7CC45B" b={-W * 0.78} />
    <Tree x={W * 0.12} b={H * 0.17} s={1.2} /><Tree x={W * 0.2} b={H * 0.15} s={0.9} c="#3C9A40" /><Tree x={W * 0.78} b={H * 0.1} s={1.3} /><Tree x={W * 0.88} b={H * 0.13} s={0.8} c="#3C9A40" /></>),
  (W, H) => (<>{/* Algebra Peaks: layered mountains with snow caps */}
    <Sun x={W * 0.15} t={H * 0.07} s={54} c="#FFF3B0" /><Drift W={W} y={H * 0.17} dur={60000}><Cloud s={1} /></Drift>
    <Peak x={-W * 0.1} w={W * 0.8} h={H * 0.5} c="#9FB6DC" cap="#fff" /><Peak x={W * 0.35} w={W * 0.85} h={H * 0.58} c="#8CA6D2" cap="#fff" />
    <Drift W={W} y={H * 0.36} dur={45000} delay={5000} rev><Cloud s={1.3} o={0.75} /></Drift>
    <Peak x={-W * 0.25} w={W * 0.9} h={H * 0.38} c="#5F7FB8" cap="#EAF1FF" /><Peak x={W * 0.3} w={W * 0.9} h={H * 0.34} c="#4C6DA6" cap="#EAF1FF" /><Peak x={W * 0.6} w={W * 0.7} h={H * 0.26} c="#3E5C94" />
    <Blob x={-W * 0.2} w={W * 1.5} c="#2F4A7C" b={-W * 1.2} /></>),
  (W, H) => (<>{/* Geometry Isles: sea, islands, boat */}
    <Sun x={W * 0.6} t={H * 0.12} s={80} c="#FFD27A" /><Drift W={W} y={H * 0.1} dur={65000}><Cloud /></Drift>
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: H * 0.5, ...gr("#58C4EA", "#0B7FB8") }} />
    <Blob x={W * 0.08} w={150} h={150} c="#F2D49B" b={H * 0.3 - 105} /><Blob x={W * 0.08 + 25} w={100} h={100} c="#6FBF4F" b={H * 0.3 - 40} /><Bob x={W * 0.08 + 50} y={H * 0.5 - 120} amp={4}><Text style={{ fontSize: 38 }}>🌴</Text></Bob>
    <Blob x={W * 0.62} w={110} h={110} c="#F2D49B" b={H * 0.18 - 75} /><Blob x={W * 0.62 + 18} w={74} h={74} c="#7CC45B" b={H * 0.18 - 28} /><Bob x={W * 0.62 + 35} y={H * 0.62 - 20} amp={4} delay={600}><Text style={{ fontSize: 30 }}>🌴</Text></Bob>
    <Bob x={W * 0.38} y={H * 0.62} amp={7} dur={2200}><Text style={{ fontSize: 34 }}>⛵</Text></Bob>
    {[0, 1, 2, 3, 4].map((i) => <Drift key={i} W={W} y={H * (0.55 + i * 0.09)} dur={26000 + i * 4000} delay={i * 2500}><View style={{ width: 54, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,.45)" }} /></Drift>)}</>),
  (W, H) => (<>{/* Trig Tundra: aurora, icy peaks, snowfall */}
    <Pulse dur={7000} lo={0.25} hi={0.65} style={{ position: "absolute", left: -W * 0.2, top: H * 0.06, width: W * 1.4, height: H * 0.16, transform: [{ rotate: "-6deg" }] }}><View style={{ flex: 1, borderRadius: 80, backgroundColor: "#7BF2C6" }} /></Pulse>
    <Pulse dur={9000} lo={0.2} hi={0.55} style={{ position: "absolute", left: -W * 0.1, top: H * 0.14, width: W * 1.3, height: H * 0.12, transform: [{ rotate: "4deg" }] }}><View style={{ flex: 1, borderRadius: 80, backgroundColor: "#B79BFF" }} /></Pulse>
    <Peak x={-W * 0.1} w={W * 0.8} h={H * 0.42} c="#AFB6E6" cap="#fff" /><Peak x={W * 0.4} w={W * 0.8} h={H * 0.5} c="#9AA3DB" cap="#fff" /><Peak x={W * 0.05} w={W * 0.7} h={H * 0.3} c="#8590CF" cap="#fff" />
    <Blob x={-W * 0.3} w={W * 1.6} c="#F4F6FF" b={-W * 1.25} /><Tree x={W * 0.15} b={H * 0.09} s={1} c="#5D7FA8" /><Tree x={W * 0.7} b={H * 0.07} s={1.2} c="#5D7FA8" />
    {Array.from({ length: 16 }, (_, i) => <Flake key={i} x={rn(i) * W} W={W} H={H} s={3 + rn(i, 2) * 4} dur={7000 + rn(i, 3) * 7000} delay={rn(i, 4) * 6000} />)}</>),
  (W, H) => (<>{/* Data & Chance Bay: waves, floating dice */}
    <Sun x={W * 0.2} t={H * 0.1} s={60} c="#FFF3B0" /><Drift W={W} y={H * 0.12} dur={58000}><Cloud /></Drift>
    <Bob x={W * 0.1} y={H * 0.3} amp={14} dur={2800}><Text style={{ fontSize: 38 }}>🎲</Text></Bob><Bob x={W * 0.55} y={H * 0.22} amp={12} dur={3300} delay={700}><Text style={{ fontSize: 30 }}>🎲</Text></Bob><Bob x={W * 0.78} y={H * 0.4} amp={10} dur={2400} delay={300}><Text style={{ fontSize: 34 }}>🪙</Text></Bob>
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: H * 0.55, ...gr("#4FC1CB", "#0A7C86") }} />
    {[0, 1, 2].map((i) => <Drift key={i} W={W * 0.4} y={H * (0.46 + i * 0.12)} dur={9000 + i * 3000} delay={i * 1500} rev={i % 2 === 1}><View style={{ width: W * 1.4, height: 46, borderRadius: 40, backgroundColor: ["#7FDDE4", "#4FC1CB", "#2AA5B0"][i], opacity: 0.55 }} /></Drift>)}
    <Bob x={W * 0.3} y={H * 0.5} amp={6}><Text style={{ fontSize: 32 }}>🚤</Text></Bob></>),
  (W, H) => (<>{/* Precalc Plateau: desert mesas, dunes, cacti */}
    <Sun x={W * 0.5} t={H * 0.1} s={100} c="#FFD9A0" />
    <Blob x={W * 0.05} w={W * 0.4} h={H * 0.34} c="#C97B52" b={0} rr={14} /><Blob x={W * 0.5} w={W * 0.46} h={H * 0.44} c="#B8643E" b={0} rr={14} /><Blob x={-W * 0.1} w={W * 0.3} h={H * 0.24} c="#D98F63" b={0} rr={12} />
    <Blob x={-W * 0.3} w={W * 1.2} c="#EFC48F" b={-W * 0.82} /><Blob x={W * 0.3} w={W * 1.3} c="#E5B278" b={-W * 0.88} />
    <Text style={{ position: "absolute", left: W * 0.14, bottom: H * 0.1, fontSize: 30 }}>🌵</Text><Text style={{ position: "absolute", left: W * 0.82, bottom: H * 0.07, fontSize: 36 }}>🌵</Text><Drift W={W} y={H * 0.3} dur={80000}><Text style={{ fontSize: 18, opacity: 0.6 }}>🦅</Text></Drift></>),
  (W, H) => (<>{/* Calculus Citadel: dusk, moon, castle, bats */}
    <Blob x={W * 0.7} t={H * 0.08} w={64} c="#FFF3D6" /><Blob x={W * 0.7 + 14} t={H * 0.08 - 6} w={58} c="#6B3E5E" />
    {[0, 1, 2, 3, 4, 5].map((i) => <Twinkle key={i} x={rn(i, 7) * W} y={rn(i, 8) * H * 0.3} s={2.5} dur={3000 + i * 400} delay={i * 300} />)}
    <Blob x={-W * 0.3} w={W * 1.6} c="#2A1A2E" b={-W * 1.2} />
    <View pointerEvents="none" style={{ position: "absolute", left: W * 0.2, bottom: H * 0.1, width: W * 0.6, height: H * 0.28, backgroundColor: "#2A1A2E" }} />
    {[[0.14, 0.34, 54], [0.74, 0.34, 54], [0.42, 0.46, 70]].map(([x, h, w]: any, i) => (<View key={i}><View pointerEvents="none" style={{ position: "absolute", left: W * x, bottom: H * 0.1, width: w, height: H * h, backgroundColor: "#2A1A2E" }} /><Tri x={W * x - 4} w={w + 8} h={w * 0.8} c="#4A2C4F" b={H * 0.1 + H * h} />{[0, 1].map((k) => <View key={k} pointerEvents="none" style={{ position: "absolute", left: W * x + w * 0.3, bottom: H * 0.1 + H * h * (0.5 + k * 0.28), width: 8, height: 12, borderRadius: 4, backgroundColor: "#FFC75F", opacity: 0.9 }} />)}</View>))}
    <Drift W={W} y={H * 0.18} dur={22000}><Text style={{ fontSize: 20 }}>🦇</Text></Drift><Drift W={W} y={H * 0.28} dur={30000} delay={6000} rev><Text style={{ fontSize: 16 }}>🦇</Text></Drift></>),
  (W, H) => (<>{/* Beyond Summit: starfield, planets, comet, dark peaks */}
    {Array.from({ length: 44 }, (_, i) => <Twinkle key={i} x={rn(i, 1) * W} y={rn(i, 2) * H * 0.75} s={1.5 + rn(i, 3) * 2.5} dur={2200 + rn(i, 4) * 3000} delay={rn(i, 5) * 3000} />)}
    <Bob x={W * 0.7} y={H * 0.1} amp={6} dur={5000}><View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: "#7C6AE6" }}><View style={{ position: "absolute", left: 10, top: 14, width: 26, height: 26, borderRadius: 13, backgroundColor: "#9A8BF0" }} /><View style={{ position: "absolute", left: -14, top: 36, width: 112, height: 12, borderRadius: 8, borderWidth: 2, borderColor: "rgba(255,230,160,.7)" }} /></View></Bob>
    <Bob x={W * 0.12} y={H * 0.26} amp={5} dur={4200}><View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#F4A6B8" }} /></Bob>
    <Drift W={W} y={H * 0.12} dur={14000} delay={3000}><View style={{ width: 90, height: 3, borderRadius: 3, backgroundColor: "rgba(255,255,255,.85)" }} /></Drift>
    <Pulse dur={8000} lo={0.1} hi={0.35} style={{ position: "absolute", left: -W * 0.1, top: H * 0.3, width: W * 1.2, height: H * 0.14, transform: [{ rotate: "-5deg" }] }}><View style={{ flex: 1, borderRadius: 80, backgroundColor: "#6C8CFF" }} /></Pulse>
    <Peak x={-W * 0.2} w={W * 0.9} h={H * 0.3} c="#1A1D52" cap="#4A4D9C" /><Peak x={W * 0.3} w={W * 0.9} h={H * 0.36} c="#14173F" cap="#4A4D9C" /><Blob x={-W * 0.3} w={W * 1.6} c="#0B0D2E" b={-W * 1.3} /></>),
];
const SKY = [["#86CFF2", "#E9F8DC"], ["#5B8DEF", "#DCE9FB"], ["#7EC8E3", "#FDEBCB"], ["#B3B0EE", "#EFF1FF"], ["#66C7D1", "#D8F4F6"], ["#F29B5B", "#FBE3D0"], ["#3E2A57", "#F0907A"], ["#080A30", "#34368A"]];
function Scenery({ bg, ri, scrollY, W, H }: any) {
  const par = scrollY.interpolate({ inputRange: [0, LAY.H], outputRange: [0, -90], extrapolate: "clamp" });
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, height: H + 90, transform: [{ translateY: par }] }}>
      {SCENES.map((sc, i) => Math.abs(i - ri) > 1 ? null : (
        <Animated.View key={i} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, height: H + 90, overflow: "hidden", opacity: bg.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: "clamp" }) }}>
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, ...gr(SKY[i][0], SKY[i][1]) }} />
          <View style={{ position: "absolute", left: 0, top: 0, width: W, height: H + 90, alignSelf: "center" }}>{sc(W, H + 90)}</View>
        </Animated.View>))}
    </Animated.View>
  );
}
function Quests({ go }: any) {
  const { s, P, rm } = useC(); const { width, height } = useWindowDimensions(); const W = Math.min(width, 520), VW = width;
  const [open, setOpen] = useState<number | null>(null), cur = Math.min(s.stage, STG.length - 1), [ri, setRi] = useState(STG[cur][0]);
  const bg = useRef(new Animated.Value(STG[cur][0])).current, vr = useRef(STG[cur][0]), sc = useRef<any>(null), pulse = useRef(new Animated.Value(0)).current, scrollY = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (rm) return; const l = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: ND }), Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: ND })])); l.start(); return () => l.stop(); }, [rm]);
  useEffect(() => { const t = setTimeout(() => (sc.current?.getNode?.() || sc.current)?.scrollTo?.({ y: Math.max(0, LAY.st[cur] - 260), animated: false }), 60); return () => clearTimeout(t); }, [open]);
  const onScroll = (e: any) => { const y = e.nativeEvent.contentOffset.y + 240; let r = 0; LAY.hd.forEach((h, i) => { if (y >= h) r = i; }); if (r !== vr.current) { vr.current = r; setRi(r); Animated.timing(bg, { toValue: r, duration: rm ? 0 : 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(); } };
  if (open !== null) return <Stage i={open} close={() => setOpen(null)} go={go} />;
  const X = (i: number) => W / 2 + Math.sin(i * 0.85) * Math.min(95, W * 0.24), maxR = STG[Math.min(s.stage, STG.length - 1)][0];
  const pill = (dark: boolean) => ({ backgroundColor: "rgba(255,255,255,.88)", borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2, marginTop: 4, ...(dark ? {} : {}) });
  return (
    <View style={{ flex: 1, backgroundColor: SKY[0][0], overflow: "hidden" }}>
      <Scenery bg={bg} ri={ri} scrollY={scrollY} W={VW} H={Math.max(height - 140, 520)} />
      <Animated.ScrollView ref={sc} onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: ND, listener: onScroll })} scrollEventThrottle={16} contentContainerStyle={{ height: LAY.H, width: W, alignSelf: "center" }}>
        {STG.map((g, i) => { if (!i) return null; const x1 = X(i - 1), y1 = LAY.st[i - 1] + 34, x2 = X(i), y2 = LAY.st[i] + 34, len = Math.hypot(x2 - x1, y2 - y1), ang = Math.atan2(y2 - y1, x2 - x1), on = i <= s.stage; return <View key={"c" + i} style={{ position: "absolute", left: (x1 + x2) / 2 - len / 2, top: (y1 + y2) / 2 - 4, width: len, height: 8, borderRadius: 4, backgroundColor: on ? REALMS[g[0]].a : "rgba(255,255,255,.45)", borderWidth: on ? 0 : 1, borderColor: "rgba(0,0,0,.08)", transform: [{ rotate: ang + "rad" }] }} />; })}
        {REALMS.map((r, i) => (<View key={"h" + i} style={{ position: "absolute", top: LAY.hd[i], left: 12, right: 12, height: HDR - 28, borderRadius: 20, backgroundColor: r.a, padding: 14, justifyContent: "center", opacity: 0.96, ...(Platform.OS === "web" ? { boxShadow: "0 6px 20px rgba(0,0,0,.18)" } as any : { elevation: 4 }) }}><Text style={{ color: "#fff", fontSize: 12, fontWeight: "700", opacity: 0.85 }}>REALM {i + 1} of 8{i > maxR ? "  🔒" : ""}</Text><Text style={{ color: "#fff", fontSize: 21, fontWeight: "800" }}>{r.e} {r.n}</Text></View>))}
        {STG.map((g, i) => {
          const x = X(i), ok = i <= s.stage, done = (s.stars[i] || 0) > 0, now = i === s.stage, R = REALMS[g[0]];
          return (
            <Pressable key={i} disabled={!ok} onPress={() => setOpen(i)} accessibilityLabel={g[1]} style={{ position: "absolute", left: x - 60, top: LAY.st[i], width: 120, alignItems: "center" }}>
              {now && <View style={{ position: "absolute", left: 6, top: -4 }}><Avatar av={s.av} size={34} /></View>}
              <Animated.View style={{ width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center", backgroundColor: ok ? R.a : "#B8BEC6", borderBottomWidth: 6, borderBottomColor: ok ? "rgba(0,0,0,.25)" : "#8E959D", borderWidth: now ? 3 : 0, borderColor: "#fff", transform: [{ scale: now && !rm ? pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) : 1 }] }}>
                <Text style={{ fontSize: 26 }}>{!ok ? "🔒" : done ? "✅" : now ? "▶️" : R.e}</Text>
              </Animated.View>
              <View style={pill(false)}><Text numberOfLines={2} style={{ fontSize: 11, fontWeight: "700", color: "#16202A", textAlign: "center" }}>{g[1]}</Text></View>
              {done && <Text style={{ fontSize: 11, marginTop: 2 }}>{"⭐".repeat(s.stars[i])}</Text>}
            </Pressable>
          );
        })}
      </Animated.ScrollView>
      <View style={{ position: "absolute", top: 8, left: 0, right: 0, alignItems: "center" }} pointerEvents="box-none"><View style={{ flexDirection: "row", gap: 4, backgroundColor: "rgba(255,255,255,.82)", borderRadius: 999, padding: 4 }}>{REALMS.map((r, i) => <Pressable key={i} disabled={i > maxR} onPress={() => sc.current?.getNode ? sc.current.getNode().scrollTo({ y: LAY.hd[i] - 16, animated: true }) : sc.current?.scrollTo({ y: LAY.hd[i] - 16, animated: true })} accessibilityLabel={r.n} style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: ri === i ? r.a : "transparent", opacity: i > maxR ? 0.35 : 1 }}><Text style={{ fontSize: 14 }}>{r.e}</Text></Pressable>)}</View></View>
    </View>
  );
}

/* ============================== DUNGEON (immersive) ============================== */
const ZONES: any[] = [
  { n: "Forgotten Crypt", g: ["#262C3B", "#0C0E15"], w: "#323A4F", fx: "#9FB3D9", mon: ["🐀 Rat", "🦇 Bat", "🕷️ Spider", "💀 Skeleton"], boss: "🧟 Zombie Lord" },
  { n: "Moss Catacombs", g: ["#1E3126", "#0A130E"], w: "#2B4A37", fx: "#9BE3B0", mon: ["🐍 Serpent", "🦂 Scorpion", "👻 Ghost", "🐺 Dire Wolf"], boss: "🧙 Lich" },
  { n: "Ember Depths", g: ["#47211A", "#140807"], w: "#5C2E22", fx: "#FFB27A", mon: ["👹 Ogre", "👺 Goblin Brute", "🦖 Raptor", "🐲 Drakeling"], boss: "🐉 Magma Dragon" },
  { n: "Void Abyss", g: ["#2B1A4A", "#0A0614"], w: "#3C2766", fx: "#C9A8FF", mon: ["👻 Wraith", "👽 Void Spawn", "😈 Imp", "🦑 Tentacle"], boss: "🦑 Abyss Kraken" },
];
const DDIF: any[] = [{ k: "Easy", hp: 0.8, dm: 0.7, q: -1, rw: 0.8, e: "🟢" }, { k: "Normal", hp: 1, dm: 1, q: 0, rw: 1, e: "🟡" }, { k: "Hard", hp: 1.3, dm: 1.3, q: 1, rw: 1.5, e: "🟠" }, { k: "Nightmare", hp: 1.7, dm: 1.7, q: 2, rw: 2.2, e: "🔴" }];
const zoneOf = (f: number) => ZONES[Math.min(3, Math.floor((f - 1) / 5))];
const mkMon = (f: number, dif: any) => { const z = zoneOf(f), boss = f % 5 === 0, hp = Math.round((40 + 15 * f) * (boss ? 2 : 1) * dif.hp), n = boss ? z.boss : pk(z.mon); return { n, ic: n.split(" ")[0], hp, max: hp, boss }; };
const medal = (i: number) => (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`);

function Torch({ x, dur, delay, fx }: any) {
  const v = useLoop(dur, delay);
  return (<View pointerEvents="none" style={{ position: "absolute", left: x, top: 70, alignItems: "center", width: 60 }}>
    <Animated.View style={{ position: "absolute", top: -34, width: 120, height: 120, borderRadius: 60, backgroundColor: "#FF9A3C", opacity: v.interpolate({ inputRange: [0, 0.3, 0.6, 1], outputRange: [0.1, 0.22, 0.13, 0.1] }) }} />
    <Animated.Text style={{ fontSize: 30, transform: [{ scale: v.interpolate({ inputRange: [0, 0.3, 0.6, 1], outputRange: [1, 1.18, 0.94, 1] }) }, { rotate: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["-4deg", "5deg", "-4deg"] }) }] }}>🔥</Animated.Text>
    <View style={{ width: 8, height: 30, backgroundColor: "#4A3322", borderRadius: 3 }} /></View>);
}
function DungeonBg({ f, boss, W, H }: any) {
  const z = zoneOf(f), cols = Math.ceil(W / 84) + 1, rows = Math.ceil(H / 38) + 1;
  const bricks = useMemo(() => { const a: any[] = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) a.push(<View key={r + "-" + c} style={{ position: "absolute", left: c * 84 - (r % 2 ? 42 : 0), top: r * 38, width: 82, height: 36, backgroundColor: z.w, opacity: 0.18 + rn(r * 31 + c, 9) * 0.22, borderRadius: 3 }} />); return a; }, [z.n, cols, rows]);
  return (<View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", ...gr(z.g[0], z.g[1]) }}>
    {bricks}
    <Torch x={W * 0.04} dur={1400} delay={0} fx={z.fx} /><Torch x={W - 64 - W * 0.04} dur={1700} delay={400} fx={z.fx} />
    <Drift W={W} y={H * 0.55} dur={42000}><View style={{ width: W * 0.9, height: 70, borderRadius: 40, backgroundColor: "rgba(200,210,235,.07)" }} /></Drift>
    <Drift W={W} y={H * 0.75} dur={55000} delay={7000} rev><View style={{ width: W * 0.8, height: 60, borderRadius: 40, backgroundColor: "rgba(200,210,235,.06)" }} /></Drift>
    {boss && <Pulse dur={2200} lo={0.05} hi={0.2} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}><View style={{ flex: 1, backgroundColor: "#FF1E1E" }} /></Pulse>}
    <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, ...(Platform.OS === "web" ? { boxShadow: "inset 0 0 150px 50px rgba(0,0,0,.88)" } as any : { borderWidth: 26, borderColor: "rgba(0,0,0,.35)" }) }} />
  </View>);
}
function FloatNum({ t, c, side }: any) {
  const v = useRef(new Animated.Value(0)).current; const { rm } = useC();
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: rm ? 0 : 950, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start(); }, []);
  return <Animated.Text pointerEvents="none" style={{ position: "absolute", alignSelf: "center", [side === "p" ? "bottom" : "top"]: side === "p" ? 6 : 24, left: side === "p" ? "38%" : "46%", fontSize: 26, fontWeight: "900", color: c, textShadowColor: "#000", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 }, opacity: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -56] }) }, { scale: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.6, 1.35, 1] }) }] } as any}>{t}</Animated.Text>;
}
function DoorOverlay({ v, title, sub, W }: any) {
  return (<View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, zIndex: 30 }}>
    {[0, 1].map((k) => <Animated.View key={k} style={{ position: "absolute", top: 0, bottom: 0, [k ? "right" : "left"]: 0, width: "50%", backgroundColor: "#2E1F12", borderColor: "#1A1109", borderWidth: 3, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, k ? W / 2 + 10 : -W / 2 - 10] }) }] }}>
      {[0.22, 0.7].map((p) => <View key={p} style={{ position: "absolute", left: 0, right: 0, top: `${p * 100}%` as any, height: 14, backgroundColor: "#55565C" }} />)}
      <View style={{ position: "absolute", [k ? "left" : "right"]: 14, top: "48%", width: 18, height: 18, borderRadius: 9, backgroundColor: "#C9A13B" }} /></Animated.View>)}
    <Animated.View style={{ position: "absolute", left: 0, right: 0, top: "40%", alignItems: "center", opacity: v.interpolate({ inputRange: [0, 0.2, 0.6], outputRange: [1, 1, 0] }) }}><Text style={{ color: "#F5E6C4", fontSize: 30, fontWeight: "900", letterSpacing: 2 }}>{title}</Text><Text style={{ color: "#C9B58A", fontSize: 13, marginTop: 4 }}>{sub}</Text></Animated.View>
  </View>);
}
function Dungeon({ go }: any) {
  const { s, up, P, rm } = useC(); const { width, height } = useWindowDimensions(); const W = Math.min(width, 560), H = Math.max(height - 130, 560);
  const [g, setG] = useState<any>(null), [tl, setTl] = useState(20), [load, setLoad] = useState(false), [dif, setDif] = useState(1), [tab, setTab] = useState("local"), [glob, setGlob] = useState<any>(null), [fl, setFl] = useState<any[]>([]), [door, setDoor] = useState<any>(null), [res, setRes] = useState<any>(null);
  const qr = useRef<Q[]>([]), busy = useRef(false), t0 = useRef(0), fid = useRef(0);
  const mShake = useRef(new Animated.Value(0)).current, mLunge = useRef(new Animated.Value(0)).current, mDie = useRef(new Animated.Value(1)).current, flash = useRef(new Animated.Value(0)).current, sShake = useRef(new Animated.Value(0)).current, doorV = useRef(new Animated.Value(1)).current, idle = useLoop(2200), hurt = useRef(new Animated.Value(0)).current;
  const pMax = 100 + 20 * (s.hpUp || 0), D = DDIF[g?.dif ?? dif];
  const T = (v: any, to: number, d: number, extra: any = {}) => Animated.timing(v, { toValue: to, duration: rm ? 0 : d, useNativeDriver: ND, ...extra });
  const spawn = (t: string, c: string, side: string) => { const id = ++fid.current; setFl((a) => [...a, { id, t, c, side }]); setTimeout(() => setFl((a) => a.filter((x) => x.id !== id)), 1000); };
  const shakeM = () => { Animated.parallel([Animated.sequence([-14, 14, -10, 10, -5, 0].map((x) => T(mShake, x, 45))), Animated.sequence([T(flash, 0.55, 60), T(flash, 0, 260)])]).start(); };
  const lunge = () => { Animated.sequence([T(mLunge, 1, 170, { easing: Easing.in(Easing.cubic) }), T(mLunge, 0, 220)]).start(() => { Animated.parallel([Animated.sequence([-12, 12, -8, 8, 0].map((x) => T(sShake, x, 40))), Animated.sequence([T(hurt, 0.5, 50), T(hurt, 0, 350)])]).start(); }); };
  const openDoor = (title: string, sub: string) => { setDoor({ title, sub }); doorV.setValue(0); Animated.sequence([Animated.delay(rm ? 0 : 500), T(doorV, 1, 750, { easing: Easing.inOut(Easing.cubic) })]).start(() => setDoor(null)); };
  const spawnIn = () => { mDie.setValue(0); mLunge.setValue(0); Animated.spring(mDie, { toValue: 1, useNativeDriver: ND, friction: 5, tension: 70 }).start(); };
  const nq = (f: number) => {
    const d = clamp(Math.floor((f - 1) / 3) + D.q, 0, 3); let q = qr.current.shift(); if (!q) q = localQ(pk(STG)[2], d);
    if (qr.current.length < 2 && !busy.current) { busy.current = true; const e = pk(STG); genQs(s, e[1], e[2], d, 5).then((b) => { qr.current.push(...b); busy.current = false; }); }
    return q;
  };
  const begin = async () => {
    setLoad(true); setRes(null); const e = pk(STG), b = await genQs(s, e[1], e[2], clamp(DDIF[dif].q, 0, 3), 5); qr.current = b.slice(1); busy.current = false; setLoad(false);
    setG({ f: 1, dif, m: mkMon(1, DDIF[dif]), hp: pMax, q: b[0], pick: null, log: ["You push open the dungeon door…"], sh: false, db: false, fr: false, hide: [], loot: [0, 0], combo: 0, kills: 0, chest: null, dmgDone: 0 });
    setTl(20); t0.current = Date.now(); mDie.setValue(1); mLunge.setValue(0); openDoor("FLOOR 1", zoneOf(1).n);
  };
  const finish = (x: any, why: string) => {
    const sc = x.f * 100 + x.loot[0] + x.kills * 10, row = { name: s.name || "Hero", f: x.f, sc, dif: DDIF[x.dif].k, d: today() };
    const dlb = [...(s.dlb || []), row].sort((a: any, b: any) => b.sc - a.sc).slice(0, 10), rank = dlb.indexOf(row);
    up({ dBest: Math.max(s.dBest, x.f), dlb }); api("/score", { g: "dungeon", name: row.name, score: sc, f: x.f, dif: row.dif });
    setRes({ ...row, rank, why, loot: x.loot, kills: x.kills }); setG(null);
  };
  useEffect(() => { if (!g || g.pick !== null || g.fr) return; const id = setInterval(() => setTl((t) => Math.max(0, t - 0.1)), 100); return () => clearInterval(id); }, [g?.q, g?.pick, g?.fr, !!g]);
  useEffect(() => { if (g && g.pick === null && !g.fr && tl <= 0) hit(-1); }, [tl]);
  useEffect(() => { if (tab !== "global" || !SERVER_URL) return; setGlob(null); api("/top", { g: "dungeon" }).then((r: any) => setGlob(r?.top || [])); }, [tab]);
  const hit = (j: number) => {
    if (!g || g.pick !== null) return; const ms = Date.now() - t0.current, ok = j === g.q.a; rec(up, g.q.topic, ok, ms, g.q);
    let hp = g.hp, mh = g.m.hp, shd = g.sh, db = g.db, combo = g.combo, dd = g.dmgDone; const log = [...g.log];
    if (ok) {
      combo++; const crit = ms < 5000 && rnd() < 0.25, dmg = Math.round((20 + ri(0, 10) + Math.min(25, (combo - 1) * 5)) * (db ? 2 : 1) * (crit ? 2 : 1)); mh -= dmg; dd += dmg; db = false;
      log.unshift(`${crit ? "✨ CRITICAL! " : "⚔️ "}You hit for ${dmg}${combo > 2 ? ` (combo ×${combo})` : ""}!`); shakeM(); spawn("-" + dmg, crit ? "#FFD84D" : "#FF6B6B", "m"); if (combo > 2) setTimeout(() => spawn(`🔥 ×${combo}`, "#FFB347", "m"), 250);
      if (mh <= 0) Animated.sequence([Animated.delay(rm ? 0 : 280), Animated.parallel([T(mDie, 0, 450), T(mLunge, -0.5, 450)])]).start();
    } else {
      combo = 0;
      if (shd) { shd = false; log.unshift("🛡️ Shield blocked the hit!"); spawn("BLOCK", "#7CC7FF", "p"); }
      else { const dmg = Math.round((12 + g.f * 2) * (g.m.boss ? 1.5 : 1) * D.dm); hp -= dmg; log.unshift(`💥 ${g.m.n} hits you for ${dmg}.`); lunge(); setTimeout(() => spawn("-" + dmg, "#FF4D4D", "p"), rm ? 0 : 380); }
    }
    setG({ ...g, pick: j, hp, m: { ...g.m, hp: Math.max(0, mh) }, sh: shd, db, combo, dmgDone: dd, log: log.slice(0, 5) });
  };
  const cont = () => {
    if (g.hp <= 0) return finish(g, "defeated");
    if (g.m.hp <= 0) {
      const c = Math.round((10 + g.f * 5) * D.rw), gm = g.f % 5 === 0 ? 3 : rnd() < 0.3 ? 1 : 0, f = g.f + 1, boss = g.f % 5 === 0, item = boss ? pk(ABIL) : null, heal = Math.min(pMax, g.hp + 10 + (boss ? 30 : 0));
      bump(up, "floor"); gain(up, 10 + g.f * 4, c, gm); if (item) up((x: any) => ({ inv: { ...x.inv, [item.k]: (x.inv[item.k] || 0) + 1 } }));
      const zc = zoneOf(f).n !== zoneOf(g.f).n; setG({ ...g, f, m: mkMon(f, D), hp: heal, q: nq(f), pick: null, hide: [], fr: false, kills: g.kills + 1, log: [`🏆 Floor cleared! +${c} 🪙${gm ? ` +${gm} 💎` : ""}${item ? `  🧰 Chest: ${item.e} ${item.n}` : ""}`, ...g.log].slice(0, 5), loot: [g.loot[0] + c, g.loot[1] + gm], chest: item });
      spawnIn(); openDoor(`FLOOR ${f}`, f % 5 === 0 ? "☠️ BOSS FLOOR ☠️" : zc ? "Entering " + zoneOf(f).n : zoneOf(f).n);
    } else setG({ ...g, q: nq(g.f), pick: null, hide: [], fr: false });
    setTl(20); t0.current = Date.now();
  };
  const use = (k: string) => {
    if (!g || g.pick !== null || !(s.inv[k] > 0)) return; const n = { ...g };
    if (k === "fifty") n.hide = sh([0, 1, 2, 3].filter((x) => x !== g.q.a)).slice(0, 2);
    if (k === "freeze") n.fr = true; if (k === "shield") n.sh = true; if (k === "double") n.db = true;
    if (k === "heal") { n.hp = Math.min(pMax, g.hp + 40); spawn("+40", "#7CFF9B", "p"); }
    if (k === "skip") { n.q = nq(g.f); n.hide = []; setTl(20); t0.current = Date.now(); }
    up((x: any) => ({ inv: { ...x.inv, [k]: x.inv[k] - 1 } })); setG(n);
  };
  const lbRows = (rows: any[]) => rows.length ? rows.map((r: any, i: number) => (<View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 5, borderBottomWidth: 1, borderColor: "#3a3f4d" }}><Text style={{ width: 28, color: "#F5E6C4", fontWeight: "800" }}>{medal(i)}</Text><Text style={{ flex: 1, color: "#EEE" }} numberOfLines={1}>{r.name}</Text><Text style={{ color: "#C9B58A", fontSize: 12 }}>F{r.f} · {r.dif}</Text><Text style={{ color: "#FFD84D", fontWeight: "800", width: 56, textAlign: "right" }}>{r.sc}</Text></View>)) : <Text style={{ color: "#9AA3B5" }}>{tab === "global" && !SERVER_URL ? "Connect the server to see the global board." : "No runs yet. Be the first!"}</Text>;
  const parch = { backgroundColor: "rgba(20,22,30,.82)", borderColor: "#4A4132", borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 10 } as any, gold = "#F5E6C4";
  if (load) return (<View style={{ flex: 1, backgroundColor: "#0C0E15", alignItems: "center", justifyContent: "center", gap: 10 }}><Text style={{ fontSize: 44 }}>🕯️</Text><Text style={{ color: gold, fontWeight: "800" }}>Descending into the dungeon…</Text></View>);
  if (!g) return (
    <View style={{ flex: 1 }}><DungeonBg f={1} W={W} H={H} />
      <ScrollView contentContainerStyle={dpad}>
        <Fade><View style={[parch, { alignItems: "center" }]}>
          <Text style={{ fontSize: 56 }}>{res ? "💀" : "🚪"}</Text>
          <Text style={{ color: gold, fontSize: 22, fontWeight: "900", letterSpacing: 1 }}>{res ? (res.why === "retreat" ? "You retreated alive" : `Defeated on floor ${res.f}`) : "THE MATH DUNGEON"}</Text>
          {res ? <><Text style={{ color: "#EEE" }}>Score {res.sc}  ·  Loot +{res.loot[0]} 🪙 +{res.loot[1]} 💎  ·  {res.kills} monsters slain</Text><Text style={{ color: "#FFD84D", fontWeight: "800" }}>{res.rank >= 0 && res.rank < 10 ? `New leaderboard spot: #${res.rank + 1}!` : "Not on the top 10 yet — go deeper!"}</Text></> : <Text style={{ color: "#B9BFCC", textAlign: "center" }}>Answer to strike. Wrong answers or timeouts let monsters hit back. Quick answers can crit, streaks build combos. Every 5th floor is a boss with a treasure chest.</Text>}
          <Text style={{ color: "#9AA3B5", fontSize: 12 }}>Max HP {pMax} ❤️  ·  Deepest floor {s.dBest}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>{DDIF.map((d, i) => <Chip key={i} l={`${d.e} ${d.k}`} on={dif === i} onPress={() => setDif(i)} />)}</View>
          <Text style={{ color: "#9AA3B5", fontSize: 11, textAlign: "center" }}>{DDIF[dif].k}: monsters ×{DDIF[dif].hp} HP, ×{DDIF[dif].dm} damage, rewards ×{DDIF[dif].rw}</Text>
          <Btn l={res ? "Descend again" : "Enter the dungeon"} onPress={begin} style={{ minWidth: 220 }} />
        </View></Fade>
        <Fade d={80}><View style={parch}><Text style={{ color: gold, fontWeight: "800" }}>🎒 Your belt</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{ABIL.map((a) => <Text key={a.k} style={{ color: "#EEE", fontSize: 13 }}>{a.e} {a.n} ×{s.inv[a.k] || 0}</Text>)}</View><Text style={{ color: "#9AA3B5", fontSize: 11 }}>Buy more in the Shop tab.</Text></View></Fade>
        <Fade d={140}><View style={parch}><View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Text style={{ color: gold, fontWeight: "800" }}>🏆 Dungeon leaderboard</Text><View style={{ flexDirection: "row", gap: 6 }}><Chip l="This device" on={tab === "local"} onPress={() => setTab("local")} /><Chip l="🌍 Global" on={tab === "global"} onPress={() => setTab("global")} /></View></View>
          {tab === "global" && SERVER_URL && glob === null ? <ActivityIndicator color={gold} /> : lbRows(tab === "local" ? s.dlb || [] : glob || [])}</View></Fade>
      </ScrollView>
    </View>
  );
  const frac = g.m.hp / g.m.max, z = zoneOf(g.f);
  return (
    <Animated.View style={{ flex: 1, transform: [{ translateX: sShake }] }}>
      <DungeonBg f={g.f} boss={g.m.boss} W={W} H={H} />
      <ScrollView contentContainerStyle={[dpad, { gap: 10 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View><Text style={{ color: gold, fontWeight: "900", fontSize: 16 }}>Floor {g.f}{g.m.boss ? "  ☠️ BOSS" : ""}</Text><Text style={{ color: z.fx, fontSize: 11 }}>{z.n} · {DDIF[g.dif].k}</Text></View>
          <View style={{ alignItems: "flex-end" }}><Text style={{ color: "#FFD84D", fontWeight: "800", fontSize: 12 }}>+{g.loot[0]} 🪙  +{g.loot[1]} 💎</Text>{g.combo > 1 && <Text style={{ color: "#FFB347", fontWeight: "900", fontSize: 12 }}>🔥 Combo ×{g.combo}</Text>}</View>
        </View>
        <View style={{ height: 190, alignItems: "center", justifyContent: "center" }}>
          <Animated.View style={{ alignItems: "center", opacity: mDie.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }), transform: [{ translateX: mShake }, { translateY: Animated.add(mLunge.interpolate({ inputRange: [-0.5, 0, 1], outputRange: [40, 0, 60] }), idle.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -7, 0] })) }, { scale: Animated.multiply(mLunge.interpolate({ inputRange: [-0.5, 0, 1], outputRange: [0.8, 1, 1.3] }), mDie.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] })) }, { rotate: mDie.interpolate({ inputRange: [0, 1], outputRange: ["40deg", "0deg"] }) }] }}>
            <View style={{ position: "absolute", bottom: -6, width: 120, height: 18, borderRadius: 60, backgroundColor: "rgba(0,0,0,.45)" }} />
            <Text style={{ fontSize: g.m.boss ? 124 : 96 }}>{g.m.ic}</Text>
            <Animated.View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "#FF2B2B", borderRadius: 60, opacity: flash }} />
          </Animated.View>
          {fl.map((x) => <FloatNum key={x.id} {...x} />)}
        </View>
        <View style={{ gap: 4 }}><View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={{ color: "#fff", fontWeight: "800" }}>{g.m.n}</Text><Text style={{ color: "#FF9B9B", fontWeight: "700", fontSize: 12 }}>{g.m.hp}/{g.m.max}</Text></View><Bar c="bad" v={frac} h={14} /></View>
        <View style={[parch, { flexDirection: "row", alignItems: "center", gap: 10, padding: 10 }]}><Avatar av={s.av} size={40} /><View style={{ flex: 1, gap: 4 }}><Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>❤️ {Math.max(0, g.hp)}/{pMax}  {g.sh ? " 🛡️" : ""}{g.db ? " 💥" : ""}{g.fr ? " ❄️" : ""}</Text><Bar c="ok" v={g.hp / pMax} h={10} /></View><Btn sm c="gold" l="🏃 Retreat" onPress={() => finish(g, "retreat")} /></View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{ABIL.map((a) => (<View key={a.k}><Btn sm c={s.inv[a.k] > 0 ? "vio" : "pri"} dis={!(s.inv[a.k] > 0) || g.pick !== null} l={`${a.e} ${s.inv[a.k] || 0}`} onPress={() => use(a.k)} /></View>))}</View>
        {g.pick === null && !g.fr && <View style={{ height: 14, justifyContent: "center" }}><View style={{ height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,.14)", overflow: "hidden" }}><View style={{ height: 8, width: `${(tl / 20) * 100}%` as any, backgroundColor: tl < 5 ? "#FF4D4D" : "#FFB347" }} /></View><Text style={{ position: "absolute", left: `${Math.max(0, (tl / 20) * 100 - 3)}%` as any, fontSize: 14, top: -4 }}>🔥</Text></View>}
        <Card><QCard q={g.q} /><Opts q={g.q} pick={g.pick} hide={g.hide} onPick={hit} /></Card>
        {g.pick !== null && <><Why q={g.q} ok={g.pick === g.q.a} go={go} /><Btn c="ok" l={g.hp <= 0 ? "Continue…" : g.m.hp <= 0 ? (g.m.boss ? "☠️ Boss slain! Descend" : "Monster defeated! Descend") : "Next attack"} onPress={cont} /></>}
        <View style={{ gap: 2 }}>{g.log.map((l: string, k: number) => <Text key={k} style={{ color: "#D8DCE6", fontSize: 12, opacity: 1 - k * 0.18 }}>{l}</Text>)}</View>
      </ScrollView>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "#FF0000", opacity: hurt }} />
      {door && <DoorOverlay v={doorV} title={door.title} sub={door.sub} W={W} />}
    </Animated.View>
  );
}

/* ============================== WORKSHEETS + EXTRAS ============================== */
const WDIF: [string, number][] = [["🟢 Easy", 0], ["🟡 Medium", 1], ["🟠 Hard", 2], ["🔴 Expert", 3], ["🌈 Mixed", -1]];
const inpS = (P: any): any => ({ borderWidth: 1.5, borderColor: P.line, borderRadius: 12, padding: 10, color: P.ink, backgroundColor: P.card });
function Sheet() {
  const { s, up, P } = useC(); const [rl, setRl] = useState(0), [df, setDf] = useState(1), [cnt, setCnt] = useState(10), [tp, setTp] = useState(-1), [items, setItems] = useState<Q[]>([]), [key, setKey] = useState(false), [ttl, setTtl] = useState(""), [run, setRun] = useState<any>(null);
  const grp = STG.map((x, i) => ({ x, i })).filter(({ x }) => x[0] === rl);
  const make = () => {
    const pool = tp >= 0 ? [STG[tp]] : grp.map((g) => g.x), seen = new Set<string>(), out: Q[] = [];
    for (let n = 0; out.length < cnt && n < cnt * 12; n++) { const d = df < 0 ? Math.min(3, Math.floor((out.length / cnt) * 4)) : df, q = localQ(pool[n % pool.length][2], d); if (!seen.has(q.q)) { seen.add(q.q); out.push(q); } }
    setItems(out); setKey(false); setRun(null);
  };
  const L = (q: Q) => q.opts.map((o, j) => `${String.fromCharCode(65 + j)}) ${o}`).join("   ");
  const head = `${ttl || "MathQuest worksheet"} — ${REALMS[rl].n} (${df < 0 ? "Mixed" : WDIF[df][0].slice(3)})`;
  const print = () => { if (Platform.OS !== "web") return; const w = (window as any).open("", "_blank"); if (!w) return; w.document.write(`<html><body style="font-family:sans-serif;padding:28px"><h2>${head}</h2><p>Name: ______________________ &nbsp; Date: ____________ &nbsp; Score: ____ / ${items.length}</p><ol>${items.map((q) => `<li style="margin:16px 0">${q.q}<br>${q.opts.map((o, j) => `${String.fromCharCode(65 + j)}) ${o}`).join("&nbsp;&nbsp;&nbsp;&nbsp;")}</li>`).join("")}</ol><div style="page-break-before:always"></div><h3>Answer key</h3><p>${items.map((q, i) => `${i + 1}. ${String.fromCharCode(65 + q.a)}`).join(" &nbsp; ")}</p></body></html>`); w.document.close(); w.print(); };
  const copy = () => { try { (navigator as any).clipboard.writeText(head + "\n\n" + items.map((q, i) => `${i + 1}. ${q.q}\n   ${L(q)}`).join("\n\n") + "\n\nAnswers: " + items.map((q, i) => `${i + 1}${String.fromCharCode(65 + q.a)}`).join(" ")); } catch {} };
  const pickT = (j: number) => { if (run.pick !== null) return; setRun({ ...run, pick: j, ok: run.ok + (j === items[run.i].a ? 1 : 0) }); rec(up, items[run.i].topic, j === items[run.i].a, 10000, items[run.i]); };
  const nextT = () => { if (run.i + 1 < items.length) setRun({ ...run, i: run.i + 1, pick: null }); else { const x = run.ok * 4 + (df < 0 ? 2 : df) * run.ok; gain(up, x, Math.round(x / 3)); setRun({ ...run, done: true, xp: x }); } };
  if (run) return (<ScrollView contentContainerStyle={dpad}>{run.done ? <Card style={{ alignItems: "center" }}><Tx style={{ fontSize: 40 }}>{run.ok === items.length ? "🏆" : "📝"}</Tx><Tx style={{ fontSize: 22, fontWeight: "800" }}>{run.ok} / {items.length} correct</Tx><Tx>+{run.xp} XP  +{Math.round(run.xp / 3)} 🪙</Tx><Btn l="Back to worksheet" onPress={() => setRun(null)} /></Card> : <><Tx style={{ fontWeight: "800" }}>Question {run.i + 1} of {items.length}  ·  ✅ {run.ok}</Tx><Bar v={run.i / items.length} /><QCard q={items[run.i]} /><Opts q={items[run.i]} pick={run.pick} onPick={pickT} />{run.pick !== null && <><Tx style={{ color: run.pick === items[run.i].a ? P.ok : P.bad, fontWeight: "800" }}>{run.pick === items[run.i].a ? "Correct!" : "Answer: " + items[run.i].opts[items[run.i].a]}</Tx><Btn l={run.i + 1 < items.length ? "Next" : "Finish"} onPress={nextT} /></>}</>}</ScrollView>);
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>🖨️ Worksheet maker</Tx>
    <Tx style={{ fontSize: 12, color: P.mute }}>Realm</Tx><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{REALMS.map((r, i) => <Chip key={i} l={r.e + " " + r.n.split(" ")[0]} on={rl === i} onPress={() => { setRl(i); setTp(-1); }} />)}</View>
    <Tx style={{ fontSize: 12, color: P.mute }}>Topic</Tx><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}><Chip l="All topics" on={tp < 0} onPress={() => setTp(-1)} />{grp.map(({ x, i }) => <Chip key={i} l={x[1]} on={tp === i} onPress={() => setTp(i)} />)}</View>
    <Tx style={{ fontSize: 12, color: P.mute }}>Difficulty</Tx><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{WDIF.map(([l, d]) => <Chip key={l} l={l} on={df === d} onPress={() => setDf(d)} />)}</View>
    <Tx style={{ fontSize: 12, color: P.mute }}>Questions  (~{cnt} min)</Tx><View style={{ flexDirection: "row", gap: 6 }}>{[5, 10, 15, 20, 30].map((n) => <Chip key={n} l={String(n)} on={cnt === n} onPress={() => setCnt(n)} />)}</View>
    <TextInput value={ttl} onChangeText={setTtl} placeholder="Worksheet title (optional)" placeholderTextColor={P.mute} style={inpS(P)} />
    <Btn l="Generate worksheet" onPress={make} />
    {items.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}><Btn sm c="ok" l="▶ Take it now" onPress={() => setRun({ i: 0, ok: 0, pick: null })} /><Btn sm c="gold" l={key ? "Hide answers" : "Answer key"} onPress={() => setKey(!key)} />{Platform.OS === "web" && <><Btn sm c="vio" l="🖨️ Print / PDF" onPress={print} /><Btn sm c="gold" l="📋 Copy text" onPress={copy} /></>}</View>}</Card>
    {items.map((q, i) => <Card key={i}><Tx style={{ fontWeight: "700" }}>{i + 1}. {q.q}</Tx><Tx style={{ fontSize: 12, color: P.mute }}>{L(q)}</Tx>{key && <Tx style={{ color: P.ok, fontWeight: "800" }}>Answer: {String.fromCharCode(65 + q.a)}) {q.opts[q.a]}</Tx>}</Card>)}</ScrollView>);
}
const KEYS = [["7", "8", "9", "÷", "("], ["4", "5", "6", "×", ")"], ["1", "2", "3", "−", "^"], ["0", ".", "π", "+", "√("], ["sin(", "cos(", "tan(", "log(", "ln("], ["AC", "⌫", "ans", "x²", "="]];
function Calc() {
  const { P } = useC(); const [ex, setEx] = useState(""), [out, setOut] = useState(""), [hist, setHist] = useState<string[]>([]), [deg, setDeg] = useState(true), [ans, setAns] = useState(0);
  const run = () => {
    try { const f = (k: string) => (x: number) => (math as any)[k](deg ? (x * Math.PI) / 180 : x);
      const e2 = ex.replace(/÷/g, "/").replace(/×/g, "*").replace(/−/g, "-").replace(/π/g, "pi").replace(/√\(/g, "sqrt(").replace(/\bln\(/g, "@@(").replace(/\blog\(/g, "log10(").replace(/@@\(/g, "log(");
      const r = math.evaluate(e2, { sin: f("sin"), cos: f("cos"), tan: f("tan"), ans }); const v = typeof r === "number" ? fm(r) : String(r); setOut(v); setAns(typeof r === "number" ? r : 0); setHist([`${ex} = ${v}`, ...hist].slice(0, 8)); } catch { setOut("Error"); }
  };
  const press = (k: string) => { if (k === "AC") { setEx(""); setOut(""); } else if (k === "⌫") setEx(ex.slice(0, -1)); else if (k === "=") run(); else if (k === "x²") setEx(ex + "^2"); else setEx(ex + k); };
  return (<ScrollView contentContainerStyle={dpad}><Card><View style={{ flexDirection: "row", justifyContent: "space-between" }}><Tx style={{ fontSize: 17, fontWeight: "800" }}>🧮 Calculator</Tx><Chip l={deg ? "DEG" : "RAD"} on onPress={() => setDeg(!deg)} /></View>
    <View style={{ backgroundColor: P.alt, borderRadius: 14, padding: 12, minHeight: 74, justifyContent: "flex-end" }}><Tx style={{ fontFamily: MONO, color: P.mute, textAlign: "right" }}>{ex || "0"}</Tx><Tx style={{ fontSize: 28, fontWeight: "800", textAlign: "right" }}>{out}</Tx></View>
    {KEYS.map((r, i) => <View key={i} style={{ flexDirection: "row", gap: 6 }}>{r.map((k) => <View key={k} style={{ flex: 1 }}><Btn sm c={k === "=" ? "ok" : /[0-9.]/.test(k) ? "pri" : k === "AC" || k === "⌫" ? "bad" : "vio"} l={k} onPress={() => press(k)} /></View>)}</View>)}</Card>
    {hist.length > 0 && <Card>{hist.map((h, i) => <Tx key={i} style={{ fontFamily: MONO, fontSize: 12, opacity: 1 - i * 0.1 }}>{h}</Tx>)}</Card>}</ScrollView>);
}
const UN: any = {
  Length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 }, Mass: { kg: 1, g: 0.001, mg: 1e-6, t: 1000, lb: 0.45359237, oz: 0.0283495 },
  Area: { "m²": 1, "km²": 1e6, "cm²": 1e-4, ha: 1e4, acre: 4046.856, "ft²": 0.092903 }, Volume: { L: 1, mL: 0.001, "m³": 1000, gal: 3.785412, cup: 0.236588, "ft³": 28.3168 },
  Time: { s: 1, min: 60, h: 3600, day: 86400, week: 604800, year: 31557600 }, Speed: { "m/s": 1, "km/h": 0.277778, mph: 0.44704, kn: 0.514444 }, Temp: { "°C": 1, "°F": 1, K: 1 },
};
function Units() {
  const { P } = useC(); const [cat, setCat] = useState("Length"), [v, setV] = useState("1"), [a, setA] = useState("m"), [b, setB] = useState("ft");
  const pick = (c: string) => { setCat(c); const k = Object.keys(UN[c]); setA(k[0]); setB(k[1]); };
  const x = parseFloat(v), conv = () => { if (!isFinite(x)) return "—"; if (cat === "Temp") { const c = a === "°C" ? x : a === "°F" ? ((x - 32) * 5) / 9 : x - 273.15; return fm(b === "°C" ? c : b === "°F" ? (c * 9) / 5 + 32 : c + 273.15); } return fm((x * UN[cat][a]) / UN[cat][b]); };
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>📏 Unit converter</Tx><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{Object.keys(UN).map((c) => <Chip key={c} l={c} on={cat === c} onPress={() => pick(c)} />)}</View>
    <TextInput value={v} onChangeText={setV} keyboardType="numeric" style={inpS(P)} /><Tx style={{ fontSize: 12, color: P.mute }}>From</Tx><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{Object.keys(UN[cat]).map((u) => <Chip key={u} l={u} on={a === u} onPress={() => setA(u)} />)}</View>
    <Tx style={{ fontSize: 12, color: P.mute }}>To</Tx><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{Object.keys(UN[cat]).map((u) => <Chip key={u} l={u} on={b === u} onPress={() => setB(u)} />)}</View>
    <Tx style={{ fontSize: 24, fontWeight: "800" }}>{v} {a} = {conv()} {b}</Tx></Card></ScrollView>);
}
const GC = ["#E53935", "#1E88E5", "#43A047"];
function Graph() {
  const { P } = useC(); const { width } = useWindowDimensions(); const w = Math.min(width - 28, 520), h = 300;
  const [fs, setFs] = useState(["x^2", "sin(x)", ""]), [vw, setVw] = useState({ cx: 0, cy: 0, sc: 40 }), [tr, setTr] = useState<any>(null), ref = useRef<any>(null);
  const fn = (e: string) => { try { return e.trim() ? math.compile(e) : null; } catch { return null; } };
  useEffect(() => {
    const c = ref.current; if (!c || Platform.OS !== "web") return; const g = c.getContext("2d"), { cx, cy, sc } = vw; g.clearRect(0, 0, w, h); g.fillStyle = P.card; g.fillRect(0, 0, w, h);
    const X = (x: number) => w / 2 + (x - cx) * sc, Y = (y: number) => h / 2 - (y - cy) * sc, step = sc > 80 ? 0.5 : sc > 30 ? 1 : sc > 12 ? 2 : 5;
    g.font = "10px sans-serif"; g.lineWidth = 1;
    for (let x = Math.ceil((cx - w / 2 / sc) / step) * step; x <= cx + w / 2 / sc; x += step) { g.strokeStyle = x === 0 ? "#555" : P.line; g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), h); g.stroke(); if (x) { g.fillStyle = P.mute; g.fillText(String(+x.toFixed(2)), X(x) + 2, Math.min(h - 3, Math.max(10, Y(0) + 11))); } }
    for (let y = Math.ceil((cy - h / 2 / sc) / step) * step; y <= cy + h / 2 / sc; y += step) { g.strokeStyle = y === 0 ? "#555" : P.line; g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(w, Y(y)); g.stroke(); if (y) { g.fillStyle = P.mute; g.fillText(String(+y.toFixed(2)), Math.min(w - 24, Math.max(2, X(0) + 3)), Y(y) - 2); } }
    fs.forEach((e, k) => { const f = fn(e); if (!f) return; g.strokeStyle = GC[k]; g.lineWidth = 2.2; g.beginPath(); let pen = false, py = 0; for (let px = 0; px <= w; px += 1) { const x = cx + (px - w / 2) / sc; let y: any; try { y = f.evaluate({ x }); } catch { y = NaN; } if (typeof y !== "number" || !isFinite(y) || Math.abs(Y(y)) > 4000 || (pen && Math.abs(Y(y) - py) > h * 1.5)) { pen = false; continue; } if (!pen) { g.moveTo(px, Y(y)); pen = true; } else g.lineTo(px, Y(y)); py = Y(y); } g.stroke(); });
    if (tr) { g.fillStyle = "#000"; g.beginPath(); g.arc(X(tr.x), Y(tr.y), 4, 0, 7); g.fill(); }
  }, [fs, vw, P, tr]);
  const click = (e: any) => { const r = e.target.getBoundingClientRect(), x = vw.cx + ((e.clientX - r.left) * (w / r.width) - w / 2) / vw.sc, f = fn(fs[0]); try { if (f) setTr({ x, y: f.evaluate({ x }) }); } catch {} };
  const mv = (dx: number, dy: number) => setVw({ ...vw, cx: vw.cx + (dx * 60) / vw.sc, cy: vw.cy + (dy * 60) / vw.sc }), zm = (k: number) => setVw({ ...vw, sc: clamp(vw.sc * k, 4, 400) });
  const rows = Array.from({ length: 9 }, (_, i) => i - 4);
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>📈 Graphing calculator</Tx>
    {fs.map((e, k) => <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: GC[k] }} /><Tx>y =</Tx><TextInput value={e} onChangeText={(t) => setFs(fs.map((z, j) => (j === k ? t : z)))} autoCapitalize="none" placeholder={k ? "(optional)" : "x^2"} placeholderTextColor={P.mute} style={[inpS(P), { flex: 1, padding: 8 }]} /></View>)}
    {Platform.OS === "web" ? React.createElement("canvas", { ref, width: w, height: h, onClick: click, style: { width: w, height: h, borderRadius: 12, border: "1px solid " + P.line, cursor: "crosshair" } }) : <View>{rows.map((x) => <Tx key={x} style={{ fontFamily: MONO, fontSize: 12 }}>x={x}:  {fs.map((e) => { const f = fn(e); try { return f ? fm(f.evaluate({ x })) : "–"; } catch { return "–"; } }).join("   ")}</Tx>)}</View>}
    {tr && <Tx style={{ fontFamily: MONO }}>Trace on y₁: x = {fm(tr.x)}, y = {typeof tr.y === "number" ? fm(tr.y) : "?"}</Tx>}
    {Platform.OS === "web" && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}><Btn sm c="gold" l="＋" onPress={() => zm(1.4)} /><Btn sm c="gold" l="－" onPress={() => zm(1 / 1.4)} /><Btn sm c="vio" l="◀" onPress={() => mv(-1, 0)} /><Btn sm c="vio" l="▲" onPress={() => mv(0, 1)} /><Btn sm c="vio" l="▼" onPress={() => mv(0, -1)} /><Btn sm c="vio" l="▶" onPress={() => mv(1, 0)} /><Btn sm c="bad" l="Reset" onPress={() => { setVw({ cx: 0, cy: 0, sc: 40 }); setTr(null); }} /></View>}
    <Tx style={{ fontSize: 11, color: P.mute }}>Try: x^2, sin(x), abs(x), sqrt(x), 1/x, x^3-3x, e^x, log(x). Tap the graph to trace y₁.</Tx></Card></ScrollView>);
}
function solve24(n: number[]): string | null {
  const go = (a: [number, string][]): string | null => { if (a.length === 1) return Math.abs(a[0][0] - 24) < 1e-6 ? a[0][1] : null;
    for (let i = 0; i < a.length; i++) for (let j = 0; j < a.length; j++) { if (i === j) continue; const r = a.filter((_, k) => k !== i && k !== j), [x, xs] = a[i], [y, ys] = a[j];
      const c: [number, string][] = [[x + y, `(${xs}+${ys})`], [x * y, `(${xs}*${ys})`], [x - y, `(${xs}-${ys})`]]; if (y) c.push([x / y, `(${xs}/${ys})`]);
      for (const z of c) { const o = go([...r, z]); if (o) return o; } } return null; };
  return go(n.map((x) => [x, String(x)]));
}
function Game24() {
  const { s, up, P } = useC(); const mk = () => { for (;;) { const n = Array.from({ length: 4 }, () => ri(1, 9)); if (solve24(n)) return n; } };
  const [n, setN] = useState<number[]>(mk), [ex, setEx] = useState(""), [msg, setMsg] = useState(""), [hint, setHint] = useState(""), [sc, setSc] = useState(0);
  const check = () => { const used = (ex.match(/\d+(\.\d+)?/g) || []).map(Number).sort().join(), need = [...n].sort().join(); if (used !== need) return setMsg("Use each of the four numbers exactly once."); try { const v = math.evaluate(ex.replace(/×/g, "*").replace(/÷/g, "/")); if (Math.abs(v - 24) < 1e-6) { setMsg("🎉 24! +15 XP +8 🪙"); gain(up, 15, 8); setSc(sc + 1); setTimeout(() => { setN(mk()); setEx(""); setMsg(""); setHint(""); }, 900); } else setMsg(`That equals ${fm(v)}, not 24.`); } catch { setMsg("That isn't a valid expression."); } };
  return (<ScrollView contentContainerStyle={dpad}><Card style={{ alignItems: "center" }}><Tx style={{ fontSize: 17, fontWeight: "800" }}>🃏 The 24 Game</Tx><Tx style={{ color: P.mute, textAlign: "center" }}>Use + − × ÷ and brackets with all four numbers, each exactly once, to make 24. Solved: {sc}</Tx>
    <View style={{ flexDirection: "row", gap: 10 }}>{n.map((x, i) => <View key={i} style={{ width: 58, height: 72, borderRadius: 12, backgroundColor: P.pri, alignItems: "center", justifyContent: "center", borderBottomWidth: 5, borderBottomColor: P.priD }}><Text style={{ color: "#fff", fontSize: 30, fontWeight: "900" }}>{x}</Text></View>)}</View>
    <TextInput value={ex} onChangeText={setEx} placeholder="e.g. (8-2)*(1+3)" placeholderTextColor={P.mute} autoCapitalize="none" style={[inpS(P), { alignSelf: "stretch", textAlign: "center", fontFamily: MONO }]} /><Btn l="Check" onPress={check} />{!!msg && <Tx style={{ fontWeight: "800" }}>{msg}</Tx>}{!!hint && <Tx style={{ fontFamily: MONO }}>Hint: {hint}</Tx>}
    <View style={{ flexDirection: "row", gap: 8 }}><Btn sm c="gold" l="💡 Show a solution" onPress={() => setHint(solve24(n) || "")} /><Btn sm c="vio" l="⏭ New numbers" onPress={() => { setN(mk()); setEx(""); setMsg(""); setHint(""); }} /></View></Card></ScrollView>);
}
function Match() {
  const { s, up, P } = useC(); const [lv, setLv] = useState(0), [cards, setCards] = useState<any[]>([]), [sel, setSel] = useState<number[]>([]), [mv, setMv] = useState(0), [done, setDone] = useState(false), lock = useRef(false);
  const deal = (l: number) => { const seen = new Set<string>(), pr: any[] = []; while (pr.length < 8) { const a = ri(2, l ? 12 : 9), b = ri(2, l ? 12 : 9), k = l === 2 ? ri(0, 2) : l ? 1 : ri(0, 1), t = k === 0 ? `${a}+${b}` : k === 1 ? `${a}×${b}` : `${a * b}÷${b}`, v = k === 0 ? a + b : k === 1 ? a * b : a; if (!seen.has(t) && ![...seen].some((x) => x.endsWith("=" + v))) { seen.add(t); seen.add("=" + v); pr.push([t, String(v)]); } }
    setCards(pr.flatMap((p, i) => [{ id: i * 2, p: i, t: p[0], f: false, d: false }, { id: i * 2 + 1, p: i, t: p[1], f: false, d: false }]).sort(() => Math.random() - 0.5)); setSel([]); setMv(0); setDone(false); lock.current = false; };
  useEffect(() => deal(lv), [lv]);
  const tap = (i: number) => {
    if (lock.current || cards[i].f || cards[i].d) return; const c = cards.map((x, k) => (k === i ? { ...x, f: true } : x)), s2 = [...sel, i]; setCards(c);
    if (s2.length < 2) return setSel(s2); setSel([]); setMv(mv + 1); lock.current = true;
    if (c[s2[0]].p === c[s2[1]].p) { const n = c.map((x, k) => (s2.includes(k) ? { ...x, d: true } : x)); setTimeout(() => { setCards(n); lock.current = false; if (n.every((x) => x.d)) { setDone(true); const r = Math.max(5, 34 - mv * 2) + lv * 6; gain(up, r, r); } }, 350); }
    else setTimeout(() => { setCards(c.map((x, k) => (s2.includes(k) ? { ...x, f: false } : x))); lock.current = false; }, 800);
  };
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>🧠 Memory match</Tx><Tx style={{ color: P.mute }}>Match each calculation with its answer in as few moves as you can. Moves: {mv}</Tx><View style={{ flexDirection: "row", gap: 6 }}>{["Easy", "Medium", "Hard"].map((l, i) => <Chip key={l} l={l} on={lv === i} onPress={() => setLv(i)} />)}</View>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>{cards.map((c, i) => <Pressable key={c.id} onPress={() => tap(i)} style={{ width: "22%", minWidth: 62, aspectRatio: 1, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.d ? P.ok + "33" : c.f ? P.card : P.pri, borderWidth: 2, borderColor: c.d ? P.ok : c.f ? P.pri : P.priD }}><Text style={{ fontSize: c.f || c.d ? 16 : 24, fontWeight: "800", color: c.f || c.d ? P.ink : "#fff" }}>{c.f || c.d ? c.t : "?"}</Text></Pressable>)}</View>
    {done && <Tx style={{ fontSize: 18, fontWeight: "800", color: P.ok }}>🎉 Cleared in {mv} moves!</Tx>}<Btn l="New game" onPress={() => deal(lv)} /></Card></ScrollView>);
}
function Focus() {
  const { s, up, P } = useC(); const [mins, setMins] = useState(25), [end, setEnd] = useState<number | null>(null), [left, setLeft] = useState(25 * 60), [fin, setFin] = useState(false);
  useEffect(() => { if (!end) return; const id = setInterval(() => { const l = Math.max(0, Math.round((end - Date.now()) / 1000)); setLeft(l); if (l <= 0) { setEnd(null); setFin(true); gain(up, mins * 2, mins); up({ fc: (s.fc || 0) + mins }); } }, 500); return () => clearInterval(id); }, [end]);
  const mm = String(Math.floor(left / 60)).padStart(2, "0"), ss = String(left % 60).padStart(2, "0");
  return (<ScrollView contentContainerStyle={dpad}><Card style={{ alignItems: "center" }}><Tx style={{ fontSize: 17, fontWeight: "800" }}>⏳ Focus timer</Tx><Tx style={{ color: P.mute, textAlign: "center" }}>Study without distractions. Finish a session to earn XP and coins.</Tx>
    <Tx style={{ fontSize: 56, fontWeight: "900", fontFamily: MONO }}>{mm}:{ss}</Tx><Bar v={1 - left / (mins * 60)} c="ok" h={10} />
    {!end && <View style={{ flexDirection: "row", gap: 6 }}>{[10, 15, 25, 45].map((m) => <Chip key={m} l={m + " min"} on={mins === m} onPress={() => { setMins(m); setLeft(m * 60); setFin(false); }} />)}</View>}
    {end ? <Btn c="bad" l="Give up" onPress={() => { setEnd(null); setLeft(mins * 60); }} /> : <Btn l={fin ? "Another session" : "Start"} onPress={() => { setFin(false); setLeft(mins * 60); setEnd(Date.now() + mins * 60000); }} />}
    {fin && <Tx style={{ fontWeight: "800", color: P.ok }}>🎉 Session complete! +{mins * 2} XP +{mins} 🪙</Tx>}<Tx style={{ fontSize: 12, color: P.mute }}>Total focused: {s.fc || 0} minutes</Tx></Card></ScrollView>);
}
function Stats({ go }: any) {
  const { s, P } = useC(); const ent = Object.entries(s.stats).map(([k, v]: any) => ({ k, ...v, acc: v.t ? v.c / v.t : 0 })).sort((a, b) => a.acc - b.acc), tot = ent.reduce((a, e) => a + e.t, 0), ok = ent.reduce((a, e) => a + e.c, 0), weak = ent.filter((e) => e.t >= 3).slice(0, 3), nm = (k: string) => (STG.find((x) => x[2] === k) || [0, k])[1];
  const row = (l: string, v: any) => <View key={l} style={{ flexDirection: "row", justifyContent: "space-between" }}><Tx style={{ color: P.mute }}>{l}</Tx><Tx style={{ fontWeight: "800" }}>{v}</Tx></View>;
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>📊 Your stats</Tx>{row("Level", lvlOf(s.xp))}{row("Total XP", s.xp)}{row("Questions answered", tot)}{row("Accuracy", tot ? Math.round((ok / tot) * 100) + "%" : "–")}{row("Streak", s.streak + " days")}{row("Roadmap stage", Math.min(s.stage + 1, STG.length) + " / " + STG.length)}{row("Duel wins", s.wins)}{row("Deepest dungeon floor", s.dBest)}{row("Speed round best", s.spd || 0)}{row("Focused minutes", s.fc || 0)}{row("City buildings", Object.keys(s.city.tiles).length)}</Card>
    {weak.length > 0 && <Card><Tx style={{ fontWeight: "800" }}>🎯 Needs work</Tx>{weak.map((e) => <View key={e.k} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Tx style={{ flex: 1 }}>{nm(e.k)} · {Math.round(e.acc * 100)}%</Tx><Btn sm c="vio" l="Ask Pi" onPress={() => go("pi", `Teach me ${nm(e.k)} step by step and give me 3 practice questions. I keep getting these wrong.`)} /></View>)}</Card>}
    <Card><Tx style={{ fontWeight: "800" }}>Accuracy by topic</Tx>{ent.length ? ent.map((e) => <View key={e.k} style={{ gap: 3 }}><View style={{ flexDirection: "row", justifyContent: "space-between" }}><Tx style={{ fontSize: 12 }}>{nm(e.k)}</Tx><Tx style={{ fontSize: 12, color: P.mute }}>{e.c}/{e.t} · {Math.round((e.ms || 0) / 100) / 10}s avg</Tx></View><Bar c={e.acc > 0.75 ? "ok" : e.acc > 0.5 ? "gold" : "bad"} v={e.acc} h={7} /></View>) : <Tx style={{ color: P.mute }}>Answer some questions to see your stats.</Tx>}</Card></ScrollView>);
}
const THEMES: any[] = [
  { n: "Classic", p: {} }, { n: "Ocean", p: { bg: "#F0F8FF", pri: "#0288D1", priD: "#01579B", fox: "#00838F", alt: "#E1F0F7", line: "#CFE3EE" } }, { n: "Forest", p: { bg: "#F4FAF0", pri: "#2E7D32", priD: "#1B5E20", fox: "#6D4C41", alt: "#E6F0DF", line: "#D3E3C8" } },
  { n: "Sunset", p: { bg: "#FFF5EE", pri: "#E65100", priD: "#BF360C", fox: "#C2185B", alt: "#FBE9DF", line: "#EFD5C6" } }, { n: "Lavender", p: { bg: "#F7F3FF", pri: "#6D28D9", priD: "#4C1D95", fox: "#DB2777", alt: "#EDE7FA", line: "#DDD3F3" } },
  { n: "Mono", p: { bg: "#F5F5F5", pri: "#37474F", priD: "#1C313A", fox: "#455A64", alt: "#E8E8E8", line: "#D6D6D6" } },
  { n: "Night 🌙", p: { bg: "#10151C", card: "#19212B", alt: "#232D39", ink: "#E8EDF2", mute: "#9AA7B4", line: "#2B3643", pri: "#4A9BE8", priD: "#2C6FB0", fox: "#FF8A4C", ok: "#4CAF6A", okD: "#2E7D4A", bad: "#E5534B", badD: "#A32F29", vio: "#8B5CF6", vioD: "#5B33B8" } },
];
function Themes() {
  const { s, up, P } = useC();
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>🎨 Themes</Tx><Tx style={{ color: P.mute }}>Pick a look for the whole app. Saved on this device.</Tx>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{THEMES.map((t, i) => { const c = { ...LIGHT, ...t.p }; return (<Pressable key={i} onPress={() => up({ theme: i })} style={{ width: "30%", flexGrow: 1, borderRadius: 14, borderWidth: 2.5, borderColor: (s.theme || 0) === i ? P.pri : P.line, backgroundColor: c.bg, padding: 10, gap: 6 }}><View style={{ flexDirection: "row", gap: 4 }}>{[c.pri, c.fox, c.ok, c.card].map((x: string, k: number) => <View key={k} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: x, borderWidth: 1, borderColor: c.line }} />)}</View><Text style={{ color: c.ink, fontWeight: "800", fontSize: 12 }}>{t.n}</Text></Pressable>); })}</View></Card></ScrollView>);
}
const LOGIN: number[][] = [[20, 10, 0], [25, 15, 0], [30, 20, 1], [35, 25, 0], [40, 30, 1], [50, 40, 0], [80, 60, 3]];
function LoginCal() {
  const { s, up, P } = useC(); const lg = s.lg || { d: "", n: 0 }, got = lg.d === today(), nxt = got ? lg.n : (lg.d && dayGap(lg.d, today()) === 1 ? lg.n : 0) % 7;
  const claim = () => { const r = LOGIN[nxt]; gain(up, r[0], r[1], r[2]); up({ lg: { d: today(), n: nxt + 1 } }); };
  return (<Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>🎁 Daily login bonus</Tx><View style={{ flexDirection: "row", gap: 5 }}>{LOGIN.map((r, i) => { const dn = got ? i < lg.n % 7 || (lg.n % 7 === 0 && lg.n > 0) : i < nxt; return (<View key={i} style={{ flex: 1, alignItems: "center", paddingVertical: 7, borderRadius: 10, backgroundColor: dn ? P.ok + "33" : i === nxt && !got ? P.gold + "33" : P.alt, borderWidth: 1.5, borderColor: i === nxt && !got ? P.gold : P.line }}><Tx style={{ fontSize: 10, color: P.mute }}>Day {i + 1}</Tx><Tx style={{ fontSize: 18 }}>{dn ? "✅" : i === 6 ? "🎁" : "🪙"}</Tx><Tx style={{ fontSize: 10, fontWeight: "800" }}>{r[1]}</Tx></View>); })}</View>
    <Btn c="gold" dis={got} l={got ? "Claimed today ✓" : `Claim day ${nxt + 1}: +${LOGIN[nxt][0]} XP +${LOGIN[nxt][1]} 🪙${LOGIN[nxt][2] ? " +" + LOGIN[nxt][2] + " 💎" : ""}`} onPress={claim} /></Card>);
}

/* ============================== AVATAR STUDIO ============================== */
const PAL = ["#FFFFFF", "#E0E0E0", "#9E9E9E", "#616161", "#212121", "#000000", "#FDE0C8", "#F5C9A0", "#E0A878", "#C68642", "#8D5524", "#5C3A1E", "#F44336", "#E91E63", "#9C27B0", "#673AB7", "#3F51B5", "#2196F3", "#03A9F4", "#00BCD4", "#009688", "#4CAF50", "#8BC34A", "#CDDC39", "#FFEB3B", "#FFC107", "#FF9800", "#FF5722", "#795548", "#607D8B", "#FFCDD2", "#F8BBD0", "#E1BEE7", "#C5CAE9", "#B3E5FC", "#B2DFDB", "#C8E6C9", "#FFF9C4", "#FFE0B2", "#D7CCC8"];
const AI: any = {
  hair: [["Bald", 0], ["Short", 0], ["Long", 0], ["Spiky", 40], ["Bun", 40], ["Mohawk", 80], ["Afro", 80], ["Ponytail", 60], ["Bob", 60], ["Buzz", 20], ["Curly", 100], ["Pigtails", 100], ["Side part", 50], ["Dreads", 120], ["Braid", 90], ["Undercut", 70], ["Wavy", 90], ["Emo fringe", 60]],
  face: [["Smile", 0], ["Grin", 0], ["Cool", 20], ["Wow", 20], ["Wink", 30], ["Tongue", 30], ["Angry", 30], ["Sleepy", 30], ["Love", 60], ["Sad", 20]],
  hat: [["None", 0], ["Cap", 30], ["Beanie", 30], ["Top hat", 80], ["Crown", 150], ["Wizard", 120], ["Cowboy", 100], ["Headphones", 60], ["Halo", 200], ["Horns", 90], ["Bandana", 40], ["Pirate", 120], ["Chef", 70], ["Santa", 60], ["Flower crown", 90], ["Cat ears", 80], ["Bunny ears", 80], ["Helmet", 110], ["Viking", 130], ["Party hat", 40], ["Graduation", 100]],
  fa: [["None", 0], ["Glasses", 20], ["Shades", 40], ["Monocle", 60], ["Mustache", 40], ["Mask", 50]],
  neck: [["None", 0], ["Scarf", 40], ["Bowtie", 40], ["Chain", 80], ["Medal", 60]],
  back: [["None", 0], ["Cape", 80], ["Backpack", 50], ["Wings", 200], ["Jetpack", 150]],
  hand: [["None", 0], ["Sword", 80], ["Wand", 80], ["Book", 40], ["Torch", 60], ["Balloon", 50]],
  top: [["Plain", 0], ["Stripes", 0], ["Hoodie", 40], ["Jersey", 40], ["Star", 30], ["Checker", 40], ["Suit", 100], ["Armor", 150], ["Lab coat", 90], ["Overalls", 60]],
  pants: [["Plain", 0], ["Shorts", 0], ["Side stripe", 30], ["Cargo", 40], ["Skirt", 40], ["Ripped", 50]],
  shoe: [["Sneakers", 0], ["Boots", 40], ["Bare", 0], ["Sandals", 20]],
  fx: [["None", 0], ["Sparkles", 100], ["Hearts", 100], ["Snow", 100], ["Music", 100], ["Bubbles", 100], ["Leaves", 100], ["Stars", 120]],
  emote: [["Idle", 0], ["Wave", 0], ["Dance", 50], ["Flex", 50], ["Spin", 80], ["Jump", 40], ["Salute", 40], ["Cheer", 60], ["Bow", 40]],
  bd: [["Sky", 0], ["Sunset", 0], ["Night", 30], ["Forest", 30], ["Candy", 40], ["Space", 60], ["Mint", 0], ["Plain", 0], ["Sunrise", 30], ["Ocean", 40], ["Desert", 40], ["Neon", 70]],
  paint: [["None", 0], ["Freckles", 30], ["Blush", 30], ["Scar", 40], ["Star", 50], ["War paint", 60]],
  aura: [["None", 0], ["Gold", 120], ["Sky", 100], ["Pink", 100], ["Mint", 100], ["Violet", 120], ["Fire", 150]],
  pet: [["None", 0], ["Cat", 80], ["Dog", 80], ["Fox", 100], ["Bunny", 90], ["Panda", 120], ["Dragon", 300], ["Unicorn", 300], ["Robot", 200], ["Chick", 60]],
};
const AIF: any = { hair: "hair", face: "face", hat: "hat", fa: "fa", neck: "neck", back: "back", hand: "hand", top: "tp", pants: "pp", shoe: "shoe", fx: "fx", emote: "emote", bd: "bd", paint: "paint", aura: "aura", pet: "pet" };
const AURAC = ["", "#FFD84D", "#7CC7FF", "#FF8FB8", "#7CF0C8", "#A07CFF", "#FF7043"], PETE = ["", "🐱", "🐶", "🦊", "🐰", "🐼", "🐲", "🦄", "🤖", "🐥"];
const BDG = [["#CFE8FF", "#EAF5FF"], ["#FF9E7A", "#FFE5B4"], ["#1B2150", "#4A4FA8"], ["#2E7D32", "#B6E2B8"], ["#F8BBD0", "#FFE9F4"], ["#0B0D3A", "#4A3C9A"], ["#9CEBD8", "#E6FFF8"], ["#ECEFF1", "#ECEFF1"], ["#FFD1A1", "#FFF3C4"], ["#4FC3F7", "#E1F5FE"], ["#F4C27A", "#FDE9C9"], ["#0D0221", "#A239CA"]];
const has = (av: any, cat: string, i: number) => { const p = AI[cat][i][1]; if (!p) return true; const o = av.own || []; return o.includes(cat + i) || (cat === "hat" && ((i === 1 && o.includes("acc2")) || (i === 4 && o.includes("acc3")))) || (cat === "fa" && i === 1 && o.includes("acc1")) || ((cat === "hair" || cat === "face") && o.includes(cat + i)); };
const aget = (a: any) => { const sk = SKIN[a.skin ?? 1]; return { head: a.head || sk, torso: a.torso || sk, la: a.la || sk, ra: a.ra || sk, ll: a.ll || sk, rl: a.rl || sk, top: a.top || SHIRT[a.shirt ?? 0], tp: a.tp ?? 0, pants: a.pants || "#37474F", pp: a.pp ?? 0, shoeC: a.shoeC || "#ECEFF1", shoe: a.shoe ?? 0, hair: a.hair ?? 1, hairH: a.hairH || HAIRC[a.hairC ?? 1], face: a.face ?? 0, hat: a.hat ?? (a.acc === 2 ? 1 : a.acc === 3 ? 4 : 0), hatC: a.hatC || "#FF6B2B", fa: a.fa ?? (a.acc === 1 ? 1 : 0), neck: a.neck || 0, neckC: a.neckC || "#E53935", back: a.back || 0, backC: a.backC || "#C62828", hand: a.hand || 0, fx: a.fx || 0, emote: a.emote || 0, bd: a.bd ?? 0, w: a.sw || 1, h: a.ht || 1, hs: a.hs || 1, eyeC: a.eyeC || "#2B1B12", paint: a.paint || 0, paintC: a.paintC || "#E57373", aura: a.aura || 0, pet: a.pet || 0 }; };
const shade = (hex: string, f: number) => { const n = parseInt(hex.slice(1), 16) || 0, c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, "0"); return "#" + c(n >> 16) + c((n >> 8) & 255) + c(n & 255); };
const FXG = ["", "✨", "💗", "❄️", "🎵", "🫧", "🍃", "⭐"];
function FxLayer({ k, w, h, anim }: any) {
  const items = [0, 1, 2, 3, 4]; if (!k) return null;
  return <>{items.map((i) => <FxItem key={i} g={FXG[k]} x={(0.1 + rn(i, 5) * 0.8) * w} h={h} dur={2600 + i * 500} delay={i * 450} anim={anim} i={i} />)}</>;
}
function FxItem({ g, x, h, dur, delay, anim, i }: any) {
  const v = useLoop(dur, delay);
  return <Animated.Text pointerEvents="none" style={{ position: "absolute", left: x, top: anim ? h * 0.75 : h * (0.15 + 0.15 * i), fontSize: Math.max(10, h * 0.07), opacity: anim ? v.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }) : 0.9, transform: anim ? [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -h * 0.6] }) }] : [] }}>{g}</Animated.Text>;
}
function AuraGlow({ c, w, h }: any) { const v = useLoop(2400); return <Animated.View pointerEvents="none" style={{ position: "absolute", left: w * 0.05, top: h * 0.1, width: w * 0.9, height: h * 0.8, borderRadius: w, backgroundColor: c, opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.16, 0.4, 0.16] }), ...(Platform.OS === "web" ? ({ boxShadow: `0 0 ${h * 0.18}px ${c}` } as any) : {}) }} />; }
function PetBob({ e, w, h }: any) { return <Bob x={w * 0.66} y={h * 0.8} amp={5} dur={900}><Text style={{ fontSize: h * 0.13 }}>{e}</Text></Bob>; }
function Avatar({ av, size = 96, full, anim, ring }: any) {
  const { rm } = useC(); const A: any = aget(av || {}), S = size, t = useRef(new Animated.Value(0)).current, e = A.emote;
  useEffect(() => { if (!anim || rm) return; const d = [1700, 650, 420, 800, 1000, 420, 1200, 480, 1400][e] || 1700; const l = Animated.loop(Animated.sequence([Animated.timing(t, { toValue: 1, duration: d, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }), Animated.timing(t, { toValue: 0, duration: d, easing: Easing.inOut(Easing.sin), useNativeDriver: ND })])); l.start(); return () => l.stop(); }, [anim, rm, e]);
  const hsz = 30 * A.hs, hy = 14, ty = hy + hsz + 1, tw = 36 * A.w, th = 40, aw = 12 * A.w, armH = 36 * (0.55 + 0.45 * A.h), legH = 40 * A.h, lw = 17 * A.w, cx = 50, ly = ty + th + 1, Hd = ly + legH + 7, hx = cx - hsz / 2, u = hsz / 30;
  const k = full ? S / Hd : S / 74, cw = full ? (S * 100) / Hd : S, offX = full ? 0 : S / 2 - 50 * k, offY = full ? 0 : -(hy - 10) * k;
  const R = (x: number, y: number, w: number, h: number, c: string, o: any = {}) => <View pointerEvents="none" style={{ position: "absolute", left: x * k, top: y * k, width: w * k, height: h * k, backgroundColor: c, ...o }} />;
  const rr = (v: number) => v * k, T3 = (x: number, y: number, w: number, h: number, c: string, o: any = {}) => <View pointerEvents="none" style={{ position: "absolute", left: x * k, top: y * k, width: 0, height: 0, borderLeftWidth: (w / 2) * k, borderRightWidth: (w / 2) * k, borderBottomWidth: h * k, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: c, ...o }} />;
  const Tt = (x: number, y: number, s: number, ch: string, c = "#fff") => <Text pointerEvents="none" style={{ position: "absolute", left: x * k, top: y * k, fontSize: s * k, color: c, fontWeight: "900" }}>{ch}</Text>;
  const ink = "#2B1B12", hh = A.hairH, ip = (a: string, b: string) => t.interpolate({ inputRange: [0, 1], outputRange: [a, b] }), ipn = (a: number, b: number) => t.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  const ANG = [[["-2deg", "4deg"], ["2deg", "-4deg"]], [["3deg", "-3deg"], ["-140deg", "-175deg"]], [["150deg", "30deg"], ["-30deg", "-150deg"]], [["95deg", "80deg"], ["-95deg", "-80deg"]], [["-2deg", "4deg"], ["2deg", "-4deg"]], [["10deg", "-5deg"], ["-10deg", "5deg"]], [["-2deg", "2deg"], ["-155deg", "-150deg"]], [["170deg", "160deg"], ["-170deg", "-160deg"]], [["-2deg", "2deg"], ["2deg", "-2deg"]]][e];
  const body = { translateY: ipn(0, [-1.2, -1, -4, -1.5, -1.2, -9, -1, -7, -1][e] * k), rotate: e === 2 ? ip("-4deg", "4deg") : e === 8 ? ip("0deg", "16deg") : "0deg", scaleX: e === 4 ? ipn(1, -1) : 1 };
  const longTop = A.tp === 2 || A.tp === 6 || A.tp === 8, sleeveH = longTop ? armH : armH * 0.5, tc = A.top;
  const hairCap = [1, 2, 3, 4, 7, 8, 10, 11, 12, 13, 14, 16, 17].includes(A.hair);
  const arm = (side: number) => { const x = side ? cx + tw / 2 + 1 : cx - tw / 2 - aw - 1, col = side ? A.ra : A.la, ang = ANG[side];
    return (<Animated.View pointerEvents="none" style={{ position: "absolute", left: x * k, top: (ty - armH) * k, width: aw * k, height: 2 * armH * k, transform: [{ rotate: ip(ang[0], ang[1]) }] }}>
      <View style={{ position: "absolute", left: 0, top: armH * k, width: aw * k, height: armH * k, backgroundColor: col, borderRadius: rr(3) }} /><View style={{ position: "absolute", left: 0, top: armH * k, width: aw * k, height: sleeveH * k, backgroundColor: tc, borderTopLeftRadius: rr(3), borderTopRightRadius: rr(3) }} />
      {A.tp === 3 && <View style={{ position: "absolute", left: 0, top: (armH + sleeveH * 0.55) * k, width: aw * k, height: 2.5 * k, backgroundColor: "rgba(255,255,255,.8)" }} />}
      {side === 1 && A.hand === 1 && <><View style={{ position: "absolute", left: (aw / 2 - 2) * k, top: (2 * armH - 36) * k, width: 4 * k, height: 32 * k, backgroundColor: "#CFD8DC", borderRadius: rr(2) }} /><View style={{ position: "absolute", left: (aw / 2 - 7) * k, top: (2 * armH - 5) * k, width: 14 * k, height: 3 * k, backgroundColor: "#8D6E63" }} /></>}
      {side === 1 && A.hand === 2 && <><View style={{ position: "absolute", left: (aw / 2 - 1) * k, top: (2 * armH - 26) * k, width: 2 * k, height: 28 * k, backgroundColor: "#5D4037" }} /><Text style={{ position: "absolute", left: (aw / 2 - 7) * k, top: (2 * armH - 40) * k, fontSize: 14 * k }}>✨</Text></>}
      {side === 1 && A.hand === 3 && <><View style={{ position: "absolute", left: (aw / 2 - 8) * k, top: (2 * armH - 6) * k, width: 16 * k, height: 12 * k, backgroundColor: "#C62828", borderRadius: rr(2) }} /><View style={{ position: "absolute", left: (aw / 2 - 6) * k, top: (2 * armH - 4) * k, width: 12 * k, height: 8 * k, backgroundColor: "#FFF8E1" }} /></>}
      {side === 1 && A.hand === 4 && <><View style={{ position: "absolute", left: (aw / 2 - 1.5) * k, top: (2 * armH - 20) * k, width: 3 * k, height: 24 * k, backgroundColor: "#6D4C41" }} /><Text style={{ position: "absolute", left: (aw / 2 - 8) * k, top: (2 * armH - 38) * k, fontSize: 16 * k }}>🔥</Text></>}
      {side === 1 && A.hand === 5 && <><View style={{ position: "absolute", left: (aw / 2 - 0.5) * k, top: (2 * armH - 40) * k, width: 1 * k, height: 42 * k, backgroundColor: "#999" }} /><View style={{ position: "absolute", left: (aw / 2 - 9) * k, top: (2 * armH - 62) * k, width: 18 * k, height: 23 * k, backgroundColor: "#E91E63", borderRadius: rr(10) }} /></>}
    </Animated.View>); };
  const leg = (side: number) => { const x = side ? cx + 0.5 : cx - lw - 0.5, col = side ? A.rl : A.ll, pc = A.pants, sh = A.pp === 1 ? legH * 0.45 : A.pp === 4 ? 0 : legH, sy = ly + legH;
    return (<>{R(x, ly, lw, legH, col, { borderRadius: rr(3) })}{R(x, ly, lw, sh, pc, { borderTopLeftRadius: rr(3), borderTopRightRadius: rr(3) })}
      {A.pp === 2 && R(side ? x + lw - 3 : x, ly, 3, legH, "rgba(255,255,255,.7)")}{A.pp === 3 && R(x + 3, ly + legH * 0.3, lw - 6, 7, shade(pc, 0.75), { borderRadius: rr(1) })}{A.pp === 5 && <>{R(x + 3, ly + legH * 0.32, lw - 6, 6, col, { borderRadius: rr(2) })}{R(x + 2, ly + legH * 0.62, lw - 4, 3, "rgba(255,255,255,.35)")}</>}
      {A.shoe === 0 && <>{R(x - 1, sy - 8, lw + 2, 8, A.shoeC, { borderRadius: rr(3) })}{R(x - 1, sy - 2.5, lw + 2, 2.5, "#fff", { borderRadius: rr(1) })}</>}
      {A.shoe === 1 && R(x - 1, sy - 16, lw + 2, 16, A.shoeC, { borderRadius: rr(3), borderBottomWidth: 3 * k, borderBottomColor: shade(A.shoeC, 0.6) })}
      {A.shoe === 3 && <>{R(x - 0.5, sy - 2, lw + 1, 2, A.shoeC)}{R(x, sy - 7, lw, 1.5, A.shoeC)}{R(x, sy - 4, lw, 1.5, A.shoeC)}</>}</>); };
  const eyes = (c = A.eyeC, w = 4, h = 5) => (<>{R(hx + 7 * u, hy + 11 * u, w * u, h * u, c, { borderRadius: rr(2) })}{R(hx + hsz - 7 * u - w * u, hy + 11 * u, w * u, h * u, c, { borderRadius: rr(2) })}</>);
  const smile = (w = 11, up = false) => R(hx + (30 - w) * u / 2, hy + (up ? 21 : 18) * u, w * u, 5 * u, "transparent", up ? { borderTopWidth: Math.max(1.4, 1.6 * u * k), borderTopLeftRadius: rr(8), borderTopRightRadius: rr(8), borderColor: ink } : { borderBottomWidth: Math.max(1.4, 1.6 * u * k), borderBottomLeftRadius: rr(8), borderBottomRightRadius: rr(8), borderColor: ink });
  const FACE = [<>{eyes()}{smile()}</>, <>{eyes()}{R(hx + 8 * u, hy + 18 * u, 14 * u, 7 * u, "#fff", { borderBottomLeftRadius: rr(8 * u), borderBottomRightRadius: rr(8 * u), borderWidth: Math.max(1, u * k), borderColor: ink })}</>,
    <>{eyes(A.eyeC, 4, 2.5)}{R(hx + 6 * u, hy + 8.5 * u, 6 * u, 1.2 * u, ink)}{R(hx + hsz - 12 * u, hy + 8.5 * u, 6 * u, 1.2 * u, ink)}{R(hx + 11 * u, hy + 20 * u, 9 * u, 1.8 * u, ink, { transform: [{ rotate: "-8deg" }], borderRadius: rr(2) })}</>,
    <>{eyes(A.eyeC, 5, 6)}{R(hx + 12.5 * u, hy + 19 * u, 5 * u, 6 * u, ink, { borderRadius: rr(6) })}</>, <>{R(hx + 7 * u, hy + 11 * u, 4 * u, 5 * u, ink, { borderRadius: rr(2) })}{R(hx + hsz - 11 * u, hy + 13 * u, 5 * u, 1.5 * u, ink)}{smile()}</>,
    <>{eyes()}{R(hx + 8 * u, hy + 18 * u, 14 * u, 6 * u, "#fff", { borderBottomLeftRadius: rr(8 * u), borderBottomRightRadius: rr(8 * u), borderWidth: Math.max(1, u * k), borderColor: ink })}{R(hx + 12 * u, hy + 22 * u, 6 * u, 5 * u, "#FF6F91", { borderBottomLeftRadius: rr(4 * u), borderBottomRightRadius: rr(4 * u) })}</>,
    <>{eyes()}{R(hx + 5 * u, hy + 7 * u, 8 * u, 1.6 * u, ink, { transform: [{ rotate: "18deg" }] })}{R(hx + hsz - 13 * u, hy + 7 * u, 8 * u, 1.6 * u, ink, { transform: [{ rotate: "-18deg" }] })}{smile(10, true)}</>,
    <>{eyes(A.eyeC, 5, 1.4)}{R(hx + 12 * u, hy + 19 * u, 6 * u, 6 * u, ink, { borderRadius: rr(6), opacity: 0.8 })}</>, <>{Tt(hx + 4 * u, hy + 8 * u, 8 * u, "❤️")}{Tt(hx + hsz - 12 * u, hy + 8 * u, 8 * u, "❤️")}{smile()}</>, <>{eyes()}{smile(10, true)}</>][A.face] || null;
  const pc = A.paintC, PAINT = [null, <>{[[6, 15], [9, 17], [7, 19], [21, 15], [19, 17], [22, 19]].map(([x, y], i) => <React.Fragment key={i}>{R(hx + x * u, hy + y * u, 1.6 * u, 1.6 * u, pc, { borderRadius: rr(2) })}</React.Fragment>)}</>, <>{R(hx + 3 * u, hy + 16 * u, 7 * u, 4 * u, pc, { borderRadius: rr(6 * u), opacity: 0.55 })}{R(hx + hsz - 10 * u, hy + 16 * u, 7 * u, 4 * u, pc, { borderRadius: rr(6 * u), opacity: 0.55 })}</>, R(hx + 7 * u, hy + 4 * u, 1.6 * u, 16 * u, pc, { transform: [{ rotate: "22deg" }] }), Tt(hx + 3 * u, hy + 14 * u, 7 * u, "★", pc), <>{[0, 1].map((i) => <React.Fragment key={i}>{R(hx + 4 * u, hy + 16 * u + i * 2.6 * u, 9 * u, 1.4 * u, pc)}{R(hx + hsz - 13 * u, hy + 16 * u + i * 2.6 * u, 9 * u, 1.4 * u, pc)}</React.Fragment>)}</>][A.paint] || null;
  return (
    <View style={{ width: cw, height: S, borderRadius: full ? 22 : S / 2, overflow: "hidden", ...(ring ? { borderWidth: Math.max(2, S * 0.06), borderColor: ring } : {}), ...gr(BDG[A.bd][0], BDG[A.bd][1]) }}>
      {A.aura > 0 && <AuraGlow c={AURAC[A.aura]} w={cw} h={S} />}
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: offX, top: offY, width: 100 * k, height: Hd * k, transform: [{ translateY: body.translateY }, { rotate: body.rotate as any }, { scaleX: body.scaleX as any }] }}>
        {A.back === 1 && R(cx - tw / 2 - 2, ty + 1, tw + 4, th + legH * 0.75, A.backC, { borderBottomLeftRadius: rr(8), borderBottomRightRadius: rr(8), borderTopLeftRadius: rr(3), borderTopRightRadius: rr(3) })}
        {A.back === 2 && R(cx - tw / 2 - 5, ty + 3, tw + 10, th * 0.8, A.backC, { borderRadius: rr(6) })}
        {A.back === 3 && <>{R(cx - tw / 2 - 20, ty - 6, 22, 36, "#fff", { borderTopLeftRadius: rr(22), borderBottomLeftRadius: rr(6), borderBottomRightRadius: rr(14), borderWidth: 1, borderColor: "#CFD8DC", transform: [{ rotate: "-14deg" }] })}{R(cx + tw / 2 - 2, ty - 6, 22, 36, "#fff", { borderTopRightRadius: rr(22), borderBottomRightRadius: rr(6), borderBottomLeftRadius: rr(14), borderWidth: 1, borderColor: "#CFD8DC", transform: [{ rotate: "14deg" }] })}</>}
        {A.back === 4 && <>{R(cx - tw / 2 - 6, ty + 4, 8, 26, "#8D99A6", { borderRadius: rr(4) })}{R(cx + tw / 2 - 2, ty + 4, 8, 26, "#8D99A6", { borderRadius: rr(4) })}{Tt(cx - tw / 2 - 6, ty + 26, 9, "🔥")}{Tt(cx + tw / 2 - 2, ty + 26, 9, "🔥")}</>}
        {leg(0)}{leg(1)}{A.pp === 4 && R(cx - lw - 3, ly - 1, 2 * lw + 6, legH * 0.4, A.pants, { borderBottomLeftRadius: rr(7), borderBottomRightRadius: rr(7) })}
        {R(cx - tw / 2, ty, tw, th, A.torso, { borderRadius: rr(3) })}{R(cx - tw / 2, ty, tw, th, tc, { borderRadius: rr(3) })}
        {A.tp === 1 && [8, 18, 28].map((y) => <React.Fragment key={y}>{R(cx - tw / 2, ty + y, tw, 4, "rgba(255,255,255,.55)")}</React.Fragment>)}
        {A.tp === 2 && <>{R(cx - 10, ty - 3, 20, 8, tc, { borderRadius: rr(6) })}{R(cx - 10, ty + 26, 20, 10, "rgba(0,0,0,.18)", { borderRadius: rr(3) })}{R(cx - 4.5, ty + 4, 1.3, 10, "#fff")}{R(cx + 3.2, ty + 4, 1.3, 10, "#fff")}</>}
        {A.tp === 3 && <>{Tt(cx - 6, ty + 6, 24, "7")}{R(cx - tw / 2, ty + th - 5, tw, 3, "rgba(255,255,255,.8)")}</>}
        {A.tp === 4 && Tt(cx - 9, ty + 9, 20, "⭐")}
        {A.tp === 5 && [0, 1, 2, 3].flatMap((r) => [0, 1, 2].map((c) => (r + c) % 2 ? <React.Fragment key={r + "-" + c}>{R(cx - tw / 2 + (c * tw) / 3, ty + (r * th) / 4, tw / 3, th / 4, "rgba(255,255,255,.3)")}</React.Fragment> : null))}
        {A.tp === 6 && <>{R(cx - 5.5, ty, 11, th * 0.7, "#fff", { borderBottomLeftRadius: rr(5), borderBottomRightRadius: rr(5) })}{R(cx - 1.8, ty + 3, 3.6, 22, "#C62828", { borderRadius: rr(1) })}{R(cx - tw / 2, ty, tw * 0.3, th * 0.8, shade(tc, 0.8), { borderTopLeftRadius: rr(3) })}{R(cx + tw / 2 - tw * 0.3, ty, tw * 0.3, th * 0.8, shade(tc, 0.8), { borderTopRightRadius: rr(3) })}</>}
        {A.tp === 7 && <>{R(cx - 0.8, ty, 1.6, th, "rgba(0,0,0,.25)")}{[[cx - 10, ty + 6], [cx + 6, ty + 6], [cx - 10, ty + 28], [cx + 6, ty + 28]].map(([x, y], i) => <React.Fragment key={i}>{R(x, y, 3.4, 3.4, "rgba(255,255,255,.7)", { borderRadius: rr(4) })}</React.Fragment>)}{R(cx - tw / 2, ty + th - 6, tw, 4, "rgba(0,0,0,.2)")}</>}
        {A.tp === 8 && <>{R(cx - tw / 2, ty, tw * 0.4, th, "#fff", { borderTopLeftRadius: rr(3) })}{R(cx + tw / 2 - tw * 0.4, ty, tw * 0.4, th, "#fff", { borderTopRightRadius: rr(3) })}{R(cx - tw / 2 + 2, ty + 26, 9, 9, "rgba(0,0,0,.08)", { borderRadius: rr(1) })}{R(cx + tw / 2 - tw * 0.4 - 0.5, ty, 1, th, "rgba(0,0,0,.15)")}</>}
        {A.tp === 9 && <>{R(cx - tw / 2 + 3, ty + 15, tw - 6, th - 15, "#3F6FB5", { borderRadius: rr(2) })}{[0, 1].map((i) => <React.Fragment key={i}>{R(i ? cx + tw / 2 - 9 : cx - tw / 2 + 5, ty, 4, 17, "#3F6FB5")}{R(i ? cx + tw / 2 - 9.5 : cx - tw / 2 + 4.5, ty + 14, 5, 5, "#FFC107", { borderRadius: rr(5) })}</React.Fragment>)}{R(cx - 6, ty + 25, 12, 8, "rgba(0,0,0,.2)", { borderRadius: rr(2) })}</>}
        {arm(0)}{arm(1)}
        {A.neck === 1 && <>{R(cx - tw / 2 - 1, ty - 3, tw + 2, 7, A.neckC, { borderRadius: rr(3) })}{R(cx + 4, ty + 2, 7, 18, A.neckC, { borderRadius: rr(2) })}</>}
        {A.neck === 2 && <>{R(cx - 9, ty - 1, 7, 7, A.neckC, { transform: [{ rotate: "45deg" }] })}{R(cx + 2, ty - 1, 7, 7, A.neckC, { transform: [{ rotate: "45deg" }] })}{R(cx - 2.5, ty, 5, 5, shade(A.neckC, 0.7), { borderRadius: rr(2) })}</>}
        {A.neck === 3 && [-3, -2, -1, 0, 1, 2, 3].map((i) => <React.Fragment key={i}>{R(cx + i * 4.2, ty + 1 + i * i * 0.5, 3, 3, "#FFC107", { borderRadius: rr(3) })}</React.Fragment>)}
        {A.neck === 4 && <>{R(cx - 2, ty + 1, 4, 10, A.neckC)}{R(cx - 4.5, ty + 10, 9, 9, "#FFC107", { borderRadius: rr(9), borderWidth: Math.max(1, k), borderColor: "#B8860B" })}</>}
        {A.hair === 2 && R(hx - 2 * u, hy + 2 * u, hsz + 4 * u, hsz * 1.15, hh, { borderRadius: rr(9 * u) })}{A.hair === 8 && R(hx - 2 * u, hy + 3 * u, hsz + 4 * u, hsz * 0.85, hh, { borderRadius: rr(9 * u) })}
        {A.hair === 6 && R(hx - 9 * u, hy - 9 * u, hsz + 18 * u, hsz + 14 * u, hh, { borderRadius: rr(40 * u) })}{A.hair === 7 && R(hx + hsz - 3 * u, hy + 5 * u, 8 * u, 22 * u, hh, { borderRadius: rr(5 * u), transform: [{ rotate: "-14deg" }] })}
        {A.hair === 13 && [0, 1, 2, 3, 4, 5].map((i) => <React.Fragment key={i}>{R(hx - 3 * u + i * 6 * u, hy + 4 * u, 4 * u, 24 * u + (i % 2) * 6 * u, hh, { borderRadius: rr(3 * u) })}</React.Fragment>)}
        {A.hair === 14 && [0, 1, 2].map((i) => <React.Fragment key={i}>{R(hx + hsz - 1 * u + i * 0.6 * u, hy + 9 * u + i * 7 * u, 7 * u, 7 * u, hh, { borderRadius: rr(7 * u) })}</React.Fragment>)}
        {A.hair === 16 && <>{R(hx - 4 * u, hy + 2 * u, hsz + 8 * u, hsz * 1.25, hh, { borderRadius: rr(12 * u) })}{R(hx - 6 * u, hy + 18 * u, 8 * u, 14 * u, hh, { borderRadius: rr(8 * u) })}{R(hx + hsz - 2 * u, hy + 18 * u, 8 * u, 14 * u, hh, { borderRadius: rr(8 * u) })}</>}
        {R(hx, hy, hsz, hsz, A.head, { borderRadius: rr(8 * u) })}{R(hx - 1.5 * u, hy + 12 * u, 2.5 * u, 5 * u, A.head, { borderRadius: rr(2) })}{R(hx + hsz - 1 * u, hy + 12 * u, 2.5 * u, 5 * u, A.head, { borderRadius: rr(2) })}
        {FACE}{PAINT}
        {hairCap && R(hx - 1 * u, hy - 3 * u, hsz + 2 * u, (A.hair === 8 ? 14 : 11) * u, hh, { borderTopLeftRadius: rr(12 * u), borderTopRightRadius: rr(12 * u) })}
        {A.hair === 9 && R(hx + u, hy - 1 * u, hsz - 2 * u, 6 * u, hh, { borderTopLeftRadius: rr(10 * u), borderTopRightRadius: rr(10 * u), opacity: 0.85 })}
        {A.hair === 12 && R(hx - 1 * u, hy + 2 * u, 14 * u, 8 * u, hh, { borderBottomRightRadius: rr(10 * u), borderTopLeftRadius: rr(4 * u) })}
        {A.hair === 15 && <>{R(hx + 3 * u, hy - 5 * u, hsz - 6 * u, 10 * u, hh, { borderTopLeftRadius: rr(8 * u), borderTopRightRadius: rr(8 * u) })}{R(hx, hy + 1 * u, hsz, 5 * u, hh, { opacity: 0.4 })}</>}
        {A.hair === 17 && R(hx - 1 * u, hy - 2 * u, hsz * 0.8, 16 * u, hh, { borderBottomRightRadius: rr(14 * u), borderTopLeftRadius: rr(8 * u) })}
        {A.hair === 6 && R(hx + 2 * u, hy - 2 * u, hsz - 4 * u, 8 * u, hh, { borderTopLeftRadius: rr(12 * u), borderTopRightRadius: rr(12 * u) })}
        {A.hair === 3 && [-1, 0, 1].map((i) => <React.Fragment key={i}>{R(cx - 4 * u + i * 9 * u, hy - 8 * u, 8 * u, 8 * u, hh, { transform: [{ rotate: "45deg" }] })}</React.Fragment>)}
        {A.hair === 4 && R(cx - 6 * u, hy - 11 * u, 12 * u, 12 * u, hh, { borderRadius: rr(12 * u) })}{A.hair === 5 && <>{R(cx - 3 * u, hy - 10 * u, 6 * u, 15 * u, hh, { borderRadius: rr(3 * u) })}{R(cx - 3 * u, hy + 3 * u, 6 * u, 6 * u, hh)}</>}
        {A.hair === 10 && [0, 1, 2, 3, 4].map((i) => <React.Fragment key={i}>{R(hx - 2 * u + i * 7 * u, hy - 8 * u, 9 * u, 9 * u, hh, { borderRadius: rr(9 * u) })}</React.Fragment>)}
        {A.hair === 11 && <>{R(hx - 8 * u, hy + 10 * u, 10 * u, 10 * u, hh, { borderRadius: rr(10 * u) })}{R(hx + hsz - 2 * u, hy + 10 * u, 10 * u, 10 * u, hh, { borderRadius: rr(10 * u) })}</>}
        {A.fa === 1 && <>{[5, 17].map((x) => <React.Fragment key={x}>{R(hx + x * u, hy + 9 * u, 9 * u, 8 * u, "transparent", { borderWidth: Math.max(1.2, 1.5 * u * k), borderColor: "#222", borderRadius: rr(4 * u) })}</React.Fragment>)}{R(hx + 14 * u, hy + 12 * u, 2 * u, 1.3 * u, "#222")}</>}
        {A.fa === 2 && <>{R(hx + 3 * u, hy + 9 * u, hsz - 6 * u, 7 * u, "#111", { borderRadius: rr(2 * u) })}{R(hx + 5 * u, hy + 10 * u, 5 * u, 1.5 * u, "rgba(255,255,255,.5)")}</>}
        {A.fa === 3 && <>{R(hx + 17 * u, hy + 9 * u, 9 * u, 9 * u, "transparent", { borderWidth: Math.max(1.2, 1.5 * u * k), borderColor: "#C9A13B", borderRadius: rr(9 * u) })}{R(hx + 24 * u, hy + 18 * u, 1 * u, 10 * u, "#C9A13B")}</>}
        {A.fa === 4 && R(cx - 8 * u, hy + 16 * u, 16 * u, 4 * u, hh, { borderRadius: rr(4 * u) })}
        {A.fa === 5 && <>{R(hx, hy + 16 * u, hsz, 14 * u, "#ECEFF1", { borderBottomLeftRadius: rr(8 * u), borderBottomRightRadius: rr(8 * u) })}{R(hx + 4 * u, hy + 21 * u, hsz - 8 * u, 1 * u, "#B0BEC5")}</>}
        {A.hat === 1 && <>{R(hx - 1 * u, hy - 4 * u, hsz + 2 * u, 11 * u, A.hatC, { borderTopLeftRadius: rr(13 * u), borderTopRightRadius: rr(13 * u) })}{R(hx + 2 * u, hy + 6 * u, hsz - 4 * u, 3 * u, shade(A.hatC, 0.7), { borderRadius: rr(2 * u) })}</>}
        {A.hat === 2 && <>{R(hx - 1 * u, hy - 6 * u, hsz + 2 * u, 13 * u, A.hatC, { borderTopLeftRadius: rr(13 * u), borderTopRightRadius: rr(13 * u) })}{R(hx - 2 * u, hy + 3 * u, hsz + 4 * u, 4 * u, shade(A.hatC, 0.75), { borderRadius: rr(2 * u) })}{R(cx - 4 * u, hy - 11 * u, 8 * u, 8 * u, "#fff", { borderRadius: rr(8 * u) })}</>}
        {A.hat === 3 && <>{R(hx + 3 * u, hy - 16 * u, hsz - 6 * u, 18 * u, "#222", { borderRadius: rr(2 * u) })}{R(hx + 3 * u, hy - 3 * u, hsz - 6 * u, 3 * u, A.hatC)}{R(hx - 5 * u, hy + 1 * u, hsz + 10 * u, 3 * u, "#222", { borderRadius: rr(2 * u) })}</>}
        {A.hat === 4 && <>{R(hx + 3 * u, hy - 3 * u, hsz - 6 * u, 5 * u, "#F5B301", { borderRadius: rr(1) })}{[0, 1, 2].map((i) => <React.Fragment key={i}>{T3(hx + 3 * u + i * 8 * u, hy - 10 * u, 8 * u, 8 * u, "#F5B301")}</React.Fragment>)}</>}
        {A.hat === 5 && <>{T3(hx + 2 * u, hy - 22 * u, hsz - 4 * u, 22 * u, A.hatC)}{R(hx - 6 * u, hy + 0 * u, hsz + 12 * u, 3 * u, A.hatC, { borderRadius: rr(2 * u) })}{Tt(cx - 3 * u, hy - 10 * u, 7 * u, "★", "#FFD84D")}</>}
        {A.hat === 6 && <>{R(hx + 3 * u, hy - 9 * u, hsz - 6 * u, 11 * u, A.hatC, { borderTopLeftRadius: rr(5 * u), borderTopRightRadius: rr(5 * u) })}{R(hx - 8 * u, hy + 0 * u, hsz + 16 * u, 4 * u, A.hatC, { borderRadius: rr(4 * u) })}{R(hx + 3 * u, hy - 2 * u, hsz - 6 * u, 2 * u, shade(A.hatC, 0.6))}</>}
        {A.hat === 7 && <>{R(hx, hy - 4 * u, hsz, 14 * u, "transparent", { borderTopWidth: 3 * u * k, borderColor: A.hatC, borderTopLeftRadius: rr(15 * u), borderTopRightRadius: rr(15 * u) })}{R(hx - 4 * u, hy + 10 * u, 6 * u, 11 * u, A.hatC, { borderRadius: rr(3 * u) })}{R(hx + hsz - 2 * u, hy + 10 * u, 6 * u, 11 * u, A.hatC, { borderRadius: rr(3 * u) })}</>}
        {A.hat === 8 && R(cx - 11 * u, hy - 11 * u, 22 * u, 6 * u, "transparent", { borderWidth: 2 * u * k, borderColor: "#FFD84D", borderRadius: rr(12 * u) })}
        {A.hat === 9 && <>{T3(hx - 1 * u, hy - 10 * u, 9 * u, 13 * u, A.hatC)}{T3(hx + hsz - 8 * u, hy - 10 * u, 9 * u, 13 * u, A.hatC)}</>}
        {A.hat === 11 && <>{R(hx - 1 * u, hy - 6 * u, hsz + 2 * u, 10 * u, "#222", { borderTopLeftRadius: rr(14 * u), borderTopRightRadius: rr(14 * u) })}{R(hx - 6 * u, hy + 1 * u, hsz + 12 * u, 3 * u, "#222", { borderRadius: rr(2 * u) })}{R(hx - 1 * u, hy + 2 * u, hsz + 2 * u, 1.6 * u, A.hatC)}{Tt(cx - 3.5 * u, hy - 5 * u, 7 * u, "☠", "#fff")}</>}
        {A.hat === 12 && <>{R(hx + 1 * u, hy - 13 * u, hsz - 2 * u, 14 * u, A.hatC, { borderRadius: rr(8 * u) })}{[0, 1, 2].map((i) => <React.Fragment key={i}>{R(hx + 1 * u + i * 8 * u, hy - 17 * u, 10 * u, 10 * u, A.hatC, { borderRadius: rr(10 * u) })}</React.Fragment>)}{R(hx - 0.5 * u, hy - 1 * u, hsz + 1 * u, 5 * u, shade(A.hatC, 0.9), { borderRadius: rr(2 * u), borderWidth: 1, borderColor: "rgba(0,0,0,.08)" })}</>}
        {A.hat === 13 && <>{R(hx - 1 * u, hy - 3 * u, hsz + 2 * u, 9 * u, A.hatC, { borderTopLeftRadius: rr(12 * u), borderTopRightRadius: rr(12 * u) })}{T3(hx + 3 * u, hy - 18 * u, hsz - 6 * u, 16 * u, A.hatC)}{R(hx - 2 * u, hy + 3 * u, hsz + 4 * u, 4 * u, "#fff", { borderRadius: rr(3 * u) })}{R(cx - 3.5 * u, hy - 21 * u, 7 * u, 7 * u, "#fff", { borderRadius: rr(7 * u) })}</>}
        {A.hat === 14 && <>{R(hx, hy - 1 * u, hsz, 3 * u, "#4CAF50", { borderRadius: rr(3 * u) })}{["#F48FB1", "#FFEB3B", "#fff", "#FFB74D", "#CE93D8"].map((c, i) => <React.Fragment key={i}>{R(hx + 1 * u + i * 6 * u, hy - 5 * u, 6 * u, 6 * u, c, { borderRadius: rr(6 * u) })}</React.Fragment>)}</>}
        {A.hat === 15 && <>{T3(hx - 1 * u, hy - 11 * u, 11 * u, 14 * u, A.hatC)}{T3(hx + hsz - 10 * u, hy - 11 * u, 11 * u, 14 * u, A.hatC)}{T3(hx + 1.5 * u, hy - 6 * u, 6 * u, 8 * u, "#FFB3C7")}{T3(hx + hsz - 7.5 * u, hy - 6 * u, 6 * u, 8 * u, "#FFB3C7")}</>}
        {A.hat === 16 && <>{[0, 1].map((i) => <React.Fragment key={i}>{R(i ? hx + hsz - 12 * u : hx + 5 * u, hy - 20 * u, 7 * u, 22 * u, A.hatC, { borderRadius: rr(7 * u) })}{R(i ? hx + hsz - 10.5 * u : hx + 6.5 * u, hy - 17 * u, 4 * u, 15 * u, "#FFB3C7", { borderRadius: rr(4 * u) })}</React.Fragment>)}</>}
        {A.hat === 17 && <>{R(hx - 2 * u, hy - 7 * u, hsz + 4 * u, hsz * 0.95, A.hatC, { borderTopLeftRadius: rr(18 * u), borderTopRightRadius: rr(18 * u), borderBottomLeftRadius: rr(4 * u), borderBottomRightRadius: rr(4 * u) })}{R(hx + 2 * u, hy + 6 * u, hsz - 4 * u, 10 * u, "#263238", { borderRadius: rr(6 * u) })}{R(hx + 4 * u, hy + 7 * u, 8 * u, 2 * u, "rgba(255,255,255,.4)", { borderRadius: rr(2) })}</>}
        {A.hat === 18 && <>{R(hx - 1 * u, hy - 5 * u, hsz + 2 * u, 11 * u, "#9E9E9E", { borderTopLeftRadius: rr(13 * u), borderTopRightRadius: rr(13 * u) })}{R(hx - 7 * u, hy - 12 * u, 5 * u, 14 * u, "#F5F5F5", { borderRadius: rr(4 * u), transform: [{ rotate: "-22deg" }] })}{R(hx + hsz + 2 * u, hy - 12 * u, 5 * u, 14 * u, "#F5F5F5", { borderRadius: rr(4 * u), transform: [{ rotate: "22deg" }] })}</>}
        {A.hat === 19 && <>{T3(cx - 8 * u, hy - 20 * u, 16 * u, 20 * u, A.hatC)}{[4, 10, 15].map((y, i) => <React.Fragment key={i}>{R(cx - 2 * u + (i - 1) * 3 * u, hy - y * u, 2.4 * u, 2.4 * u, "#fff", { borderRadius: rr(3) })}</React.Fragment>)}{R(cx - 3 * u, hy - 23 * u, 6 * u, 6 * u, "#FFEB3B", { borderRadius: rr(6 * u) })}</>}
        {A.hat === 20 && <>{R(hx + 2 * u, hy - 3 * u, hsz - 4 * u, 7 * u, "#222", { borderRadius: rr(2 * u) })}{R(hx - 5 * u, hy - 7 * u, hsz + 10 * u, 4 * u, "#222", { borderRadius: rr(1 * u) })}{R(hx + hsz + 2 * u, hy - 5 * u, 1.3 * u, 12 * u, "#FFC107")}{R(hx + hsz + 1 * u, hy + 6 * u, 3.4 * u, 3.4 * u, "#FFC107", { borderRadius: rr(3) })}</>}
        {A.hat === 10 && <>{R(hx - 1 * u, hy - 2 * u, hsz + 2 * u, 7 * u, A.hatC, { borderTopLeftRadius: rr(10 * u), borderTopRightRadius: rr(10 * u) })}{R(hx + hsz - 2 * u, hy + 1 * u, 6 * u, 6 * u, A.hatC, { transform: [{ rotate: "30deg" }] })}</>}
      </Animated.View>
      {full && A.pet > 0 && <PetBob e={PETE[A.pet]} w={cw} h={S} />}
      {(full || S >= 90) && <FxLayer k={A.fx} w={cw} h={S} anim={anim} />}
    </View>
  );
}

const pvFull = ["top", "pants", "shoe", "back", "hand", "fx", "emote", "aura", "pet"];
function Tile({ on, locked, price, onPress, children, label, i = 0 }: any) {
  const { P, rm } = useC(); const sc = useRef(new Animated.Value(1)).current, sel = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { if (!rm) Animated.spring(sel, { toValue: on ? 1 : 0, useNativeDriver: ND, friction: 4, tension: 150 }).start(); }, [on]);
  const ent = useRef(new Animated.Value(rm ? 1 : 0)).current;
  useEffect(() => { if (!rm) Animated.timing(ent, { toValue: 1, duration: 300, delay: Math.min(i, 12) * 35, easing: Easing.out(Easing.back(1.4)), useNativeDriver: ND }).start(); }, []);
  const to = (v: number) => !rm && Animated.spring(sc, { toValue: v, useNativeDriver: ND, speed: 50, bounciness: 8 }).start();
  return (<Pressable onPress={onPress} onPressIn={() => to(0.94)} onPressOut={() => to(1)} style={{ width: "31%", flexGrow: 1 }}><Animated.View style={[{ alignItems: "center", gap: 4, padding: 6, borderRadius: 14, borderWidth: 2.5, borderColor: on ? P.pri : P.line, backgroundColor: on ? P.pri + "18" : P.card, opacity: ent, transform: [{ scale: Animated.multiply(sc, Animated.multiply(ent.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }), sel.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }))) }] }, Platform.OS === "web" ? ({ transitionProperty: "background-color,border-color", transitionDuration: "200ms" } as any) : null]}>{children}<Tx style={{ fontSize: 11, fontWeight: "700" }} numberOfLines={1}>{label}</Tx>{locked && <Tx style={{ fontSize: 10, color: P.goldD, fontWeight: "800" }}>🔒 {price} 🪙</Tx>}</Animated.View></Pressable>);
}
function ColorPick({ value, onChange }: any) {
  const { P } = useC(); const [hx, setHx] = useState(value);
  useEffect(() => setHx(value), [value]);
  return (<View style={{ gap: 8 }}><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{PAL.map((c) => <Pressable key={c} onPress={() => onChange(c)} accessibilityLabel={c} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: value.toLowerCase() === c.toLowerCase() ? 3 : 1, borderColor: value.toLowerCase() === c.toLowerCase() ? P.pri : P.line }} />)}</View>
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: value, borderWidth: 1, borderColor: P.line }} /><TextInput value={hx} onChangeText={(v) => { setHx(v); if (/^#[0-9a-fA-F]{6}$/.test(v)) onChange(v); }} autoCapitalize="none" maxLength={7} placeholder="#RRGGBB" placeholderTextColor={P.mute} style={[inpS(P), { flex: 1, padding: 7, fontFamily: MONO }]} /><Btn sm c="vio" l="🎲" onPress={() => onChange(pk(PAL))} /></View></View>);
}
const STUDIO: [string, string][] = [["body", "🧍 Body"], ["face", "😀 Face"], ["hair", "💇 Hair"], ["hat", "🎩 Hats"], ["fa", "🕶️ Glasses"], ["paint", "🎭 Paint"], ["outfit", "👕 Outfit"], ["neck", "🧣 Neck"], ["back", "🦸 Back"], ["hand", "🗡️ Hand"], ["aura", "🌟 Aura"], ["pet", "🐾 Pet"], ["fx", "✨ Effects"], ["emote", "💃 Emotes"], ["bd", "🖼️ Backdrop"], ["looks", "🛍️ Looks"], ["saved", "💾 Outfits"]];
const LOOKS: any[] = [
  { n: "Wizard", e: "🧙", p: 300, v: { hat: 5, hatC: "#5B3FC4", back: 1, backC: "#4527A0", hand: 2, tp: 0, top: "#3F2A7A", pants: "#3F2A7A", pp: 0, hair: 2, hairH: "#E0E0E0", fa: 0, shoe: 1, shoeC: "#3F2A7A" } },
  { n: "Knight", e: "🛡️", p: 350, v: { hat: 17, hatC: "#CFD8DC", tp: 7, top: "#90A4AE", pants: "#78909C", pp: 0, shoe: 1, shoeC: "#546E7A", hand: 1, back: 1, backC: "#B71C1C", hair: 0 } },
  { n: "Astronaut", e: "🚀", p: 400, v: { hat: 17, hatC: "#ECEFF1", tp: 0, top: "#ECEFF1", pants: "#ECEFF1", pp: 0, shoe: 1, shoeC: "#90A4AE", back: 4, fx: 7, hair: 0, bd: 5 } },
  { n: "Chef", e: "👨‍🍳", p: 250, v: { hat: 12, hatC: "#FFFFFF", tp: 8, top: "#FFFFFF", pants: "#455A64", pp: 0, fa: 4, hand: 0 } },
  { n: "Pirate", e: "🏴‍☠️", p: 300, v: { hat: 11, hatC: "#C62828", tp: 1, top: "#B71C1C", pants: "#37474F", pp: 0, shoe: 1, shoeC: "#3E2723", neck: 3, hand: 1, fa: 0 } },
  { n: "Scientist", e: "🔬", p: 200, v: { tp: 8, top: "#FFFFFF", fa: 1, hand: 3, pants: "#455A64", pp: 0, hair: 13, hat: 0 } },
  { n: "Ninja", e: "🥷", p: 250, v: { hat: 10, hatC: "#212121", fa: 5, tp: 0, top: "#212121", pants: "#212121", pp: 0, shoe: 0, shoeC: "#212121", back: 0, hair: 1, hairH: "#212121" } },
  { n: "Royal", e: "👑", p: 450, v: { hat: 4, tp: 6, top: "#6D28D9", back: 1, backC: "#B71C1C", neck: 4, aura: 1, pants: "#1B1B3A", pp: 0, hair: 1, shoe: 1, shoeC: "#1B1B3A" } },
];
const BODIES: [string, any][] = [["Classic", { sw: 1, ht: 1, hs: 1 }], ["Slim", { sw: 0.85, ht: 1.1, hs: 0.95 }], ["Buff", { sw: 1.25, ht: 1, hs: 1 }], ["Chibi", { sw: 0.9, ht: 0.8, hs: 1.3 }], ["Tall", { sw: 0.9, ht: 1.2, hs: 0.9 }]];
function Studio({ close }: any) {
  const { s, up, P, rm } = useC(); const av = s.av, A: any = aget(av), [tab, setTab] = useState("body"), [tg, setTg] = useState("all"), [msg, setMsg] = useState("");
  const set = (p: any) => up({ av: { ...s.av, ...p } });
  const pick = (cat: string, i: number, extra: any = {}) => {
    const price = AI[cat][i][1];
    if (!has(av, cat, i)) { if (s.coins < price) return setMsg(`Need ${price} 🪙 for ${AI[cat][i][0]} — you have ${s.coins}.`); up({ coins: s.coins - price, av: { ...s.av, own: [...(av.own || []), cat + i], [AIF[cat]]: i, ...extra } }); return setMsg(`Bought ${AI[cat][i][0]}!`); }
    set({ [AIF[cat]]: i, ...extra }); setMsg("");
  };
  const tiles = (cat: string, colorKey?: string) => (<View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{AI[cat].map(([n, p]: any, i: number) => { const lock = !has(av, cat, i), pv = { ...av, [AIF[cat]]: i, emote: cat === "emote" ? i : 0 }; return (<Tile key={cat + i} i={i} label={n} on={A[AIF[cat]] === i} locked={lock} price={p} onPress={() => pick(cat, i)}>{pvFull.includes(cat) ? <Avatar av={pv} size={92} full anim={cat === "emote"} /> : <Avatar av={pv} size={58} />}</Tile>); })}</View>);
  const row = (l: string, v: number, k: string) => <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Tx style={{ width: 62 }}>{l}</Tx><Btn sm c="gold" l="−" onPress={() => set({ [k]: clamp(Math.round((v - 0.05) * 100) / 100, 0.8, 1.3) })} /><Tx style={{ width: 52, textAlign: "center", fontWeight: "800" }}>{Math.round(v * 100)}%</Tx><Btn sm c="gold" l="+" onPress={() => set({ [k]: clamp(Math.round((v + 0.05) * 100) / 100, 0.8, 1.3) })} /></View>;
  const buyLook = (l: any) => {
    const keys: string[] = []; Object.entries(AIF).forEach(([c, f]: any) => { if (l.v[f] > 0 && !has(av, c, l.v[f])) keys.push(c + l.v[f]); });
    if (keys.length && s.coins < l.p) return setMsg(`Need ${l.p} 🪙 for the ${l.n} look — you have ${s.coins}.`);
    up({ coins: s.coins - (keys.length ? l.p : 0), av: { ...s.av, ...l.v, own: [...(av.own || []), ...keys] } }); setMsg(keys.length ? `Bought the ${l.n} look!` : "Look equipped.");
  };
  const [shr, setShr] = useState("");
  const doImport = () => { try { const o = JSON.parse(shr), p: any = { ...o }; let skip = 0; Object.entries(AIF).forEach(([c, f]: any) => { if (p[f] > 0 && !has(av, c, p[f])) { delete p[f]; skip++; } }); delete p.own; set(p); setMsg(skip ? `Imported — ${skip} item(s) skipped because you don't own them yet.` : "Imported!"); } catch { setMsg("That avatar code isn't valid."); } };
  const rand = () => { const p: any = {}; Object.keys(AI).forEach((c) => { if (c === "emote" || c === "fx") return; const ok = AI[c].map((_: any, i: number) => i).filter((i: number) => has(av, c, i)); p[AIF[c]] = pk(ok); }); const sk = pk(PAL.slice(6, 12)); Object.assign(p, { head: sk, torso: sk, la: sk, ra: sk, ll: sk, rl: sk, top: pk(PAL), pants: pk(PAL), shoeC: pk(PAL), hairH: pk(PAL), hatC: pk(PAL), neckC: pk(PAL), backC: pk(PAL) }); set(p); };
  const TG: [string, string, string[]][] = [["all", "All skin", ["head", "torso", "la", "ra", "ll", "rl"]], ["head", "Head", ["head"]], ["torso", "Torso", ["torso"]], ["la", "L arm", ["la"]], ["ra", "R arm", ["ra"]], ["ll", "L leg", ["ll"]], ["rl", "R leg", ["rl"]]];
  const cur = TG.find((x) => x[0] === tg)!, setCols = (keys: string[], c: string) => set(Object.fromEntries(keys.map((k) => [k, c])));
  const cp = (field: string, label: string) => (<><Tx style={{ fontSize: 12, color: P.mute }}>{label}</Tx><ColorPick value={A[field] || "#ffffff"} onChange={(c: string) => set({ [field]: c })} /></>);
  const bounce = useRef(new Animated.Value(1)).current, avk = JSON.stringify(av);
  useEffect(() => { if (rm) return; bounce.setValue(0.93); Animated.spring(bounce, { toValue: 1, useNativeDriver: ND, friction: 3, tension: 160 }).start(); }, [avk]);
  const slots = s.outfits || [], strip = (a: any) => { const { own, ...r } = a; return r; };
  return (
    <View style={{ flex: 1, width: "100%", maxWidth: 640, minWidth: 0, alignSelf: "center", overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingTop: 8, flexShrink: 0 }}>{close ? <Btn sm c="gold" l="← Back" onPress={close} /> : <Tx style={{ fontWeight: "800", fontSize: 16 }}>🎨 Avatar Studio</Tx>}<Tx style={{ fontWeight: "800" }}>🪙 {s.coins}</Tx><Btn sm c="vio" l="🎲 Randomize" onPress={rand} /></View>
      <Animated.View style={{ alignItems: "center", paddingVertical: 8, flexShrink: 0, transform: [{ scale: bounce }] }}><Avatar av={av} size={190} full anim /></Animated.View>
      {!!msg && <Tx style={{ textAlign: "center", fontWeight: "700", color: P.fox }}>{msg}</Tx>}
      <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0, minHeight: 50 }} contentContainerStyle={{ gap: 6, padding: 8, alignItems: "center" }} showsHorizontalScrollIndicator={false}>{STUDIO.map(([k, l]) => <Chip key={k} l={l} on={tab === k} onPress={() => { setTab(k); setMsg(""); }} />)}</ScrollView>
      <ScrollView contentContainerStyle={dpad}>
        {tab === "body" && <Card><Tx style={{ fontWeight: "800" }}>Body colours</Tx><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{TG.map(([k, l]) => <Chip key={k} l={l} on={tg === k} onPress={() => setTg(k)} />)}</View><ColorPick value={A[cur[2][0]]} onChange={(c: string) => setCols(cur[2], c)} /><Tx style={{ fontWeight: "800" }}>Proportions</Tx>{row("Height", A.h, "ht")}{row("Width", A.w, "sw")}{row("Head", A.hs, "hs")}<Tx style={{ fontSize: 12, color: P.mute }}>Body presets</Tx><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{BODIES.map(([n, v]) => <Chip key={n} l={n} on={false} onPress={() => set(v)} />)}</View></Card>}
        {tab === "face" && <Card>{tiles("face")}{cp("eyeC", "Eye colour")}</Card>}
        {tab === "paint" && <Card>{tiles("paint")}{cp("paintC", "Paint colour")}</Card>}
        {tab === "aura" && <Card>{tiles("aura")}</Card>}
        {tab === "pet" && <Card>{tiles("pet")}<Tx style={{ fontSize: 11, color: P.mute }}>Your companion hops beside your avatar.</Tx></Card>}
        {tab === "looks" && <Card><Tx style={{ color: P.mute, fontSize: 12 }}>Complete outfits in one tap. Buying a look unlocks every item in it.</Tx>{LOOKS.map((l) => { const own = Object.entries(AIF).every(([c, f]: any) => !(l.v[f] > 0) || has(av, c, l.v[f])); return (<View key={l.n} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Avatar av={{ ...av, ...l.v }} size={96} full /><View style={{ flex: 1, gap: 6 }}><Tx style={{ fontWeight: "800", fontSize: 16 }}>{l.e} {l.n}</Tx><Btn sm c={own ? "ok" : "gold"} l={own ? "Wear" : `Buy · ${l.p} 🪙`} onPress={() => buyLook(l)} /></View></View>); })}</Card>}
        {tab === "hair" && <Card>{tiles("hair")}{cp("hairH", "Hair colour")}</Card>}
        {tab === "hat" && <Card>{tiles("hat")}{cp("hatC", "Hat colour")}</Card>}
        {tab === "fa" && <Card>{tiles("fa")}</Card>}
        {tab === "outfit" && <Card><Tx style={{ fontWeight: "800" }}>Top</Tx>{tiles("top")}{cp("top", "Top colour")}<Tx style={{ fontWeight: "800" }}>Pants</Tx>{tiles("pants")}{cp("pants", "Pants colour")}<Tx style={{ fontWeight: "800" }}>Shoes</Tx>{tiles("shoe")}{cp("shoeC", "Shoe colour")}</Card>}
        {tab === "neck" && <Card>{tiles("neck")}{cp("neckC", "Colour")}</Card>}
        {tab === "back" && <Card>{tiles("back")}{cp("backC", "Colour")}</Card>}
        {tab === "hand" && <Card>{tiles("hand")}</Card>}
        {tab === "fx" && <Card>{tiles("fx")}</Card>}
        {tab === "emote" && <Card>{tiles("emote")}<Tx style={{ fontSize: 11, color: P.mute }}>Your avatar plays its emote on your profile.</Tx></Card>}
        {tab === "bd" && <Card>{tiles("bd")}</Card>}
        {tab === "saved" && <Card><Tx style={{ fontWeight: "800" }}>Saved outfits</Tx><Tx style={{ color: P.mute, fontSize: 12 }}>Save your current look into a slot, and load it back any time.</Tx>{[0, 1, 2, 3].map((i) => <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>{slots[i] ? <Avatar av={slots[i]} size={52} /> : <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: P.alt, alignItems: "center", justifyContent: "center" }}><Tx>—</Tx></View>}<Tx style={{ flex: 1, fontWeight: "700" }}>Slot {i + 1}</Tx>{slots[i] && <Btn sm c="ok" l="Wear" onPress={() => { set(slots[i]); setMsg("Outfit loaded."); }} />}<Btn sm c="gold" l="Save here" onPress={() => { const n = [...slots]; n[i] = strip(av); up({ outfits: n }); setMsg("Saved to slot " + (i + 1)); }} /></View>)}<Tx style={{ fontWeight: "800" }}>Share your look</Tx><TextInput value={shr} onChangeText={setShr} placeholder="Paste a friend's avatar code here" placeholderTextColor={P.mute} multiline style={[inpS(P), { minHeight: 60, fontFamily: MONO, fontSize: 11 }]} /><View style={{ flexDirection: "row", gap: 8 }}><Btn sm c="vio" l="📤 Show my code" onPress={() => setShr(JSON.stringify(strip(av)))} /><Btn sm c="ok" l="📥 Import" onPress={doImport} /></View></Card>}
      </ScrollView>
    </View>
  );
}

/* ============================== LAB (unique games, pet, boss) ============================== */
const LVT = ["Rookie", "Apprentice", "Adept", "Scholar", "Savant", "Sage", "Archmage", "Legend"];
const lvT = (l: number) => LVT[Math.min(7, Math.floor(l / 3))];
const ringC = (l: number) => (l < 5 ? "#CD7F32" : l < 10 ? "#B0BEC5" : l < 20 ? "#F5B301" : "#4FC3F7");
const DEFLAB: any = { pet: { sp: "", t: 0, fed: 0, nm: "Buddy", gift: "" }, boss: { d: "", x: 0, cl: false }, hi: {} };
const useLab = () => { const { s, up } = useC(); const L = { ...DEFLAB, ...(s.lab || {}) }; const upl = (p: any) => up((x: any) => ({ lab: { ...DEFLAB, ...(x.lab || {}), ...(typeof p === "function" ? p({ ...DEFLAB, ...(x.lab || {}) }) : p) } })); return { L, upl, s, up }; };
const hiSet = (upl: any, k: string, v: number) => upl((L: any) => ({ hi: { ...L.hi, [k]: Math.max(L.hi[k] || 0, v) } }));
const SPECIES: [string, string][] = [["🦊", "Fox"], ["🐉", "Dragon"], ["🦉", "Owl"], ["🐙", "Octopus"], ["🦄", "Unicorn"], ["🐼", "Panda"]];
const STAGES: [number, string][] = [[0, "Egg"], [20, "Hatchling"], [80, "Cub"], [250, "Adult"], [600, "Legend"]];
const FOODS: [string, number, number][] = [["🍎", 8, 10], ["🍖", 15, 20], ["🍰", 25, 35]];
function PetCard() {
  const { L, upl, s, up } = useLab(); const { P, rm } = useC(); const pet = L.pet, xp = Math.floor(totOk(s) / 2) + (pet.fed || 0), idx = STAGES.reduce((a, [m], i) => (xp >= m ? i : a), 0), nxt = STAGES[idx + 1];
  const hunger = pet.t ? clamp((Date.now() - pet.t) / 3.6e6 / 24, 0, 1) : 0.5, bounce = useRef(new Animated.Value(0)).current, [msg, setMsg] = useState("");
  const em = idx === 0 ? "🥚" : idx === 1 ? "🐣" : pet.sp || "🦊", gift = Math.round((10 + idx * 10) * (1 - hunger * 0.7));
  const play = () => { if (!rm) Animated.sequence([Animated.timing(bounce, { toValue: 1, duration: 140, useNativeDriver: ND }), Animated.spring(bounce, { toValue: 0, useNativeDriver: ND, friction: 3 })]).start(); upl({ pet: { ...pet, t: Math.max(pet.t || 0, Date.now() - 3.6e6 * 24 * hunger * 0.9) } }); setMsg(pk(["💗 " + pet.nm + " loves it!", "✨ So happy!", "🎵 " + pet.nm + " is humming.", "🐾 Boop!"])); };
  const feed = (f: any) => { if (s.coins < f[1]) return setMsg("Not enough coins."); up({ coins: s.coins - f[1] }); upl({ pet: { ...pet, t: Date.now(), fed: (pet.fed || 0) + f[2] } }); setMsg(`Yum! +${f[2]} growth`); play(); };
  const claim = () => { gain(up, 0, gift); upl({ pet: { ...pet, gift: today() } }); setMsg(`${pet.nm} found ${gift} 🪙 for you!`); };
  return (<Card><View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
    <Pressable onPress={play}><Animated.View style={{ width: 92, height: 92, borderRadius: 46, backgroundColor: P.alt, alignItems: "center", justifyContent: "center", transform: [{ translateY: bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -16] }) }, { scale: 0.85 + idx * 0.08 }] }}><Text style={{ fontSize: 48 }}>{em}</Text>{idx >= 4 && <Text style={{ position: "absolute", top: -6, fontSize: 22 }}>👑</Text>}{idx === 3 && <Text style={{ position: "absolute", top: -2, right: 2, fontSize: 16 }}>✨</Text>}</Animated.View></Pressable>
    <View style={{ flex: 1, gap: 4 }}><TextInput value={pet.nm} onChangeText={(v) => upl({ pet: { ...pet, nm: v.slice(0, 14) } })} style={{ color: P.ink, fontWeight: "800", fontSize: 17, padding: 0 }} /><Tx style={{ fontSize: 12, color: P.mute }}>{STAGES[idx][1]} · {xp} growth{nxt ? ` · ${nxt[0] - xp} to ${nxt[1]}` : " · max!"}</Tx><Bar c="ok" v={nxt ? (xp - STAGES[idx][0]) / (nxt[0] - STAGES[idx][0]) : 1} h={7} /><Tx style={{ fontSize: 12 }}>{hunger < 0.35 ? "😊 Happy" : hunger < 0.7 ? "😐 Peckish" : "😢 Hungry"}</Tx></View></View>
    <Tx style={{ fontSize: 11, color: P.mute }}>Your pet grows every time you answer correctly anywhere in the app. Tap it to play!</Tx>
    {!pet.sp && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}><Tx style={{ fontSize: 12, width: "100%" }}>Choose your companion:</Tx>{SPECIES.map(([e, n]) => <Chip key={e} l={e + " " + n} on={false} onPress={() => upl({ pet: { ...pet, sp: e, t: Date.now() } })} />)}</View>}
    {!!pet.sp && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{FOODS.map((f) => <Btn key={f[0]} sm c="vio" l={`${f[0]} ${f[1]}🪙`} onPress={() => feed(f)} />)}<Btn sm c="gold" dis={pet.gift === today() || idx < 1} l={pet.gift === today() ? "Gift claimed" : `🎁 Gift +${gift}🪙`} onPress={claim} /></View>}
    {!!msg && <Tx style={{ fontWeight: "700", color: P.fox }}>{msg}</Tx>}</Card>);
}
const BOSSES: [string, string][] = [["🐉", "Zero Dragon"], ["🗿", "Fractal Golem"], ["🐍", "Prime Hydra"], ["👻", "Pi Phantom"], ["🦁", "Sigma Sphinx"], ["🦑", "Vector Kraken"], ["😈", "Imaginary Imp"]];
function BossCard() {
  const { L, upl, s, up } = useLab(); const { P, rm } = useC(); const [q, setQ] = useState<any>(null), [pk2, setPk] = useState<number | null>(null);
  const lv = lvlOf(s.xp), [e, nme] = BOSSES[new Date().getDay()], hp = 120 + 30 * lv, dq = s.dq && s.dq.d === today() ? s.dq : { ok: 0, stg: 0, duel: 0, floor: 0, cont: 0 }, b = L.boss.d === today() ? L.boss : { d: today(), x: 0, cl: false };
  const dmg = Math.min(hp, (dq.ok || 0) * 10 + (dq.stg || 0) * 30 + (dq.duel || 0) * 40 + (dq.floor || 0) * 25 + (dq.cont || 0) * 20 + b.x), dead = dmg >= hp, hit = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (!rm) Animated.sequence([Animated.timing(hit, { toValue: 1, duration: 90, useNativeDriver: ND }), Animated.timing(hit, { toValue: 0, duration: 260, useNativeDriver: ND })]).start(); }, [dmg]);
  const atk = () => { setPk(null); setQ(localQ(pk(["arith", "pct", "neg", "exp", "order", "lin"]), clamp(Math.floor(lv / 4), 0, 3))); };
  const ans = (j: number) => { if (pk2 !== null) return; setPk(j); const ok = j === q.a; rec(up, q.topic, ok, 8000, q); if (ok) upl({ boss: { ...b, x: Math.min(100, b.x + 25) } }); };
  const claim = () => { gain(up, 50, 60 + lv * 6, 3); upl({ boss: { ...b, cl: true } }); };
  return (<Card style={{ borderColor: dead ? P.ok : P.bad, borderWidth: 2 }}><View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
    <Animated.Text style={{ fontSize: 58, opacity: dead ? 0.35 : 1, transform: [{ translateX: hit.interpolate({ inputRange: [0, 1], outputRange: [0, 8] }) }, { rotate: hit.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "10deg"] }) }] }}>{e}</Animated.Text>
    <View style={{ flex: 1, gap: 5 }}><Tx style={{ fontSize: 12, color: P.bad, fontWeight: "800" }}>☠️ DAILY BOSS</Tx><Tx style={{ fontSize: 17, fontWeight: "800" }}>{nme}</Tx><Bar c="bad" v={1 - dmg / hp} h={12} /><Tx style={{ fontSize: 11, color: P.mute }}>{hp - dmg} / {hp} HP · every correct answer, stage, duel win, dungeon floor and contract today hurts it</Tx></View></View>
    {dead ? <Btn c="ok" dis={b.cl} l={b.cl ? "Reward claimed ✓" : `🧰 Claim chest: +${60 + lv * 6} 🪙 +3 💎`} onPress={claim} /> : !q ? <Btn sm c="bad" dis={b.x >= 100} l={b.x >= 100 ? "Daily strikes used" : `⚔️ Power strike (+25 dmg) · ${4 - b.x / 25} left`} onPress={atk} /> : <><QCard q={q} /><Opts q={q} pick={pk2} onPick={ans} />{pk2 !== null && <Btn sm l="Done" onPress={() => setQ(null)} />}</>}</Card>);
}
const ri2 = (a: number, b: number) => Math.floor(Math.random() * (b - a + 1)) + a;
/* ---- Ballpark (estimation) ---- */
const FERMI: [string, number][] = [["Seconds in one day", 86400], ["Hours in a (non-leap) year", 8760], ["Minutes in a week", 10080], ["Bones in an adult human body", 206], ["Distance from Earth to the Moon (km)", 384400], ["Height of Mount Everest (metres)", 8849], ["Countries that are UN members", 193], ["Speed of light (km per second)", 299792], ["Earth's circumference (km)", 40075], ["Boiling point of water (°F)", 212], ["Keys on a standard piano", 88], ["Length of a marathon (km)", 42.2]];
function Estimator() {
  const { s, up, P } = useC(); const { upl } = useLab(); const mk = () => { const a: any[] = []; for (let i = 0; i < 3; i++) { const x = ri2(12, 99), y = ri2(12, 99), k = i % 3; a.push(k === 0 ? { q: `${x} × ${y}`, a: x * y } : k === 1 ? { q: `√${ri2(300, 9000)}`, a: 0 } : { q: `${pk([15, 35, 45, 65])}% of ${ri2(20, 99) * 10}`, a: 0 }); } a.forEach((z) => { if (z.q[0] === "√") z.a = Math.sqrt(+z.q.slice(1)); else if (z.q.includes("%")) { const m = z.q.match(/(\d+)% of (\d+)/)!; z.a = (+m[1] * +m[2]) / 100; } }); const f = sh(FERMI).slice(0, 3).map(([q, a]) => ({ q, a })); return sh([...a, ...f]); };
  const [it, setIt] = useState<any[]>(mk), [i, setI] = useState(0), [g, setG] = useState(""), [res, setRes] = useState<any>(null), [tot, setTot] = useState(0), [done, setDone] = useState(false);
  const submit = () => { const v = evalNum(g); if (!isFinite(v) || v <= 0) return; const err = Math.abs(Math.log10(v / it[i].a)), pts = Math.max(0, Math.round(100 * (1 - err / 0.6))); setRes({ pts, off: Math.round(Math.abs(v / it[i].a - 1) * 100) }); setTot(tot + pts); };
  const next = () => { if (i + 1 < it.length) { setI(i + 1); setG(""); setRes(null); } else { const x = Math.floor(tot / 10); gain(up, x, Math.floor(tot / 20)); hiSet(upl, "est", tot); setDone(true); } };
  const again = () => { setIt(mk()); setI(0); setG(""); setRes(null); setTot(0); setDone(false); };
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>🎯 Ballpark</Tx><Tx style={{ color: P.mute }}>No calculators! Estimate as closely as you can. Scoring is by how close you are in proportion, so a 10% miss still earns well.</Tx>
    {done ? <><Tx style={{ fontSize: 26, fontWeight: "800" }}>{tot} / 600</Tx><Tx>+{Math.floor(tot / 10)} XP +{Math.floor(tot / 20)} 🪙</Tx><Btn l="Play again" onPress={again} /></> : <><Bar v={i / it.length} /><Tx style={{ fontSize: 22, fontWeight: "800" }}>{it[i].q}  ≈ ?</Tx>{!res ? <><TextInput value={g} onChangeText={setG} keyboardType="numeric" placeholder="Your estimate" placeholderTextColor={P.mute} style={inpS(P)} /><Btn l="Lock in" onPress={submit} /></> : <><Tx style={{ fontSize: 16 }}>Actual: <Tx style={{ fontWeight: "800" }}>{fm(it[i].a)}</Tx> · you were off by {res.off}%</Tx><Tx style={{ fontWeight: "800", color: res.pts > 60 ? P.ok : res.pts > 25 ? P.gold : P.bad }}>+{res.pts} points</Tx><Btn l={i + 1 < it.length ? "Next" : "Finish"} onPress={next} /></>}</>}</Card></ScrollView>);
}
/* ---- Line Sniper ---- */
function Sniper() {
  const { up, P } = useC(); const { upl } = useLab(); const [lv, setLv] = useState(0), [w, setW] = useState(300), [t, setT] = useState<any>(null), [gs, setGs] = useState<number | null>(null), [r, setR] = useState(0), [tot, setTot] = useState(0), [done, setDone] = useState(false);
  const mk = (l: number) => { if (l === 0) { const v = ri2(1, 19) / 2; return { lo: 0, hi: 10, v, lab: String(v) }; } if (l === 1) { const d = pk([2, 3, 4, 5, 8]), n = ri2(1, d - 1); return pk([{ lo: 0, hi: 1, v: n / d, lab: `${n}/${d}` }, { lo: 0, hi: 1, v: ri2(1, 19) / 20, lab: String(ri2(1, 19) / 20) }]); } const z = pk([{ lo: -10, hi: 10, ...(() => { const v = ri2(-39, 39) / 4; return { v, lab: String(v) }; })() }, { lo: 0, hi: 5, v: Math.sqrt(pk([2, 3, 5, 7, 10, 11])), lab: "" }, { lo: 0, hi: 5, v: Math.PI, lab: "π" }, { lo: 0, hi: 4, v: Math.E, lab: "e" }]); if (!z.lab) z.lab = "√" + Math.round(z.v * z.v); return z; };
  const start = (l = lv) => { setT(mk(l)); setGs(null); setR(0); setTot(0); setDone(false); }; useEffect(() => start(), [lv]);
  const tap = (e: any) => { if (gs !== null || !t) return; const x = clamp(e.nativeEvent.locationX, 0, w); const g = t.lo + (x / w) * (t.hi - t.lo); setGs(g); setTot((a) => a + Math.max(0, Math.round(100 * (1 - (Math.abs(g - t.v) / (t.hi - t.lo)) * 10)))); };
  const next = () => { if (r + 1 < 6) { setR(r + 1); setT(mk(lv)); setGs(null); } else { gain(up, Math.floor(tot / 12), Math.floor(tot / 20)); hiSet(upl, "line", tot); setDone(true); } };
  const X = (v: number) => ((v - t.lo) / (t.hi - t.lo)) * w;
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>📍 Line Sniper</Tx><Tx style={{ color: P.mute }}>Tap the number line exactly where the number lives.</Tx><View style={{ flexDirection: "row", gap: 6 }}>{["Easy", "Medium", "Hard"].map((l, i) => <Chip key={l} l={l} on={lv === i} onPress={() => setLv(i)} />)}</View>
    {done ? <><Tx style={{ fontSize: 26, fontWeight: "800" }}>{tot} / 600</Tx><Tx>+{Math.floor(tot / 12)} XP +{Math.floor(tot / 20)} 🪙</Tx><Btn l="Play again" onPress={() => start()} /></> : t && <><Tx style={{ fontSize: 32, fontWeight: "900", textAlign: "center" }}>{t.lab}</Tx>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 70 }}><Pressable onPress={tap} style={{ height: 70, justifyContent: "center" }}><View style={{ height: 6, borderRadius: 3, backgroundColor: P.ink, opacity: 0.8 }} />{Array.from({ length: 11 }, (_, k) => <View key={k} style={{ position: "absolute", left: (k / 10) * w - 1, top: k % 5 === 0 ? 20 : 26, width: 2, height: k % 5 === 0 ? 30 : 18, backgroundColor: P.ink, opacity: 0.6 }} />)}
        {gs !== null && <><View style={{ position: "absolute", left: X(t.v) - 3, top: 8, width: 6, height: 54, borderRadius: 3, backgroundColor: P.ok }} /><View style={{ position: "absolute", left: X(gs) - 3, top: 8, width: 6, height: 54, borderRadius: 3, backgroundColor: P.bad }} /></>}</Pressable></View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Tx style={{ fontWeight: "700" }}>{t.lo}</Tx><Tx style={{ fontWeight: "700" }}>{t.hi}</Tx></View>
      {gs !== null && <><Tx>🟩 target {fm(t.v)} · 🟥 your tap {fm(gs)}</Tx><Btn l={r + 1 < 6 ? "Next" : "Finish"} onPress={next} /></>}<Tx style={{ fontSize: 12, color: P.mute }}>Round {r + 1}/6 · {tot} pts</Tx></>}</Card></ScrollView>);
}
/* ---- Sequence Seer ---- */
const SEQG: (() => { t: (i: number) => number; rule: string })[] = [
  () => { const a = ri2(1, 20), d = ri2(2, 9); return { t: (i) => a + d * i, rule: `add ${d} each time` }; }, () => { const a = ri2(1, 4), r = ri2(2, 3); return { t: (i) => a * r ** i, rule: `multiply by ${r} each time` }; },
  () => { const o = ri2(0, 4); return { t: (i) => (i + 1 + o) ** 2, rule: "perfect squares" }; }, () => { const o = ri2(0, 2); return { t: (i) => ((i + 1 + o) * (i + 2 + o)) / 2, rule: "triangular numbers (add 1, then 2, then 3…)" }; },
  () => { const a = ri2(1, 6), b = ri2(1, 6); const f = [a, b]; for (let i = 2; i < 12; i++) f.push(f[i - 1] + f[i - 2]); return { t: (i) => f[i], rule: "each term is the sum of the two before it" }; },
  () => { const a = ri2(10, 30), x = ri2(3, 9), y = ri2(1, 2); return { t: (i) => a + Math.floor((i + 1) / 2) * x - Math.floor(i / 2) * y, rule: `alternately add ${x} and subtract ${y}` }; },
  () => { const o = ri2(1, 3); return { t: (i) => (i + o) ** 3, rule: "perfect cubes" }; }, () => { const P2 = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37], o = ri2(0, 3); return { t: (i) => P2[i + o], rule: "prime numbers" }; },
  () => { const a = ri2(2, 9), d = ri2(1, 3), e2 = ri2(1, 3); return { t: (i) => a + d * i + e2 * ((i * (i - 1)) / 2), rule: `the gaps grow by ${e2} each time` }; },
];
function Seer() {
  const { up, P } = useC(); const { upl } = useLab(); const mk = (): any => { const g = pk(SEQG)(), terms = Array.from({ length: 5 }, (_, i) => g.t(i)), a = g.t(5), s2 = new Set<number>([a]); while (s2.size < 4) s2.add(a + pk([-3, -2, -1, 1, 2, 3, 5, -5, 10]) * ri2(1, 2)); const opts = sh([...s2]); return { q: terms.join(",  ") + ",  ?", opts: opts.map(String), a: opts.indexOf(a), why: `Rule: **${g.rule}**, so the next term is **${a}**.`, topic: "seq" }; };
  const [q, setQ] = useState<any>(mk), [pick, setPick] = useState<number | null>(null), [n, setN] = useState(0), [ok, setOk] = useState(0), [st, setSt] = useState(0), [best, setBest] = useState(0), [done, setDone] = useState(false), t0 = useRef(Date.now());
  const ans = (j: number) => { if (pick !== null) return; setPick(j); const c = j === q.a; rec(up, "seq", c, Date.now() - t0.current, q); if (c) { setOk(ok + 1); setSt(st + 1); setBest(Math.max(best, st + 1)); } else setSt(0); };
  const next = () => { if (n + 1 >= 10) { const x = ok * 4 + best * 2; gain(up, x, ok * 2 + best); hiSet(upl, "seq", ok * 10 + best); setDone(true); } else { setN(n + 1); setQ(mk()); setPick(null); t0.current = Date.now(); } };
  if (done) return (<ScrollView contentContainerStyle={dpad}><Card style={{ alignItems: "center" }}><Tx style={{ fontSize: 40 }}>🔮</Tx><Tx style={{ fontSize: 22, fontWeight: "800" }}>{ok}/10 · best streak {best}</Tx><Tx>+{ok * 4 + best * 2} XP +{ok * 2 + best} 🪙</Tx><Btn l="Again" onPress={() => { setN(0); setOk(0); setSt(0); setBest(0); setDone(false); setQ(mk()); setPick(null); }} /></Card></ScrollView>);
  return (<ScrollView contentContainerStyle={dpad}><Tx style={{ fontWeight: "800" }}>🔮 Sequence Seer · {n + 1}/10 · 🔥 streak {st}</Tx><Bar v={n / 10} /><Card><Tx style={{ fontSize: 24, fontWeight: "800", textAlign: "center" }}>{q.q}</Tx></Card><Opts q={q} pick={pick} onPick={ans} />{pick !== null && <><Md t={q.why} /><Btn l={n + 1 >= 10 ? "Finish" : "Next"} onPress={next} /></>}</ScrollView>);
}
/* ---- Op Chain ---- */
function Chain() {
  const { up, P } = useC(); const { upl } = useLab(); const [lv, setLv] = useState(1), [pz, setPz] = useState<any>(null), [cur, setCur] = useState(0), [hist, setHist] = useState<number[]>([]), [res, setRes] = useState<any>(null);
  const mk = (l: number) => { for (;;) { const start = ri2(2, 9), steps = l + 2, used: any[] = []; let c = start, ok = true; for (let i = 0; i < steps; i++) { const opts = [{ l: "+" + ri2(2, 9) }, { l: "−" + ri2(2, 7) }, { l: "×" + ri2(2, 3) }, { l: "÷" + ri2(2, 3) }].sort(() => Math.random() - 0.5); let f = false; for (const o of opts) { const n = +o.l.slice(1), v = o.l[0] === "+" ? c + n : o.l[0] === "−" ? c - n : o.l[0] === "×" ? c * n : c % n === 0 ? c / n : NaN; if (Number.isInteger(v) && v > 0 && v < 400 && v !== c) { used.push(o); c = v; f = true; break; } } if (!f) { ok = false; break; } } if (!ok || c === start) continue; const labs = [...new Set(used.map((u) => u.l))], decoys = ["+" + ri2(2, 9), "−" + ri2(2, 7), "×" + ri2(2, 3)].filter((d) => !labs.includes(d)).slice(0, 2); return { start, target: c, ops: sh([...labs, ...decoys]), par: steps, max: steps + 2 }; } };
  const start = (l = lv) => { const p = mk(l); setPz(p); setCur(p.start); setHist([]); setRes(null); }; useEffect(() => start(), [lv]);
  const app = (l: string) => { const n = +l.slice(1), v = l[0] === "+" ? cur + n : l[0] === "−" ? cur - n : l[0] === "×" ? cur * n : cur / n; if (!Number.isInteger(v) || v < 0 || v > 9999 || res) return; const h = [...hist, cur]; setHist(h); setCur(v); if (v === pz.target) { const st = h.length <= pz.par ? 3 : h.length <= pz.par + 1 ? 2 : 1; gain(up, 6 * st, 5 * st + lv * 2); hiSet(upl, "chain", lv * 10 + st); setRes({ win: true, st }); } else if (h.length >= pz.max) setRes({ win: false }); };
  if (!pz) return null;
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>⛓️ Op Chain</Tx><Tx style={{ color: P.mute }}>Turn the start number into the target using the operations. Fewer moves, more stars.</Tx><View style={{ flexDirection: "row", gap: 6 }}>{[1, 2, 3].map((l) => <Chip key={l} l={"Level " + l} on={lv === l} onPress={() => setLv(l)} />)}</View>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-around" }}><View style={{ alignItems: "center" }}><Tx style={{ color: P.mute, fontSize: 11 }}>NOW</Tx><Tx style={{ fontSize: 44, fontWeight: "900" }}>{cur}</Tx></View><Tx style={{ fontSize: 28 }}>→</Tx><View style={{ alignItems: "center" }}><Tx style={{ color: P.mute, fontSize: 11 }}>TARGET</Tx><Tx style={{ fontSize: 44, fontWeight: "900", color: P.ok }}>{pz.target}</Tx></View></View>
    <Tx style={{ textAlign: "center", fontWeight: "700" }}>Moves: {hist.length} / {pz.max}  ·  3★ in {pz.par}</Tx>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>{pz.ops.map((o: string) => <Btn key={o} c="vio" l={o} onPress={() => app(o)} dis={!!res} />)}</View>
    <View style={{ flexDirection: "row", gap: 8, justifyContent: "center" }}><Btn sm c="gold" l="↶ Undo" dis={!hist.length || !!res} onPress={() => { setCur(hist[hist.length - 1]); setHist(hist.slice(0, -1)); }} /><Btn sm c="bad" l="Reset" onPress={() => { setCur(pz.start); setHist([]); setRes(null); }} /><Btn sm c="ok" l="New puzzle" onPress={() => start()} /></View>
    {res && <Tx style={{ fontSize: 18, fontWeight: "800", textAlign: "center", color: res.win ? P.ok : P.bad }}>{res.win ? `${"⭐".repeat(res.st)} Solved in ${hist.length} moves!` : "Out of moves — reset and try another route."}</Tx>}</Card></ScrollView>);
}
/* ---- Step Sorter ---- */
function mkSort() {
  const k = ri2(0, 3), x = ri2(2, 12);
  if (k === 0) { const a = ri2(2, 6), b = ri2(1, 15), c = a * x + b; return { head: `Solve  ${a}x + ${b} = ${c}`, steps: [`Subtract ${b} from both sides: ${a}x = ${c - b}`, `Divide both sides by ${a}: x = ${x}`, `Check: ${a}(${x}) + ${b} = ${c} ✓`] }; }
  if (k === 1) { const a = ri2(2, 5), b = ri2(1, 9), c = a * (x + b); return { head: `Solve  ${a}(x + ${b}) = ${c}`, steps: [`Divide both sides by ${a}: x + ${b} = ${c / a}`, `Subtract ${b} from both sides: x = ${x}`, `Check: ${a}(${x} + ${b}) = ${c} ✓`] }; }
  if (k === 2) { const a = ri2(2, 5), b = ri2(1, 3), m = ri2(4, 12), c = m - b; return { head: `Solve  x/${a} − ${b} = ${c}`, steps: [`Add ${b} to both sides: x/${a} = ${m}`, `Multiply both sides by ${a}: x = ${a * m}`, `Check: ${a * m}/${a} − ${b} = ${c} ✓`] }; }
  const m = ri2(1, 6), n = ri2(1, 6); return { head: `Solve  x² + ${m + n}x + ${m * n} = 0`, steps: [`Find two numbers that multiply to ${m * n} and add to ${m + n}: ${m} and ${n}`, `Factor: (x + ${m})(x + ${n}) = 0`, `Set each factor to zero: x = −${m} or x = −${n}`] };
}
function Sorter() {
  const { up, P } = useC(); const mkp = () => mkSort();
  const [pz, setPz] = useState<any>(mkp), [shuf, setShuf] = useState<number[]>(() => sh([0, 1, 2])), [got, setGot] = useState<number[]>([]), [miss, setMiss] = useState(0), [msg, setMsg] = useState(""), [n, setN] = useState(0);
  const reset = () => { const p = mkp(); setPz(p); setShuf(sh([0, 1, 2])); setGot([]); setMiss(0); setMsg(""); };
  const tap = (i: number) => { if (got.includes(i)) return; if (i === got.length) { const g = [...got, i]; setGot(g); setMsg(""); if (g.length === 3) { const x = Math.max(5, 20 - miss * 5); gain(up, x, Math.floor(x / 2)); rec(up, "sort", miss === 0, 9000); setN(n + 1); setMsg(`🎉 Solved! +${x} XP`); } } else { setMiss(miss + 1); setMsg("Not yet — which step has to happen first?"); } };
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>🪜 Step Sorter</Tx><Tx style={{ color: P.mute }}>The steps of the solution are scrambled. Tap them in the correct order. Solved so far: {n}</Tx>
    <View style={{ backgroundColor: P.alt, borderRadius: 12, padding: 12 }}><Tx style={{ fontSize: 18, fontWeight: "800", fontFamily: MONO }}>{pz.head}</Tx></View>
    {got.map((g, k) => <View key={g} style={{ flexDirection: "row", gap: 8, padding: 10, borderRadius: 12, backgroundColor: P.ok + "22", borderWidth: 1.5, borderColor: P.ok }}><Tx style={{ fontWeight: "900", color: P.ok }}>{k + 1}</Tx><Tx style={{ flex: 1 }}>{pz.steps[g]}</Tx></View>)}
    {got.length < 3 && shuf.filter((i) => !got.includes(i)).map((i) => <Pressable key={i} onPress={() => tap(i)} style={{ padding: 12, borderRadius: 12, borderWidth: 2, borderColor: P.line, backgroundColor: P.card }}><Tx>{pz.steps[i]}</Tx></Pressable>)}
    {!!msg && <Tx style={{ fontWeight: "800", color: got.length === 3 ? P.ok : P.bad }}>{msg}</Tx>}{got.length === 3 && <Btn l="Next puzzle" onPress={reset} />}</Card></ScrollView>);
}
/* ---- Cipher Vault ---- */
function CipherVault() {
  const { up, s, P } = useC(); const { upl } = useLab(); const [lv, setLv] = useState(1), [cl, setCl] = useState<any[]>([]), [k, setK] = useState(0), [g, setG] = useState(""), [msg, setMsg] = useState(""), [hint, setHint] = useState(false), [open, setOpen] = useState(false), [done, setDone] = useState(0);
  const mk = (l: number) => { const m = 10 + l * 12, a = ri2(m, m * 2), b = ri2(m, m * 2), v1 = a + b, f = ri2(2, 2 + l), v2 = v1 * f; let sbt = ri2(1, 9); if ((v2 - sbt) % 2) sbt++; const v3 = (v2 - sbt) / 2, ds = String(v3).split("").reduce((x, y) => x + +y, 0), v4 = ds * ds; return [{ t: `Clue 1 — The lock plate reads ${a} + ${b}. What is it worth?`, a: v1 }, { t: `Clue 2 — Multiply your last answer by ${f}.`, a: v2 }, { t: `Clue 3 — Subtract ${sbt} from your last answer, then halve it.`, a: v3 }, { t: `Clue 4 — Add the digits of your last answer, then square that sum.`, a: v4 }]; };
  const start = (l = lv) => { setCl(mk(l)); setK(0); setG(""); setMsg(""); setHint(false); setOpen(false); }; useEffect(() => start(), [lv]);
  const submit = () => { if (+g === cl[k].a) { setG(""); setMsg(""); setHint(false); if (k === 3) { setOpen(true); gain(up, 25 + lv * 10, 30 + lv * 15, lv > 1 ? 1 : 0); setDone(done + 1); hiSet(upl, "vault", done + 1); } else setK(k + 1); } else setMsg("The lock stays shut. Check your arithmetic!"); };
  const dg = cl.slice(0, open ? 4 : k).map((c) => c.a % 10);
  return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>🔐 Cipher Vault</Tx><Tx style={{ color: P.mute }}>Each clue builds on the last answer. The last digit of every answer is one digit of the vault code. Cracked: {done}</Tx><View style={{ flexDirection: "row", gap: 6 }}>{[1, 2, 3].map((l) => <Chip key={l} l={"Level " + l} on={lv === l} onPress={() => setLv(l)} />)}</View>
    <View style={{ flexDirection: "row", gap: 10, justifyContent: "center", paddingVertical: 8 }}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ width: 54, height: 70, borderRadius: 12, backgroundColor: open ? P.ok : "#263238", alignItems: "center", justifyContent: "center", borderBottomWidth: 5, borderBottomColor: "rgba(0,0,0,.4)" }}><Text style={{ color: "#fff", fontSize: 32, fontWeight: "900" }}>{dg[i] !== undefined ? dg[i] : "•"}</Text></View>)}<Text style={{ fontSize: 40, alignSelf: "center" }}>{open ? "🔓" : "🔒"}</Text></View>
    {open ? <><Tx style={{ fontSize: 18, fontWeight: "800", color: P.ok }}>Vault cracked! +{25 + lv * 10} XP +{30 + lv * 15} 🪙</Tx><Btn l="New vault" onPress={() => start()} /></> : cl[k] && <><Tx style={{ fontSize: 16, fontWeight: "700" }}>{cl[k].t}</Tx><TextInput value={g} onChangeText={setG} keyboardType="numeric" placeholder="Answer" placeholderTextColor={P.mute} style={inpS(P)} /><View style={{ flexDirection: "row", gap: 8 }}><Btn l="Try it" onPress={submit} /><Btn sm c="gold" dis={hint || s.coins < 5} l="💡 Hint (5🪙)" onPress={() => { up({ coins: s.coins - 5 }); setHint(true); }} /></View>{hint && <Tx style={{ fontWeight: "700" }}>The answer starts with {String(cl[k].a)[0]} and has {String(cl[k].a).length} digit(s).</Tx>}{!!msg && <Tx style={{ color: P.bad, fontWeight: "700" }}>{msg}</Tx>}</>}</Card></ScrollView>);
}
/* ---- Math Tales ---- */
const SCENE: [string, string, string][] = [["🌲", "The Whispering Forest", "Roots twist across the path and a lantern flickers ahead."], ["🌉", "The Troll Bridge", "A grumpy troll blocks the bridge and demands a riddle answered."], ["🏔️", "Frostpeak Pass", "Snow howls. A frozen gate only opens for the right answer."], ["🏰", "The Clockwork Castle", "Giant gears grind; the drawbridge needs the correct number."], ["🐉", "The Dragon's Hoard", "The dragon opens one eye. Answer well to claim the treasure!"]];
function Tales() {
  const { s, up, P } = useC(); const [d, setD] = useState(1), [qs, setQs] = useState<Q[] | null>(null), [i, setI] = useState(0), [hp, setHp] = useState(3), [pick, setPick] = useState<number | null>(null), [load, setLoad] = useState(false), [end, setEnd] = useState<any>(null), t0 = useRef(0);
  const begin = async () => { setLoad(true); const e = pk(STG), q = await genQs(s, "a fantasy adventure word problem (story-style, one short sentence of story then the question)", e[2], d, 5); setQs(q.slice(0, 5)); setI(0); setHp(3); setPick(null); setEnd(null); setLoad(false); t0.current = Date.now(); };
  const ans = (j: number) => { if (pick !== null || !qs) return; setPick(j); const ok = j === qs[i].a; rec(up, qs[i].topic, ok, Date.now() - t0.current, qs[i]); if (!ok) setHp(hp - 1); };
  const next = () => { if (hp <= 0) { setEnd({ win: false }); return; } if (i + 1 >= 5) { const c = 20 * hp + d * 15; gain(up, 30 + d * 10, c, hp === 3 ? 2 : 0); setEnd({ win: true, c }); return; } setI(i + 1); setPick(null); t0.current = Date.now(); };
  if (load) return <Spin t="The storyteller is gathering their tale…" />;
  if (end) return (<ScrollView contentContainerStyle={dpad}><Card style={{ alignItems: "center" }}><Tx style={{ fontSize: 56 }}>{end.win ? "🏆" : "💀"}</Tx><Tx style={{ fontSize: 20, fontWeight: "800" }}>{end.win ? "You claimed the dragon's hoard!" : "The tale ends here…"}</Tx>{end.win && <Tx>+{30 + d * 10} XP +{end.c} 🪙{hp === 3 ? " +2 💎 (flawless!)" : ""}</Tx>}<Btn l="New adventure" onPress={() => { setQs(null); setEnd(null); }} /></Card></ScrollView>);
  if (!qs) return (<ScrollView contentContainerStyle={dpad}><Card><Tx style={{ fontSize: 17, fontWeight: "800" }}>📖 Math Tales</Tx><Tx style={{ color: P.mute }}>Journey through 5 scenes. Every correct answer moves the story on; every wrong one costs a heart. With an AI key the problems become real story problems.</Tx><View style={{ flexDirection: "row", gap: 6 }}>{["Easy", "Medium", "Hard", "Expert"].map((l, k) => <Chip key={l} l={l} on={d === k} onPress={() => setD(k)} />)}</View><Btn l="Begin the adventure" onPress={begin} /></Card></ScrollView>);
  const sc = SCENE[i], q = qs[i], ok = pick === q.a;
  return (<ScrollView contentContainerStyle={dpad}><View style={{ flexDirection: "row", justifyContent: "space-between" }}><View style={{ flexDirection: "row", gap: 4 }}>{SCENE.map((x, k) => <Text key={k} style={{ fontSize: 20, opacity: k <= i ? 1 : 0.3 }}>{x[0]}</Text>)}</View><Hearts n={hp} max={3} /></View>
    <Card style={{ backgroundColor: P.alt }}><Tx style={{ fontSize: 18, fontWeight: "800" }}>{sc[0]} {sc[1]}</Tx><Tx style={{ fontStyle: "italic", color: P.mute }}>{sc[2]}</Tx></Card><Card><QCard q={q} /><Opts q={q} pick={pick} onPick={ans} /></Card>
    {pick !== null && <><Tx style={{ fontWeight: "800", color: ok ? P.ok : P.bad }}>{ok ? "✨ The way opens! You press on." : "💥 Wrong! The danger strikes you."}</Tx><Why q={q} ok={ok} go={() => {}} /><Btn l={hp <= 0 ? "Continue…" : i + 1 >= 5 ? "Claim the treasure" : "Onward →"} onPress={next} /></>}</ScrollView>);
}
/* ---- Lab hub ---- */
function Lab({ go }: any) {
  const { s, P } = useC(); const { L } = useLab(); const [g, setG] = useState<string | null>(null), lv = lvlOf(s.xp), h = new Date().getHours(), dq = s.dq && s.dq.d === today() ? s.dq : { ans: 0, ok: 0, stg: 0 };
  const GAMES = [{ k: "est", e: "🎯", n: "Ballpark", d: "Estimate without a calculator", l: 1, c: Estimator, hi: "est" }, { k: "line", e: "📍", n: "Line Sniper", d: "Tap numbers onto the line", l: 1, c: Sniper, hi: "line" }, { k: "tales", e: "📖", n: "Math Tales", d: "Story adventures", l: 1, c: Tales }, { k: "seq", e: "🔮", n: "Sequence Seer", d: "Spot the hidden rule", l: 2, c: Seer, hi: "seq" }, { k: "chain", e: "⛓️", n: "Op Chain", d: "Reach the target", l: 2, c: Chain, hi: "chain" }, { k: "sort", e: "🪜", n: "Step Sorter", d: "Order the solution steps", l: 3, c: Sorter }, { k: "vault", e: "🔐", n: "Cipher Vault", d: "Crack the chained lock", l: 4, c: CipherVault, hi: "vault" }];
  const cur = g ? GAMES.find((x) => x.k === g)! : null;
  if (cur) { const C: any = cur.c; return (<View style={{ flex: 1 }}><View style={{ padding: 10, flexDirection: "row", gap: 8, alignItems: "center" }}><Btn sm c="gold" l="← Lab" onPress={() => setG(null)} /><Tx style={{ fontWeight: "800" }}>{cur.e} {cur.n}</Tx></View><C go={go} /></View>); }
  return (<ScrollView contentContainerStyle={dpad}>
    <Fade><Card style={{ backgroundColor: P.pri, borderColor: P.priD }}><Text style={{ color: "#fff", fontSize: 20, fontWeight: "900" }}>{h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"}{s.name ? ", " + s.name : ""} 👋</Text><Text style={{ color: "#E3F0FF" }}>Level {lv} {lvT(lv)} · 🔥 {s.streak}-day streak · ⚡ {s.xp} XP</Text><View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}><Btn sm c="gold" l="▶ Continue quest" onPress={() => go("quests")} /><Btn sm c="vio" l="🎯 Practice" onPress={() => go("practice")} /><Btn sm c="ok" l="⚔️ Duel" onPress={() => go("duels")} /></View>
      <View style={{ gap: 4 }}>{[["Answers", dq.ans || 0, 15], ["Correct", dq.ok || 0, 10], ["Stages", dq.stg || 0, 1]].map(([l, v, m]: any) => <View key={l} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Text style={{ color: "#E3F0FF", width: 62, fontSize: 11 }}>{l}</Text><View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,.25)" }}><View style={{ width: `${Math.min(100, (v / m) * 100)}%` as any, height: 6, borderRadius: 3, backgroundColor: "#FFD84D" }} /></View><Text style={{ color: "#fff", fontSize: 11, width: 34 }}>{Math.min(v, m)}/{m}</Text></View>)}</View></Card></Fade>
    <Fade d={60}><BossCard /></Fade><Fade d={120}><PetCard /></Fade>
    <Tx style={{ fontSize: 17, fontWeight: "800" }}>🧪 Brain games</Tx>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{GAMES.map((x, i) => { const lock = lv < x.l, best = x.hi ? L.hi[x.hi] : 0; return (<Fade key={x.k} d={60 * i} style={{ width: "47.5%", flexGrow: 1 }}><Pressable disabled={lock} onPress={() => setG(x.k)} style={{ opacity: lock ? 0.5 : 1 }}><Card style={{ alignItems: "center", gap: 4, minHeight: 130 }}><Tx style={{ fontSize: 38 }}>{lock ? "🔒" : x.e}</Tx><Tx style={{ fontWeight: "800" }}>{x.n}</Tx><Tx style={{ fontSize: 11, color: P.mute, textAlign: "center" }}>{lock ? `Unlocks at level ${x.l}` : x.d}</Tx>{!!best && <Tx style={{ fontSize: 11, color: P.goldD, fontWeight: "800" }}>🏅 Best {best}</Tx>}</Card></Pressable></Fade>); })}</View>
  </ScrollView>);
}
export { Lab, Studio, Avatar, Calc, Graph, Units, Game24, Match, Focus, Stats, Themes, Scenery, Dungeon, More, Daily, Badges, Vault, Mistakes, Speed, Sheet, Quests, Practice, Duels, City, PiChat, Profile, Stage, GEN, STG, localQ, cleanQ, cityMeters, mkContract, drawCity, Ctx, DEF, LIGHT, THEMES, solve24, PetCard, BossCard, Estimator, Sniper, Seer, Chain, Sorter, CipherVault, Tales, mkSort };

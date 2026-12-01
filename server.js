// MathQuest server: serves the web app (dist/) + accounts/sync API + online duels. Needs: npm i ws
const http = require("http"), fs = require("fs"), path = require("path");
const { WebSocketServer } = require("ws");
const PORT = process.env.PORT || 4000, DIR = process.env.DATA_DIR || path.join(__dirname, "data"), DIST = path.join(__dirname, "dist");
fs.mkdirSync(DIR, { recursive: true });
const FILE = path.join(DIR, "players.json");
let DB = {}; try { DB = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch {}
let dirty = false; setInterval(() => { if (dirty) { dirty = false; fs.writeFile(FILE, JSON.stringify(DB), () => {}); } }, 5000);
/* ---------- storage: Supabase (permanent) when SUPABASE_URL + SUPABASE_KEY are set, otherwise a local JSON file ---------- */
const SB = (process.env.SUPABASE_URL || "").replace(/\/$/, ""), SBK = process.env.SUPABASE_KEY || "";
const sb = async (method, pth, body, prefer) => {
  const r = await fetch(SB + "/rest/v1/" + pth, { method, headers: { apikey: SBK, Authorization: "Bearer " + SBK, "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error("supabase " + r.status + " " + (await r.text()).slice(0, 200));
  const x = await r.text(); return x ? JSON.parse(x) : null;
};
const q = encodeURIComponent;
const store = SB && SBK ? {
  kind: "supabase",
  account: (code, name) => sb("POST", "players?on_conflict=code", [{ code, name, updated_at: new Date().toISOString() }], "resolution=merge-duplicates,return=minimal"),
  restore: async (code) => { const r = await sb("GET", `players?code=eq.${q(code)}&select=data`); return r && r[0] && r[0].data ? r[0].data : null; },
  sync: async (code, data) => { const r = await sb("PATCH", `players?code=eq.${q(code)}`, { data, updated_at: new Date().toISOString() }, "return=representation"); return !!(r && r.length); },
  score: async (g, name, sc, f, dif) => { const o = await sb("GET", `scores?board=eq.${q(g)}&name=eq.${q(name)}&select=score`); if (o && o[0] && o[0].score >= sc) return; await sb("POST", "scores?on_conflict=board,name", [{ board: g, name, score: sc, f, dif, d: new Date().toISOString().slice(0, 10) }], "resolution=merge-duplicates,return=minimal"); },
  top: async (g) => { const r = await sb("GET", `scores?board=eq.${q(g)}&order=score.desc&limit=20&select=name,f,score,dif,d`); return (r || []).map((x) => ({ name: x.name, f: x.f, sc: x.score, dif: x.dif, d: x.d })); },
  ping: () => sb("GET", "players?select=code&limit=1"),
} : {
  kind: "file",
  account: async (code, name) => { if (!DB[code]) DB[code] = { name, data: null, t: Date.now() }; dirty = true; },
  restore: async (code) => (DB[code] && DB[code].data) || null,
  sync: async (code, data) => { if (!DB[code]) return false; DB[code].data = data; DB[code].t = Date.now(); dirty = true; return true; },
  score: async (g, name, sc, f, dif) => { const B = (DB._b = DB._b || {}), L = (B[g] = B[g] || []), old = L.find((x) => x.name === name); if (old && old.sc >= sc) return; if (old) L.splice(L.indexOf(old), 1); L.push({ name, f, sc, dif, d: new Date().toISOString().slice(0, 10) }); L.sort((a, b) => b.sc - a.sc); L.length = Math.min(L.length, 50); dirty = true; },
  top: async (g) => ((DB._b || {})[g] || []).slice(0, 20),
  ping: async () => {},
};
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".map": "application/json" };
const lastScore = {};
const CODE = /^MQ-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const send = (res, o, c = 200) => { res.writeHead(c, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Access-Control-Allow-Headers", "Content-Type"); res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = req.url.split("?")[0];
  if (url === "/health") return store.ping().then(() => send(res, { ok: true, store: store.kind, players: store.kind === "file" ? Object.keys(DB).filter((k) => k !== "_b").length : undefined })).catch((e) => send(res, { ok: false, store: store.kind, error: String(e.message).slice(0, 120) }, 500));
  if (req.method === "POST" && ["/account", "/restore", "/sync", "/score", "/top"].includes(url)) {
    let b = ""; req.on("data", (d) => { b += d; if (b.length > 200000) req.destroy(); });
    req.on("end", async () => {
      let j; try { j = JSON.parse(b); } catch { return send(res, { error: "bad json" }, 400); }
      try {
        if (url === "/score" || url === "/top") {
          const g = j.g === "dungeon" ? "dungeon" : null; if (!g) return send(res, { error: "bad board" }, 400);
          if (url === "/top") return send(res, { top: await store.top(g) });
          const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress, now = Date.now(); if (lastScore[ip] && now - lastScore[ip] < 3000) return send(res, { error: "slow down" }, 429); lastScore[ip] = now;
          const name = String(j.name || "Hero").replace(/[<>]/g, "").slice(0, 20) || "Hero", sc = Math.round(+j.score), f = Math.round(+j.f), dif = ["Easy", "Normal", "Hard", "Nightmare"].includes(j.dif) ? j.dif : "Normal";
          if (!(sc >= 0 && sc <= 200000 && f >= 1 && f <= 500)) return send(res, { error: "bad score" }, 400);
          await store.score(g, name, sc, f, dif); return send(res, { ok: true });
        }
        if (!CODE.test(j.code || "")) return send(res, { error: "bad code" }, 400);
        if (url === "/account") { await store.account(j.code, String(j.name || "").slice(0, 24)); return send(res, { ok: true }); }
        if (url === "/restore") { const d = await store.restore(j.code); return d ? send(res, { data: d }) : send(res, { error: "not found" }, 404); }
        if (JSON.stringify(j.data || {}).length > 60000) return send(res, { error: "too big" }, 413);
        return (await store.sync(j.code, j.data)) ? send(res, { ok: true }) : send(res, { error: "not found" }, 404);
      } catch (e) { console.error(e.message); send(res, { error: "storage error" }, 500); }
    }); return;
  }
  // static web app (also under /math-quest/ so the GitHub-Pages build works unchanged)
  let f = decodeURIComponent(url).replace(/^\/math-quest/, "") || "/"; f = path.normalize(path.join(DIST, f));
  if (!f.startsWith(DIST)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, "index.html");
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end("Build the web app first: npx expo export -p web"); } res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); res.end(d); });
});
/* ---------- online duels ---------- */
const NR = 5, TT = 20, rooms = {};
const ri = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
function mkQ() {
  const k = ri(0, 3); let q, v, why;
  if (k === 0) { const a = ri(12, 99), b = ri(12, 99); q = `${a} + ${b}`; v = a + b; }
  else if (k === 1) { const a = ri(11, 40), b = ri(3, 12); q = `${a} × ${b}`; v = a * b; }
  else if (k === 2) { const x = ri(2, 15), m = ri(2, 9), c = ri(1, 30); q = `Solve: ${m}x + ${c} = ${m * x + c}`; v = x; }
  else { const p = [10, 20, 25, 50][ri(0, 3)], n = ri(2, 20) * 20; q = `${p}% of ${n}`; v = (p * n) / 100; }
  const s = new Set([v]); while (s.size < 4) s.add(v + ri(-9, 9) || v + 10);
  const opts = [...s].sort(() => Math.random() - 0.5);
  return { q, opts: opts.map(String), a: opts.indexOf(v), why: `The answer is **${v}**.` };
}
const wsend = (w, o) => { try { w.send(JSON.stringify(o)); } catch {} };
function ask(r) {
  if (r.i >= NR) { const [a, b] = r.p; wsend(a.w, { t: "end", win: r.tot[0] > r.tot[1] }); wsend(b.w, { t: "end", win: r.tot[1] > r.tot[0] }); delete rooms[r.id]; return; }
  r.cur = mkQ(); r.ans = [null, null]; clearTimeout(r.tm);
  r.p.forEach((p) => wsend(p.w, { t: "q", i: r.i, q: r.cur.q, opts: r.cur.opts, T: TT }));
  r.tm = setTimeout(() => resolve(r), (TT + 2) * 1000);
}
function resolve(r) {
  if (r.done) return; r.done = true; clearTimeout(r.tm);
  const ok = r.ans.map((x) => !!x && x.c === r.cur.a), pts = r.ans.map((x, k) => (ok[k] ? 100 + Math.round((50 * Math.max(0, TT * 1000 - x.ms)) / (TT * 1000)) : x ? -20 : 0));
  if (ok[0] && ok[1]) pts[r.ans[0].ms <= r.ans[1].ms ? 0 : 1] += 30;
  r.tot[0] += pts[0]; r.tot[1] += pts[1];
  [0, 1].forEach((k) => wsend(r.p[k].w, { t: "res", i: r.i, a: r.cur.a, why: r.cur.why, you: { ok: ok[k], pts: pts[k] }, opp: { ok: ok[1 - k], pts: pts[1 - k] }, total: k ? [r.tot[1], r.tot[0]] : r.tot }));
  r.i++; r.done = false; setTimeout(() => rooms[r.id] && ask(r), 3500);
}
const wss = new WebSocketServer({ server, path: "/duel" });
wss.on("connection", (w) => {
  let r = null, me = -1;
  w.on("message", (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === "join") {
      const id = String(m.room || "").slice(0, 12); if (!id) return; r = rooms[id] = rooms[id] || { id, p: [], tot: [0, 0], i: 0 };
      if (r.p.length >= 2) return wsend(w, { t: "end", win: false });
      me = r.p.length; r.p.push({ w, name: String(m.name || "Player").slice(0, 20) });
      if (r.p.length === 2) { wsend(r.p[0].w, { t: "start", opp: r.p[1].name }); wsend(r.p[1].w, { t: "start", opp: r.p[0].name }); setTimeout(() => ask(r), 1500); }
    } else if (m.t === "ans" && r && me >= 0 && m.i === r.i && !r.ans[me]) {
      r.ans[me] = { c: m.c, ms: Math.min(TT * 1000, Math.max(0, +m.ms || TT * 1000)) }; if (r.ans[0] && r.ans[1]) resolve(r);
    }
  });
  w.on("close", () => { if (r && rooms[r.id]) { clearTimeout(r.tm); r.p.forEach((p, k) => k !== me && wsend(p.w, { t: "end", win: true })); delete rooms[r.id]; } });
});
server.listen(PORT, () => console.log("MathQuest server on", PORT));

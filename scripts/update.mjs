import fs from "node:fs";

const P = "https://";
const URL_GOLD = P + ["galeri24", "co", "id"].join(".") + "/harga-emas";
const URL_BI = P + ["www", "bi", "go", "id"].join(".") + "/id/statistik/informasi-kurs/transaksi-bi/default.aspx";
const YF_BASE = P + ["query1", "finance", "yahoo", "com"].join(".") + "/v8/finance/chart/";

const FUTURES = [
  "GC=F",
  "SI=F",
  "CL=F",
  "BZ=F",
  "ZR=F",
  "ZS=F",
  "ZL=F",
  "ZM=F",
  "ZW=F",
  "KE=F"
];

const UA = { "User-Agent": "Mozilla/5.0" };

async function getGold10gBuybackK() {
  const r = await fetch(URL_GOLD, { headers: UA });
  if (!r.ok) throw new Error("Galeri24 HTTP " + r.status);
  const html = await r.text();
  const start = html.indexOf("Harga GALERI 24");
  const slice = start >= 0 ? html.slice(start, start + 15000) : html;
  const text = slice.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const m = text.match(/\b10\s+Rp[\d.]+\s+Rp([\d.]+)/);
  if (!m) throw new Error("Baris 10g Galeri 24 tidak ditemukan");
  return Math.round(parseInt(m[1].replace(/\./g, ""), 10) / 1000);
}

async function getBiUsdSpread() {
  const r = await fetch(URL_BI, { headers: UA });
  if (!r.ok) return null;
  const text = (await r.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const m = text.match(/\bUSD\s+1(?:[.,]00)?\s+([\d.,]+)\s+([\d.,]+)/i);
  if (!m) return null;
  const parseId = (s) => parseFloat(s.replace(/\./g, "").replace(",", "."));
  const sell = parseId(m[1]);
  const buy = parseId(m[2]);
  if (!Number.isFinite(sell) || !Number.isFinite(buy)) return null;
  return { sell, buy, spread: +(sell - buy).toFixed(2) };
}

function pickAgo(closes, targetDays) {
  const nowSec = Date.now() / 1000;
  const cutoff = nowSec - targetDays * 86400;
  let chosen = null;
  for (const row of closes) {
    if (row.t <= cutoff) chosen = row.c;
  }
  return chosen;
}

async function getFuture(ticker) {
  const url = YF_BASE + encodeURIComponent(ticker) + "?interval=1d&range=2mo";
  const r = await fetch(url, { headers: UA });
  if (!r.ok) return null;
  const j = await r.json();
  const res = j?.chart?.result?.[0];
  if (!res) return null;
  const meta = res.meta || {};
  const ts = res.timestamp || [];
  const rawCloses = res.indicators?.quote?.[0]?.close || [];
  const closes = [];
  for (let i = 0; i < ts.length; i++) {
    if (typeof rawCloses[i] === "number") closes.push({ t: ts[i], c: rawCloses[i] });
  }
  const price = typeof meta.regularMarketPrice === "number" ? meta.regularMarketPrice : closes.at(-1)?.c ?? null;
  const prev =
    typeof meta.chartPreviousClose === "number" && closes.length < 2
      ? meta.chartPreviousClose
      : closes.length >= 2
      ? closes[closes.length - 2].c
      : null;
  return {
    price,
    prev,
    week: pickAgo(closes, 7),
    month: pickAgo(closes, 30),
    bid: typeof meta.bid === "number" && meta.bid > 0 ? meta.bid : null,
    ask: typeof meta.ask === "number" && meta.ask > 0 ? meta.ask : null
  };
}

const out = {
  date: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }),
  fetchedAt:
    new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta"
    }) + " WIB",
  goldSellK: null,
  usdBi: null,
  futures: {}
};

try {
  out.goldSellK = await getGold10gBuybackK();
} catch (e) {
  out.goldErr = e.message;
}

try {
  out.usdBi = await getBiUsdSpread();
} catch (_) {}

for (const ticker of FUTURES) {
  try {
    out.futures[ticker] = await getFuture(ticker);
  } catch (_) {
    out.futures[ticker] = null;
  }
}

fs.writeFileSync("data.json", JSON.stringify(out, null, 2));

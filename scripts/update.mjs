import fs from "node:fs";

const P = "https://";
const URL_GOLD = P + ["galeri24", "co", "id"].join(".") + "/harga-emas";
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

async function getFuture(ticker) {
  const url = YF_BASE + encodeURIComponent(ticker) + "?interval=1d&range=5d";
  const r = await fetch(url, { headers: UA });
  if (!r.ok) return null;
  const j = await r.json();
  const p = j?.chart?.result?.[0]?.meta?.regularMarketPrice;
  return typeof p === "number" ? p : null;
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
  futures: {}
};

try {
  out.goldSellK = await getGold10gBuybackK();
} catch (e) {
  out.goldErr = e.message;
}

for (const ticker of FUTURES) {
  try {
    out.futures[ticker] = await getFuture(ticker);
  } catch (_) {
    out.futures[ticker] = null;
  }
}

fs.writeFileSync("data.json", JSON.stringify(out, null, 2));

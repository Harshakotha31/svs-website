// Vercel serverless function: GET /api/rates
// Uses GoldAPI.io (https://www.goldapi.io). Set GOLDAPI_KEY in Vercel > Settings > Environment Variables.
// Optional: RATE_ADJUST_PERCENT (e.g. 6) to add import duty / local market premium to international spot price.

async function getMetal(symbol, key) {
  const r = await fetch(`https://www.goldapi.io/api/${symbol}/INR`, {
    headers: { "x-access-token": key, "Content-Type": "application/json" },
  });
  if (!r.ok) throw new Error(`${symbol} request failed: ${r.status}`);
  return r.json();
}

module.exports = async function handler(req, res) {
  const key = process.env.GOLDAPI_KEY;
  if (!key) return res.status(500).json({ error: "GOLDAPI_KEY not set" });

  const adj = 1 + (parseFloat(process.env.RATE_ADJUST_PERCENT || "0") / 100);

  try {
    const [gold, silver] = await Promise.all([getMetal("XAU", key), getMetal("XAG", key)]);
    const perGram = (d, k) => d[k] ?? d.price / 31.1035; // fallback: troy ounce -> gram

    const out = {
      gold24: perGram(gold, "price_gram_24k") * adj,
      gold22: perGram(gold, "price_gram_22k") * adj,
      silver: perGram(silver, "price_gram_24k") * adj,
      updated: new Date().toISOString(),
    };

    // cache 60s on Vercel's edge so you don't burn through API quota
    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=120");
    res.status(200).json(out);
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}

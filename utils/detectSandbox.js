const fs = require("fs");
const path = require("path");

// Simple util to detect if the configured access token is for sandbox or prod.
// Strategy:
// 1) If env USE_SANDBOX is set, respect it (handled by caller).
// 2) Otherwise, create a tiny preference via the SDK and inspect init_point/sandbox_init_point.
// 3) Cache the result in-memory and optionally on-disk (.sandbox_cache.json) to avoid repeated API calls.

let _cached = null;

async function detectSandboxWithPreference(preferenceApi, opts = {}) {
  const cacheFile = opts.cacheFile !== false;
  const cachePath =
    opts.cachePath || path.join(__dirname, "..", ".sandbox_cache.json");

  if (typeof _cached === "boolean") return _cached;

  // try disk cache
  if (cacheFile) {
    try {
      if (fs.existsSync(cachePath)) {
        const raw = fs.readFileSync(cachePath, "utf8");
        const obj = JSON.parse(raw);
        if (typeof obj.isSandbox === "boolean") {
          _cached = obj.isSandbox;
          return _cached;
        }
      }
    } catch (e) {
      // ignore cache errors
      // console.warn('sandbox cache read error', e && e.message ? e.message : e);
    }
  }

  // Build a minimal preference to detect init_point domain
  const detectPref = {
    items: [
      {
        title: "mp-detect-env",
        unit_price: 1.0,
        quantity: 1,
        currency_id: "ARS",
      },
    ],
    payer: { email: "test_user@example.com" },
    // avoid auto_return/https validation
  };

  try {
    const resp = await preferenceApi.create({ body: detectPref });
    const init = resp.init_point || (resp.body && resp.body.init_point) || "";
    const sandboxInit =
      resp.sandbox_init_point ||
      (resp.body && resp.body.sandbox_init_point) ||
      "";
    const isSandbox =
      (init && init.includes("sandbox")) ||
      (sandboxInit && sandboxInit.includes("sandbox"));
    _cached = !!isSandbox;
    if (cacheFile) {
      try {
        fs.writeFileSync(
          cachePath,
          JSON.stringify(
            { isSandbox: _cached, detectedAt: new Date().toISOString() },
            null,
            2,
          ),
          "utf8",
        );
      } catch (e) {
        /* ignore */
      }
    }
    return _cached;
  } catch (err) {
    // If detection request fails, default to false (production) but do not crash
    _cached = false;
    try {
      if (cacheFile)
        fs.writeFileSync(
          cachePath,
          JSON.stringify(
            {
              isSandbox: _cached,
              detectedAt: new Date().toISOString(),
              error: err && err.message ? err.message : String(err),
            },
            null,
            2,
          ),
          "utf8",
        );
    } catch (e) {}
    return _cached;
  }
}

module.exports = detectSandboxWithPreference;

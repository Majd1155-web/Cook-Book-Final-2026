/**
 * Salt & Ember service worker — conservative offline support.
 * Strategy: network-first for everything; successful same-origin GET pages
 * and static assets are cached so previously-visited recipes (and Cook Mode)
 * keep working on dead kitchen wifi. Never caches API or auth responses.
 */
const VERSION = "se-sw-v1";
const CACHE = `pages-${VERSION}`;

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

const OFFLINE_HTML = `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Offline</title>
<style>body{font-family:Georgia,serif;background:#FAF5EB;color:#2C231C;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px}
h1{font-style:italic;color:#BC4B26;font-size:2.2rem;margin:0 0 8px}p{color:#6E5D4E;font-size:.95rem;max-width:26rem}</style></head>
<body><div><h1>No signal in the kitchen.</h1><p>You're offline. Recipes you've opened before are still available — go back and try one, or reconnect to keep cooking.</p></div></body></html>`;

function cacheable(req, res) {
  if (req.method !== "GET" || !res || !res.ok) return false;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith("/api/")) return false;
  return true;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (cacheable(req, res)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: false });
        if (hit) return hit;
        if (req.mode === "navigate") {
          const anyPage = await caches.match(url.pathname);
          if (anyPage) return anyPage;
          return new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html" } });
        }
        return Response.error();
      })
  );
});

// Unit 7 Speaking Quiz Studio: opens the page without internet.
// Upload this file next to index.html. It never touches videos, scores or folders: only the page itself,
// its fonts and the transcriber's program files pass through here. Everything else goes straight to the browser.
const APP = "unit7-app";   // the page (always replaced by the newest one while online)
const LIB = "unit7-lib-1"; // fonts and program files with a fixed version
const PAGE = new URL("./", self.registration.scope).href;
const WAIT_MS = 4000;      // weak signal: after this long the saved page opens instead

async function fetchPage() {
  const res = await fetch(PAGE, { cache: "no-cache", credentials: "same-origin" });
  if (res.ok) {
    const text = await res.clone().text();
    if (text.includes('id="appVersion"') && text.trimEnd().endsWith("</html>")) await (await caches.open(APP)).put(PAGE, res.clone()); // only our own, complete page is kept
  }
  return res;
}
const savedPage = async () => (await caches.open(APP)).match(PAGE);

self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(fetchPage().then(r => { if (!r.ok) throw new Error("page " + r.status); })); });
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  // the address is shared with other pages of the same owner: only this app's own old storage is removed
  for (const k of await caches.keys()) if (k.startsWith("unit7-") && k !== APP && k !== LIB) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("message", (e) => { if (e.data === "claim") e.waitUntil(self.clients.claim()); });

async function openPage(e) {
  const fresh = fetchPage();
  e.waitUntil(fresh.catch(() => {}));
  const old = await savedPage();
  if (!old) return fresh;
  const late = new Promise(ok => setTimeout(() => ok(null), WAIT_MS));
  try {
    const res = await Promise.race([fresh, late]);
    return res && res.ok ? res : old;
  } catch (err) { return old; }
}
async function keepOnce(e, url) {
  const box = await caches.open(LIB), old = await box.match(url);
  if (old) return old;
  const res = await fetch(url, { mode: "cors", credentials: "omit" });
  if (res.ok) e.waitUntil(box.put(url, res.clone()).catch(() => {}));
  return res;
}

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (r.mode === "navigate") {
    const at = u.origin + u.pathname;
    if (at === PAGE || at === PAGE + "index.html") e.respondWith(openPage(e));
    return;
  }
  if (r.headers.has("range")) return;
  if (u.host === "fonts.googleapis.com" || u.host === "fonts.gstatic.com" || (u.host === "cdn.jsdelivr.net" && /^\/npm\/@huggingface\/transformers@\d/.test(u.pathname))) e.respondWith(keepOnce(e, r.url));
});

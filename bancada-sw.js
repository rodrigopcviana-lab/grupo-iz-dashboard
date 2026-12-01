/* Service worker só da Bancada IZ (bancada.html), separado do sw.js do site
 * e do app-sw.js do app da operação. PLANO_BANCADA_IZ.md, B1 (01/12/2026).
 *
 * Registrado pela casca com scope "bancada.html": o navegador escolhe o
 * escopo mais específico, então este cuida só da Bancada.
 *
 * Estratégia: rede primeiro, sempre com cache "no-store" (PLANO_APP_PWA.md);
 * a cópia guardada só entra sem internet. Assim a casca nova chega na hora,
 * sem conferência de versão, e a Bancada ainda abre num bar sem sinal.
 *   - bancada.html, cocktails.html, *.json e o resto do mesmo endereço:
 *     rede primeiro, cópia sem internet.
 *   - Fotos (fotos/*): cópia primeiro, porque não mudam e pesam.
 *   - Outros domínios (o Worker, as fontes): direto, sem passar aqui. Dado do
 *     Worker nunca fica neste cache.
 */
const CACHE = "iz-bancada-v1";
const PREFIXO = "iz-bancada-";
const CASCA = self.registration.scope; // .../bancada.html

function daRede(url) {
  return fetch(url, { cache: "no-store", credentials: "same-origin" }).then((res) =>
    res.redirected ? new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers }) : res
  );
}
function daCopia(chave) {
  return caches.open(CACHE).then((c) => c.match(chave)).catch(() => undefined);
}
function guarda(chave, res) {
  if (res && res.ok) {
    const copia = res.clone();
    caches.open(CACHE).then((c) => c.put(chave, copia)).catch(() => {});
  }
  return res;
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((c) => daRede(CASCA).then((r) => (r.ok ? c.put(CASCA, r) : null)).catch(() => {})));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const velhos = (await caches.keys()).filter((k) => k.indexOf(PREFIXO) === 0 && k !== CACHE);
    await Promise.all(velhos.map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const ext = url.pathname.split(".").pop().toLowerCase();
  if (["mp4", "webm", "m4v", "mov"].includes(ext)) return;

  const ehCasca = req.mode === "navigate" || url.href.split("?")[0].split("#")[0] === CASCA;
  if (ehCasca) {
    event.respondWith(
      daRede(CASCA).then((r) => guarda(CASCA, r)).catch(async () =>
        (await daCopia(CASCA)) || new Response("<p style=\"font:16px sans-serif;padding:24px\">Sem internet e sem cópia da Bancada neste aparelho. Abra de novo quando a internet voltar.</p>",
          { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }))
    );
    return;
  }
  if (url.pathname.indexOf("/fotos/") >= 0) {
    event.respondWith(daCopia(req).then((copia) => copia || daRede(req.url).then((r) => guarda(req, r))));
    return;
  }
  event.respondWith(daRede(req.url).then((r) => guarda(req, r)).catch(async () => (await daCopia(req)) || Response.error()));
});

// levabici — service worker
//
// Mesmo desenho do ecossistema Pedal (ver amora/web/sw.js):
//   STATIC_CACHE  — casca do app (HTML/CSS/JS/ícones/libs): stale-while-
//                   revalidate — serve do cache na hora e atualiza por
//                   trás, então um deploy chega na visita seguinte.
//                   Exceção: data/*.ttl é network-first, porque ali
//                   "velho" significa dados velhos, não só casca velha.
//                   Idem pras páginas SSR (/empresa/…, /onibus…): são o
//                   grafo vivo renderizado — cache só pra offline.
//   RUNTIME_CACHE — tiles do OSM: stale-while-revalidate.
// Nominatim (geocodificação) nunca é cacheado. O mapa dos ônibus
// (mapa-onibus/) também passa direto: é pesado (estradas.ttl, 18 MB) e
// o linkset dele é calculado ao vivo — fica com o cache HTTP do navegador.
//
// DISCIPLINA: qualquer mudança em arquivo servido exige subir a VERSION.
const VERSION = 'levabici-v28';
const STATIC_CACHE = `${VERSION}-static`;
const RUNTIME_CACHE = `${VERSION}-runtime`;

const STATIC_ASSETS = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.json',
  'favicon.ico',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-512-maskable.png',
  'apple-touch-icon.png',
  'lib/leaflet/leaflet.css',
  'lib/leaflet/leaflet.js',
  'lib/leaflet/images/layers.png',
  'lib/leaflet/images/layers-2x.png',
  'lib/leaflet/images/marker-icon.png',
  'lib/leaflet/images/marker-icon-2x.png',
  'lib/leaflet/images/marker-shadow.png',
  'lib/n3.min.js',
  'lib/atencao.js',
  'lib/atencao-levabici.js',
  'lib/tom-select.complete.min.js',
  'lib/tom-select.min.css',
  'lib/fonts/ibm-plex-mono-400.woff2',
  'lib/fonts/ibm-plex-mono-500.woff2',
  'lib/fonts/ibm-plex-mono-600.woff2',
  'lib/fonts/ibm-plex-mono-700.woff2',
  'data/vocab.ttl',
  'data/reviews.ttl',
  'data/shapes.ttl',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

function staleWhileRevalidate(event, cacheName) {
  return caches.open(cacheName).then((cache) =>
    cache.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((res) => {
          if (res && res.ok) cache.put(event.request, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
}

function networkFirst(event, cacheName) {
  return caches.open(cacheName).then((cache) =>
    fetch(event.request)
      .then((res) => {
        if (res && res.ok) cache.put(event.request, res.clone());
        return res;
      })
      .catch(() => cache.match(event.request))
  );
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;

  // geocodificação: sempre rede, nunca cache
  if (url.hostname === 'nominatim.openstreetmap.org') return;

  // API do grafo compartilhado: sempre rede (mutações e health nunca
  // podem vir de cache). `includes` cobre o app servido em sub-caminho.
  if (url.pathname.includes('/api/') || url.pathname.endsWith('/health')) return;

  // mapa dos ônibus embutido: nunca pelo cache do service worker
  if (url.origin === location.origin && url.pathname.includes('/mapa-onibus')) return;

  if (url.origin === location.origin) {
    // uploads endereçados por conteúdo: imutáveis → cache-first
    if (url.pathname.includes('/uploads/')) {
      event.respondWith(
        caches.open(RUNTIME_CACHE).then((cache) =>
          cache.match(event.request).then(
            (cached) =>
              cached ||
              fetch(event.request).then((res) => {
                if (res && res.ok) cache.put(event.request, res.clone());
                return res;
              })
          )
        )
      );
      return;
    }
    // dados mutáveis: rede primeiro (o grafo publicado muda com o repo);
    // navegação que não é a casca do app = página SSR do grafo vivo
    const ssrPage =
      event.request.mode === 'navigate' && !/\/(index\.html)?$/.test(url.pathname);
    if (url.pathname.endsWith('.ttl') || ssrPage) {
      event.respondWith(networkFirst(event, STATIC_CACHE));
    } else {
      event.respondWith(staleWhileRevalidate(event, STATIC_CACHE));
    }
    return;
  }

  // tiles do OSM
  if (url.hostname === 'tile.openstreetmap.org') {
    event.respondWith(staleWhileRevalidate(event, RUNTIME_CACHE));
  }
});

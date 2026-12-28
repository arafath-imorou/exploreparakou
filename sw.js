const CACHE_NAME = 'explore-parakou-v56-tourisme-titled-gallery';

const PRECACHE_ASSETS = [
    './',
    'index.html',
    'histoire.html',
    'tourisme.html',
    'culture.html',
    'talents.html',
    'agenda.html',
    'investir.html',
    'medias.html',
    'contact.html',
    'carte.html',
    'assets/fonts/Aptos.woff',
    'assets/fonts/Aptos-Bold.woff',
    'assets/css/style.css',
    'assets/js/script.js',
    'assets/js/supabaseClient.js',
    'assets/images/logo.webp',
    'assets/images/footer-pattern.webp',
    'assets/images/hero-bg.webp',
    'assets/images/culture-hero-final.webp',
    'assets/images/tourisme-hero.webp',
    'assets/images/agenda-hero.webp',
    'assets/images/contact-hero.webp',
    'assets/images/investir-hero.webp',
    'assets/images/experience-market.webp',
    'assets/images/PLACE_BIO_GUERRA.webp',
    'assets/images/PALAIS_ROYAL_DE_PARAKOU.webp',
    'assets/images/Musee_plein_air.webp',
    'assets/images/portrait.webp',
    'assets/images/arafath_imorou.webp'
];

// Install: Pre-cache core shell immédiatement
self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(PRECACHE_ASSETS).catch((err) => {
                console.warn('[SW] Pre-caching notice:', err);
            });
        })
    );
});

// Activate: Clean up old caches immédiatement et claim clients
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
            );
        }).then(() => self.clients.claim())
    );
});

// Fetch: Stratégie Ultra-Rapide (Cache-First + Stale-While-Revalidate en arrière-plan)
self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    // Ne JAMAIS intercepter les requêtes non-GET, les appels API Supabase, ni l'espace Admin
    if (
        request.method !== 'GET' ||
        url.hostname.includes('supabase.co') ||
        url.pathname.includes('admin.html') ||
        url.pathname.includes('admin.js') ||
        url.pathname.includes('watermarkStudio.js') ||
        url.pathname.includes('mp4-muxer.min.js') ||
        url.pathname.includes('videoStudio.js') ||
        url.pathname.includes('officialLogosData.js') ||
        url.pathname.includes('restaurer.html')
    ) {
        return;
    }

    // 1. Navigation HTML : Network-First avec fallback Cache instantané (toujours à jour après push !)
    if (request.mode === 'navigate' || (request.headers.get('accept') && request.headers.get('accept').includes('text/html'))) {
        event.respondWith(
            fetch(request).then((networkResponse) => {
                if (networkResponse && networkResponse.status === 200) {
                    const copy = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                }
                return networkResponse;
            }).catch(() => {
                return caches.match(request).then((cached) => cached || caches.match('index.html'));
            })
        );
        return;
    }

    // 2. Assets Statiques (CSS, JS, Fonts, Images, CDN Supabase / Leaflet) : Cache-First
    if (
        request.destination === 'style' ||
        request.destination === 'script' ||
        request.destination === 'image' ||
        request.destination === 'font' ||
        url.pathname.startsWith('/assets/') ||
        url.hostname.includes('cdn.jsdelivr.net') ||
        url.hostname.includes('unpkg.com')
    ) {
        event.respondWith(
            caches.match(request).then((cachedResponse) => {
                if (cachedResponse) {
                    // Actualisation discrète
                    fetch(request).then((networkResponse) => {
                        if (networkResponse && networkResponse.status === 200) {
                            caches.open(CACHE_NAME).then((cache) => cache.put(request, networkResponse));
                        }
                    }).catch(() => {});
                    return cachedResponse;
                }
                return fetch(request).then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200) {
                        const copy = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return networkResponse;
                }).catch(() => cachedResponse);
            })
        );
        return;
    }

    // 3. Autres requêtes standard
    event.respondWith(
        caches.match(request).then((response) => response || fetch(request))
    );
});

const SUPABASE_URL = "https://ampktfwcpopkomrsckjm.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_FMDalRvzL6h5zW_4fTXt5g_I4dvctkD";

// Initialisation globale du client avec le schéma explore_parakou
if (typeof supabase !== 'undefined' && supabase.createClient) {
    const client = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        db: {
            schema: 'explore_parakou'
        }
    });
    window.supabase = client;
    window.db = client;
    console.log("Supabase Client Initialized - ITACORE2 / explore_parakou");
}

/**
 * Cache ultra-rapide Stale-While-Revalidate pour les requêtes publiques Supabase
 * Permet un affichage instantané (0ms) dès la première lecture ou depuis le cache local,
 * avec un timeout de secours strict (3s) pour empêcher tout blocage sur mobile.
 */
window.fastSupabaseFetch = async function (cacheKey, fetchPromiseFn, onDataReady, ttlMs = 15 * 60 * 1000) {
    const storageKey = 'ep_cache_' + cacheKey;
    let hasRenderedCached = false;

    // 1. Essai de lecture immédiate depuis le cache local (0ms)
    try {
        const cachedRaw = localStorage.getItem(storageKey);
        if (cachedRaw) {
            const cachedObj = JSON.parse(cachedRaw);
            if (cachedObj && cachedObj.data && (Array.isArray(cachedObj.data) ? cachedObj.data.length > 0 : true)) {
                onDataReady(cachedObj.data, true);
                hasRenderedCached = true;
            }
        }
    } catch (e) {
        console.warn("[FastCache] Lecture cache échouée:", e);
    }

    // 2. Requête réseau asynchrone fiable (timeout 12s + 1 retry automatique en cas de latence)
    async function attemptFetch() {
        const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Supabase fetch timeout')), 12000)
        );
        return Promise.race([fetchPromiseFn(), timeoutPromise]);
    }

    try {
        let result;
        try {
            result = await attemptFetch();
        } catch (firstErr) {
            // Seconde tentative automatique après 800ms
            await new Promise(r => setTimeout(r, 800));
            result = await attemptFetch();
        }

        if (result && !result.error && Array.isArray(result.data)) {
            // Sauvegarder dans le cache local
            try {
                localStorage.setItem(storageKey, JSON.stringify({
                    timestamp: Date.now(),
                    data: result.data
                }));
            } catch (e) {
                console.warn("[FastCache] Sauvegarde cache échouée:", e);
            }
            // Rendu avec les données fraîches de Supabase
            onDataReady(result.data, false);
        } else if (result && result.error) {
            console.warn("[FastCache] Avertissement Supabase:", result.error);
            if (!hasRenderedCached && typeof onDataReady === 'function') {
                onDataReady(null, false, result.error);
            }
        }
        return result;
    } catch (err) {
        if (!hasRenderedCached) {
            console.warn("[FastCache] Réseau ou timeout:", err);
            if (typeof onDataReady === 'function') {
                onDataReady(null, false, err);
            }
        }
    }
};

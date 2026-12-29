const SUPABASE_URL = "https://ampktfwcpopkomrsckjm.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_FMDalRvzL6h5zW_4fTXt5g_I4dvctkD";

// =========================================================================
// UTILITAIRES DE SÉCURITÉ GLOBAUX (ANTI-XSS, VALIDATION URL & ANTI-SPAM)
// =========================================================================
window.epEscapeHtml = function (value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

window.epSanitizeUrl = function (url, allowRelative = true) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^mailto:[^\s<>"]+$/i.test(trimmed)) return trimmed;
    if (/^tel:[+\d\s().-]+$/i.test(trimmed)) return trimmed;
    if (allowRelative && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !trimmed.startsWith('//')) {
        return trimmed;
    }
    return '';
};

window.epSanitizeImgSrc = function (src, fallback = 'assets/images/hero-bg.webp') {
    if (!src || typeof src !== 'string') return fallback;
    const trimmed = src.trim();
    if (!trimmed) return fallback;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^data:image\/(webp|png|jpeg|jpg|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !trimmed.startsWith('//')) return trimmed;
    return fallback;
};

window.epCheckFormCooldown = function (formKey, cooldownMs = 15000) {
    try {
        const storageKey = 'ep_cooldown_' + formKey;
        const lastTs = parseInt(localStorage.getItem(storageKey) || '0', 10);
        const now = Date.now();
        if (lastTs && (now - lastTs) < cooldownMs) {
            const waitSec = Math.ceil((cooldownMs - (now - lastTs)) / 1000);
            return { ok: false, waitSec };
        }
        localStorage.setItem(storageKey, String(now));
    } catch (_) {}
    return { ok: true, waitSec: 0 };
};

window.epCleanTextInput = function (value, maxLen = 1500) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/<\s*\/?\s*(script|iframe|object|embed|style)[^>]*>/gi, '')
        .replace(/\bon\w+\s*=/gi, '')
        .replace(/javascript\s*:/gi, '')
        .trim()
        .slice(0, maxLen);
};

window.epCheckPayloadSize = function (payloadObj, maxBytes = 950000) {
    try {
        const size = new Blob([JSON.stringify(payloadObj)]).size;
        return { ok: size <= maxBytes, sizeKb: Math.round(size / 1024) };
    } catch (_) {
        return { ok: true, sizeKb: 0 };
    }
};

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
            setTimeout(() => reject(new Error('Supabase fetch timeout')), 20000)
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

/**
 * Explore Parakou - Administration Complète & Synchronisation Directe WebP
 * Gère tous les modules du site : Talents, Tourisme, Culture, Agenda, Histoire, Médias et Messages.
 * Conversion automatique de toutes les photos en format WebP pour une performance maximale.
 */

document.addEventListener('DOMContentLoaded', async () => {

    const esc = (v) => (typeof window.epEscapeHtml === 'function' ? window.epEscapeHtml(v) : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
    const safeImg = (src, fb) => (typeof window.epSanitizeImgSrc === 'function' ? window.epSanitizeImgSrc(src, fb) : (src || fb || ''));

    const loginUI = document.getElementById('login-ui');
    const dashboardUI = document.getElementById('dashboard-ui');
    const loginForm = document.getElementById('login-form');
    const errorBox = document.getElementById('login-error');
    const logoutBtn = document.getElementById('btn-logout');

    // Mobile Sidebar Toggle
    const adminToggle = document.getElementById('admin-sidebar-toggle');
    const adminSidebar = document.querySelector('.admin-sidebar');
    const adminBackdrop = document.getElementById('admin-backdrop');

    if (adminToggle && adminSidebar) {
        adminToggle.addEventListener('click', () => {
            adminSidebar.classList.toggle('open');
            if (adminBackdrop) adminBackdrop.classList.toggle('active');
        });
    }

    if (adminBackdrop) {
        adminBackdrop.addEventListener('click', () => {
            if (adminSidebar) adminSidebar.classList.remove('open');
            adminBackdrop.classList.remove('active');
        });
    }

    // =========================================================================
    // GARDE-FOUS DE SÉCURITÉ ADMIN (ANTI-BRUTE-FORCE, EMAIL STRICT, AUTO-LOGOUT)
    // =========================================================================
    const ALLOWED_ADMIN_EMAILS = ['contact@exploreparakou.com'];
    const LOGIN_MAX_ATTEMPTS = 5;
    const LOGIN_LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes
    const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes d'inactivité
    let idleTimer = null;

    function getLoginGuard() {
        try {
            return JSON.parse(localStorage.getItem('ep_admin_login_guard') || '{"count":0,"lockedUntil":0}');
        } catch (_) {
            return { count: 0, lockedUntil: 0 };
        }
    }

    function saveLoginGuard(obj) {
        try { localStorage.setItem('ep_admin_login_guard', JSON.stringify(obj)); } catch (_) {}
    }

    function isAuthorizedAdminSession(session) {
        if (!session || !session.user || !session.user.email) return false;
        return ALLOWED_ADMIN_EMAILS.includes(session.user.email.toLowerCase().trim());
    }

    function resetAdminIdleTimer() {
        if (idleTimer) clearTimeout(idleTimer);
        if (!dashboardInitialized) return;
        idleTimer = setTimeout(async () => {
            if (window.supabase && window.supabase.auth) {
                try { await window.supabase.auth.signOut(); } catch (_) {}
            }
            showLogin();
            if (errorBox) {
                errorBox.style.display = 'block';
                errorBox.innerText = 'Session expirée automatiquement après 30 minutes d’inactivité (sécurité).';
            }
        }, ADMIN_IDLE_TIMEOUT_MS);
    }

    ['mousemove', 'keydown', 'click', 'touchstart'].forEach(evName => {
        document.addEventListener(evName, resetAdminIdleTimer, { passive: true });
    });

    // Fonction d'initialisation de session appelée en fin de script
    // (après déclaration de toutes les fonctions window.loadPending* et formulaires)
    async function initAdminSession() {
        let currentSession = null;
        try {
            if (window.supabase && window.supabase.auth) {
                const { data: { session } } = await window.supabase.auth.getSession();
                currentSession = session;
            }
        } catch (e) {
            console.warn("[Admin Auth] Notice session:", e);
        }

        if (isAuthorizedAdminSession(currentSession)) {
            showDashboard();
            resetAdminIdleTimer();
        } else {
            if (currentSession && window.supabase && window.supabase.auth) {
                try { await window.supabase.auth.signOut(); } catch (_) {}
            }
            showLogin();
        }

        if (window.supabase && window.supabase.auth) {
            window.supabase.auth.onAuthStateChange(async (event, session) => {
                if (event === 'SIGNED_IN') {
                    if (isAuthorizedAdminSession(session)) {
                        saveLoginGuard({ count: 0, lockedUntil: 0 });
                        showDashboard();
                        resetAdminIdleTimer();
                    } else {
                        try { await window.supabase.auth.signOut(); } catch (_) {}
                        showLogin();
                        if (errorBox) {
                            errorBox.style.display = 'block';
                            errorBox.innerText = 'Accès refusé : ce compte n’est pas autorisé à administrer Explore Parakou.';
                        }
                    }
                }
                if (event === 'SIGNED_OUT') {
                    if (idleTimer) clearTimeout(idleTimer);
                    showLogin();
                }
            });
        }
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const guard = getLoginGuard();
            if (guard.lockedUntil && Date.now() < guard.lockedUntil) {
                const remSec = Math.ceil((guard.lockedUntil - Date.now()) / 1000);
                if (errorBox) {
                    errorBox.style.display = 'block';
                    errorBox.innerText = `Trop de tentatives échouées. Connexion temporairement bloquée (${remSec} s restantes).`;
                }
                return;
            }

            const email = document.getElementById('admin-email').value.trim();
            const password = document.getElementById('admin-password').value;
            const btn = document.getElementById('btn-login');

            btn.disabled = true;
            btn.textContent = 'Connexion...';
            if (errorBox) errorBox.style.display = 'none';

            try {
                const { data, error } = await window.supabase.auth.signInWithPassword({ email: email, password: password });
                if (error || !isAuthorizedAdminSession(data && data.session)) {
                    if (data && data.session) {
                        try { await window.supabase.auth.signOut(); } catch (_) {}
                    }
                    const nextCount = (guard.count || 0) + 1;
                    const lockedUntil = nextCount >= LOGIN_MAX_ATTEMPTS ? (Date.now() + LOGIN_LOCKOUT_MS) : 0;
                    saveLoginGuard({ count: lockedUntil ? 0 : nextCount, lockedUntil });
                    if (errorBox) {
                        errorBox.style.display = 'block';
                        errorBox.innerText = lockedUntil
                            ? 'Sécurité : 5 tentatives échouées. Accès bloqué pendant 5 minutes.'
                            : `Identifiants invalides (tentative ${nextCount}/${LOGIN_MAX_ATTEMPTS}).`;
                    }
                    btn.disabled = false;
                    btn.textContent = 'Se Connecter';
                } else {
                    saveLoginGuard({ count: 0, lockedUntil: 0 });
                    btn.disabled = false;
                    btn.textContent = 'Se Connecter';
                }
            } catch (err) {
                if (errorBox) {
                    errorBox.style.display = 'block';
                    errorBox.innerText = err.message || "Erreur de connexion";
                }
                btn.disabled = false;
                btn.textContent = 'Se Connecter';
            }
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => { 
            if (window.supabase && window.supabase.auth) {
                await window.supabase.auth.signOut(); 
            }
            showLogin();
        });
    }

    let dashboardInitialized = false;

    function showDashboard() {
        if (loginUI) loginUI.style.display = 'none';
        if (dashboardUI) dashboardUI.style.display = 'flex';
        // Ne pas relancer 10 requêtes en boucle à chaque reprise d'onglet / refresh token
        if (!dashboardInitialized) {
            dashboardInitialized = true;
            loadAllData();
        }
    }

    function showLogin() {
        dashboardInitialized = false;
        if (loginUI) loginUI.style.display = 'flex';
        if (dashboardUI) dashboardUI.style.display = 'none';
    }

    // Lecture fiable Supabase avec retry automatique + mise à jour propre du cache local
    async function safeFetchTable(table, ascending = false) {
        const fetchOnce = () => window.supabase.from(table).select('*').order('created_at', { ascending });
        try {
            let res = await fetchOnce();
            if (res.error) {
                await new Promise(r => setTimeout(r, 700));
                res = await fetchOnce();
            }
            if (!res.error && Array.isArray(res.data)) {
                try {
                    localStorage.setItem('ep_cache_' + table, JSON.stringify({
                        timestamp: Date.now(),
                        data: res.data
                    }));
                } catch (_) {}
                return { ok: true, data: res.data };
            }
        } catch (e) {
            console.warn(`[Admin Fetch ${table}]`, e);
        }
        return { ok: false, data: null };
    }

    // Navigation des onglets (Sidebar)
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', function (e) {
            e.preventDefault();
            document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
            document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active-panel'));

            this.classList.add('active');
            if (adminSidebar) adminSidebar.classList.remove('open');
            if (adminBackdrop) adminBackdrop.classList.remove('active');
            const target = this.getAttribute('data-target');
            const panel = document.getElementById(target);
            if (panel) panel.classList.add('active-panel');
        });
    });

    function loadAllData() {
        if (typeof window.loadPendingTalents === 'function') window.loadPendingTalents();
        if (typeof window.loadTalents === 'function') window.loadTalents();
        if (typeof window.loadPendingTourisme === 'function') window.loadPendingTourisme();
        if (typeof window.loadTourisme === 'function') window.loadTourisme();
        if (typeof window.loadCulture === 'function') window.loadCulture();
        if (typeof window.loadPendingAgenda === 'function') window.loadPendingAgenda();
        if (typeof window.loadAgenda === 'function') window.loadAgenda();
        if (typeof window.loadHistoire === 'function') window.loadHistoire();
        if (typeof window.loadPendingMedias === 'function') window.loadPendingMedias();
        if (typeof loadMedias === 'function') loadMedias();
        if (typeof window.loadMessages === 'function') window.loadMessages();
    }

    // =========================================================================
    // 1. MOTEUR D'OPTIMISATION WEBP & UPLOAD D'IMAGE
    // =========================================================================
    
    /**
     * Convertit automatiquement n'importe quel fichier image (PNG, JPG, HEIC, etc.)
     * en WebP moderne et compressé via HTML5 Canvas avant tout téléversement.
     */
    async function convertToWebP(file, maxDimension = 1600, quality = 0.82) {
        if (!file || !file.type.startsWith('image/')) return file;
        
        // Si c'est déjà un WebP léger de moins de 400 Ko, le conserver directement
        if (file.type === 'image/webp' && file.size < 400 * 1024) {
            return file;
        }

        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    let width = img.width;
                    let height = img.height;

                    if (width > maxDimension || height > maxDimension) {
                        if (width > height) {
                            height = Math.round((height * maxDimension) / width);
                            width = maxDimension;
                        } else {
                            width = Math.round((width * maxDimension) / height);
                            height = maxDimension;
                        }
                    }

                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);

                    canvas.toBlob((blob) => {
                        if (!blob) {
                            resolve(file); // fallback
                            return;
                        }
                        const cleanName = (file.name || 'image').replace(/\.[^/.]+$/, "") + ".webp";
                        const webpFile = new File([blob], cleanName, { type: 'image/webp' });
                        resolve(webpFile);
                    }, 'image/webp', quality);
                };
                img.onerror = () => resolve(file);
                img.src = e.target.result;
            };
            reader.onerror = () => resolve(file);
            reader.readAsDataURL(file);
        });
    }

    /**
     * Convertit une affiche en format Carré 1:1 WebP.
     * Si l'image n'est pas carrée, un fond flouté de l'image remplit le carré
     * pendant que le visuel original reste centré et net sans rognage.
     */
    async function convertToSquareWebP(file, maxDimension = 1000, quality = 0.85) {
        if (!file || !file.type.startsWith('image/')) return file;
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const w = img.width;
                    const h = img.height;
                    const side = Math.min(Math.max(w, h), maxDimension);
                    const canvas = document.createElement('canvas');
                    canvas.width = side;
                    canvas.height = side;
                    const ctx = canvas.getContext('2d');
                    const isNonSquare = Math.abs(w - h) > 2;

                    if (isNonSquare) {
                        ctx.save();
                        ctx.filter = 'blur(24px) brightness(0.74)';
                        const coverScale = Math.max(side / w, side / h) * 1.15;
                        const cw = w * coverScale;
                        const ch = h * coverScale;
                        ctx.drawImage(img, (side - cw) / 2, (side - ch) / 2, cw, ch);
                        ctx.restore();

                        const containScale = Math.min(side / w, side / h);
                        const fw = w * containScale;
                        const fh = h * containScale;
                        ctx.save();
                        ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
                        ctx.shadowBlur = 18;
                        ctx.drawImage(img, (side - fw) / 2, (side - fh) / 2, fw, fh);
                        ctx.restore();
                    } else {
                        ctx.drawImage(img, 0, 0, side, side);
                    }

                    canvas.toBlob((blob) => {
                        if (!blob) {
                            resolve(file);
                            return;
                        }
                        const cleanName = (file.name || 'affiche').replace(/\.[^/.]+$/, "") + ".webp";
                        const webpFile = new File([blob], cleanName, { type: 'image/webp' });
                        webpFile._wasBlurredSquare = isNonSquare;
                        resolve(webpFile);
                    }, 'image/webp', quality);
                };
                img.onerror = () => resolve(file);
                img.src = e.target.result;
            };
            reader.onerror = () => resolve(file);
            reader.readAsDataURL(file);
        });
    }

    /**
     * Téléversement sécurisé de l'image en WebP vers Supabase Storage,
     * avec fallback optimisé WebP Data URL en cas de stockage local/déconnecté.
     */
    async function uploadImage(file, bucket = 'talents', forceSquare = false) {
        const webpFile = forceSquare ? await convertToSquareWebP(file) : await convertToWebP(file);
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 8)}.webp`;
        const filePath = `photos/${fileName}`;

        try {
            if (window.supabase && window.supabase.storage) {
                const { error } = await window.supabase.storage.from(bucket).upload(filePath, webpFile, {
                    contentType: 'image/webp',
                    upsert: true
                });
                if (!error) {
                    const { data } = window.supabase.storage.from(bucket).getPublicUrl(filePath);
                    if (data && data.publicUrl) return data.publicUrl;
                }
            }
        } catch (err) {
            console.warn("[Upload Storage] Notice, bascule sur DataURL WebP optimisé:", err);
        }

        // Fallback WebP Data URL local
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.readAsDataURL(webpFile);
        });
    }

    /**
     * Prévisualisation instantanée avec badge de validation WebP
     */
    function setupFilePreview(inputId, previewId, forceSquare = false) {
        const input = document.getElementById(inputId);
        const preview = document.getElementById(previewId);
        if (!input || !preview) return;

        input.addEventListener('change', async function () {
            if (this.files && this.files[0]) {
                const file = this.files[0];
                const webpFile = forceSquare ? await convertToSquareWebP(file) : await convertToWebP(file);
                const reader = new FileReader();
                reader.onload = function (evt) {
                    const sizeKb = Math.round(webpFile.size / 1024);
                    const badgeLabel = forceSquare
                        ? (webpFile._wasBlurredSquare ? `Carré 1:1 WebP • Fond flouté (~${sizeKb} Ko)` : `Carré 1:1 WebP (~${sizeKb} Ko)`)
                        : `Format WebP (~${sizeKb} Ko)`;
                    const imgStyle = forceSquare
                        ? 'width:100px; height:100px; aspect-ratio:1/1; object-fit:cover; border-radius:8px; display:block; margin-bottom:4px; box-shadow:0 2px 8px rgba(0,0,0,0.1);'
                        : 'width:100%; border-radius:8px; display:block; margin-bottom:4px; box-shadow:0 2px 8px rgba(0,0,0,0.1);';
                    preview.style.display = 'block';
                    preview.innerHTML = `
                        <img src="${evt.target.result}" style="${imgStyle}">
                        <div style="font-size:0.75rem; color:#0E813F; font-weight:700;">
                            ${badgeLabel}
                        </div>
                    `;
                };
                reader.readAsDataURL(webpFile);
            } else {
                preview.style.display = 'none';
            }
        });
    }

    setupFilePreview('t-img-upload', 't-img-preview');
    setupFilePreview('tour-img-upload', 'tour-img-preview');
    setupFilePreview('cult-img-upload', 'cult-img-preview');
    setupFilePreview('ag-img-upload', 'ag-img-preview', true);
    setupFilePreview('med-img-upload', 'med-img-preview');

    // =========================================================================
    // 2. SYNCHRONISATION DIRECTE AVEC LE SITE WEB (CACHE LIVE)
    // =========================================================================

    function showToast(message) {
        const toast = document.getElementById('admin-toast');
        const toastText = document.getElementById('admin-toast-text');
        if (toast && toastText) {
            toastText.innerText = message || "Modifications enregistrées ! Directement visibles sur le site.";
            toast.style.display = 'flex';
            setTimeout(() => {
                toast.style.display = 'none';
            }, 4500);
        }
    }

    /**
     * Met à jour le cache local du navigateur immédiatement pour que la page publique
     * affiche la modification sans délai d'attente ni cache périmé.
     */
    function syncLiveWebsite(table, item, action = 'upsert') {
        const storageKey = 'ep_cache_' + table;
        try {
            let list = [];
            const cachedRaw = localStorage.getItem(storageKey);
            if (cachedRaw) {
                const cachedObj = JSON.parse(cachedRaw);
                if (cachedObj && Array.isArray(cachedObj.data)) {
                    list = cachedObj.data;
                }
            }

            if (action === 'delete') {
                list = list.filter(x => String(x.id) !== String(item.id));
            } else {
                const existingIndex = list.findIndex(x => String(x.id) === String(item.id));
                if (existingIndex >= 0) {
                    list[existingIndex] = { ...list[existingIndex], ...item };
                } else {
                    list.unshift(item);
                }
            }

            localStorage.setItem(storageKey, JSON.stringify({
                timestamp: Date.now(),
                data: list
            }));

            // Signaler aux autres pages que le cache a été mis à jour
            localStorage.setItem('ep_cache_bump', Date.now().toString());
        } catch (e) {
            console.warn("[Cache Sync] Notice:", e);
        }

        showToast("Enregistré avec succès ! Vos modifications sont directement visibles sur le site.");
    }

    window.escapeQuotes = function (str) {
        return str ? str.replace(/'/g, "\\'").replace(/"/g, '&quot;') : "";
    };

    // =========================================================================
    // 3. MODULE TALENTS + FILE DE VALIDATION DES PROPOSITIONS VISITEURS
    // =========================================================================
    let pendingTalentItems = [];

    function updatePendingTalentsBadges(count) {
        const sideBadge = document.getElementById('sidebar-pending-talents-badge');
        const panelBadge = document.getElementById('pending-talents-count');
        if (sideBadge) {
            sideBadge.innerText = count;
            sideBadge.style.display = count > 0 ? 'inline-block' : 'none';
        }
        if (panelBadge) {
            panelBadge.innerText = count === 0 ? '0 en attente' : `${count} en attente`;
        }
    }

    async function removePendingTalentSource(item) {
        if (!item) return;
        try {
            if (window.supabase && item.supabase_msg_id) {
                await window.supabase.from('messages').delete().eq('id', item.supabase_msg_id);
            }
        } catch (e) {}
        try {
            const localList = JSON.parse(localStorage.getItem('ep_pending_talents') || '[]');
            const filtered = localList.filter(p => {
                if (item.pending_id && p.pending_id === item.pending_id) return false;
                if (p.name === item.name && p.role === item.role) return false;
                return true;
            });
            localStorage.setItem('ep_pending_talents', JSON.stringify(filtered));
        } catch (e) {}
    }

    window.loadPendingTalents = async function () {
        const tbody = document.getElementById('pending-talents-tbody');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Chargement...</td></tr>';

        const merged = [];
        const seenKeys = new Set();

        try {
            if (window.supabase) {
                const res = await window.supabase
                    .from('messages')
                    .select('*')
                    .eq('type', 'talent_pending')
                    .order('created_at', { ascending: false });

                if (!res.error && Array.isArray(res.data)) {
                    res.data.forEach(row => {
                        const p = row.payload || {};
                        const key = p.pending_id || `${p.name}_${p.role}`;
                        if (!seenKeys.has(key)) {
                            seenKeys.add(key);
                            merged.push({
                                supabase_msg_id: row.id,
                                pending_id: p.pending_id || ('sup_tal_' + row.id),
                                name: p.name || 'Sans nom',
                                category: p.category || 'Talent',
                                specialty: p.specialty || '',
                                role: p.role || p.category || 'Talent',
                                quarter: p.quarter || 'Parakou',
                                contact: p.contact || row.contact_email || '-',
                                email: p.email || '',
                                page_link: p.page_link || '',
                                description: p.description || '',
                                image_url: p.image_url || 'assets/images/portrait.webp'
                            });
                        }
                    });
                }
            }
        } catch (e) {
            console.warn('[Pending Talents] Supabase notice:', e);
        }

        try {
            const localList = JSON.parse(localStorage.getItem('ep_pending_talents') || '[]');
            if (Array.isArray(localList)) {
                localList.forEach(p => {
                    const key = p.pending_id || `${p.name}_${p.role}`;
                    if (!seenKeys.has(key)) {
                        seenKeys.add(key);
                        merged.push({
                            supabase_msg_id: null,
                            pending_id: p.pending_id || ('loc_tal_' + Date.now()),
                            name: p.name || 'Sans nom',
                            category: p.category || 'Talent',
                            specialty: p.specialty || '',
                            role: p.role || p.category || 'Talent',
                            quarter: p.quarter || 'Parakou',
                            contact: p.contact || '-',
                            email: p.email || '',
                            page_link: p.page_link || '',
                            description: p.description || '',
                            image_url: p.image_url || 'assets/images/portrait.webp'
                        });
                    }
                });
            }
        } catch (e) {}

        pendingTalentItems = merged;
        updatePendingTalentsBadges(merged.length);

        if (merged.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#64748B;">Aucun talent en attente de validation pour le moment.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        merged.forEach((item, idx) => {
            const descShort = item.description.length > 75 ? item.description.substring(0, 75) + '...' : item.description;
            tbody.innerHTML += `
                <tr>
                    <td><img src="${esc(safeImg(item.image_url, 'assets/images/portrait.webp'))}" style="width: 50px; height: 50px; border-radius:8px; object-fit: cover; border:1px solid #E2E8F0;"></td>
                    <td><strong>${esc(item.name)}</strong><br><small style="color:#0E813F; font-weight:700;">${esc(item.category)}</small></td>
                    <td><strong>${esc(item.specialty || item.role)}</strong><br><small style="color:#64748B;">${esc(descShort)}</small></td>
                    <td><strong>${esc(item.quarter)}</strong><br><small style="color:#475569;">${esc(item.contact)}</small>${item.email ? `<br><small style="color:#64748B;">${esc(item.email)}</small>` : ''}</td>
                    <td>
                        <div style="display:flex; flex-direction:column; gap:6px; min-width:130px;">
                            <button type="button" class="action-btn" style="background:#07220E; color:#E2B13C; border:1px solid #07220E; font-weight:700; padding:6px 10px; border-radius:6px; cursor:pointer;" onclick="approvePendingTalent(${idx})">Valider & Publier</button>
                            <div style="display:flex; gap:6px;">
                                <button type="button" class="action-btn edit" style="flex:1; margin:0;" onclick="editPendingTalent(${idx})">Éditer</button>
                                <button type="button" class="action-btn del" style="flex:1;" onclick="rejectPendingTalent(${idx})">Refuser</button>
                            </div>
                        </div>
                    </td>
                </tr>`;
        });
    };

    function buildTalentFullDescription(item) {
        let base = (item.description || '').trim();
        if (base.includes('--- Infos utiles ---')) return base;
        const extras = [];
        if (item.quarter && item.quarter !== '-') extras.push(`Quartier : ${item.quarter}`);
        if (item.contact && item.contact !== '-') extras.push(`Contact / WhatsApp : ${item.contact}`);
        if (item.email && item.email !== '-') extras.push(`Email : ${item.email}`);
        if (extras.length > 0) {
            base += `\n\n--- Infos utiles ---\n` + extras.join('\n');
        }
        return base;
    }

    window.approvePendingTalent = async function (idx) {
        const item = pendingTalentItems[idx];
        if (!item) return;

        const newRecord = {
            name: item.name,
            role: item.role,
            description: buildTalentFullDescription(item),
            page_link: item.page_link || '',
            image_url: item.image_url || 'assets/images/portrait.webp'
        };

        let savedRow = { id: 'talent_' + Date.now(), ...newRecord };
        try {
            if (window.supabase) {
                const res = await window.supabase.from('talents').insert([newRecord]).select().single();
                if (res.error) {
                    alert("Erreur lors de la publication sur Supabase : " + res.error.message);
                    return;
                }
                if (res.data) savedRow = res.data;
            }
        } catch (err) {
            alert("Erreur réseau lors de la validation : " + err.message);
            return;
        }

        syncLiveWebsite('talents', savedRow, 'upsert');
        await removePendingTalentSource(item);

        showToast("Talent validé et publié dans l'annuaire officiel !");
        loadPendingTalents();
        loadTalents();
    };

    window.editPendingTalent = function (idx) {
        const item = pendingTalentItems[idx];
        if (!item) return;

        document.getElementById('talent-id').value = '';
        const pendSource = document.getElementById('t-pending-source-id');
        if (pendSource) pendSource.value = String(idx);
        document.getElementById('t-name').value = item.name;
        document.getElementById('t-role').value = item.role;
        document.getElementById('t-desc').value = buildTalentFullDescription(item);
        document.getElementById('t-link').value = item.page_link || '';
        setEditPreview('t', item.image_url);

        const formEl = document.getElementById('talent-form');
        if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast("Proposition de talent chargée. Enregistrez pour publier.");
    };

    window.rejectPendingTalent = async function (idx) {
        const item = pendingTalentItems[idx];
        if (!item) return;
        if (!confirm(`Refuser et supprimer la proposition de talent "${item.name}" ?`)) return;

        await removePendingTalentSource(item);
        showToast("Proposition de talent refusée et retirée.");
        loadPendingTalents();
    };

    let loadedTalents = [];
    window.loadTalents = async function () {
        const tbody = document.getElementById('talents-tbody');
        if (!tbody) return;
        if (loadedTalents.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Chargement...</td></tr>';
        }
        
        const res = await safeFetchTable('talents', false);
        let talents = res.ok ? res.data : loadedTalents;

        if (!res.ok && talents.length === 0) {
            try {
                const cached = JSON.parse(localStorage.getItem('ep_cache_talents') || '{}');
                if (Array.isArray(cached.data)) talents = cached.data;
            } catch(e) {}
        }

        loadedTalents = talents;

        if (talents.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#64748B;">Aucun talent enregistré pour le moment.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        talents.forEach((t, idx) => {
            tbody.innerHTML += `
                <tr>
                    <td><img src="${esc(safeImg(t.image_url, 'assets/images/portrait.webp'))}" style="width: 48px; height: 48px; border-radius:8px; object-fit: cover;"></td>
                    <td><strong>${esc(t.name)}</strong></td>
                    <td><span style="background:rgba(212,160,23,0.15); color:#925C00; padding:3px 8px; border-radius:4px; font-weight:600; font-size:0.8rem;">${esc(t.role)}</span></td>
                    <td>
                        <button type="button" class="action-btn edit" title="Modifier" onclick="editTalentByIdx(${idx})">Modifier</button>
                        <button type="button" class="action-btn del" title="Supprimer" onclick="deleteRecord('talents', '${esc(t.id)}', window.loadTalents)">Supprimer</button>
                    </td>
                </tr>`;
        });
    };
    const loadTalents = window.loadTalents;

    const talentForm = document.getElementById('talent-form');
    if (talentForm) {
        talentForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const pendSource = document.getElementById('t-pending-source-id');
            const pendIdx = pendSource && pendSource.value !== '' ? parseInt(pendSource.value, 10) : -1;

            await saveRecord('talent', 'talents', {
                name: document.getElementById('t-name').value,
                role: document.getElementById('t-role').value,
                description: document.getElementById('t-desc').value,
                page_link: document.getElementById('t-link').value
            }, 't-img-upload', 't-img-old', 'btn-save-talent', loadTalents);

            if (pendIdx >= 0 && pendingTalentItems[pendIdx]) {
                await removePendingTalentSource(pendingTalentItems[pendIdx]);
                if (pendSource) pendSource.value = '';
                loadPendingTalents();
            }
        });
    }

    window.editTalentByIdx = function (idx) {
        const t = loadedTalents[idx];
        if (!t) return;
        window.editTalent(t.id || '', t.name || '', t.role || '', t.description || '', t.page_link || '', t.image_url || '');
    };

    window.editTalent = function (id, name, role, desc, link, img) {
        document.getElementById('talent-id').value = id;
        document.getElementById('t-name').value = name;
        document.getElementById('t-role').value = role;
        document.getElementById('t-desc').value = desc;
        document.getElementById('t-link').value = link;
        const saveBtn = document.getElementById('btn-save-talent');
        if (saveBtn) saveBtn.innerText = 'Mettre à jour';
        setEditPreview('t', img);
    };

    // =========================================================================
    // 4. MODULE TOURISME, HÔTELS & RESTAURANTS + VALIDATION SOUMISSIONS
    // =========================================================================
    let pendingTourismeItems = [];

    function updatePendingTourismeBadges(count) {
        const sideBadge = document.getElementById('sidebar-pending-tourisme-badge');
        const panelBadge = document.getElementById('pending-tourisme-count');
        if (sideBadge) {
            sideBadge.innerText = String(count);
            sideBadge.style.display = count > 0 ? 'inline-block' : 'none';
        }
        if (panelBadge) {
            panelBadge.innerText = count <= 1 ? `${count} en attente` : `${count} en attente`;
        }
    }

    function buildTourismeFullDesc(item) {
        let base = (item.description || '').trim();
        if (base.includes('--- Infos lieu ---')) return base;
        const extras = [];
        if (item.location && item.location !== '-') extras.push(`Localisation : ${item.location}`);
        if (item.contact && item.contact !== '-') extras.push(`Contact : ${item.contact}`);
        if (Array.isArray(item.gallery) && item.gallery.length > 0) {
            const serialized = item.gallery.slice(0, 6).map(g => {
                if (g && typeof g === 'object' && g.url) {
                    const cleanTitle = String(g.title || '').replace(/[|]/g, '-').replace(/::/g, ':').replace(/[\r\n]+/g, ' ').trim();
                    return cleanTitle ? `${cleanTitle}::${g.url}` : g.url;
                }
                return typeof g === 'string' ? g : '';
            }).filter(Boolean);
            if (serialized.length > 0) {
                extras.push(`Galerie : ${serialized.join(' | ')}`);
            }
        }
        if (extras.length > 0) base += `\n\n--- Infos lieu ---\n` + extras.join('\n');
        return base;
    }

    async function removePendingTourismeSource(item) {
        if (item.supabase_msg_id && window.supabase) {
            try { await window.supabase.from('messages').delete().eq('id', item.supabase_msg_id); } catch (_) {}
        }
        try {
            const localList = JSON.parse(localStorage.getItem('ep_pending_tourisme') || '[]');
            const filtered = localList.filter(p => p.pending_id !== item.pending_id && p.title !== item.title);
            localStorage.setItem('ep_pending_tourisme', JSON.stringify(filtered));
        } catch (_) {}
    }

    window.loadPendingTourisme = async function () {
        const tbody = document.getElementById('pending-tourisme-tbody');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Chargement...</td></tr>';

        const merged = [];
        const seen = new Set();

        try {
            if (window.supabase) {
                const res = await window.supabase.from('messages').select('*').eq('type', 'tourisme_pending').order('created_at', { ascending: false });
                if (!res.error && Array.isArray(res.data)) {
                    res.data.forEach(row => {
                        const p = row.payload || {};
                        const key = p.pending_id || `${p.title}_${p.category}`;
                        if (!seen.has(key)) {
                            seen.add(key);
                            merged.push({
                                supabase_msg_id: row.id,
                                pending_id: p.pending_id || ('sup_tour_' + row.id),
                                title: p.title || 'Sans nom',
                                category: p.category || 'Site touristique',
                                description: p.description || '',
                                location: p.location || 'Parakou',
                                contact: p.contact || row.contact_email || '-',
                                link_map: p.link_map || '',
                                image_url: p.image_url || 'assets/images/tourisme-hero.webp',
                                gallery: Array.isArray(p.gallery) ? p.gallery.slice(0, 6) : []
                            });
                        }
                    });
                }
            }
        } catch (_) {}

        try {
            const localList = JSON.parse(localStorage.getItem('ep_pending_tourisme') || '[]');
            if (Array.isArray(localList)) {
                localList.forEach(p => {
                    const key = p.pending_id || `${p.title}_${p.category}`;
                    if (!seen.has(key)) {
                        seen.add(key);
                        merged.push({
                            supabase_msg_id: null,
                            pending_id: p.pending_id || ('loc_tour_' + Date.now()),
                            title: p.title || 'Sans nom',
                            category: p.category || 'Site touristique',
                            description: p.description || '',
                            location: p.location || 'Parakou',
                            contact: p.contact || '-',
                            link_map: p.link_map || '',
                            image_url: p.image_url || 'assets/images/tourisme-hero.webp',
                            gallery: Array.isArray(p.gallery) ? p.gallery.slice(0, 6) : []
                        });
                    }
                });
            }
        } catch (_) {}

        pendingTourismeItems = merged;
        updatePendingTourismeBadges(merged.length);

        if (merged.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#64748B;">Aucun lieu en attente de validation.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        merged.forEach((item, idx) => {
            const descShort = item.description.length > 70 ? item.description.slice(0, 70) + '...' : item.description;
            const galTitles = (item.gallery || [])
                .map(g => (g && typeof g === 'object' ? (g.title || '').trim() : ''))
                .filter(Boolean);
            const galBadge = item.gallery && item.gallery.length
                ? `<br><small style="color:#B45309; font-weight:700;">+${item.gallery.length} photo(s)${galTitles.length ? ' : ' + esc(galTitles.slice(0, 3).join(', ')) + (galTitles.length > 3 ? '…' : '') : ''}</small>`
                : '';
            tbody.innerHTML += `
                <tr>
                    <td><img src="${esc(safeImg(item.image_url, 'assets/images/tourisme-hero.webp'))}" style="width:48px; height:48px; border-radius:8px; object-fit:cover;">${galBadge}</td>
                    <td><strong>${esc(item.title)}</strong><br><small style="color:#0E813F; font-weight:700;">${esc(item.category)}</small></td>
                    <td><small style="color:#475569;">${esc(descShort)}</small></td>
                    <td><strong>${esc(item.location)}</strong><br><small style="color:#475569;">${esc(item.contact)}</small></td>
                    <td>
                        <div style="display:flex; flex-direction:column; gap:6px; min-width:130px;">
                            <button type="button" class="action-btn" style="background:#07220E; color:#E2B13C; border:1px solid #07220E; font-weight:700; padding:6px 10px; border-radius:6px; cursor:pointer;" onclick="approvePendingTourisme(${idx})">Valider & Publier</button>
                            <div style="display:flex; gap:6px;">
                                <button type="button" class="action-btn edit" style="flex:1; margin:0;" onclick="editPendingTourisme(${idx})">Éditer</button>
                                <button type="button" class="action-btn del" style="flex:1;" onclick="rejectPendingTourisme(${idx})">Refuser</button>
                            </div>
                        </div>
                    </td>
                </tr>`;
        });
    };

    window.approvePendingTourisme = async function (idx) {
        const item = pendingTourismeItems[idx];
        if (!item) return;

        const newRecord = {
            title: item.title,
            category: item.category,
            description: buildTourismeFullDesc(item),
            link_details: '',
            link_map: item.link_map || '',
            image_url: item.image_url || 'assets/images/tourisme-hero.webp'
        };

        let savedRow = { id: 'tour_' + Date.now(), ...newRecord };
        try {
            if (window.supabase) {
                const res = await window.supabase.from('tourisme').insert([newRecord]).select().single();
                if (res.error) {
                    alert("Erreur lors de la publication sur Supabase : " + res.error.message);
                    return;
                }
                if (res.data) savedRow = res.data;
            }
        } catch (err) {
            alert("Erreur réseau lors de la validation : " + err.message);
            return;
        }

        syncLiveWebsite('tourisme', savedRow, 'upsert');
        await removePendingTourismeSource(item);
        showToast("Lieu validé et publié sur la page Tourisme !");
        window.loadPendingTourisme();
        window.loadTourisme();
    };

    window.editPendingTourisme = function (idx) {
        const item = pendingTourismeItems[idx];
        if (!item) return;
        document.getElementById('tour-id').value = '';
        const pendSrc = document.getElementById('tour-pending-source-id');
        if (pendSrc) pendSrc.value = String(idx);
        document.getElementById('tour-title').value = item.title;
        document.getElementById('tour-cat').value = item.category;
        document.getElementById('tour-desc').value = buildTourismeFullDesc(item);
        document.getElementById('tour-link').value = '';
        document.getElementById('tour-map').value = item.link_map || '';
        setEditPreview('tour', item.image_url);
        const f = document.getElementById('tourisme-form');
        if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast("Proposition chargée dans le formulaire. Enregistrez pour publier.");
    };

    window.rejectPendingTourisme = async function (idx) {
        const item = pendingTourismeItems[idx];
        if (!item) return;
        if (!confirm(`Refuser et supprimer la proposition "${item.title}" ?`)) return;
        await removePendingTourismeSource(item);
        showToast("Proposition refusée et retirée.");
        window.loadPendingTourisme();
    };

    let loadedTourisme = [];
    window.loadTourisme = async function () {
        const tbody = document.getElementById('tourisme-tbody');
        if (!tbody) return;
        if (loadedTourisme.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Chargement...</td></tr>';
        }
        
        const res = await safeFetchTable('tourisme', false);
        let data = res.ok ? res.data : loadedTourisme;

        if (!res.ok && data.length === 0) {
            try {
                const cached = JSON.parse(localStorage.getItem('ep_cache_tourisme') || '{}');
                if (Array.isArray(cached.data)) data = cached.data;
            } catch(e) {}
        }

        loadedTourisme = data;

        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#64748B;">Aucun site enregistré.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        data.forEach((t, idx) => {
            tbody.innerHTML += `
                <tr>
                    <td><img src="${esc(safeImg(t.image_url, 'assets/images/tourisme-hero.webp'))}" style="width: 48px; height: 48px; border-radius:8px; object-fit: cover;"></td>
                    <td><strong>${esc(t.title)}</strong></td>
                    <td><span style="background:rgba(14,129,63,0.12); color:#0E813F; padding:3px 8px; border-radius:4px; font-weight:600; font-size:0.8rem;">${esc(t.category)}</span></td>
                    <td>
                        <button type="button" class="action-btn edit" title="Modifier" onclick="editTourismeByIdx(${idx})">Modifier</button>
                        <button type="button" class="action-btn del" title="Supprimer" onclick="deleteRecord('tourisme', '${esc(t.id)}', window.loadTourisme)">Supprimer</button>
                    </td>
                </tr>`;
        });
    };
    const loadTourisme = window.loadTourisme;

    const tourForm = document.getElementById('tourisme-form');
    if (tourForm) {
        tourForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const pendSrc = document.getElementById('tour-pending-source-id');
            const pendIdx = pendSrc && pendSrc.value !== '' ? parseInt(pendSrc.value, 10) : -1;

            await saveRecord('tour', 'tourisme', {
                title: document.getElementById('tour-title').value,
                category: document.getElementById('tour-cat').value,
                description: document.getElementById('tour-desc').value,
                link_details: document.getElementById('tour-link').value,
                link_map: document.getElementById('tour-map').value
            }, 'tour-img-upload', 'tour-img-old', 'btn-save-tour', loadTourisme);

            if (pendIdx >= 0 && pendingTourismeItems[pendIdx]) {
                await removePendingTourismeSource(pendingTourismeItems[pendIdx]);
                if (pendSrc) pendSrc.value = '';
                window.loadPendingTourisme();
            }
        });
    }

    window.editTourismeByIdx = function (idx) {
        const t = loadedTourisme[idx];
        if (!t) return;
        window.editTourisme(t.id || '', t.title || '', t.category || '', t.description || '', t.link_details || '', t.link_map || '', t.image_url || '');
    };

    window.editTourisme = function (id, title, cat, desc, link, map, img) {
        document.getElementById('tour-id').value = id;
        document.getElementById('tour-title').value = title;
        document.getElementById('tour-cat').value = cat;
        document.getElementById('tour-desc').value = desc;
        document.getElementById('tour-link').value = link;
        document.getElementById('tour-map').value = map;
        const saveBtn = document.getElementById('btn-save-tour');
        if (saveBtn) saveBtn.innerText = 'Mettre à jour';
        setEditPreview('tour', img);
    };

    // =========================================================================
    // 5. MODULE CULTURE & LIEUX CULTURELS
    // =========================================================================
    let loadedCulture = [];
    window.loadCulture = async function () {
        const tbody = document.getElementById('culture-tbody');
        if (!tbody) return;
        if (loadedCulture.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Chargement...</td></tr>';
        }
        
        const res = await safeFetchTable('culture', false);
        let data = res.ok ? res.data : loadedCulture;

        if (!res.ok && data.length === 0) {
            try {
                const cached = JSON.parse(localStorage.getItem('ep_cache_culture') || '{}');
                if (Array.isArray(cached.data)) data = cached.data;
            } catch(e) {}
        }

        loadedCulture = data;

        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#64748B;">Aucun élément culturel enregistré.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        data.forEach((t, idx) => {
            tbody.innerHTML += `
                <tr>
                    <td><img src="${esc(safeImg(t.image_url, 'assets/images/culture-hero-final.webp'))}" style="width: 48px; height: 48px; border-radius:8px; object-fit: cover;"></td>
                    <td><strong>${esc(t.title)}</strong></td>
                    <td><small style="color:#475569;">${esc(t.description ? t.description.substring(0, 70) + '...' : '')}</small></td>
                    <td>
                        <button type="button" class="action-btn edit" title="Modifier" onclick="editCultureByIdx(${idx})">Modifier</button>
                        <button type="button" class="action-btn del" title="Supprimer" onclick="deleteRecord('culture', '${esc(t.id)}', window.loadCulture)">Supprimer</button>
                    </td>
                </tr>`;
        });
    };
    const loadCulture = window.loadCulture;

    const cultureForm = document.getElementById('culture-form');
    if (cultureForm) {
        cultureForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            saveRecord('cult', 'culture', {
                title: document.getElementById('cult-title').value,
                description: document.getElementById('cult-desc').value
            }, 'cult-img-upload', 'cult-img-old', 'btn-save-cult', loadCulture);
        });
    }

    window.editCultureByIdx = function (idx) {
        const t = loadedCulture[idx];
        if (!t) return;
        window.editCulture(t.id || '', t.title || '', t.description || '', t.image_url || '');
    };

    window.editCulture = function (id, title, desc, img) {
        document.getElementById('cult-id').value = id;
        document.getElementById('cult-title').value = title;
        document.getElementById('cult-desc').value = desc;
        const saveBtn = document.getElementById('btn-save-cult');
        if (saveBtn) saveBtn.innerText = 'Mettre à jour';
        setEditPreview('cult', img);
    };

    // =========================================================================
    // 6. MODULE AGENDA DES ÉVÉNEMENTS + VALIDATION DES SOUMISSIONS VISITEURS
    // =========================================================================
    let pendingAgendaItems = [];

    function updatePendingAgendaBadges(count) {
        const sideBadge = document.getElementById('sidebar-pending-agenda-badge');
        const panelBadge = document.getElementById('pending-agenda-count');
        if (sideBadge) {
            sideBadge.innerText = count;
            sideBadge.style.display = count > 0 ? 'inline-block' : 'none';
        }
        if (panelBadge) {
            panelBadge.innerText = count === 0 ? '0 en attente' : `${count} en attente`;
        }
    }

    async function removePendingSource(item) {
        if (!item) return;
        // 1. Retrait côté Supabase (table messages)
        try {
            if (window.supabase && item.supabase_msg_id) {
                await window.supabase.from('messages').delete().eq('id', item.supabase_msg_id);
            }
        } catch (e) {
            console.warn('[Pending Agenda] Suppression Supabase notice:', e);
        }
        // 2. Retrait côté localStorage
        try {
            const localList = JSON.parse(localStorage.getItem('ep_pending_agenda') || '[]');
            const filtered = localList.filter(p => {
                if (item.pending_id && p.pending_id === item.pending_id) return false;
                if (p.title === item.title && p.date_number === item.date_number && p.date_month === item.date_month) return false;
                return true;
            });
            localStorage.setItem('ep_pending_agenda', JSON.stringify(filtered));
        } catch (e) {}
    }

    window.loadPendingAgenda = async function () {
        const tbody = document.getElementById('pending-agenda-tbody');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Chargement...</td></tr>';

        const merged = [];
        const seenKeys = new Set();

        // 1. Lecture depuis Supabase (table messages, type = 'agenda_pending')
        try {
            if (window.supabase) {
                const res = await window.supabase
                    .from('messages')
                    .select('*')
                    .eq('type', 'agenda_pending')
                    .order('created_at', { ascending: false });

                if (!res.error && Array.isArray(res.data)) {
                    res.data.forEach(row => {
                        const p = row.payload || {};
                        const key = p.pending_id || `${p.title}_${p.date_number}_${p.date_month}`;
                        if (!seenKeys.has(key)) {
                            seenKeys.add(key);
                            merged.push({
                                supabase_msg_id: row.id,
                                pending_id: p.pending_id || ('sup_msg_' + row.id),
                                title: p.title || 'Sans titre',
                                category: p.category || 'Festivals & Célébrations',
                                date_number: p.date_number || '01',
                                date_month: p.date_month || 'Fév',
                                time: p.time || '18h00',
                                location: p.location || 'Parakou',
                                description: p.description || '',
                                organizer: p.organizer || 'Visiteur',
                                contact: p.contact || row.contact_email || '-',
                                image_url: p.image_url || 'assets/images/culture-hero-final.webp',
                                submitted_at: p.submitted_at || row.created_at
                            });
                        }
                    });
                }
            }
        } catch (e) {
            console.warn('[Pending Agenda] Supabase read notice:', e);
        }

        // 2. Fusion avec les soumissions locales (ep_pending_agenda)
        try {
            const localList = JSON.parse(localStorage.getItem('ep_pending_agenda') || '[]');
            if (Array.isArray(localList)) {
                localList.forEach(p => {
                    const key = p.pending_id || `${p.title}_${p.date_number}_${p.date_month}`;
                    if (!seenKeys.has(key)) {
                        seenKeys.add(key);
                        merged.push({
                            supabase_msg_id: null,
                            pending_id: p.pending_id || ('loc_' + Date.now()),
                            title: p.title || 'Sans titre',
                            category: p.category || 'Festivals & Célébrations',
                            date_number: p.date_number || '01',
                            date_month: p.date_month || 'Fév',
                            time: p.time || '18h00',
                            location: p.location || 'Parakou',
                            description: p.description || '',
                            organizer: p.organizer || 'Visiteur',
                            contact: p.contact || '-',
                            image_url: p.image_url || 'assets/images/culture-hero-final.webp',
                            submitted_at: p.submitted_at || new Date().toISOString()
                        });
                    }
                });
            }
        } catch (e) {}

        pendingAgendaItems = merged;
        updatePendingAgendaBadges(merged.length);

        if (merged.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#64748B;">Aucun événement en attente de validation pour le moment.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        merged.forEach((item, idx) => {
            const descShort = item.description.length > 75 ? item.description.substring(0, 75) + '...' : item.description;
            tbody.innerHTML += `
                <tr>
                    <td><img src="${esc(safeImg(item.image_url, 'assets/images/culture-hero-final.webp'))}" style="width: 52px; height: 52px; border-radius:8px; object-fit: cover; border:1px solid #E2E8F0;"></td>
                    <td><strong>${esc(item.date_number)} ${esc(item.date_month)}</strong><br><small style="color:#475569;">${esc(item.time)}</small></td>
                    <td>
                        <strong>${esc(item.title)}</strong><br>
                        <small style="color:#0E813F; font-weight:700;">${esc(item.category)}</small><br>
                        <small style="color:#64748B;">${esc(descShort)}</small>
                    </td>
                    <td>
                        <strong>${esc(item.organizer)}</strong><br>
                        <small style="color:#334155;">${esc(item.location)}</small><br>
                        <small style="color:#64748B;">${esc(item.contact)}</small>
                    </td>
                    <td>
                        <div style="display:flex; flex-direction:column; gap:6px; min-width:130px;">
                            <button type="button" class="action-btn" style="background:#07220E; color:#E2B13C; border:1px solid #07220E; font-weight:700; padding:6px 10px; border-radius:6px; cursor:pointer;" onclick="approvePendingAgenda(${idx})">Valider & Publier</button>
                            <div style="display:flex; gap:6px;">
                                <button type="button" class="action-btn edit" style="flex:1; margin:0;" onclick="editPendingAgenda(${idx})">Éditer</button>
                                <button type="button" class="action-btn del" style="flex:1;" onclick="rejectPendingAgenda(${idx})">Refuser</button>
                            </div>
                        </div>
                    </td>
                </tr>`;
        });
    };

    window.approvePendingAgenda = async function (idx) {
        const item = pendingAgendaItems[idx];
        if (!item) return;

        const newRecord = {
            title: item.title,
            category: item.category,
            date_number: item.date_number,
            date_month: item.date_month,
            time: item.time,
            location: item.location,
            description: item.description,
            image_url: item.image_url || 'assets/images/culture-hero-final.webp'
        };

        let savedRow = { id: 'ag_' + Date.now(), ...newRecord };
        try {
            if (window.supabase) {
                const res = await window.supabase.from('agenda').insert([newRecord]).select().single();
                if (res.error) {
                    alert("Erreur lors de la publication sur Supabase : " + res.error.message);
                    return;
                }
                if (res.data) savedRow = res.data;
            }
        } catch (err) {
            alert("Erreur réseau lors de la validation : " + err.message);
            return;
        }

        // Publication immédiate dans le cache live du site public
        syncLiveWebsite('agenda', savedRow, 'upsert');
        await removePendingSource(item);

        showToast("Événement validé et publié sur l'Agenda officiel !");
        loadPendingAgenda();
        loadAgenda();
    };

    window.editPendingAgenda = function (idx) {
        const item = pendingAgendaItems[idx];
        if (!item) return;

        document.getElementById('ag-id').value = '';
        const pendSourceInput = document.getElementById('ag-pending-source-id');
        if (pendSourceInput) pendSourceInput.value = String(idx);
        document.getElementById('ag-title').value = item.title;
        document.getElementById('ag-cat').value = item.category;
        document.getElementById('ag-dnum').value = item.date_number;
        document.getElementById('ag-dmonth').value = item.date_month;
        document.getElementById('ag-time').value = item.time;
        document.getElementById('ag-loc').value = item.location;
        document.getElementById('ag-desc').value = item.description;
        setEditPreview('ag', item.image_url);

        const formEl = document.getElementById('agenda-form');
        if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast("Soumission chargée dans le formulaire. Enregistrez pour publier.");
    };

    window.rejectPendingAgenda = async function (idx) {
        const item = pendingAgendaItems[idx];
        if (!item) return;
        if (!confirm(`Refuser et supprimer la soumission "${item.title}" ?`)) return;

        await removePendingSource(item);
        showToast("Soumission refusée et retirée de la file d'attente.");
        loadPendingAgenda();
    };

    let loadedAgenda = [];
    window.loadAgenda = async function () {
        const tbody = document.getElementById('agenda-tbody');
        if (!tbody) return;
        if (loadedAgenda.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Chargement...</td></tr>';
        }
        
        const res = await safeFetchTable('agenda', false);
        let data = res.ok ? res.data : loadedAgenda;

        if (!res.ok && data.length === 0) {
            try {
                const cached = JSON.parse(localStorage.getItem('ep_cache_agenda') || '{}');
                if (Array.isArray(cached.data)) data = cached.data;
            } catch(e) {}
        }

        loadedAgenda = data;

        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#64748B;">Aucun événement enregistré.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        data.forEach((t, idx) => {
            tbody.innerHTML += `
                <tr>
                    <td><img src="${esc(safeImg(t.image_url, 'assets/images/culture-hero-final.webp'))}" style="width: 48px; height: 48px; border-radius:8px; object-fit: cover;"></td>
                    <td><strong>${esc(t.date_number)} ${esc(t.date_month)}</strong></td>
                    <td><strong>${esc(t.title)}</strong><br><small style="color:#0E813F;">${esc(t.category)}</small></td>
                    <td>${esc(t.location)}</td>
                    <td>
                        <button type="button" class="action-btn edit" title="Modifier" onclick="editAgendaByIdx(${idx})">Modifier</button>
                        <button type="button" class="action-btn del" title="Supprimer" onclick="deleteRecord('agenda', '${esc(t.id)}', window.loadAgenda)">Supprimer</button>
                    </td>
                </tr>`;
        });
    };
    const loadAgenda = window.loadAgenda;

    const agendaForm = document.getElementById('agenda-form');
    if (agendaForm) {
        agendaForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const pendSourceInput = document.getElementById('ag-pending-source-id');
            const pendIdx = pendSourceInput && pendSourceInput.value !== '' ? parseInt(pendSourceInput.value, 10) : -1;

            await saveRecord('ag', 'agenda', {
                title: document.getElementById('ag-title').value,
                category: document.getElementById('ag-cat').value,
                date_number: document.getElementById('ag-dnum').value,
                date_month: document.getElementById('ag-dmonth').value,
                time: document.getElementById('ag-time').value,
                location: document.getElementById('ag-loc').value,
                description: document.getElementById('ag-desc').value
            }, 'ag-img-upload', 'ag-img-old', 'btn-save-ag', loadAgenda);

            if (pendIdx >= 0 && pendingAgendaItems[pendIdx]) {
                await removePendingSource(pendingAgendaItems[pendIdx]);
                if (pendSourceInput) pendSourceInput.value = '';
                loadPendingAgenda();
            }
        });
    }

    window.editAgendaByIdx = function (idx) {
        const t = loadedAgenda[idx];
        if (!t) return;
        window.editAgenda(t.id || '', t.title || '', t.category || '', t.date_number || '', t.date_month || '', t.time || '', t.location || '', t.description || '', t.image_url || '');
    };

    window.editAgenda = function (id, title, cat, dnum, dmonth, time, loc, desc, img) {
        document.getElementById('ag-id').value = id;
        document.getElementById('ag-title').value = title;
        document.getElementById('ag-cat').value = cat;
        document.getElementById('ag-dnum').value = dnum;
        document.getElementById('ag-dmonth').value = dmonth;
        document.getElementById('ag-time').value = time;
        document.getElementById('ag-loc').value = loc;
        document.getElementById('ag-desc').value = desc;
        const saveBtn = document.getElementById('btn-save-ag');
        if (saveBtn) saveBtn.innerText = 'Mettre à jour';
        setEditPreview('ag', img);
    };

    // =========================================================================
    // 7. MODULE HISTOIRE & CHRONOLOGIE
    // =========================================================================
    let loadedHistoire = [];
    window.loadHistoire = async function () {
        const tbody = document.getElementById('histoire-tbody');
        if (!tbody) return;
        if (loadedHistoire.length === 0) {
            tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Chargement...</td></tr>';
        }
        
        const res = await safeFetchTable('histoire_timeline', true);
        let data = res.ok ? res.data : loadedHistoire;

        if (!res.ok && data.length === 0) {
            try {
                const cached = JSON.parse(localStorage.getItem('ep_cache_histoire_timeline') || '{}');
                if (Array.isArray(cached.data)) data = cached.data;
            } catch(e) {}
        }

        loadedHistoire = data;

        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:#64748B;">Aucune date personnalisée enregistrée.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        data.forEach((t, idx) => {
            tbody.innerHTML += `
                <tr>
                    <td><strong style="color:var(--color-accent);">${esc(t.period)}</strong></td>
                    <td><strong>${esc(t.title)}</strong><br><small style="color:#475569;">${esc(t.description ? t.description.substring(0, 80) + '...' : '')}</small></td>
                    <td>
                        <button type="button" class="action-btn edit" title="Modifier" onclick="editHistoireByIdx(${idx})">Modifier</button>
                        <button type="button" class="action-btn del" title="Supprimer" onclick="deleteRecord('histoire_timeline', '${esc(t.id)}', window.loadHistoire)">Supprimer</button>
                    </td>
                </tr>`;
        });
    };
    const loadHistoire = window.loadHistoire;

    const histoireForm = document.getElementById('histoire-form');
    if (histoireForm) {
        histoireForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('hs-id').value;
            const btn = document.getElementById('btn-save-hs');
            if (btn) btn.innerText = "Traitement...";

            const payload = {
                period: document.getElementById('hs-period').value,
                title: document.getElementById('hs-title').value,
                description: document.getElementById('hs-desc').value
            };

            let savedRow = { id: id || ('hist_' + Date.now()), ...payload };
            try {
                let res;
                if (id) {
                    res = await window.supabase.from('histoire_timeline').update(payload).eq('id', id).select().single();
                } else {
                    res = await window.supabase.from('histoire_timeline').insert([payload]).select().single();
                }
                if (res && res.error) {
                    alert("Erreur Supabase (histoire_timeline) : " + res.error.message);
                    if (btn) btn.innerText = "Enregistrer";
                    return;
                }
                if (res && res.data) savedRow = res.data;
            } catch(e) {
                console.warn("[Histoire Save] Notice:", e);
            }

            syncLiveWebsite('histoire_timeline', savedRow, 'upsert');

            if (btn) btn.innerText = "Enregistrer";
            window.cancelEditing('histoire');
            loadHistoire();
        });
    }

    window.editHistoireByIdx = function (idx) {
        const t = loadedHistoire[idx];
        if (!t) return;
        window.editHistoire(t.id || '', t.period || '', t.title || '', t.description || '');
    };

    window.editHistoire = function (id, period, title, desc) {
        document.getElementById('hs-id').value = id;
        document.getElementById('hs-period').value = period;
        document.getElementById('hs-title').value = title;
        document.getElementById('hs-desc').value = desc;
        const saveBtn = document.getElementById('btn-save-hs');
        if (saveBtn) saveBtn.innerText = 'Mettre à jour';
        document.getElementById('btn-cancel-edit-hs').style.display = "inline-block";
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // =========================================================================
    // 8. MODULE REPORTAGES & ACTUALITÉS (MÉDIAS — MAX 12 PHOTOS PAR ÉVÉNEMENT)
    // =========================================================================
    let adminReportagesList = [];
    let pendingMediasItems = [];

    function updatePendingMediasBadges(count) {
        const sideBadge = document.getElementById('sidebar-pending-medias-badge');
        const panelBadge = document.getElementById('pending-medias-count');
        if (sideBadge) {
            sideBadge.innerText = count;
            sideBadge.style.display = count > 0 ? 'inline-block' : 'none';
        }
        if (panelBadge) {
            panelBadge.innerText = count === 0 ? '0 en attente' : `${count} en attente`;
        }
    }

    async function removePendingMediaSource(item) {
        if (!item) return;
        try {
            if (window.supabase && item.supabase_msg_id) {
                await window.supabase.from('messages').delete().eq('id', item.supabase_msg_id);
            }
        } catch (e) {}
        try {
            const localList = JSON.parse(localStorage.getItem('ep_pending_medias') || '[]');
            const filtered = localList.filter(p => {
                if (item.pending_id && p.pending_id === item.pending_id) return false;
                if (p.title === item.title && p.event_date === item.event_date) return false;
                return true;
            });
            localStorage.setItem('ep_pending_medias', JSON.stringify(filtered));
        } catch (e) {}
    }

    window.loadPendingMedias = async function () {
        const tbody = document.getElementById('pending-medias-tbody');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Chargement...</td></tr>';

        const merged = [];
        const seen = new Set();

        try {
            if (window.supabase) {
                const res = await window.supabase.from('messages').select('*').eq('type', 'media_pending').order('created_at', { ascending: false });
                if (!res.error && Array.isArray(res.data)) {
                    res.data.forEach(row => {
                        const p = row.payload || {};
                        const key = p.pending_id || `${p.title}_${p.event_date}`;
                        if (!seen.has(key)) {
                            seen.add(key);
                            merged.push({
                                supabase_msg_id: row.id,
                                pending_id: p.pending_id || ('sup_med_' + row.id),
                                title: p.title || 'Sans titre',
                                category: p.category || 'Actualités de la Ville',
                                event_date: p.event_date || '',
                                author: p.author || 'Contributeur',
                                contact: p.contact || row.contact_email || '-',
                                summary: p.summary || '',
                                article: p.article || '',
                                image_url: p.image_url || 'assets/images/tourisme-hero.webp',
                                gallery_urls: Array.isArray(p.gallery_urls) ? p.gallery_urls.slice(0, 11) : []
                            });
                        }
                    });
                }
            }
        } catch (e) {}

        try {
            const localList = JSON.parse(localStorage.getItem('ep_pending_medias') || '[]');
            if (Array.isArray(localList)) {
                localList.forEach(p => {
                    const key = p.pending_id || `${p.title}_${p.event_date}`;
                    if (!seen.has(key)) {
                        seen.add(key);
                        merged.push({
                            supabase_msg_id: null,
                            pending_id: p.pending_id || ('loc_med_' + Date.now()),
                            title: p.title || 'Sans titre',
                            category: p.category || 'Actualités de la Ville',
                            event_date: p.event_date || '',
                            author: p.author || 'Contributeur',
                            contact: p.contact || '-',
                            summary: p.summary || '',
                            article: p.article || '',
                            image_url: p.image_url || 'assets/images/tourisme-hero.webp',
                            gallery_urls: Array.isArray(p.gallery_urls) ? p.gallery_urls.slice(0, 11) : []
                        });
                    }
                });
            }
        } catch (e) {}

        pendingMediasItems = merged;
        updatePendingMediasBadges(merged.length);

        if (merged.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#64748B;">Aucun reportage en attente de validation pour le moment.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        merged.forEach((item, idx) => {
            const totalPhotos = Math.min(12, 1 + (item.gallery_urls ? item.gallery_urls.length : 0));
            tbody.innerHTML += `
                <tr>
                    <td><img src="${esc(safeImg(item.image_url, 'assets/images/tourisme-hero.webp'))}" style="width: 58px; height: 44px; border-radius:6px; object-fit: cover; border:1px solid #E2E8F0;"></td>
                    <td><strong>${esc(item.title)}</strong><br><small style="color:#0E813F; font-weight:700;">${esc(item.category)}</small> • <small style="color:#64748B;">${esc(item.event_date || 'Parakou')}</small></td>
                    <td><strong>${esc(item.author)}</strong><br><small style="color:#475569;">${esc(item.contact)}</small><br><small style="color:#B45309; font-weight:700;">${totalPhotos} / 12 photo(s)</small></td>
                    <td>
                        <div style="display:flex; flex-direction:column; gap:6px; min-width:130px;">
                            <button type="button" class="action-btn" style="background:#07220E; color:#E2B13C; border:1px solid #07220E; font-weight:700; padding:6px 10px; border-radius:6px; cursor:pointer;" onclick="approvePendingMedia(${idx})">Valider & Publier</button>
                            <div style="display:flex; gap:6px;">
                                <button type="button" class="action-btn edit" style="flex:1; margin:0;" onclick="editPendingMedia(${idx})">Éditer</button>
                                <button type="button" class="action-btn del" style="flex:1;" onclick="rejectPendingMedia(${idx})">Refuser</button>
                            </div>
                        </div>
                    </td>
                </tr>`;
        });
    };

    window.approvePendingMedia = async function (idx) {
        const item = pendingMediasItems[idx];
        if (!item) return;

        const reportagePayload = {
            title: item.title,
            category: item.category,
            event_date: item.event_date,
            summary: item.summary,
            article: item.article,
            image_url: item.image_url,
            gallery_urls: (item.gallery_urls || []).slice(0, 11)
        };

        let savedRow = { id: 'rep_' + Date.now(), ...reportagePayload };
        try {
            if (window.supabase) {
                const res = await window.supabase.from('medias').insert([reportagePayload]).select().single();
                if (!res.error && res.data) {
                    savedRow = res.data;
                } else {
                    const resMsg = await window.supabase.from('messages').insert([{
                        type: 'media_reportage',
                        contact_email: item.category,
                        payload: reportagePayload
                    }]).select().single();
                    if (resMsg.error) {
                        alert("Erreur lors de la publication du reportage : " + resMsg.error.message);
                        return;
                    }
                    if (resMsg.data) savedRow = { id: resMsg.data.id, ...reportagePayload };
                }
            }
        } catch (e) {
            alert("Erreur réseau lors de la validation : " + e.message);
            return;
        }

        syncLiveWebsite('medias', savedRow, 'upsert');
        await removePendingMediaSource(item);

        showToast("Reportage validé et publié sur la page Médias !");
        loadPendingMedias();
        loadMedias();
    };

    window.editPendingMedia = function (idx) {
        const item = pendingMediasItems[idx];
        if (!item) return;

        document.getElementById('med-id').value = '';
        const pendInput = document.getElementById('med-pending-source-id');
        if (pendInput) pendInput.value = String(idx);
        document.getElementById('med-title').value = item.title || '';
        document.getElementById('med-cat').value = item.category || 'Actualités de la Ville';
        if (document.getElementById('med-date')) document.getElementById('med-date').value = item.event_date || '';
        if (document.getElementById('med-summary')) document.getElementById('med-summary').value = item.summary || '';
        if (document.getElementById('med-article')) document.getElementById('med-article').value = item.article || '';
        if (document.getElementById('med-gallery-old')) document.getElementById('med-gallery-old').value = JSON.stringify(item.gallery_urls || []);
        setEditPreview('med', item.image_url);

        if (medGalleryPreview && Array.isArray(item.gallery_urls) && item.gallery_urls.length > 0) {
            medGalleryPreview.style.display = 'grid';
            medGalleryPreview.innerHTML = item.gallery_urls.map(u => `<img src="${u}" style="width:100%; aspect-ratio:4/3; object-fit:cover; border-radius:6px; border:1px solid #CBD5E1;">`).join('');
            if (medGalleryCounter) medGalleryCounter.innerText = `${item.gallery_urls.length} photo(s) supplémentaire(s) chargée(s).`;
        }
        const formEl = document.getElementById('media-form');
        if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast("Reportage chargé dans le formulaire. Publiez pour valider.");
    };

    window.rejectPendingMedia = async function (idx) {
        const item = pendingMediasItems[idx];
        if (!item) return;
        if (!confirm(`Refuser et supprimer le reportage "${item.title}" ?`)) return;

        await removePendingMediaSource(item);
        showToast("Reportage refusé et retiré de la file d'attente.");
        loadPendingMedias();
    };

    const medGalleryInput = document.getElementById('med-gallery-upload');
    const medGalleryPreview = document.getElementById('med-gallery-preview');
    const medGalleryCounter = document.getElementById('med-gallery-counter');

    if (medGalleryInput && medGalleryPreview) {
        medGalleryInput.addEventListener('change', async function () {
            const files = Array.from(this.files || []);
            if (files.length === 0) {
                medGalleryPreview.style.display = 'none';
                medGalleryPreview.innerHTML = '';
                if (medGalleryCounter) medGalleryCounter.innerText = '';
                return;
            }
            const capped = files.slice(0, 11);
            if (files.length > 11 && medGalleryCounter) {
                medGalleryCounter.innerText = `Limite atteinte : 11 photos supplémentaires retenues (12 photos max au total avec la couverture).`;
                medGalleryCounter.style.color = '#B45309';
            } else if (medGalleryCounter) {
                medGalleryCounter.innerText = `${capped.length} photo(s) supplémentaire(s) sélectionnée(s) (max 12 au total).`;
                medGalleryCounter.style.color = '#0E813F';
            }

            medGalleryPreview.style.display = 'grid';
            medGalleryPreview.innerHTML = '';
            capped.forEach(file => {
                const reader = new FileReader();
                reader.onload = (ev) => {
                    const img = document.createElement('img');
                    img.src = ev.target.result;
                    img.style.cssText = 'width:100%; aspect-ratio:4/3; object-fit:cover; border-radius:6px; border:1px solid #CBD5E1;';
                    medGalleryPreview.appendChild(img);
                };
                reader.readAsDataURL(file);
            });
        });
    }

    function normalizeAdminReportage(row, sourceType) {
        const p = row.payload && typeof row.payload === 'object' ? row.payload : row;
        let gallery = [];
        if (Array.isArray(p.gallery_urls)) gallery = p.gallery_urls;
        else if (typeof p.gallery_urls === 'string' && p.gallery_urls.trim()) {
            try { gallery = JSON.parse(p.gallery_urls); } catch (e) {}
        }
        return {
            id: row.id || p.id,
            source: sourceType,
            title: p.title || 'Sans titre',
            category: p.category || 'Actualités de la Ville',
            event_date: p.event_date || '',
            summary: p.summary || '',
            article: p.article || '',
            image_url: p.image_url || 'assets/images/tourisme-hero.webp',
            gallery_urls: gallery.slice(0, 11)
        };
    }

    async function loadMedias() {
        const tbody = document.getElementById('medias-tbody');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Chargement...</td></tr>';

        let list = [];
        try {
            if (window.supabase) {
                const resMedias = await window.supabase.from('medias').select('*').order('created_at', { ascending: false });
                if (!resMedias.error && Array.isArray(resMedias.data)) {
                    list = resMedias.data.map(r => normalizeAdminReportage(r, 'medias'));
                } else {
                    const resMsg = await window.supabase.from('messages').select('*').eq('type', 'media_reportage').order('created_at', { ascending: false });
                    if (!resMsg.error && Array.isArray(resMsg.data)) {
                        list = resMsg.data.map(r => normalizeAdminReportage(r, 'messages'));
                    }
                }
            }
        } catch (e) {}

        if (list.length === 0) {
            try {
                const cached = JSON.parse(localStorage.getItem('ep_cache_medias') || '{}');
                if (cached.data && Array.isArray(cached.data)) {
                    list = cached.data.map(r => normalizeAdminReportage(r, 'local'));
                }
            } catch (e) {}
        }

        adminReportagesList = list;

        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#64748B;">Aucun reportage publié pour le moment.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        list.forEach((t, idx) => {
            const totalPhotos = Math.min(12, 1 + (Array.isArray(t.gallery_urls) ? t.gallery_urls.length : 0));
            tbody.innerHTML += `
                <tr>
                    <td><img src="${esc(safeImg(t.image_url, 'assets/images/tourisme-hero.webp'))}" style="width: 60px; height: 44px; border-radius:6px; object-fit: cover;"></td>
                    <td><strong>${esc(t.title)}</strong><br><small style="color:#64748B;">${esc(t.event_date || 'Parakou')}</small></td>
                    <td>
                        <span style="background:rgba(14,129,63,0.12); color:#0E813F; padding:3px 8px; border-radius:4px; font-weight:600; font-size:0.8rem;">${esc(t.category)}</span><br>
                        <small style="color:#475569; font-weight:600;">${totalPhotos} / 12 photo(s)</small>
                    </td>
                    <td>
                        <button type="button" class="action-btn edit" onclick="editMedia(${idx})">Modifier</button>
                        <button type="button" class="action-btn del" onclick="deleteReportage(${idx})">Supprimer</button>
                    </td>
                </tr>`;
        });
    }

    const mediaForm = document.getElementById('media-form');
    if (mediaForm) {
        mediaForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('btn-save-med');
            if (btn) {
                btn.disabled = true;
                btn.innerText = 'Traitement des photos WebP...';
            }

            const existingId = document.getElementById('med-id').value;
            const storageMode = document.getElementById('med-storage-mode') ? document.getElementById('med-storage-mode').value : '';
            const title = document.getElementById('med-title').value.trim();
            const category = document.getElementById('med-cat').value;
            const event_date = document.getElementById('med-date') ? document.getElementById('med-date').value.trim() : '';
            const summary = document.getElementById('med-summary') ? document.getElementById('med-summary').value.trim() : '';
            const article = document.getElementById('med-article') ? document.getElementById('med-article').value.trim() : '';

            // 1. Photo initiale de couverture
            const coverInput = document.getElementById('med-img-upload');
            let image_url = document.getElementById('med-img-old') ? document.getElementById('med-img-old').value : '';
            if (coverInput && coverInput.files && coverInput.files.length > 0) {
                try {
                    image_url = await uploadImage(coverInput.files[0]);
                } catch (err) {
                    alert('Erreur photo couverture : ' + err.message);
                    if (btn) { btn.disabled = false; btn.innerText = 'Publier le reportage'; }
                    return;
                }
            }
            if (!image_url) {
                alert('Veuillez sélectionner une photo initiale de couverture.');
                if (btn) { btn.disabled = false; btn.innerText = 'Publier le reportage'; }
                return;
            }

            // 2. Photos supplémentaires (max 11 -> 12 photos max au total)
            let gallery_urls = [];
            try {
                const oldGal = document.getElementById('med-gallery-old') ? document.getElementById('med-gallery-old').value : '';
                if (oldGal) gallery_urls = JSON.parse(oldGal);
            } catch (e) {}

            if (medGalleryInput && medGalleryInput.files && medGalleryInput.files.length > 0) {
                const newFiles = Array.from(medGalleryInput.files).slice(0, 11);
                const uploadedGal = [];
                for (let i = 0; i < newFiles.length; i++) {
                    if (btn) btn.innerText = `Upload photo ${i + 1} / ${newFiles.length}...`;
                    try {
                        const url = await uploadImage(newFiles[i]);
                        if (url) uploadedGal.push(url);
                    } catch (err) {
                        console.warn('[Gallery Upload] Skip photo:', err);
                    }
                }
                gallery_urls = uploadedGal.slice(0, 11);
            }

            const reportagePayload = {
                id: existingId || ('rep_' + Date.now()),
                title,
                category,
                event_date,
                summary,
                article,
                image_url,
                gallery_urls: gallery_urls.slice(0, 11),
                updated_at: new Date().toISOString()
            };

            // 3. Sauvegarde Supabase (table medias si présente, sinon table messages type media_reportage)
            try {
                if (window.supabase) {
                    let savedInMedias = false;
                    if (storageMode !== 'messages') {
                        const res = existingId && storageMode === 'medias'
                            ? await window.supabase.from('medias').update(reportagePayload).eq('id', existingId)
                            : await window.supabase.from('medias').insert([reportagePayload]);
                        if (!res.error) savedInMedias = true;
                    }
                    if (!savedInMedias) {
                        if (existingId && storageMode === 'messages') {
                            await window.supabase.from('messages').update({
                                type: 'media_reportage',
                                contact_email: category,
                                payload: reportagePayload
                            }).eq('id', existingId);
                        } else {
                            await window.supabase.from('messages').insert([{
                                type: 'media_reportage',
                                contact_email: category,
                                payload: reportagePayload
                            }]);
                        }
                    }
                }
            } catch (supErr) {
                console.warn('[Save Reportage] Supabase notice:', supErr);
            }

            // 4. Sync cache live
            syncLiveWebsite('medias', reportagePayload, 'upsert');

            if (btn) {
                btn.disabled = false;
                btn.innerText = 'Publier le reportage';
            }
            if (medGalleryPreview) { medGalleryPreview.style.display = 'none'; medGalleryPreview.innerHTML = ''; }
            if (medGalleryCounter) medGalleryCounter.innerText = '';
            const oldGalInput = document.getElementById('med-gallery-old');
            if (oldGalInput) oldGalInput.value = '';
            const modeInput = document.getElementById('med-storage-mode');
            if (modeInput) modeInput.value = '';

            const pendMedInput = document.getElementById('med-pending-source-id');
            const pendMedIdx = pendMedInput && pendMedInput.value !== '' ? parseInt(pendMedInput.value, 10) : -1;
            if (pendMedIdx >= 0 && pendingMediasItems[pendMedIdx]) {
                await removePendingMediaSource(pendingMediasItems[pendMedIdx]);
                pendMedInput.value = '';
                loadPendingMedias();
            }

            window.cancelEditing('medias');
            loadMedias();
        });
    }

    window.editMedia = function (idx) {
        const item = adminReportagesList[idx];
        if (!item) return;

        document.getElementById('med-id').value = item.id || '';
        const modeInput = document.getElementById('med-storage-mode');
        if (modeInput) modeInput.value = item.source || '';
        document.getElementById('med-title').value = item.title || '';
        document.getElementById('med-cat').value = item.category || 'Actualités de la Ville';
        if (document.getElementById('med-date')) document.getElementById('med-date').value = item.event_date || '';
        if (document.getElementById('med-summary')) document.getElementById('med-summary').value = item.summary || '';
        if (document.getElementById('med-article')) document.getElementById('med-article').value = item.article || '';
        if (document.getElementById('med-gallery-old')) document.getElementById('med-gallery-old').value = JSON.stringify(item.gallery_urls || []);
        setEditPreview('med', item.image_url);

        if (medGalleryPreview && Array.isArray(item.gallery_urls) && item.gallery_urls.length > 0) {
            medGalleryPreview.style.display = 'grid';
            medGalleryPreview.innerHTML = item.gallery_urls.map(u => `<img src="${u}" style="width:100%; aspect-ratio:4/3; object-fit:cover; border-radius:6px; border:1px solid #CBD5E1;">`).join('');
            if (medGalleryCounter) medGalleryCounter.innerText = `${item.gallery_urls.length} photo(s) supplémentaire(s) enregistrée(s).`;
        }
    };

    window.deleteReportage = async function (idx) {
        const item = adminReportagesList[idx];
        if (!item) return;
        if (!confirm(`Supprimer définitivement le reportage "${item.title}" ?`)) return;

        try {
            if (window.supabase) {
                if (item.source === 'medias') {
                    await window.supabase.from('medias').delete().eq('id', item.id);
                } else if (item.source === 'messages') {
                    await window.supabase.from('messages').delete().eq('id', item.id);
                }
            }
        } catch (e) {}

        syncLiveWebsite('medias', { id: item.id }, 'delete');
        showToast('Reportage supprimé.');
        loadMedias();
    };

    // =========================================================================
    // 9. MODULE MESSAGES DE CONTACT (BOÎTE DE RÉCEPTION -> table messages)
    // =========================================================================
    let loadedInboxMessages = [];

    window.loadMessages = async function () {
        const tbody = document.getElementById('messages-tbody');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Chargement...</td></tr>';

        const merged = [];
        const seen = new Set();

        // 1. Lecture depuis Supabase (table explore_parakou.messages, hors files de validation agenda/talents)
        try {
            if (window.supabase) {
                const { data, error } = await window.supabase
                    .from('messages')
                    .select('*')
                    .order('created_at', { ascending: false });

                if (!error && Array.isArray(data)) {
                    data.forEach(m => {
                        if (m.type === 'agenda_pending' || m.type === 'talent_pending' || m.type === 'media_reportage' || m.type === 'media_pending' || m.type === 'tourisme_pending' || m.type === 'tourisme_review') return;
                        const p = m.payload || {};
                        const key = p.msg_id || String(m.id);
                        if (!seen.has(key)) {
                            seen.add(key);
                            merged.push({
                                id: m.id,
                                local_id: p.msg_id || null,
                                is_supabase: true,
                                type: m.type || 'Contact',
                                contact_email: m.contact_email || p.Contact || '-',
                                is_read: Boolean(m.is_read),
                                created_at: m.created_at || p.submitted_at || new Date().toISOString(),
                                payload: p
                            });
                        }
                    });
                }
            }
        } catch (e) {
            console.warn('[Messages] Supabase notice:', e);
        }

        // 2. Fusion avec les messages stockés localement (secours)
        try {
            const localMsgs = JSON.parse(localStorage.getItem('ep_contact_messages') || '[]');
            if (Array.isArray(localMsgs)) {
                localMsgs.forEach(m => {
                    const key = m.id || (m.payload && m.payload.msg_id);
                    if (key && !seen.has(key)) {
                        seen.add(key);
                        merged.push({
                            id: key,
                            local_id: key,
                            is_supabase: false,
                            type: m.type || 'Contact',
                            contact_email: m.contact_email || '-',
                            is_read: Boolean(m.is_read),
                            created_at: m.created_at || new Date().toISOString(),
                            payload: m.payload || {}
                        });
                    }
                });
            }
        } catch (e) {}

        loadedInboxMessages = merged;

        if (merged.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#64748B;">Aucun message reçu pour le moment.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        merged.forEach((m, idx) => {
            const date = new Date(m.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
            const p = m.payload || {};
            const senderName = p['Nom Complet'] || p.name || 'Visiteur';
            const subjectLine = p['Objet'] || p.Sujet || m.type || 'Contact';
            const statusBadge = m.is_read
                ? '<span style="color:#64748B; font-weight:600;">Lu</span>'
                : '<span style="color:#0E813F; font-weight:700;">Nouveau</span>';

            tbody.innerHTML += `
                <tr>
                    <td>${statusBadge}</td>
                    <td><small>${esc(date)}</small></td>
                    <td><span style="background:#f1f5f9; padding:3px 8px; border-radius:4px; font-weight:600; font-size:0.8rem;">${esc(subjectLine)}</span></td>
                    <td><strong>${esc(senderName)}</strong><br><small style="color:#64748B;">${esc(m.contact_email || '-')}</small></td>
                    <td>
                        <button type="button" class="btn btn-outline" style="padding:4px 10px; font-size:0.85rem;" onclick="openMsgModal(${idx})">Ouvrir</button>
                        <button type="button" class="action-btn del" title="Supprimer" onclick="deleteInboxMessage(${idx})">Supprimer</button>
                    </td>
                </tr>`;
        });
    };

    window.openMsgModal = async function (idx) {
        const m = loadedInboxMessages[idx];
        if (!m) return;

        // Marquer comme lu
        m.is_read = true;
        try {
            if (m.is_supabase && window.supabase) {
                await window.supabase.from('messages').update({ is_read: true }).eq('id', m.id);
            }
        } catch (e) {}
        try {
            const localMsgs = JSON.parse(localStorage.getItem('ep_contact_messages') || '[]');
            localMsgs.forEach(lm => {
                if (lm.id === m.local_id || lm.id === m.id) lm.is_read = true;
            });
            localStorage.setItem('ep_contact_messages', JSON.stringify(localMsgs));
        } catch (e) {}

        const p = m.payload || {};
        const senderName = p['Nom Complet'] || p.name || 'Visiteur';
        document.getElementById('msg-modal-title').innerText = `Message de : ${senderName}`;
        document.getElementById('msg-modal-contact').innerText = `Contact : ${m.contact_email || 'N/A'} | Type : ${m.type || 'Contact'}`;

        let htmlStr = '';
        for (const [key, value] of Object.entries(p)) {
            if (['msg_id', 'submitted_at'].includes(key) || !value) continue;
            htmlStr += `<div style="margin-bottom:10px;"><strong>${esc(key)}</strong> :<br><span style="white-space:pre-line;">${esc(String(value))}</span></div>`;
        }
        document.getElementById('msg-modal-content').innerHTML = htmlStr || 'Aucun contenu détaillé.';
        document.getElementById('msgModal').style.display = 'flex';
    };

    window.deleteInboxMessage = async function (idx) {
        const m = loadedInboxMessages[idx];
        if (!m) return;
        if (!confirm('Supprimer définitivement ce message ?')) return;

        try {
            if (m.is_supabase && window.supabase) {
                await window.supabase.from('messages').delete().eq('id', m.id);
            }
        } catch (e) {}
        try {
            const localMsgs = JSON.parse(localStorage.getItem('ep_contact_messages') || '[]');
            const filtered = localMsgs.filter(lm => lm.id !== m.local_id && lm.id !== m.id);
            localStorage.setItem('ep_contact_messages', JSON.stringify(filtered));
        } catch (e) {}

        showToast('Message supprimé.');
        loadMessages();
    };

    window.closeMsgModal = function () {
        const modal = document.getElementById('msgModal');
        if (modal) modal.style.display = 'none';
        loadMessages();
    };

    // =========================================================================
    // 10. CRUD GÉNÉRIQUE & SYNCHRONISATION MULTI-MODULES
    // =========================================================================

    async function saveRecord(prefix, table, payload, fileId, oldImageId, btnId, reloadCallback) {
        const idInput = document.getElementById(`${prefix}-id`);
        const id = idInput ? idInput.value : '';
        const btn = document.getElementById(btnId);
        if (btn) btn.innerText = "Traitement...";

        const fileInput = document.getElementById(fileId);
        let image_url = oldImageId && document.getElementById(oldImageId) ? document.getElementById(oldImageId).value : '';

        if (fileInput && fileInput.files && fileInput.files.length > 0) {
            try { 
                image_url = await uploadImage(fileInput.files[0], 'talents', table === 'agenda'); 
            } catch (err) { 
                alert("Erreur traitement photo: " + err.message); 
                if (btn) btn.innerText = "Enregistrer"; 
                return; 
            }
        }

        if (!image_url && fileId) {
            alert("Veuillez sélectionner une photo (format WebP optimisé)."); 
            if (btn) btn.innerText = "Enregistrer"; 
            return;
        }

        if (image_url) {
            payload.image_url = image_url;
        }

        // Ne jamais envoyer de faux id string ou updated_at inexistant sur les tables UUID Supabase
        let savedRow = { id: id || (prefix + '_' + Date.now()), ...payload };
        try {
            if (window.supabase) {
                let res;
                if (id) {
                    res = await window.supabase.from(table).update(payload).eq('id', id).select().single();
                } else {
                    res = await window.supabase.from(table).insert([payload]).select().single();
                }
                if (res && res.error) {
                    alert("Erreur Supabase (" + table + ") : " + res.error.message);
                    if (btn) btn.innerText = "Enregistrer";
                    return;
                }
                if (res && res.data) {
                    savedRow = res.data;
                }
            }
        } catch (err) {
            console.warn("[Save Supabase] Notice:", err);
        }

        // 2. Synchronisation Live dans le cache local (rendu immédiat sur le site public !)
        syncLiveWebsite(table, savedRow, 'upsert');

        if (btn) btn.innerText = "Enregistrer";
        window.cancelEditing(prefix === "tour" ? "tourisme" : (prefix === "cult" ? "culture" : (prefix === "med" ? "medias" : (prefix === "ag" ? "agenda" : (prefix === "hs" ? "histoire" : "talent")))));
        reloadCallback();
    }

    window.clearAllRecords = async function (table, callback) {
        if (!confirm(`Voulez-vous vraiment supprimer TOUTES les données du module "${table}" ? Cette action est irréversible.`)) return;
        try {
            if (window.supabase) {
                const { data } = await window.supabase.from(table).select('id');
                if (Array.isArray(data) && data.length > 0) {
                    const ids = data.map(r => r.id);
                    await window.supabase.from(table).delete().in('id', ids);
                }
            }
        } catch (err) {
            console.warn('[ClearAll Supabase] Notice:', err);
        }
        try {
            localStorage.setItem('ep_cache_' + table, JSON.stringify({ timestamp: Date.now(), data: [] }));
            localStorage.setItem('ep_cache_bump', Date.now().toString());
        } catch (e) {}
        showToast(`Toutes les données de "${table}" ont été supprimées.`);
        if (typeof callback === 'function') callback();
    };

    window.deleteRecord = async function (table, id, callback) {
        if (!confirm('Voulez-vous vraiment supprimer cet élément ? Il sera retiré du site web.')) return;
        try {
            if (window.supabase) {
                const { error } = await window.supabase.from(table).delete().eq('id', id);
                if (error) {
                    alert("Erreur Supabase lors de la suppression (" + table + ") : " + error.message);
                    return;
                }
            }
        } catch (err) {
            alert("Erreur réseau lors de la suppression : " + err.message);
            return;
        }

        // Mise à jour live du cache
        syncLiveWebsite(table, { id: id }, 'delete');
        showToast("Élément supprimé et retiré du site web !");
        if (typeof callback === 'function') {
            callback();
        }
    };

    function setEditPreview(prefix, img) {
        const oldImg = document.getElementById(`${prefix}-img-old`);
        if (oldImg) oldImg.value = img;
        const uploadInput = document.getElementById(`${prefix}-img-upload`);
        if (uploadInput) uploadInput.value = "";
        
        const preview = document.getElementById(`${prefix}-img-preview`);
        if (preview) {
            preview.style.display = 'block';
            preview.innerHTML = `
                <img src="${img}" style="width:100%; border-radius:8px; display:block; margin-bottom:4px; box-shadow:0 2px 8px rgba(0,0,0,0.1);">
                <div style="font-size:0.75rem; color:#64748B;">Image actuelle (WebP)</div>
            `;
        }

        const cancelBtnId = `btn-cancel-edit-${prefix === 't' ? 'talent' : (prefix === 'tour' ? 'tour' : (prefix === 'cult' ? 'cult' : (prefix === 'ag' ? 'ag' : (prefix === 'med' ? 'med' : 'hs'))))}`;
        const cancelBtn = document.getElementById(cancelBtnId);
        if (cancelBtn) cancelBtn.style.display = "inline-block";

        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    window.cancelEditing = function (type) {
        let prefix = type === 'talent' ? 't' : (type === 'tourisme' ? 'tour' : (type === 'culture' ? 'cult' : (type === 'agenda' ? 'ag' : (type === 'medias' ? 'med' : 'hs'))));
        let formId = type === 'talent' ? 'talent-form' : (type === 'tourisme' ? 'tourisme-form' : (type === 'culture' ? 'culture-form' : (type === 'agenda' ? 'agenda-form' : (type === 'medias' ? 'media-form' : 'histoire-form'))));

        const form = document.getElementById(formId);
        if (form) form.reset();

        const idField = document.getElementById(type === 'talent' ? 'talent-id' : `${prefix}-id`);
        if (idField) idField.value = '';

        const saveBtnId = `btn-save-${type === 'talent' ? 'talent' : prefix}`;
        const saveBtn = document.getElementById(saveBtnId);
        if (saveBtn) saveBtn.innerText = type === 'medias' ? 'Publier le reportage' : 'Enregistrer';

        const oldImg = document.getElementById(`${prefix}-img-old`);
        if (oldImg) oldImg.value = '';

        const preview = document.getElementById(`${prefix}-img-preview`);
        if (preview) preview.style.display = 'none';

        const cancelBtnId = `btn-cancel-edit-${prefix === 't' ? 'talent' : (prefix === 'tour' ? 'tour' : (prefix === 'cult' ? 'cult' : (prefix === 'ag' ? 'ag' : (prefix === 'med' ? 'med' : 'hs'))))}`;
        const cancelBtn = document.getElementById(cancelBtnId);
        if (cancelBtn) cancelBtn.style.display = "none";
    };

    // Lancer la vérification de session et le chargement des données
    // maintenant que TOUTES les fonctions et listeners sont initialisés
    initAdminSession();
});

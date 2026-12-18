/**
 * Explore Parakou - Moteur de Navigation, Cache & Expérience Mobile Ultra-Fluide
 */

// 1. Initialisation Service Worker pour le cache instantané
if ('serviceWorker' in navigator && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(() => {})
            .catch(() => {});
    });
}

// 2. Préchargement proactif en mémoire (In-Memory Page Cache)
const pageMemoryCache = new Set();

function prefetchPage(url) {
    if (!url || pageMemoryCache.has(url)) return;
    if (url.startsWith('#') || url.startsWith('mailto:') || url.startsWith('tel:') || url.startsWith('javascript:')) return;
    if (url.includes('admin.html') || url.includes('restaurer.html')) return;
    if (url.includes('://') && !url.startsWith(window.location.origin)) return;

    pageMemoryCache.add(url);
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = url;
    document.head.appendChild(link);
}

// Préchargement proactif dès le chargement initial
window.addEventListener('DOMContentLoaded', () => {
    const corePages = [
        'index.html',
        'histoire.html',
        'tourisme.html',
        'culture.html',
        'talents.html',
        'agenda.html',
        'investir.html',
        'medias.html',
        'contact.html'
    ];
    corePages.forEach((p) => {
        try {
            const fullUrl = new URL(p, window.location.href).href;
            prefetchPage(fullUrl);
        } catch (e) {}
    });
});

// Préchargement immédiat au survol / touchstart
document.addEventListener('mouseover', (e) => {
    const anchor = e.target.closest('a');
    if (anchor && anchor.href && anchor.origin === window.location.origin) {
        prefetchPage(anchor.href);
    }
}, { passive: true });

document.addEventListener('touchstart', (e) => {
    const anchor = e.target.closest('a');
    if (anchor && anchor.href && anchor.origin === window.location.origin) {
        prefetchPage(anchor.href);
    }
}, { passive: true });

// 3. Gestion fluide des ancres internes (#)
document.addEventListener('click', (e) => {
    const anchor = e.target.closest('a');
    if (!anchor) return;

    const href = anchor.getAttribute('href');
    if (!href) return;

    // Gestion propre des ancres sur la même page
    if (href.startsWith('#')) {
        const targetElement = document.querySelector(href);
        if (targetElement) {
            e.preventDefault();
            closeMobileMenu();
            targetElement.scrollIntoView({ behavior: 'smooth' });
        }
    }
});

// 4. Mobile Menu & Navigation Helpers
function closeMobileMenu() {
    const nav = document.querySelector('.nav');
    const mobileMenuBtn = document.querySelector('.mobile-menu-toggle');
    if (nav && nav.classList.contains('active')) {
        nav.classList.remove('active');
        document.body.classList.remove('menu-open');
        if (mobileMenuBtn) {
            mobileMenuBtn.innerText = 'Menu';
            mobileMenuBtn.setAttribute('aria-expanded', 'false');
        }
    }
}

function openMobileMenu() {
    const nav = document.querySelector('.nav');
    const mobileMenuBtn = document.querySelector('.mobile-menu-toggle');
    if (nav) {
        nav.classList.add('active');
        document.body.classList.add('menu-open');
        if (mobileMenuBtn) {
            mobileMenuBtn.innerText = '✕ Fermer';
            mobileMenuBtn.setAttribute('aria-expanded', 'true');
        }
    }
}

// 5. Indicateur de progression instantané (Or Kobourou)
let navProgress = null;

function initNavProgress() {
    if (!navProgress) {
        navProgress = document.createElement('div');
        navProgress.id = 'royal-nav-progress';
        navProgress.style.cssText = 'position:fixed;top:0;left:0;height:3px;background:linear-gradient(90deg,#D4A017,#E2B13C);z-index:99999;width:0%;transition:width 0.25s ease,opacity 0.25s ease;pointer-events:none;opacity:0;';
        document.body.appendChild(navProgress);
    }
}

function startNavProgress() {
    initNavProgress();
    if (!navProgress) return;
    navProgress.style.opacity = '1';
    navProgress.style.width = '75%';
}

function finishNavProgress() {
    if (!navProgress) return;
    navProgress.style.width = '100%';
    setTimeout(() => {
        navProgress.style.opacity = '0';
        setTimeout(() => { if (navProgress) navProgress.style.width = '0%'; }, 250);
    }, 150);
}

window.addEventListener('beforeunload', startNavProgress);
window.addEventListener('pageshow', finishNavProgress);

document.addEventListener('DOMContentLoaded', () => {
    initNavProgress();

    const mobileMenuBtn = document.querySelector('.mobile-menu-toggle');
    const nav = document.querySelector('.nav');

    let navBackdrop = document.querySelector('.nav-backdrop');
    if (!navBackdrop) {
        navBackdrop = document.createElement('div');
        navBackdrop.className = 'nav-backdrop';
        document.body.appendChild(navBackdrop);
    }

    if (mobileMenuBtn && nav) {
        mobileMenuBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (nav.classList.contains('active')) {
                closeMobileMenu();
            } else {
                openMobileMenu();
            }
        });

        // Empêcher les clics à l'intérieur du tiroir de se propager au backdrop
        nav.addEventListener('click', (e) => {
            e.stopPropagation();
        });

        navBackdrop.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeMobileMenu();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && nav.classList.contains('active')) {
                closeMobileMenu();
            }
        });

        // Fermer le tiroir UNIQUEMENT lors d'un clic sur une ancre interne (#)
        nav.querySelectorAll('a[href^="#"]').forEach(link => {
            link.addEventListener('click', () => {
                closeMobileMenu();
            });
        });

        // Fermer automatiquement le tiroir si la fenêtre est agrandie au-delà de 900px
        window.addEventListener('resize', () => {
            if (window.innerWidth > 900 && nav.classList.contains('active')) {
                closeMobileMenu();
            }
        });
    }

    // Gestion de l'état "scrolled" du header au défilement (60fps fluide)
    const header = document.querySelector('.header');
    if (header) {
        let isTicking = false;
        window.addEventListener('scroll', () => {
            if (!isTicking) {
                window.requestAnimationFrame(() => {
                    if (window.scrollY > 25) {
                        header.classList.add('scrolled');
                    } else {
                        header.classList.remove('scrolled');
                    }
                    isTicking = false;
                });
                isTicking = true;
            }
        }, { passive: true });
    }

    // Déclenchement de la jauge lors d'un clic sur un lien de navigation interne
    document.addEventListener('click', (e) => {
        const a = e.target.closest('a');
        if (a && a.href && a.origin === window.location.origin && !a.href.startsWith('#') && !a.href.includes('#') && !a.target && !a.hasAttribute('download')) {
            startNavProgress();
        }
    });

    // 6. Barre flottante Réseaux Sociaux (haut droite) & Icônes officielles dans le Footer
    const SOCIAL_NETWORKS = [
        {
            name: 'Facebook',
            url: 'https://www.facebook.com/exploreparakou',
            svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.89h2.77l-.44 2.91h-2.33V22c4.78-.76 8.43-4.92 8.43-9.94z"/></svg>'
        },
        {
            name: 'Instagram',
            url: 'https://www.instagram.com/exploreparakou/',
            svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.06.41 2.23.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.23a3.7 3.7 0 0 1-.9 1.38 3.7 3.7 0 0 1-1.38.9c-.42.16-1.06.36-2.23.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.23-.41a3.7 3.7 0 0 1-1.38-.9 3.7 3.7 0 0 1-.9-1.38c-.16-.42-.36-1.06-.41-2.23C2.17 15.58 2.16 15.2 2.16 12s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38a3.7 3.7 0 0 1 1.38-.9c.42-.16 1.06-.36 2.23-.41C8.42 2.17 8.8 2.16 12 2.16m0-2.16C8.74 0 8.33.01 7.05.07 5.78.13 4.9.33 4.14.63a5.86 5.86 0 0 0-2.13 1.38A5.86 5.86 0 0 0 .63 4.14C.33 4.9.13 5.78.07 7.05.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.06 1.27.26 2.15.56 2.91a5.86 5.86 0 0 0 1.38 2.13 5.86 5.86 0 0 0 2.13 1.38c.76.3 1.64.5 2.91.56C8.33 23.99 8.74 24 12 24s3.67-.01 4.95-.07c1.27-.06 2.15-.26 2.91-.56a5.86 5.86 0 0 0 2.13-1.38 5.86 5.86 0 0 0 1.38-2.13c.3-.76.5-1.64.56-2.91.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.06-1.27-.26-2.15-.56-2.91a5.86 5.86 0 0 0-1.38-2.13A5.86 5.86 0 0 0 19.86.63c-.76-.3-1.64-.5-2.91-.56C15.67.01 15.26 0 12 0zm0 5.84A6.16 6.16 0 1 0 18.16 12 6.16 6.16 0 0 0 12 5.84zm0 10.16A4 4 0 1 1 16 12a4 4 0 0 1-4 4zm6.41-11.85a1.44 1.44 0 1 0 1.44 1.44 1.44 1.44 0 0 0-1.44-1.44z"/></svg>'
        },
        {
            name: 'LinkedIn',
            url: 'https://www.linkedin.com/company/explore-parakou/',
            svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>'
        },
        {
            name: 'WhatsApp',
            url: 'https://wa.me/2290152818100',
            svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m5.81 14.08c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.83-.12-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.2-4.97-4.4-.15-.19-1.19-1.58-1.19-3.02 0-1.44.75-2.14 1.02-2.43.27-.29.58-.36.78-.36.19 0 .39.01.56.01.18.01.42-.07.66.5.24.58.83 2.02.9 2.17.07.15.12.32.02.51-.1.19-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.36 1.46.29.15.46.12.63-.07.17-.19.73-.85.92-1.14.19-.29.39-.24.66-.15.27.1 1.7.8 1.99.95.29.15.49.22.56.34.07.12.07.7-.17 1.38z"/></svg>'
        }
    ];

    // Injection de la barre flottante en haut du site (hors admin / carte plein écran)
    if (!window.location.pathname.includes('admin.html') && !document.querySelector('.floating-social-dock')) {
        const dock = document.createElement('aside');
        dock.className = 'floating-social-dock';
        dock.setAttribute('aria-label', 'Réseaux sociaux Explore Parakou');
        dock.innerHTML = SOCIAL_NETWORKS.map(net =>
            `<a href="${net.url}" target="_blank" rel="noopener noreferrer" class="floating-social-link" title="${net.name} — Explore Parakou" aria-label="${net.name}">${net.svg}</a>`
        ).join('');
        document.body.appendChild(dock);
    }

    // Remplissage propre des boutons réseaux sociaux dans le Footer (Facebook, Instagram, LinkedIn)
    document.querySelectorAll('.footer-social-links').forEach(container => {
        container.innerHTML = SOCIAL_NETWORKS.map(net =>
            `<a href="${net.url}" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="${net.name}">${net.svg}<span>${net.name}</span></a>`
        ).join('');
    });

    // Accès discret à l'Espace Admin via double-clic (PC) ou double-tap (Mobile) sur "2026" en bas de page
    document.querySelectorAll('.secret-admin-trigger').forEach(el => {
        el.style.userSelect = 'none';
        el.style.webkitUserSelect = 'none';
        let lastTap = 0;

        el.addEventListener('dblclick', (e) => {
            e.preventDefault();
            window.location.href = 'admin.html';
        });

        el.addEventListener('touchend', (e) => {
            const now = Date.now();
            if (now - lastTap > 0 && now - lastTap < 450) {
                e.preventDefault();
                window.location.href = 'admin.html';
            }
            lastTap = now;
        }, { passive: false });
    });

    // Fermeture universelle des modales, tiroirs et fiches (touche Échap + clic sur l'arrière-plan)
    function closeAnyOpenModal() {
        // 1. Menu mobile ouvert
        if (document.body.classList.contains('menu-open')) {
            closeMobileMenu();
            return true;
        }
        // 2. Boutons de fermeture de modales actives/ouvertes
        const openSelectors = [
            '.agenda-modal-backdrop.active .agenda-modal-close-btn',
            '.agenda-modal-backdrop.open .agenda-modal-close-btn',
            '.lieu-modal-overlay.active .lieu-modal-close',
            '.lieu-modal-overlay.open .lieu-modal-close',
            '.invest-modal-overlay.open .invest-modal-close',
            '.reportage-modal-overlay.active .reportage-modal-close',
            '.reportage-modal-overlay.open .reportage-modal-close',
            '.talent-modal-overlay.active .talent-modal-close',
            '.talent-modal-overlay.open .talent-modal-close',
            '.talent-modal-backdrop.active .talent-modal-close',
            '.talent-modal-backdrop.open .talent-modal-close',
            '.place-sheet.active .sheet-close',
            '#place-sheet.open .sheet-close'
        ];
        for (const sel of openSelectors) {
            const btn = document.querySelector(sel);
            if (btn) {
                btn.click();
                return true;
            }
        }
        // 3. Modale Admin (#msgModal)
        const msgModal = document.getElementById('msgModal');
        if (msgModal && msgModal.style.display && msgModal.style.display !== 'none') {
            if (typeof window.closeMsgModal === 'function') window.closeMsgModal();
            else msgModal.style.display = 'none';
            return true;
        }
        return false;
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeAnyOpenModal();
        }
    });

    // Clic sur l'arrière-plan d'une modale pour fermer facilement
    document.addEventListener('click', (e) => {
        const t = e.target;
        if (!t || !t.classList) return;
        const isBackdrop =
            t.classList.contains('agenda-modal-backdrop') ||
            t.classList.contains('lieu-modal-overlay') ||
            t.classList.contains('invest-modal-overlay') ||
            t.classList.contains('reportage-modal-overlay') ||
            t.classList.contains('talent-modal-overlay') ||
            t.classList.contains('talent-modal-backdrop');
        if (isBackdrop) {
            const closeBtn = t.querySelector('.agenda-modal-close-btn, .lieu-modal-close, .invest-modal-close, .reportage-modal-close, .talent-modal-close');
            if (closeBtn) closeBtn.click();
        }
    });
});

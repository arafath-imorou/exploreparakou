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
            mobileMenuBtn.innerText = 'Fermer';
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
});

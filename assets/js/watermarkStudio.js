/**
 * Explore Parakou — Studio Logo IA (Filigrane Intelligent Haute Fidélité)
 * Ajoute automatiquement le logo Explore Parakou en haut à gauche sur un lot de photos
 * sans perte de qualité (résolution native 100%), avec analyse IA du contraste local
 * pour sélectionner la variante de logo la plus lisible sur chaque image.
 */

(function () {
    const OFFICIAL_LOGOS = {
        color: 'assets/images/logos/logo-couleur.png',
        white: 'assets/images/logos/logo-blanc.png',
        black: 'assets/images/logos/logo-noir.png'
    };

    const state = {
        items: [], // { id, file, name, img, width, height, aiChoice, aiReason, manualChoice }
        logos: {
            color: null,      // Vrai LOGO PNG (Couleur officiel)
            white: null,      // Vrai LOGO BLANC officiel
            black: null       // Vrai LOGO NOIR officiel détouré
        },
        customLogos: {
            color: null,
            white: null,
            black: null
        },
        logoScalePct: 18,     // % de la dimension de référence (adapté au ratio horizontal des logos officiels)
        marginPct: 3,         // % de marge haut/gauche
        globalMode: 'auto',   // 'auto' | 'color' | 'white' | 'black' | 'badge_dark' | 'badge_light'
        outputFormat: 'original' // 'original' | 'png'
    };

    // Génère une variante monochrome haute résolution d'une image logo RGBA
    function createTintedLogoCanvas(sourceImg, hexColor) {
        const c = document.createElement('canvas');
        c.width = sourceImg.naturalWidth || sourceImg.width;
        c.height = sourceImg.naturalHeight || sourceImg.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(sourceImg, 0, 0, c.width, c.height);
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = hexColor;
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.globalCompositeOperation = 'source-over';
        return c;
    }

    function loadImageFromUrl(url) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = (e) => reject(e);
            img.src = url;
        });
    }

    function loadImageFromFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (ev) => {
                const img = new Image();
                img.onload = () => resolve({ img, objectUrl: null });
                img.onerror = (err) => reject(err);
                img.src = ev.target.result;
            };
            reader.onerror = (err) => reject(err);
            reader.readAsDataURL(file);
        });
    }

    async function ensureDefaultLogosLoaded() {
        if (state.logos.color && state.logos.white && state.logos.black) return true;
        const sources = (window.EP_OFFICIAL_LOGOS && window.EP_OFFICIAL_LOGOS.color)
            ? window.EP_OFFICIAL_LOGOS
            : OFFICIAL_LOGOS;
        try {
            const [imColor, imWhite, imBlack] = await Promise.all([
                loadImageFromUrl(sources.color),
                loadImageFromUrl(sources.white),
                loadImageFromUrl(sources.black)
            ]);
            state.logos.color = imColor;
            state.logos.white = imWhite;
            state.logos.black = imBlack;
            return true;
        } catch (err) {
            console.error('[Studio Logo] Erreur chargement logos officiels:', err);
            return false;
        }
    }

    /**
     * Calcule la géométrie exacte du logo (coin supérieur gauche) en fonction de la résolution native
     */
    function computeLogoRect(imgW, imgH, logoSrc) {
        const logoW0 = logoSrc.naturalWidth || logoSrc.width || 550;
        const logoH0 = logoSrc.naturalHeight || logoSrc.height || 550;
        const aspect = logoW0 / logoH0;

        // Basé sur le côté le plus court + léger poids de la largeur pour un rendu harmonieux portrait/paysage
        const refSize = Math.min(imgW, imgH) * 0.72 + Math.max(imgW, imgH) * 0.28;
        const targetW = Math.round(refSize * (state.logoScalePct / 100));
        const targetH = Math.round(targetW / aspect);

        const margin = Math.round(Math.min(imgW, imgH) * (state.marginPct / 100));
        return { x: margin, y: margin, w: targetW, h: targetH };
    }

    /**
     * IA locale d'analyse de contraste de la zone supérieure gauche de la photo
     * Analyse la luminosité WCAG, la variance (complexité d'arrière-plan) et la dominante de couleur
     * pour choisir la variante de logo la plus lisible.
     */
    function analyzeTopLeftZoneAI(img) {
        // Sous-échantillonnage rapide pour l'analyse (ne touche jamais la photo originale)
        const sampleW = 240;
        const sampleH = Math.max(120, Math.round((img.naturalHeight / img.naturalWidth) * sampleW));
        const c = document.createElement('canvas');
        c.width = sampleW;
        c.height = sampleH;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, sampleW, sampleH);

        // Zone supérieure gauche (environ 26% x 26%)
        const zx = Math.round(sampleW * 0.02);
        const zy = Math.round(sampleH * 0.02);
        const zw = Math.max(24, Math.round(sampleW * 0.28));
        const zh = Math.max(24, Math.round(sampleH * 0.28));

        const data = ctx.getImageData(zx, zy, Math.min(zw, sampleW - zx), Math.min(zh, sampleH - zy)).data;
        const n = data.length / 4;

        let sumLum = 0;
        let sumLumSq = 0;
        let sumR = 0, sumG = 0, sumB = 0;
        let sumSat = 0;

        for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            sumLum += lum;
            sumLumSq += lum * lum;
            sumR += r; sumG += g; sumB += b;
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            sumSat += maxC === 0 ? 0 : (maxC - minC) / maxC;
        }

        const meanLum = sumLum / n; // 0 (noir) -> 255 (blanc)
        const variance = Math.max(0, (sumLumSq / n) - (meanLum * meanLum));
        const stdDev = Math.sqrt(variance); // complexité / texture (0 = uni, >55 = très chargé)
        const meanSat = sumSat / n; // saturation moyenne 0 -> 1
        const avgR = sumR / n, avgG = sumG / n, avgB = sumB / n;
        const isStrongGreen = avgG > avgR * 1.18 && avgG > avgB * 1.18 && meanSat > 0.28;

        // Règles de décision IA parmi les 3 vrais logos officiels (Couleur, Blanc, Noir) + badges si fond très chargé
        if (stdDev > 62) {
            // Arrière-plan très chargé/contrasté (foule, feuillage fort, texte en fond)
            if (meanLum < 125) {
                return {
                    choice: 'badge_light',
                    reason: `Fond sombre & chargé (Lum. ${Math.round(meanLum)}) → Logo Couleur sur badge clair`
                };
            }
            return {
                choice: 'badge_dark',
                reason: `Fond lumineux & chargé (Lum. ${Math.round(meanLum)}) → Logo Blanc sur badge Vert Royal`
            };
        }

        if (meanLum < 120) {
            // Zone sombre (nuit, scène, costume foncé, ombre) -> Vrai LOGO BLANC officiel
            return {
                choice: 'white',
                reason: `Fond sombre (Lum. ${Math.round(meanLum)}) → Logo Blanc Officiel`
            };
        }

        if (meanLum >= 120 && meanLum < 168) {
            // Zone moyenne ou saturée (ex: feuillage vert, murs colorés)
            if (isStrongGreen || meanSat > 0.34) {
                return {
                    choice: 'white',
                    reason: `Fond coloré / moyen (Lum. ${Math.round(meanLum)}) → Logo Blanc Officiel`
                };
            }
            return {
                choice: 'color',
                reason: `Fond équilibré (Lum. ${Math.round(meanLum)}) → Logo Couleur Officiel`
            };
        }

        // Zone très claire / ciel blanc / fond studio très lumineux
        if (meanLum >= 232 && meanSat < 0.10) {
            return {
                choice: 'black',
                reason: `Fond très clair / blanc (Lum. ${Math.round(meanLum)}) → Logo Noir Officiel`
            };
        }

        return {
            choice: 'color',
            reason: `Fond clair (Lum. ${Math.round(meanLum)}) → Logo Couleur Officiel`
        };
    }

    function drawRoundedRectPath(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }

    /**
     * Rend la photo + logo sur un canvas (soit à 100% résolution native pour téléchargement,
     * soit en aperçu rapide redimensionné pour l'interface Admin).
     */
    function renderWatermarkedCanvas(item, maxPreviewDim = 0) {
        const srcImg = item.img;
        const natW = srcImg.naturalWidth;
        const natH = srcImg.naturalHeight;

        let outW = natW;
        let outH = natH;
        if (maxPreviewDim > 0 && (natW > maxPreviewDim || natH > maxPreviewDim)) {
            if (natW >= natH) {
                outW = maxPreviewDim;
                outH = Math.round((natH / natW) * maxPreviewDim);
            } else {
                outH = maxPreviewDim;
                outW = Math.round((natW / natH) * maxPreviewDim);
            }
        }

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // 1. Dessiner la photo originale intacte
        ctx.drawImage(srcImg, 0, 0, outW, outH);

        // 2. Déterminer la variante active
        const variant = item.manualChoice || (state.globalMode === 'auto' ? item.aiChoice : state.globalMode);

        let logoDrawable = state.customLogos.color || state.logos.color;
        if (variant === 'white' || variant === 'badge_dark') {
            logoDrawable = state.customLogos.white || state.logos.white || logoDrawable;
        } else if (variant === 'black') {
            logoDrawable = state.customLogos.black || state.logos.black || logoDrawable;
        }

        if (!logoDrawable) return canvas;

        const rect = computeLogoRect(outW, outH, logoDrawable);

        // 3. Dessin du badge si nécessaire + ombre portée douce pour une netteté studio
        ctx.save();
        if (variant === 'badge_dark') {
            const pad = Math.round(rect.w * 0.14);
            const bx = Math.max(4, rect.x - Math.round(pad * 0.4));
            const by = Math.max(4, rect.y - Math.round(pad * 0.4));
            const bw = rect.w + pad * 2;
            const bh = rect.h + pad * 2;
            const rad = Math.round(Math.min(bw, bh) * 0.22);

            ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
            ctx.shadowBlur = Math.max(6, Math.round(rect.w * 0.08));
            ctx.shadowOffsetY = Math.max(2, Math.round(rect.w * 0.02));
            drawRoundedRectPath(ctx, bx, by, bw, bh, rad);
            ctx.fillStyle = 'rgba(7, 34, 14, 0.80)';
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.lineWidth = Math.max(1.5, rect.w * 0.015);
            ctx.strokeStyle = 'rgba(226, 177, 60, 0.88)';
            ctx.stroke();

            ctx.drawImage(logoDrawable, bx + pad, by + pad, rect.w, rect.h);
        } else if (variant === 'badge_light') {
            const pad = Math.round(rect.w * 0.14);
            const bx = Math.max(4, rect.x - Math.round(pad * 0.4));
            const by = Math.max(4, rect.y - Math.round(pad * 0.4));
            const bw = rect.w + pad * 2;
            const bh = rect.h + pad * 2;
            const rad = Math.round(Math.min(bw, bh) * 0.22);

            ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
            ctx.shadowBlur = Math.max(6, Math.round(rect.w * 0.08));
            ctx.shadowOffsetY = Math.max(2, Math.round(rect.w * 0.02));
            drawRoundedRectPath(ctx, bx, by, bw, bh, rad);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.lineWidth = Math.max(1.2, rect.w * 0.012);
            ctx.strokeStyle = 'rgba(212, 160, 23, 0.70)';
            ctx.stroke();

            ctx.drawImage(logoDrawable, bx + pad, by + pad, rect.w, rect.h);
        } else {
            // Pose directe avec ombre de contraste ultra propre
            ctx.shadowColor = (variant === 'white' || variant === 'gold')
                ? 'rgba(0, 0, 0, 0.62)'
                : 'rgba(255, 255, 255, 0.45)';
            ctx.shadowBlur = Math.max(4, Math.round(rect.w * 0.06));
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = Math.max(1, Math.round(rect.w * 0.015));
            ctx.drawImage(logoDrawable, rect.x, rect.y, rect.w, rect.h);
        }
        ctx.restore();

        return canvas;
    }

    function getOutputFileInfo(file) {
        const baseName = (file.name || 'photo').replace(/\.[^/.]+$/, '');
        const isPng = file.type === 'image/png' || /\.png$/i.test(file.name || '');
        if (state.outputFormat === 'png' || isPng) {
            return { mime: 'image/png', quality: undefined, filename: `${baseName}_ExploreParakou.png` };
        }
        return { mime: 'image/jpeg', quality: 0.98, filename: `${baseName}_ExploreParakou.jpg` };
    }

    // Purge complète de la mémoire : aucune photo ne reste sur la plateforme
    function purgeItemMemory(item) {
        if (!item) return;
        try {
            if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
            if (item.img) item.img.src = '';
            item.img = null;
            item.file = null;
        } catch (_) {}
    }

    function purgeAllItems() {
        state.items.forEach(purgeItemMemory);
        state.items = [];
        const fileInput = document.getElementById('wm-files-input');
        if (fileInput) fileInput.value = '';
        refreshAllPreviews();
    }

    function downloadSingleItem(item) {
        return new Promise((resolve) => {
            const fullCanvas = renderWatermarkedCanvas(item, 0); // 100% résolution native !
            const info = getOutputFileInfo(item.file);
            fullCanvas.toBlob((blob) => {
                if (!blob) { resolve(false); return; }
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = info.filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 4000);
                resolve(true);
            }, info.mime, info.quality);
        });
    }

    const VARIANT_LABELS = {
        color: 'Logo Couleur Officiel',
        white: 'Logo Blanc Officiel',
        black: 'Logo Noir Officiel',
        badge_dark: 'Badge Vert Royal + Logo Blanc',
        badge_light: 'Badge Clair + Logo Couleur'
    };

    function refreshAllPreviews() {
        const grid = document.getElementById('wm-preview-grid');
        const toolbar = document.getElementById('wm-batch-toolbar');
        const countEl = document.getElementById('wm-count-badge');
        const dlAllBtn = document.getElementById('wm-download-all-btn');
        if (!grid) return;

        if (countEl) {
            countEl.textContent = state.items.length <= 1
                ? `${state.items.length} photo prête`
                : `${state.items.length} photos prêtes`;
        }
        if (toolbar) toolbar.style.display = state.items.length > 0 ? 'flex' : 'none';
        if (dlAllBtn) {
            dlAllBtn.textContent = state.items.length <= 1
                ? 'Télécharger la photo (Qualité originale)'
                : `Tout télécharger (${state.items.length} photos — Qualité originale)`;
        }

        if (state.items.length === 0) {
            grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:36px 20px; color:#64748B; background:#F8FAFC; border:1px dashed #CBD5E1; border-radius:12px;">Sélectionnez une ou plusieurs photos ci-dessus : notre IA placera automatiquement le logo le plus visible en haut à gauche sans perte de qualité.</div>';
            return;
        }

        grid.innerHTML = '';
        state.items.forEach((item, idx) => {
            const previewCanvas = renderWatermarkedCanvas(item, 720);
            const previewUrl = previewCanvas.toDataURL('image/jpeg', 0.88);
            const activeVariant = item.manualChoice || (state.globalMode === 'auto' ? item.aiChoice : state.globalMode);

            const card = document.createElement('div');
            card.style.cssText = 'background:#fff; border:1px solid #E2E8F0; border-radius:12px; overflow:hidden; display:flex; flex-direction:column; box-shadow:0 3px 10px rgba(7,34,14,0.05);';

            card.innerHTML = `
                <div style="position:relative; background:#07220E; aspect-ratio:4/3; display:flex; align-items:center; justify-content:center; overflow:hidden;">
                    <img src="${previewUrl}" alt="${item.name}" style="width:100%; height:100%; object-fit:contain;">
                    <span style="position:absolute; bottom:8px; right:8px; background:rgba(7,34,14,0.85); color:#E2B13C; font-size:0.72rem; font-weight:700; padding:3px 8px; border-radius:999px;">${item.width} × ${item.height} px</span>
                </div>
                <div style="padding:12px 14px; display:flex; flex-direction:column; gap:8px; flex:1;">
                    <div style="font-size:0.86rem; font-weight:700; color:#07220E; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${item.name}">${item.name}</div>
                    <div style="font-size:0.76rem; color:#065F46; background:#ECFDF5; border:1px solid #A7F3D0; padding:5px 8px; border-radius:6px; line-height:1.35;">
                        <strong>IA :</strong> ${item.manualChoice ? 'Choix manuel (' + (VARIANT_LABELS[activeVariant] || activeVariant) + ')' : item.aiReason}
                    </div>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <select data-wm-idx="${idx}" class="wm-item-variant-select" style="flex:1; padding:6px 8px; border:1px solid #CBD5E1; border-radius:6px; font-size:0.8rem; background:#fff;">
                            <option value="auto" ${!item.manualChoice ? 'selected' : ''}>IA Auto (${VARIANT_LABELS[item.aiChoice] || item.aiChoice})</option>
                            <option value="color" ${item.manualChoice === 'color' ? 'selected' : ''}>Logo Couleur Officiel</option>
                            <option value="white" ${item.manualChoice === 'white' ? 'selected' : ''}>Logo Blanc Officiel</option>
                            <option value="black" ${item.manualChoice === 'black' ? 'selected' : ''}>Logo Noir Officiel</option>
                            <option value="badge_dark" ${item.manualChoice === 'badge_dark' ? 'selected' : ''}>Badge Vert Royal + Logo Blanc</option>
                            <option value="badge_light" ${item.manualChoice === 'badge_light' ? 'selected' : ''}>Badge Clair + Logo Couleur</option>
                        </select>
                    </div>
                    <div style="display:flex; gap:8px; margin-top:auto; padding-top:4px;">
                        <button type="button" data-wm-dl="${idx}" class="btn btn-primary" style="flex:1; padding:8px 10px; font-size:0.82rem; background:#07220E; color:#E2B13C; border:none; cursor:pointer;">Télécharger</button>
                        <button type="button" data-wm-rm="${idx}" class="btn btn-outline" style="padding:8px 10px; font-size:0.82rem; border-color:#FCA5A5; color:#B91C1C; cursor:pointer;">Retirer</button>
                    </div>
                </div>
            `;
            grid.appendChild(card);
        });

        // Écouteurs par carte
        grid.querySelectorAll('.wm-item-variant-select').forEach(sel => {
            sel.addEventListener('change', (e) => {
                const i = parseInt(e.target.getAttribute('data-wm-idx'), 10);
                if (!state.items[i]) return;
                state.items[i].manualChoice = e.target.value === 'auto' ? null : e.target.value;
                refreshAllPreviews();
            });
        });

        grid.querySelectorAll('[data-wm-dl]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const i = parseInt(e.target.getAttribute('data-wm-dl'), 10);
                const item = state.items[i];
                if (!item) return;
                const itemName = item.name;
                btn.disabled = true;
                btn.textContent = 'Export...';
                await downloadSingleItem(item);
                // Purge immédiate de la photo après téléchargement (ne reste pas sur la plateforme)
                purgeItemMemory(item);
                state.items.splice(i, 1);
                refreshAllPreviews();
                const statusEl = document.getElementById('wm-status-msg');
                if (statusEl) {
                    statusEl.style.display = 'block';
                    statusEl.style.background = '#ECFDF5';
                    statusEl.style.color = '#065F46';
                    statusEl.textContent = `« ${itemName} » téléchargée et immédiatement retirée de la plateforme.`;
                    setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
                }
            });
        });

        grid.querySelectorAll('[data-wm-rm]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const i = parseInt(e.target.getAttribute('data-wm-rm'), 10);
                if (state.items[i]) purgeItemMemory(state.items[i]);
                state.items.splice(i, 1);
                refreshAllPreviews();
            });
        });
    }

    async function handleFilesAdded(fileList) {
        // Cloner immédiatement la FileList AVANT tout await (sinon fileInput.value = '' la vide !)
        const filesArray = Array.from(fileList || []);
        if (filesArray.length === 0) return;
        const statusEl = document.getElementById('wm-status-msg');
        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = '#ECFDF5';
            statusEl.style.color = '#065F46';
            statusEl.textContent = `Analyse IA de ${filesArray.length} photo(s) en cours...`;
        }

        const logosOk = await ensureDefaultLogosLoaded();
        if (!logosOk && statusEl) {
            statusEl.style.background = '#FEF2F2';
            statusEl.style.color = '#991B1B';
            statusEl.textContent = 'Impossible de charger les logos officiels. Rafraîchissez la page (Ctrl + F5).';
            return;
        }

        const validFiles = filesArray.filter(f =>
            (f.type && f.type.startsWith('image/')) ||
            /\.(jpe?g|png|webp|gif|bmp|avif|jfif)$/i.test(f.name || '')
        );

        let addedCount = 0;
        for (const file of validFiles) {
            try {
                const { img, objectUrl } = await loadImageFromFile(file);
                const ai = analyzeTopLeftZoneAI(img);
                state.items.push({
                    id: 'wm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                    file,
                    name: file.name,
                    img,
                    objectUrl,
                    width: img.naturalWidth,
                    height: img.naturalHeight,
                    aiChoice: ai.choice,
                    aiReason: ai.reason,
                    manualChoice: null
                });
                addedCount++;
            } catch (err) {
                console.warn('[Studio Logo] Image ignorée:', file.name, err);
            }
        }

        if (statusEl) {
            if (addedCount > 0) {
                statusEl.textContent = `${addedCount} photo(s) personnalisée(s) avec succès — Qualité native préservée à 100 %.`;
                setTimeout(() => { statusEl.style.display = 'none'; }, 5000);
            } else {
                statusEl.style.background = '#FEF2F2';
                statusEl.style.color = '#991B1B';
                statusEl.textContent = 'Aucune image compatible détectée. Choisissez des fichiers JPG, PNG ou WebP.';
            }
        }

        try {
            refreshAllPreviews();
            const toolbar = document.getElementById('wm-batch-toolbar');
            if (addedCount > 0 && toolbar) {
                toolbar.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        } catch (renderErr) {
            console.error('[Studio Logo] Render error:', renderErr);
            if (statusEl) {
                statusEl.style.display = 'block';
                statusEl.style.background = '#FEF2F2';
                statusEl.style.color = '#991B1B';
                statusEl.textContent = 'Erreur de rendu aperçu : ' + renderErr.message;
            }
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const panel = document.getElementById('panel-watermark');
        if (!panel) return;

        ensureDefaultLogosLoaded();

        const fileInput = document.getElementById('wm-files-input');
        const dropZone = document.getElementById('wm-dropzone');
        const scaleRange = document.getElementById('wm-scale-range');
        const scaleVal = document.getElementById('wm-scale-val');
        const marginRange = document.getElementById('wm-margin-range');
        const marginVal = document.getElementById('wm-margin-val');
        const modeSelect = document.getElementById('wm-global-mode');
        const formatSelect = document.getElementById('wm-output-format');
        const dlAllBtn = document.getElementById('wm-download-all-btn');
        const clearAllBtn = document.getElementById('wm-clear-all-btn');
        const customColorInput = document.getElementById('wm-custom-logo-color');
        const customWhiteInput = document.getElementById('wm-custom-logo-white');

        if (fileInput) {
            fileInput.addEventListener('change', (e) => {
                const selectedFiles = Array.from(e.target.files || []);
                fileInput.value = '';
                if (selectedFiles.length > 0) {
                    handleFilesAdded(selectedFiles);
                }
            });
        }

        if (dropZone) {
            dropZone.addEventListener('dragover', (e) => {
                e.preventDefault();
                dropZone.style.borderColor = '#D4A017';
                dropZone.style.background = '#FEF9E7';
            });
            dropZone.addEventListener('dragleave', () => {
                dropZone.style.borderColor = '#07220E';
                dropZone.style.background = '#F8FAFC';
            });
            dropZone.addEventListener('drop', (e) => {
                e.preventDefault();
                dropZone.style.borderColor = '#07220E';
                dropZone.style.background = '#F8FAFC';
                if (e.dataTransfer && e.dataTransfer.files) {
                    handleFilesAdded(e.dataTransfer.files);
                }
            });
        }

        if (scaleRange) {
            scaleRange.addEventListener('input', () => {
                state.logoScalePct = parseInt(scaleRange.value, 10) || 14;
                if (scaleVal) scaleVal.textContent = state.logoScalePct + '%';
                if (state.items.length > 0) refreshAllPreviews();
            });
        }

        if (marginRange) {
            marginRange.addEventListener('input', () => {
                state.marginPct = parseFloat(marginRange.value) || 3;
                if (marginVal) marginVal.textContent = state.marginPct + '%';
                if (state.items.length > 0) refreshAllPreviews();
            });
        }

        if (modeSelect) {
            modeSelect.addEventListener('change', () => {
                state.globalMode = modeSelect.value;
                if (state.globalMode !== 'auto') {
                    state.items.forEach(it => { it.manualChoice = null; });
                }
                if (state.items.length > 0) refreshAllPreviews();
            });
        }

        if (formatSelect) {
            formatSelect.addEventListener('change', () => {
                state.outputFormat = formatSelect.value;
            });
        }

        if (customColorInput) {
            customColorInput.addEventListener('change', async (e) => {
                const f = e.target.files && e.target.files[0];
                if (!f) return;
                const { img } = await loadImageFromFile(f);
                state.customLogos.color = img;
                if (!state.customLogos.white) {
                    state.logos.white = createTintedLogoCanvas(img, '#FFFFFF');
                    state.logos.dark = createTintedLogoCanvas(img, '#07220E');
                    state.logos.gold = createTintedLogoCanvas(img, '#E2B13C');
                }
                refreshAllPreviews();
            });
        }

        if (customWhiteInput) {
            customWhiteInput.addEventListener('change', async (e) => {
                const f = e.target.files && e.target.files[0];
                if (!f) return;
                const { img } = await loadImageFromFile(f);
                state.customLogos.white = img;
                refreshAllPreviews();
            });
        }

        if (dlAllBtn) {
            dlAllBtn.addEventListener('click', async () => {
                if (state.items.length === 0) return;
                const total = state.items.length;
                const origText = dlAllBtn.textContent;
                dlAllBtn.disabled = true;
                const progressEl = document.getElementById('wm-status-msg');
                if (progressEl) {
                    progressEl.style.display = 'block';
                    progressEl.style.background = '#ECFDF5';
                    progressEl.style.color = '#065F46';
                }

                for (let i = 0; i < state.items.length; i++) {
                    if (progressEl) {
                        progressEl.textContent = `Téléchargement haute qualité : photo ${i + 1} / ${total}...`;
                    }
                    await downloadSingleItem(state.items[i]);
                    if (i < state.items.length - 1) {
                        await new Promise(r => setTimeout(r, 320));
                    }
                }

                // Purge totale et immédiate : aucune photo ne reste sur la plateforme ni en mémoire
                purgeAllItems();

                dlAllBtn.disabled = false;
                dlAllBtn.textContent = origText;
                if (progressEl) {
                    progressEl.style.display = 'block';
                    progressEl.textContent = `${total} photo(s) enregistrée(s) dans votre dossier Téléchargements ! Toutes les photos ont été automatiquement effacées de la plateforme.`;
                    setTimeout(() => { progressEl.style.display = 'none'; }, 6000);
                }
            });
        }

        if (clearAllBtn) {
            clearAllBtn.addEventListener('click', () => {
                purgeAllItems();
            });
        }

        window.addEventListener('pagehide', () => {
            state.items.forEach(purgeItemMemory);
            state.items = [];
        });
    });
})();

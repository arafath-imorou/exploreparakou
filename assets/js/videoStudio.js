/**
 * Explore Parakou — Studio Vidéo Multi-Clips (Montage, Collage, Découpe, Scission, Cadre, Étiquettes, Outro & Audio)
 * 100 % local dans le navigateur (zéro stockage serveur, purge automatique après téléchargement).
 */

(function () {
    const state = {
        clips: [],               // [{ id, file, url, name, duration, width, height, trimStart, trimEnd }]
        activeClipIndex: -1,
        videoEl: null,           // Lecteur d'aperçu
        playingAll: false,
        format: 'original',      // 'original' | '9:16' | '1:1' | '16:9'
        fitMode: 'blur',         // 'blur' | 'cover'
        frameMode: 'official_with_logo', // 'official_with_logo' | 'official' | 'custom' | 'none'
        customFrameImg: null,
        labels: [],              // [{ id, text, bgColor, textColor, sizeScale, xPct, yPct }]
        draggingLabelId: null,
        dragOffsetX: 0,
        dragOffsetY: 0,
        outroMode: 'official',   // 'official' | 'custom' | 'none'
        outroDuration: 3,
        outroSubtitle: 'Parakou, le Cœur battant du Bénin',
        customOutroImg: null,
        keepVideoAudio: true,
        videoAudioVol: 1.0,
        customAudioFile: null,
        customAudioUrl: null,
        customAudioVol: 0.85,
        logoColor: null,
        logoWhite: null,
        logoBlack: null,
        footerBanner: null,
        outro9x16: null,
        outro1x1: null,
        outro16x9: null,
        partnerLogo: null,
        aiLogoVariant: 'white',
        aiLastAnalyzeTs: 0,
        aiSampleCanvas: null,
        isExporting: false,
        previewRaf: null
    };

    function formatTime(sec) {
        if (!isFinite(sec) || sec < 0) return '00:00';
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    function getActiveClip() {
        if (state.activeClipIndex < 0 || state.activeClipIndex >= state.clips.length) return null;
        return state.clips[state.activeClipIndex];
    }

    function getTotalClipsDuration() {
        return state.clips.reduce((acc, c) => acc + Math.max(0.1, c.trimEnd - c.trimStart), 0);
    }

    function loadImg(src) {
        return new Promise((resolve, reject) => {
            const im = new Image();
            im.onload = () => resolve(im);
            im.onerror = reject;
            im.src = src;
        });
    }

    function loadFileAsImage(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (ev) => {
                const im = new Image();
                im.onload = () => resolve(im);
                im.onerror = reject;
                im.src = ev.target.result;
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    function loadVideoMetadata(url) {
        return new Promise((resolve, reject) => {
            const v = document.createElement('video');
            v.preload = 'metadata';
            v.muted = true;
            v.onloadedmetadata = () => {
                resolve({
                    duration: v.duration || 0,
                    width: v.videoWidth || 1280,
                    height: v.videoHeight || 720
                });
            };
            v.onerror = reject;
            v.src = url;
        });
    }

    async function ensureOfficialLogos() {
        if (state.logoColor && state.logoWhite && state.logoBlack && state.footerBanner && state.outro16x9) return;
        const EP = window.EP_OFFICIAL_LOGOS || {};
        const srcColor = EP.color || 'assets/images/logos/logo-couleur.png';
        const srcWhite = EP.white || 'assets/images/logos/logo-blanc.png';
        const srcBlack = EP.black || 'assets/images/logos/logo-noir.png';
        const srcBanner = EP.footerBanner || 'assets/images/logos/bas-image.png';
        const srcO9 = EP.outro_9x16 || 'assets/images/logos/outro-9x16.png';
        const srcO1 = EP.outro_1x1 || 'assets/images/logos/outro-1x1.png';
        const srcO16 = EP.outro_16x9 || 'assets/images/logos/outro-16x9.png';
        try {
            const [c, w, k, b, o9, o1, o16] = await Promise.all([
                loadImg(srcColor), loadImg(srcWhite), loadImg(srcBlack), loadImg(srcBanner),
                loadImg(srcO9), loadImg(srcO1), loadImg(srcO16)
            ]);
            state.logoColor = c;
            state.logoWhite = w;
            state.logoBlack = k;
            state.footerBanner = b;
            state.outro9x16 = o9;
            state.outro1x1 = o1;
            state.outro16x9 = o16;
        } catch (err) {
            console.warn('[Studio Vidéo] Logos/Outros officiels notice:', err);
        }
    }

    function getFooterBannerHeight(w) {
        if ((state.frameMode === 'official' || state.frameMode === 'official_with_logo') && state.footerBanner) {
            return Math.round(w * (state.footerBanner.naturalHeight / state.footerBanner.naturalWidth));
        }
        return 0;
    }

    function getCanvasDimensions() {
        const refClip = getActiveClip() || state.clips[0];
        const vw = (refClip && refClip.width) || (state.videoEl && state.videoEl.videoWidth) || 1280;
        const vh = (refClip && refClip.height) || (state.videoEl && state.videoEl.videoHeight) || 720;

        if (state.format === '9:16') return { w: 720, h: 1280 };
        if (state.format === '1:1') return { w: 1080, h: 1080 };
        if (state.format === '16:9') return { w: 1280, h: 720 };

        const maxSide = 1280;
        let outW, outH;
        if (vw <= maxSide && vh <= maxSide) {
            outW = vw - (vw % 2);
            outH = vh - (vh % 2);
        } else if (vw >= vh) {
            outW = maxSide;
            const h = Math.round((vh / vw) * maxSide);
            outH = h - (h % 2);
        } else {
            const w = Math.round((vw / vh) * maxSide);
            outW = w - (w % 2);
            outH = maxSide;
        }

        // En format d'origine, on ajoute la hauteur du bandeau EN DESSOUS sans rogner la vidéo
        const bh = getFooterBannerHeight(outW);
        if (bh > 0) {
            const totalH = outH + bh + 3;
            outH = totalH + (totalH % 2);
        }
        return { w: outW, h: outH };
    }

    function drawVideoFrame(ctx, w, h, videoSourceEl) {
        const v = videoSourceEl || state.videoEl;
        const bh = getFooterBannerHeight(w);
        // Zone strictement réservée à la vidéo : toujours AU-DESSUS du bandeau bas
        const videoAreaH = bh > 0 ? Math.max(100, h - bh - 3) : h;

        if (!v || !v.videoWidth || !v.videoHeight) {
            ctx.fillStyle = '#07220E';
            ctx.fillRect(0, 0, w, videoAreaH);
            return;
        }

        const vw = v.videoWidth;
        const vh = v.videoHeight;
        const areaRatio = w / videoAreaH;
        const videoRatio = vw / vh;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, videoAreaH);
        ctx.clip();

        if (state.fitMode === 'cover' || Math.abs(areaRatio - videoRatio) < 0.03) {
            let sx = 0, sy = 0, sw = vw, sh = vh;
            if (videoRatio > areaRatio) {
                sw = vh * areaRatio;
                sx = (vw - sw) / 2;
            } else {
                sh = vw / areaRatio;
                sy = (vh - sh) / 2;
            }
            ctx.drawImage(v, sx, sy, sw, sh, 0, 0, w, videoAreaH);
        } else {
            ctx.save();
            ctx.filter = 'blur(22px) brightness(0.55)';
            let bsx = 0, bsy = 0, bsw = vw, bsh = vh;
            if (videoRatio > areaRatio) {
                bsw = vh * areaRatio;
                bsx = (vw - bsw) / 2;
            } else {
                bsh = vw / areaRatio;
                bsy = (vh - bsh) / 2;
            }
            ctx.drawImage(v, bsx, bsy, bsw, bsh, -20, -20, w + 40, videoAreaH + 40);
            ctx.restore();

            let dw = w, dh = videoAreaH, dx = 0, dy = 0;
            if (videoRatio > areaRatio) {
                dh = w / videoRatio;
                dy = (videoAreaH - dh) / 2;
            } else {
                dw = videoAreaH * videoRatio;
                dx = (w - dw) / 2;
            }
            ctx.drawImage(v, 0, 0, vw, vh, dx, dy, dw, dh);
        }
        ctx.restore();
    }

    function computeLabelMetrics(ctx, label, w, h) {
        const minSide = Math.min(w, h);
        const scale = label.sizeScale || 1;
        const fontSize = Math.max(15, Math.round(minSide * 0.032 * scale));
        ctx.font = `700 ${fontSize}px Aptos, Segoe UI, sans-serif`;
        const text = (label.text || '').trim() || 'Étiquette';
        const textW = ctx.measureText(text).width;
        const padX = Math.round(fontSize * 0.72);
        const padY = Math.round(fontSize * 0.42);
        const pillW = Math.min(w * 0.92, textW + padX * 2);
        const pillH = fontSize + padY * 2;
        const cx = (label.xPct / 100) * w;
        const cy = (label.yPct / 100) * h;
        const x = Math.max(6, Math.min(w - pillW - 6, cx - pillW / 2));
        const y = Math.max(6, Math.min(h - pillH - 6, cy - pillH / 2));
        return { x, y, w: pillW, h: pillH, fontSize, padX, text };
    }

    function drawLabelsOnCanvas(ctx, w, h, isExport = false) {
        if (!state.labels || state.labels.length === 0) return;
        ctx.save();
        for (const label of state.labels) {
            if (!label.text || !label.text.trim()) continue;
            const m = computeLabelMetrics(ctx, label, w, h);

            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
            ctx.shadowBlur = Math.max(6, Math.round(m.fontSize * 0.35));
            ctx.shadowOffsetY = 2;

            ctx.fillStyle = label.bgColor || '#07220E';
            ctx.beginPath();
            ctx.roundRect(m.x, m.y, m.w, m.h, Math.round(m.h * 0.28));
            ctx.fill();

            ctx.shadowColor = 'transparent';
            ctx.lineWidth = Math.max(1.5, m.fontSize * 0.08);
            ctx.strokeStyle = (!isExport && state.draggingLabelId === label.id) ? '#FFFFFF' : 'rgba(226, 177, 60, 0.85)';
            ctx.stroke();

            ctx.font = `700 ${m.fontSize}px Aptos, Segoe UI, sans-serif`;
            ctx.fillStyle = label.textColor || '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(m.text, m.x + m.w / 2, m.y + m.h / 2, m.w - m.padX);
            ctx.restore();
        }
        ctx.restore();
    }

    // Analyse IA rapide (coin supérieur gauche du canvas déjà dessiné) pour adapter le logo en temps réel
    function analyzeVideoTopLeftAI(sourceCanvas, w, h) {
        const now = performance.now();
        // Analyse environ 3 fois par seconde (évite le clignotement tout en s'adaptant à chaque plan)
        if (now - state.aiLastAnalyzeTs < 320 && state.aiLogoVariant) {
            return state.aiLogoVariant;
        }
        state.aiLastAnalyzeTs = now;

        if (!state.aiSampleCanvas) {
            state.aiSampleCanvas = document.createElement('canvas');
            state.aiSampleCanvas.width = 96;
            state.aiSampleCanvas.height = 64;
        }
        const sc = state.aiSampleCanvas;
        const sctx = sc.getContext('2d', { willReadFrequently: true });
        const zx = Math.round(w * 0.02);
        const zy = Math.round(h * 0.02);
        const zw = Math.max(32, Math.round(w * 0.28));
        const zh = Math.max(32, Math.round(h * 0.24));

        try {
            sctx.drawImage(sourceCanvas, zx, zy, zw, zh, 0, 0, sc.width, sc.height);
            const data = sctx.getImageData(0, 0, sc.width, sc.height).data;
            const n = data.length / 4;
            let sumLum = 0, sumLumSq = 0, sumR = 0, sumG = 0, sumB = 0, sumSat = 0;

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

            const meanLum = sumLum / n;
            const stdDev = Math.sqrt(Math.max(0, (sumLumSq / n) - (meanLum * meanLum)));
            const meanSat = sumSat / n;
            const avgR = sumR / n, avgG = sumG / n, avgB = sumB / n;
            const isStrongGreen = avgG > avgR * 1.18 && avgG > avgB * 1.18 && meanSat > 0.28;

            let choice = 'color';
            if (meanLum < 140) {
                choice = 'white';
            } else if (meanLum < 185 && (isStrongGreen || meanSat > 0.32)) {
                choice = 'white';
            } else if (meanLum >= 230 && meanSat < 0.12) {
                choice = 'black';
            } else {
                choice = 'color';
            }
            state.aiLogoVariant = choice;
            return choice;
        } catch (_) {
            return state.aiLogoVariant || 'white';
        }
    }

    function drawAdaptiveLogoTopLeft(ctx, w, h) {
        const variant = analyzeVideoTopLeftAI(ctx.canvas, w, h);
        let logo = state.logoColor;
        if (variant === 'white') logo = state.logoWhite || state.logoColor;
        else if (variant === 'black') logo = state.logoBlack || state.logoColor;
        if (!logo) return;

        const minSide = Math.min(w, h);
        const pad = Math.round(minSide * 0.03);
        const lw = Math.round(minSide * 0.20);
        const lh = Math.round(lw * (logo.naturalHeight / logo.naturalWidth));

        // Pose directe du logo pur (sans aucun cadre ni arrière-plan)
        ctx.save();
        ctx.shadowColor = variant === 'white' ? 'rgba(0, 0, 0, 0.55)' : 'rgba(255, 255, 255, 0.35)';
        ctx.shadowBlur = Math.max(4, Math.round(lw * 0.05));
        ctx.shadowOffsetY = Math.max(1, Math.round(lw * 0.012));
        ctx.drawImage(logo, pad, pad, lw, lh);
        ctx.restore();
    }

    function drawOverlayFrame(ctx, w, h, isExport = false) {
        if (state.frameMode === 'custom' && state.customFrameImg) {
            ctx.drawImage(state.customFrameImg, 0, 0, w, h);
        } else if (state.frameMode === 'official' || state.frameMode === 'official_with_logo') {
            ctx.save();
            // 1. Bandeau bas officiel Explore Parakou (strictement en dessous de la vidéo)
            if (state.footerBanner) {
                const bw = w;
                const bh = Math.round(bw * (state.footerBanner.naturalHeight / state.footerBanner.naturalWidth));
                const by = h - bh;
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, by, bw, bh);
                ctx.drawImage(state.footerBanner, 0, by, bw, bh);
                ctx.fillStyle = '#D4A017';
                ctx.fillRect(0, by - 3, bw, 3);
            }

            // 2. Logo IA adaptatif en haut à gauche (s'adapte en temps réel à chaque plan de la vidéo)
            if (state.frameMode === 'official_with_logo') {
                drawAdaptiveLogoTopLeft(ctx, w, h);
            }
            ctx.restore();
        }

        // Logo Partenaire optionnel dans le coin supérieur droit
        if (state.partnerLogo) {
            const pLogo = state.partnerLogo;
            const pW0 = pLogo.naturalWidth || pLogo.width || 300;
            const pH0 = pLogo.naturalHeight || pLogo.height || 300;
            const pAspect = pW0 / pH0;
            const minSide = Math.min(w, h);
            const pad = Math.round(minSide * 0.03);
            const refH = Math.round(minSide * 0.16);
            let pH = refH;
            let pW = Math.round(pH * pAspect);
            const maxPW = Math.round(minSide * 0.24);
            if (pW > maxPW) {
                pW = maxPW;
                pH = Math.round(pW / pAspect);
            }
            const pX = w - pad - pW;
            const pY = pad;

            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
            ctx.shadowBlur = Math.max(4, Math.round(pW * 0.05));
            ctx.shadowOffsetY = 1;
            ctx.drawImage(pLogo, pX, pY, pW, pH);
            ctx.restore();
        }

        drawLabelsOnCanvas(ctx, w, h, isExport);
    }

    function pickOfficialOutroForDimensions(w, h) {
        const ratio = w / Math.max(1, h);
        if (ratio < 0.85) return state.outro9x16 || state.outro1x1 || state.outro16x9;
        if (ratio > 1.25) return state.outro16x9 || state.outro1x1 || state.outro9x16;
        return state.outro1x1 || state.outro9x16 || state.outro16x9;
    }

    function drawOutroSlide(ctx, w, h, alpha = 1) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

        const targetImg = (state.outroMode === 'custom' && state.customOutroImg)
            ? state.customOutroImg
            : pickOfficialOutroForDimensions(w, h);

        if (targetImg) {
            const cr = w / h;
            const ir = targetImg.naturalWidth / targetImg.naturalHeight;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            let dw = w, dh = h, dx = 0, dy = 0;
            if (ir > cr) {
                dh = w / ir;
                dy = (h - dh) / 2;
            } else {
                dw = h * ir;
                dx = (w - dw) / 2;
            }
            ctx.drawImage(targetImg, 0, 0, targetImg.naturalWidth, targetImg.naturalHeight, dx, dy, dw, dh);
            ctx.restore();
            return;
        }

        // Secours si l'image n'était pas encore chargée
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
    }

    function renderPreviewFrame(showOutroPreview = false) {
        const canvas = document.getElementById('vs-preview-canvas');
        if (!canvas) return;
        const dims = getCanvasDimensions();
        if (canvas.width !== dims.w || canvas.height !== dims.h) {
            canvas.width = dims.w;
            canvas.height = dims.h;
        }
        const ctx = canvas.getContext('2d');
        if (showOutroPreview && state.outroMode !== 'none') {
            drawOutroSlide(ctx, dims.w, dims.h, 1);
            return;
        }
        drawVideoFrame(ctx, dims.w, dims.h, state.videoEl);
        drawOverlayFrame(ctx, dims.w, dims.h, false);
    }

    function stopPreviewLoop() {
        if (state.previewRaf) {
            cancelAnimationFrame(state.previewRaf);
            state.previewRaf = null;
        }
    }

    function updatePlayButtonUI() {
        const playBtn = document.getElementById('vs-play-btn');
        if (!playBtn || !state.videoEl) return;
        playBtn.textContent = state.videoEl.paused ? 'Lire le clip' : 'Pause';
    }

    function updateTotalDurationUI() {
        const countEl = document.getElementById('vs-clips-count');
        const totalEl = document.getElementById('vs-total-duration');
        if (countEl) countEl.textContent = String(state.clips.length);
        const outroDur = state.outroMode === 'none' ? 0 : state.outroDuration;
        if (totalEl) totalEl.textContent = formatTime(getTotalClipsDuration() + outroDur);
    }

    function syncActiveClipControls() {
        const clip = getActiveClip();
        const seekRange = document.getElementById('vs-seek-range');
        const trimStartRange = document.getElementById('vs-trim-start');
        const trimEndRange = document.getElementById('vs-trim-end');
        const trimStartLabel = document.getElementById('vs-trim-start-label');
        const trimEndLabel = document.getElementById('vs-trim-end-label');
        const clipDurBadge = document.getElementById('vs-clip-duration-badge');
        const nameEl = document.getElementById('vs-video-filename');

        if (!clip) return;
        if (seekRange) {
            seekRange.min = '0';
            seekRange.max = String(clip.duration);
            seekRange.value = String(clip.trimStart);
        }
        if (trimStartRange) {
            trimStartRange.min = '0';
            trimStartRange.max = String(clip.duration);
            trimStartRange.value = String(clip.trimStart);
        }
        if (trimEndRange) {
            trimEndRange.min = '0';
            trimEndRange.max = String(clip.duration);
            trimEndRange.value = String(clip.trimEnd);
        }
        if (trimStartLabel) trimStartLabel.textContent = formatTime(clip.trimStart);
        if (trimEndLabel) trimEndLabel.textContent = formatTime(clip.trimEnd);
        if (clipDurBadge) clipDurBadge.textContent = `Durée retenue : ${formatTime(clip.trimEnd - clip.trimStart)}`;
        if (nameEl) nameEl.textContent = `Clip ${state.activeClipIndex + 1} : ${clip.name}`;
        updateTotalDurationUI();
    }

    function selectClip(index, autoPlay = false) {
        if (index < 0 || index >= state.clips.length) return;
        stopPreviewLoop();
        if (state.videoEl) state.videoEl.pause();
        state.activeClipIndex = index;
        const clip = state.clips[index];

        syncActiveClipControls();
        renderTimelineUI();

        const v = state.videoEl;
        if (!v) return;
        const needsSrcChange = v.src !== clip.url;
        v.muted = !state.keepVideoAudio;
        v.volume = state.videoAudioVol;

        const onReady = () => {
            v.currentTime = clip.trimStart;
            v.onseeked = () => {
                v.onseeked = null;
                state.aiLastAnalyzeTs = 0;
                renderPreviewFrame(false);
                const curEl = document.getElementById('vs-time-current');
                if (curEl) curEl.textContent = formatTime(v.currentTime);
                if (autoPlay) {
                    v.play().then(() => {
                        updatePlayButtonUI();
                        startPreviewLoop();
                    }).catch(() => {});
                } else {
                    updatePlayButtonUI();
                }
            };
        };

        if (needsSrcChange) {
            v.onloadeddata = () => {
                v.onloadeddata = null;
                onReady();
            };
            v.src = clip.url;
            v.load();
        } else {
            onReady();
        }
    }

    function startPreviewLoop() {
        stopPreviewLoop();
        const v = state.videoEl;
        const clip = getActiveClip();
        if (!v || !clip) return;

        const tick = () => {
            if (!v || v.paused || v.ended || state.isExporting) return;
            const curClip = getActiveClip();
            if (!curClip) return;

            if (v.currentTime >= curClip.trimEnd) {
                v.pause();
                if (state.playingAll && state.activeClipIndex + 1 < state.clips.length) {
                    selectClip(state.activeClipIndex + 1, true);
                    return;
                }
                state.playingAll = false;
                if (state.outroMode !== 'none') {
                    renderPreviewFrame(true);
                }
                updatePlayButtonUI();
                return;
            }
            renderPreviewFrame(false);
            const curEl = document.getElementById('vs-time-current');
            const seekRange = document.getElementById('vs-seek-range');
            if (curEl) curEl.textContent = formatTime(v.currentTime);
            if (seekRange) seekRange.value = String(v.currentTime);
            state.previewRaf = requestAnimationFrame(tick);
        };
        state.previewRaf = requestAnimationFrame(tick);
    }

    function renderTimelineUI() {
        const listEl = document.getElementById('vs-timeline-list');
        if (!listEl) return;
        updateTotalDurationUI();

        if (state.clips.length === 0) {
            listEl.innerHTML = '<div style="font-size:0.8rem; color:#94A3B8;">Aucune séquence.</div>';
            return;
        }

        listEl.innerHTML = '';
        state.clips.forEach((clip, idx) => {
            const isActive = idx === state.activeClipIndex;
            const keptDur = Math.max(0, clip.trimEnd - clip.trimStart);
            const row = document.createElement('div');
            row.style.cssText = `display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:8px 10px; border-radius:10px; cursor:pointer; background:${isActive ? '#ECFDF5' : '#F8FAFC'}; border:${isActive ? '2px solid #07220E' : '1px solid #E2E8F0'};`;

            row.innerHTML = `
                <span style="background:${isActive ? '#07220E' : '#CBD5E1'}; color:${isActive ? '#E2B13C' : '#334155'}; font-size:0.74rem; font-weight:800; padding:3px 8px; border-radius:999px;">#${idx + 1}</span>
                <div style="flex:1; min-width:120px;">
                    <div style="font-size:0.82rem; font-weight:700; color:#07220E; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${clip.name}</div>
                    <div style="font-size:0.74rem; color:#475569;">${formatTime(clip.trimStart)} → ${formatTime(clip.trimEnd)} <strong>(${formatTime(keptDur)})</strong></div>
                </div>
                <div style="display:flex; gap:4px;">
                    <button type="button" class="vs-clip-up" title="Déplacer avant" ${idx === 0 ? 'disabled' : ''} style="padding:4px 8px; border-radius:6px; border:1px solid #CBD5E1; background:#fff; cursor:pointer; font-size:0.78rem;">↑</button>
                    <button type="button" class="vs-clip-down" title="Déplacer après" ${idx === state.clips.length - 1 ? 'disabled' : ''} style="padding:4px 8px; border-radius:6px; border:1px solid #CBD5E1; background:#fff; cursor:pointer; font-size:0.78rem;">↓</button>
                    <button type="button" class="vs-clip-del" title="Retirer ce clip" style="padding:4px 8px; border-radius:6px; border:1px solid #FCA5A5; background:#FEF2F2; color:#B91C1C; cursor:pointer; font-size:0.76rem; font-weight:700;">✕</button>
                </div>
            `;

            row.addEventListener('click', (e) => {
                if (e.target.closest('button')) return;
                state.playingAll = false;
                selectClip(idx, false);
            });

            row.querySelector('.vs-clip-up').addEventListener('click', (e) => {
                e.stopPropagation();
                if (idx <= 0) return;
                const tmp = state.clips[idx - 1];
                state.clips[idx - 1] = state.clips[idx];
                state.clips[idx] = tmp;
                state.activeClipIndex = idx - 1;
                renderTimelineUI();
                syncActiveClipControls();
            });

            row.querySelector('.vs-clip-down').addEventListener('click', (e) => {
                e.stopPropagation();
                if (idx >= state.clips.length - 1) return;
                const tmp = state.clips[idx + 1];
                state.clips[idx + 1] = state.clips[idx];
                state.clips[idx] = tmp;
                state.activeClipIndex = idx + 1;
                renderTimelineUI();
                syncActiveClipControls();
            });

            row.querySelector('.vs-clip-del').addEventListener('click', (e) => {
                e.stopPropagation();
                const removed = state.clips.splice(idx, 1)[0];
                if (removed && !state.clips.some(c => c.url === removed.url)) {
                    try { URL.revokeObjectURL(removed.url); } catch (_) {}
                }
                if (state.clips.length === 0) {
                    purgeVideoStudioMemory();
                } else {
                    const nextIdx = Math.min(idx, state.clips.length - 1);
                    selectClip(nextIdx, false);
                }
            });

            listEl.appendChild(row);
        });
    }

    function purgeVideoStudioMemory() {
        stopPreviewLoop();
        state.playingAll = false;
        try {
            if (state.videoEl) {
                state.videoEl.pause();
                state.videoEl.removeAttribute('src');
                state.videoEl.load();
            }
            const uniqueUrls = new Set(state.clips.map(c => c.url));
            uniqueUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
            if (state.customAudioUrl) URL.revokeObjectURL(state.customAudioUrl);
        } catch (_) {}

        state.clips = [];
        state.activeClipIndex = -1;
        state.customAudioFile = null;
        state.customAudioUrl = null;

        const vInput = document.getElementById('vs-video-input');
        const aInput = document.getElementById('vs-audio-input');
        const workspace = document.getElementById('vs-editor-workspace');
        const audioLabel = document.getElementById('vs-audio-filename');
        const clearAudioBtn = document.getElementById('vs-clear-audio-btn');
        if (vInput) vInput.value = '';
        if (aInput) aInput.value = '';
        if (audioLabel) audioLabel.textContent = 'Aucun son personnalisé choisi';
        if (clearAudioBtn) clearAudioBtn.style.display = 'none';
        if (workspace) workspace.style.display = 'none';
        renderTimelineUI();
    }

    function pickBestVideoMimeType() {
        const candidates = [
            'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
            'video/mp4',
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm'
        ];
        for (const m of candidates) {
            if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
        }
        return 'video/webm';
    }

    async function pickSupportedH264Config(width, height, fps) {
        if (typeof VideoEncoder === 'undefined') return null;
        const codecs = [
            'avc1.420028', // Constrained Baseline L4.0 (ultra compatible WhatsApp Android/iPhone)
            'avc1.4d0028', // Main L4.0
            'avc1.640028', // High L4.0
            'avc1.42001f', // Constrained Baseline L3.1
            'avc1.42E01E'  // Baseline L3.0
        ];
        const bitrate = Math.min(4500000, Math.max(2200000, Math.round(width * height * 2.2)));
        for (const codec of codecs) {
            for (const hw of ['prefer-hardware', 'no-preference', 'prefer-software']) {
                const cfg = {
                    codec,
                    width,
                    height,
                    bitrate,
                    framerate: fps,
                    hardwareAcceleration: hw,
                    avc: { format: 'avc' }
                };
                try {
                    const res = await VideoEncoder.isConfigSupported(cfg);
                    if (res && res.supported) return cfg;
                } catch (_) {}
            }
        }
        return null;
    }

    async function renderMixedAudioBuffer(totalDuration, sampleRate, progressLabel) {
        const needVideoAudio = state.keepVideoAudio && state.videoAudioVol > 0;
        const needCustomAudio = Boolean(state.customAudioFile) && state.customAudioVol > 0;
        if (!needVideoAudio && !needCustomAudio) return null;

        const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!OfflineCtx) return null;

        const totalSamples = Math.max(sampleRate, Math.ceil(totalDuration * sampleRate));
        const offlineCtx = new OfflineCtx(2, totalSamples, sampleRate);
        const decodedCache = new Map();
        let hasAnyAudio = false;

        if (progressLabel) progressLabel.textContent = 'Préparation & mixage audio AAC universel...';

        if (needVideoAudio) {
            let offsetSec = 0;
            for (let i = 0; i < state.clips.length; i++) {
                const clip = state.clips[i];
                const clipDur = Math.max(0.1, clip.trimEnd - clip.trimStart);
                try {
                    let audioBuf = decodedCache.get(clip.url);
                    if (audioBuf === undefined) {
                        const arrBuf = await clip.file.arrayBuffer();
                        audioBuf = await offlineCtx.decodeAudioData(arrBuf.slice(0));
                        decodedCache.set(clip.url, audioBuf);
                    }
                    if (audioBuf && audioBuf.duration > 0) {
                        const src = offlineCtx.createBufferSource();
                        src.buffer = audioBuf;
                        const gain = offlineCtx.createGain();
                        gain.gain.value = state.videoAudioVol;
                        src.connect(gain);
                        gain.connect(offlineCtx.destination);
                        const safeStart = Math.min(clip.trimStart, Math.max(0, audioBuf.duration - 0.05));
                        const safeDur = Math.min(clipDur, Math.max(0.05, audioBuf.duration - safeStart));
                        src.start(offsetSec, safeStart, safeDur);
                        hasAnyAudio = true;
                    }
                } catch (_) {
                    decodedCache.set(clip.url, null);
                }
                offsetSec += clipDur;
            }
        }

        if (needCustomAudio && state.customAudioFile) {
            try {
                const arrBuf = await state.customAudioFile.arrayBuffer();
                const customBuf = await offlineCtx.decodeAudioData(arrBuf.slice(0));
                if (customBuf && customBuf.duration > 0) {
                    const src = offlineCtx.createBufferSource();
                    src.buffer = customBuf;
                    src.loop = true;
                    const gain = offlineCtx.createGain();
                    gain.gain.setValueAtTime(state.customAudioVol, 0);
                    if (totalDuration > 0.6) {
                        gain.gain.setValueAtTime(state.customAudioVol, Math.max(0, totalDuration - 0.45));
                        gain.gain.linearRampToValueAtTime(0.001, totalDuration);
                    }
                    src.connect(gain);
                    gain.connect(offlineCtx.destination);
                    src.start(0, 0, totalDuration);
                    hasAnyAudio = true;
                }
            } catch (err) {
                console.warn('[Studio Vidéo] Audio personnalisé non décodable:', err);
            }
        }

        if (!hasAnyAudio) return null;
        return await offlineCtx.startRendering();
    }

    async function seekVideoExact(videoEl, timeSec) {
        const clamped = Math.max(0, Math.min(timeSec, Math.max(0, (videoEl.duration || timeSec) - 0.015)));
        if (Math.abs(videoEl.currentTime - clamped) < 0.004 && videoEl.readyState >= 2) return;
        await new Promise((resolve) => {
            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                videoEl.removeEventListener('seeked', finish);
                resolve();
            };
            videoEl.addEventListener('seeked', finish, { once: true });
            videoEl.currentTime = clamped;
            setTimeout(finish, 300);
        });
    }

    async function exportWithWebCodecsMp4(exportCanvas, ctx, w, h, progressBar, progressLabel) {
        if (typeof VideoEncoder === 'undefined' || typeof Mp4Muxer === 'undefined') {
            return null;
        }

        const fps = 25;
        const frameDurationUs = Math.round(1000000 / fps);
        const videoConfig = await pickSupportedH264Config(w, h, fps);
        if (!videoConfig) return null;

        const totalClipsDur = getTotalClipsDuration();
        const outroDur = state.outroMode === 'none' ? 0 : Math.max(0, state.outroDuration);
        const totalDuration = totalClipsDur + outroDur;

        // 1. Mixage audio hors-ligne + vérification encodeur AAC universel
        const sampleRate = 44100;
        let aacSupported = false;
        const audioConfig = {
            codec: 'mp4a.40.2',
            sampleRate,
            numberOfChannels: 2,
            bitrate: 128000
        };
        if (typeof AudioEncoder !== 'undefined') {
            try {
                const aRes = await AudioEncoder.isConfigSupported(audioConfig);
                aacSupported = Boolean(aRes && aRes.supported);
            } catch (_) {}
        }

        let mixedAudio = null;
        if (aacSupported) {
            try {
                mixedAudio = await renderMixedAudioBuffer(totalDuration, sampleRate, progressLabel);
            } catch (aErr) {
                console.warn('[Studio Vidéo] Mixage audio ignoré:', aErr);
                mixedAudio = null;
            }
        }

        const hasAudioTrack = Boolean(mixedAudio && aacSupported);

        // 2. Initialisation du muxer MP4 standard (fastStart = moov au début → compatible WhatsApp/iPhone/Android)
        const muxerOptions = {
            target: new Mp4Muxer.ArrayBufferTarget(),
            video: {
                codec: 'avc',
                width: w,
                height: h
            },
            fastStart: 'in-memory',
            firstTimestampBehavior: 'offset'
        };
        if (hasAudioTrack) {
            muxerOptions.audio = {
                codec: 'aac',
                numberOfChannels: 2,
                sampleRate
            };
        }

        const muxer = new Mp4Muxer.Muxer(muxerOptions);

        let encoderError = null;
        const videoEncoder = new VideoEncoder({
            output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
            error: (err) => { encoderError = err; }
        });
        videoEncoder.configure(videoConfig);

        let audioEncoder = null;
        if (hasAudioTrack) {
            audioEncoder = new AudioEncoder({
                output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
                error: (err) => { console.warn('[Studio Vidéo] AudioEncoder warning:', err); }
            });
            audioEncoder.configure(audioConfig);
        }

        // 3. Encodage vidéo image par image (déterministe, fluide, aucune perte de trame)
        const totalFramesEst = Math.max(1, Math.round(totalDuration * fps));
        let frameIndex = 0;
        let lastRenderedVideo = null;

        for (let cIdx = 0; cIdx < state.clips.length; cIdx++) {
            const clip = state.clips[cIdx];
            const recVideo = document.createElement('video');
            recVideo.src = clip.url;
            recVideo.playsInline = true;
            recVideo.preload = 'auto';
            recVideo.muted = true;

            await new Promise((resolve, reject) => {
                recVideo.onloadeddata = resolve;
                recVideo.onerror = reject;
            });

            const clipDur = Math.max(0.1, clip.trimEnd - clip.trimStart);
            const clipFrames = Math.max(1, Math.round(clipDur * fps));
            lastRenderedVideo = recVideo;

            for (let f = 0; f < clipFrames; f++) {
                if (encoderError) throw encoderError;

                const targetTime = clip.trimStart + (f / fps);
                await seekVideoExact(recVideo, targetTime);

                drawVideoFrame(ctx, w, h, recVideo);
                drawOverlayFrame(ctx, w, h, true);

                const vFrame = new VideoFrame(exportCanvas, {
                    timestamp: frameIndex * frameDurationUs,
                    duration: frameDurationUs
                });
                videoEncoder.encode(vFrame, { keyFrame: frameIndex % 50 === 0 });
                vFrame.close();
                frameIndex++;

                while (videoEncoder.encodeQueueSize > 8) {
                    await new Promise(r => setTimeout(r, 15));
                }

                if (f % 3 === 0 || f === clipFrames - 1) {
                    const pct = Math.min(92, Math.round((frameIndex / totalFramesEst) * 92));
                    if (progressBar) progressBar.style.width = pct + '%';
                    if (progressLabel) progressLabel.textContent = `${pct}% — Encodage MP4 universel (Clip ${cIdx + 1}/${state.clips.length})...`;
                    await new Promise(r => setTimeout(r, 0));
                }
            }
        }

        // 4. Phase Outro Explore Parakou avec fondu doux
        if (outroDur > 0) {
            const outroFrames = Math.max(1, Math.round(outroDur * fps));
            const fadeFrames = Math.max(1, Math.round(0.5 * fps));

            for (let f = 0; f < outroFrames; f++) {
                if (encoderError) throw encoderError;

                const fadeAlpha = Math.min(1, f / fadeFrames);
                if (fadeAlpha < 1 && lastRenderedVideo) {
                    drawVideoFrame(ctx, w, h, lastRenderedVideo);
                    drawOverlayFrame(ctx, w, h, true);
                }
                drawOutroSlide(ctx, w, h, fadeAlpha);

                const vFrame = new VideoFrame(exportCanvas, {
                    timestamp: frameIndex * frameDurationUs,
                    duration: frameDurationUs
                });
                videoEncoder.encode(vFrame, { keyFrame: f === 0 || frameIndex % 50 === 0 });
                vFrame.close();
                frameIndex++;

                while (videoEncoder.encodeQueueSize > 8) {
                    await new Promise(r => setTimeout(r, 15));
                }

                if (f % 4 === 0 || f === outroFrames - 1) {
                    const pct = Math.min(95, Math.round((frameIndex / totalFramesEst) * 95));
                    if (progressBar) progressBar.style.width = pct + '%';
                    if (progressLabel) progressLabel.textContent = `${pct}% — Encodage de l'image de fin Explore Parakou...`;
                    await new Promise(r => setTimeout(r, 0));
                }
            }
        }

        // 5. Encodage de la piste audio AAC
        if (hasAudioTrack && audioEncoder && mixedAudio) {
            if (progressLabel) progressLabel.textContent = '96% — Encodage audio AAC haute compatibilité...';
            const left = mixedAudio.getChannelData(0);
            const right = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : left;
            const totalSamples = left.length;
            const chunkSize = 1024;

            for (let offset = 0; offset < totalSamples; offset += chunkSize) {
                const len = Math.min(chunkSize, totalSamples - offset);
                const planar = new Float32Array(len * 2);
                planar.set(left.subarray(offset, offset + len), 0);
                planar.set(right.subarray(offset, offset + len), len);

                const audioData = new AudioData({
                    format: 'f32-planar',
                    sampleRate,
                    numberOfFrames: len,
                    numberOfChannels: 2,
                    timestamp: Math.round((offset / sampleRate) * 1000000),
                    data: planar
                });
                audioEncoder.encode(audioData);
                audioData.close();

                if (audioEncoder.encodeQueueSize > 16) {
                    await new Promise(r => setTimeout(r, 10));
                }
            }
            await audioEncoder.flush();
            audioEncoder.close();
        }

        if (progressBar) progressBar.style.width = '98%';
        if (progressLabel) progressLabel.textContent = '98% — Finalisation du fichier MP4 universel...';

        await videoEncoder.flush();
        videoEncoder.close();
        if (encoderError) throw encoderError;

        muxer.finalize();
        return new Blob([muxer.target.buffer], { type: 'video/mp4' });
    }

    async function exportEditedVideo() {
        if (state.clips.length === 0 || state.isExporting) return;

        state.isExporting = true;
        state.playingAll = false;
        stopPreviewLoop();
        if (state.videoEl) state.videoEl.pause();

        const exportBtn = document.getElementById('vs-export-btn');
        const statusEl = document.getElementById('vs-status-msg');
        const progressBarWrap = document.getElementById('vs-progress-wrap');
        const progressBar = document.getElementById('vs-progress-bar');
        const progressLabel = document.getElementById('vs-progress-label');

        if (exportBtn) {
            exportBtn.disabled = true;
            exportBtn.textContent = 'Encodage MP4 Universel en cours...';
        }
        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = '#FEF9E7';
            statusEl.style.color = '#854D0E';
            statusEl.textContent = `Assemblage de ${state.clips.length} séquence(s) en MP4 universel (WhatsApp, TikTok, Instagram, Facebook)... Merci de laisser cet onglet ouvert.`;
        }
        if (progressBarWrap) progressBarWrap.style.display = 'block';

        const dims = getCanvasDimensions();
        const evenW = dims.w % 2 === 0 ? dims.w : dims.w - 1;
        const evenH = dims.h % 2 === 0 ? dims.h : dims.h - 1;
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = evenW;
        exportCanvas.height = evenH;
        const ctx = exportCanvas.getContext('2d');

        let blob = null;
        let ext = 'mp4';

        // Priorité 1 : Export MP4 universel H.264 + AAC + faststart (100% lisible sur WhatsApp Android/iPhone & partout)
        try {
            blob = await exportWithWebCodecsMp4(exportCanvas, ctx, evenW, evenH, progressBar, progressLabel);
        } catch (wcErr) {
            console.warn('[Studio Vidéo] WebCodecs MP4 indisponible, bascule MediaRecorder:', wcErr);
            blob = null;
        }

        // Secours uniquement si navigateur ancien sans WebCodecs
        if (!blob) {
            const streamTracks = [];
            const canvasStream = exportCanvas.captureStream(30);
            canvasStream.getVideoTracks().forEach(t => streamTracks.push(t));

            let audioCtx = null;
            let destNode = null;
            let customAudioEl = null;
            const needAudio = state.keepVideoAudio || Boolean(state.customAudioUrl);

            if (needAudio) {
                try {
                    const AudioContextCls = window.AudioContext || window.webkitAudioContext;
                    audioCtx = new AudioContextCls();
                    destNode = audioCtx.createMediaStreamDestination();

                    if (state.customAudioUrl) {
                        customAudioEl = new Audio(state.customAudioUrl);
                        customAudioEl.loop = true;
                        await new Promise((resolve) => {
                            customAudioEl.oncanplaythrough = resolve;
                            customAudioEl.onerror = resolve;
                            setTimeout(resolve, 1500);
                        });
                        const aSource = audioCtx.createMediaElementSource(customAudioEl);
                        const aGain = audioCtx.createGain();
                        aGain.gain.value = state.customAudioVol;
                        aSource.connect(aGain);
                        aGain.connect(destNode);
                    }

                    destNode.stream.getAudioTracks().forEach(t => streamTracks.push(t));
                } catch (audioErr) {
                    console.warn('[Studio Vidéo] Audio init notice:', audioErr);
                }
            }

            const combinedStream = new MediaStream(streamTracks);
            const mimeType = pickBestVideoMimeType();
            ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
            const chunks = [];

            const recorder = new MediaRecorder(combinedStream, {
                mimeType,
                videoBitsPerSecond: 6500000
            });
            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) chunks.push(e.data);
            };

            const totalClipsDur = getTotalClipsDuration();
            const outroDur = state.outroMode === 'none' ? 0 : Math.max(0, state.outroDuration);
            const totalDuration = totalClipsDur + outroDur;

            recorder.start(250);
            if (audioCtx && audioCtx.state === 'suspended') await audioCtx.resume();
            if (customAudioEl) {
                customAudioEl.currentTime = 0;
                customAudioEl.play().catch(() => {});
            }

            let accumulatedTime = 0;
            let lastRenderedVideo = null;

            for (let cIdx = 0; cIdx < state.clips.length; cIdx++) {
                const clip = state.clips[cIdx];
                const recVideo = document.createElement('video');
                recVideo.src = clip.url;
                recVideo.playsInline = true;
                recVideo.preload = 'auto';
                recVideo.muted = !state.keepVideoAudio;

                await new Promise((resolve, reject) => {
                    recVideo.onloadeddata = resolve;
                    recVideo.onerror = reject;
                });

                if (state.keepVideoAudio && audioCtx && destNode) {
                    try {
                        const vSource = audioCtx.createMediaElementSource(recVideo);
                        const vGain = audioCtx.createGain();
                        vGain.gain.value = state.videoAudioVol;
                        vSource.connect(vGain);
                        vGain.connect(destNode);
                    } catch (_) {}
                }

                recVideo.currentTime = clip.trimStart;
                await new Promise((resolve) => {
                    recVideo.onseeked = resolve;
                    setTimeout(resolve, 400);
                });

                await recVideo.play();
                lastRenderedVideo = recVideo;

                await new Promise((resolve) => {
                    const drawStep = () => {
                        const clipElapsed = Math.max(0, recVideo.currentTime - clip.trimStart);
                        drawVideoFrame(ctx, evenW, evenH, recVideo);
                        drawOverlayFrame(ctx, evenW, evenH, true);

                        const globalElapsed = accumulatedTime + clipElapsed;
                        const pct = Math.min(99, Math.round((globalElapsed / totalDuration) * 100));
                        if (progressBar) progressBar.style.width = pct + '%';
                        if (progressLabel) progressLabel.textContent = `${pct}% — Clip ${cIdx + 1}/${state.clips.length} (${formatTime(globalElapsed)} / ${formatTime(totalDuration)})`;

                        if (recVideo.currentTime >= clip.trimEnd || recVideo.ended) {
                            recVideo.pause();
                            resolve();
                            return;
                        }
                        requestAnimationFrame(drawStep);
                    };
                    requestAnimationFrame(drawStep);
                });

                accumulatedTime += Math.max(0.1, clip.trimEnd - clip.trimStart);
            }

            if (outroDur > 0) {
                const outroStartTs = performance.now();
                const outroMs = outroDur * 1000;
                await new Promise((resolve) => {
                    const drawOutroStep = (now) => {
                        const dt = now - outroStartTs;
                        const fadeAlpha = Math.min(1, dt / 500);
                        if (fadeAlpha < 1 && lastRenderedVideo) {
                            drawVideoFrame(ctx, evenW, evenH, lastRenderedVideo);
                            drawOverlayFrame(ctx, evenW, evenH, true);
                        }
                        drawOutroSlide(ctx, evenW, evenH, fadeAlpha);

                        const globalElapsed = totalClipsDur + (dt / 1000);
                        const pct = Math.min(99, Math.round((globalElapsed / totalDuration) * 100));
                        if (progressBar) progressBar.style.width = pct + '%';
                        if (progressLabel) progressLabel.textContent = `${pct}% — Ajout de l'image de fin Explore Parakou...`;

                        if (dt >= outroMs) {
                            resolve();
                            return;
                        }
                        requestAnimationFrame(drawOutroStep);
                    };
                    requestAnimationFrame(drawOutroStep);
                });
            }

            if (customAudioEl) customAudioEl.pause();

            blob = await new Promise((resolve) => {
                recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
                recorder.stop();
            });

            if (audioCtx) {
                try { await audioCtx.close(); } catch (_) {}
            }
        }

        const firstBase = (state.clips[0].name || 'montage').replace(/\.[^/.]+$/, '');
        const outName = state.clips.length > 1
            ? `${firstBase}_Montage_${state.clips.length}clips_ExploreParakou.${ext}`
            : `${firstBase}_ExploreParakou.${ext}`;

        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = outName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(dlUrl), 6000);

        if (progressBar) progressBar.style.width = '100%';
        if (progressLabel) progressLabel.textContent = '100% — Vidéo MP4 universelle enregistrée dans Téléchargements !';

        // Purge totale : aucune vidéo ne reste sur la plateforme
        purgeVideoStudioMemory();

        state.isExporting = false;
        if (exportBtn) {
            exportBtn.disabled = false;
            exportBtn.textContent = 'Exporter & Télécharger la vidéo HD';
        }
        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = '#ECFDF5';
            statusEl.style.color = '#065F46';
            statusEl.textContent = `Vidéo MP4 universelle « ${outName} » téléchargée (compatible WhatsApp, TikTok, Instagram, Facebook, PC & mobile) ! Tous les clips ont été effacés de la plateforme.`;
        }
        setTimeout(() => {
            if (progressBarWrap) progressBarWrap.style.display = 'none';
        }, 4500);
    }

    document.addEventListener('DOMContentLoaded', () => {
        const panel = document.getElementById('panel-video-studio');
        if (!panel) return;

        ensureOfficialLogos();

        const videoInput = document.getElementById('vs-video-input');
        const workspace = document.getElementById('vs-editor-workspace');
        const playBtn = document.getElementById('vs-play-btn');
        const playAllBtn = document.getElementById('vs-play-all-btn');
        const outroPreviewBtn = document.getElementById('vs-preview-outro-btn');
        const seekRange = document.getElementById('vs-seek-range');
        const setStartBtn = document.getElementById('vs-set-start-btn');
        const splitBtn = document.getElementById('vs-split-btn');
        const setEndBtn = document.getElementById('vs-set-end-btn');
        const trimStartRange = document.getElementById('vs-trim-start');
        const trimEndRange = document.getElementById('vs-trim-end');
        const formatSelect = document.getElementById('vs-format-select');
        const fitSelect = document.getElementById('vs-fit-select');
        const frameModeSelect = document.getElementById('vs-frame-mode');
        const customFrameWrap = document.getElementById('vs-custom-frame-wrap');
        const customFrameInput = document.getElementById('vs-custom-frame-input');
        const outroModeSelect = document.getElementById('vs-outro-mode');
        const customOutroWrap = document.getElementById('vs-custom-outro-wrap');
        const customOutroInput = document.getElementById('vs-custom-outro-input');
        const outroDurRange = document.getElementById('vs-outro-dur');
        const outroDurVal = document.getElementById('vs-outro-dur-val');
        const outroTextInput = document.getElementById('vs-outro-text');
        const keepAudioCheck = document.getElementById('vs-keep-audio');
        const videoVolRange = document.getElementById('vs-video-vol');
        const audioInput = document.getElementById('vs-audio-input');
        const audioFilename = document.getElementById('vs-audio-filename');
        const clearAudioBtn = document.getElementById('vs-clear-audio-btn');
        const customAudioVolRange = document.getElementById('vs-custom-audio-vol');
        const exportBtn = document.getElementById('vs-export-btn');
        const resetBtn = document.getElementById('vs-reset-btn');
        const addLabelBtn = document.getElementById('vs-add-label-btn');
        const labelsListEl = document.getElementById('vs-labels-list');
        const previewCanvas = document.getElementById('vs-preview-canvas');
        const vsPartnerInput = document.getElementById('vs-partner-logo-input');
        const vsPartnerClear = document.getElementById('vs-partner-logo-clear');
        const vsPartnerPreview = document.getElementById('vs-partner-logo-preview');

        if (vsPartnerInput) {
            vsPartnerInput.addEventListener('change', async (e) => {
                const f = Array.from(e.target.files || [])[0];
                vsPartnerInput.value = '';
                if (!f) return;
                const im = await loadFileAsImage(f);
                if (typeof window.epPreparePartnerLogo === 'function') {
                    const { canvas, bgRemoved } = window.epPreparePartnerLogo(im, f);
                    state.partnerLogo = canvas;
                    if (vsPartnerPreview) {
                        vsPartnerPreview.style.display = 'inline-flex';
                        vsPartnerPreview.innerHTML = `<img src="${canvas.toDataURL('image/png')}" alt="Logo partenaire" style="height:26px; width:auto; border-radius:4px;"><span style="font-size:0.74rem; font-weight:700; color:#065F46;">${bgRemoved ? 'Fond retiré auto' : 'PNG transparent'}</span>`;
                    }
                } else {
                    state.partnerLogo = im;
                }
                if (vsPartnerClear) vsPartnerClear.style.display = 'inline-block';
                renderPreviewFrame(false);
            });
        }

        if (vsPartnerClear) {
            vsPartnerClear.addEventListener('click', () => {
                state.partnerLogo = null;
                if (vsPartnerPreview) {
                    vsPartnerPreview.style.display = 'none';
                    vsPartnerPreview.innerHTML = '';
                }
                vsPartnerClear.style.display = 'none';
                renderPreviewFrame(false);
            });
        }

        state.videoEl = document.createElement('video');
        state.videoEl.playsInline = true;
        state.videoEl.preload = 'auto';

        // Ajout d'une ou plusieurs vidéos dans la timeline
        if (videoInput) {
            videoInput.addEventListener('change', async (e) => {
                const files = Array.from(e.target.files || []);
                videoInput.value = '';
                if (files.length === 0) return;

                await ensureOfficialLogos();
                const statusEl = document.getElementById('vs-status-msg');
                if (statusEl) {
                    statusEl.style.display = 'block';
                    statusEl.style.background = '#ECFDF5';
                    statusEl.style.color = '#065F46';
                    statusEl.textContent = `Chargement de ${files.length} vidéo(s)...`;
                }

                const firstNewIdx = state.clips.length;
                for (const file of files) {
                    try {
                        const url = URL.createObjectURL(file);
                        const meta = await loadVideoMetadata(url);
                        state.clips.push({
                            id: 'clip_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                            file,
                            url,
                            name: file.name,
                            duration: meta.duration,
                            width: meta.width,
                            height: meta.height,
                            trimStart: 0,
                            trimEnd: meta.duration
                        });
                    } catch (err) {
                        console.warn('[Studio Vidéo] Fichier ignoré:', file.name, err);
                    }
                }

                if (state.clips.length > 0) {
                    if (workspace) workspace.style.display = 'block';
                    selectClip(state.activeClipIndex === -1 ? 0 : firstNewIdx, false);
                    if (statusEl) {
                        statusEl.textContent = `${state.clips.length} séquence(s) prête(s) ! Vous pouvez découper, scinder ou coller d'autres vidéos.`;
                    }
                }
            });
        }

        if (playBtn) {
            playBtn.addEventListener('click', () => {
                const clip = getActiveClip();
                if (!state.videoEl || !clip) return;
                state.playingAll = false;
                if (state.videoEl.paused) {
                    if (state.videoEl.currentTime < clip.trimStart || state.videoEl.currentTime >= clip.trimEnd) {
                        state.videoEl.currentTime = clip.trimStart;
                    }
                    state.videoEl.muted = !state.keepVideoAudio;
                    state.videoEl.volume = state.videoAudioVol;
                    state.videoEl.play().then(() => {
                        updatePlayButtonUI();
                        startPreviewLoop();
                    }).catch(() => {});
                } else {
                    state.videoEl.pause();
                    stopPreviewLoop();
                    updatePlayButtonUI();
                }
            });
        }

        if (playAllBtn) {
            playAllBtn.addEventListener('click', () => {
                if (state.clips.length === 0) return;
                state.playingAll = true;
                selectClip(0, true);
            });
        }

        if (outroPreviewBtn) {
            outroPreviewBtn.addEventListener('click', () => {
                state.playingAll = false;
                if (state.videoEl) state.videoEl.pause();
                stopPreviewLoop();
                updatePlayButtonUI();
                renderPreviewFrame(true);
            });
        }

        // Déplacement précis sur le clip (scrubber)
        if (seekRange) {
            seekRange.addEventListener('input', () => {
                const clip = getActiveClip();
                if (!clip || !state.videoEl) return;
                const t = Math.max(0, Math.min(clip.duration, parseFloat(seekRange.value) || 0));
                state.videoEl.pause();
                stopPreviewLoop();
                updatePlayButtonUI();
                state.videoEl.currentTime = t;
                const curEl = document.getElementById('vs-time-current');
                if (curEl) curEl.textContent = formatTime(t);
                state.videoEl.onseeked = () => renderPreviewFrame(false);
            });
        }

        // Couper avant l'instant courant
        if (setStartBtn) {
            setStartBtn.addEventListener('click', () => {
                const clip = getActiveClip();
                if (!clip || !state.videoEl) return;
                const t = state.videoEl.currentTime;
                clip.trimStart = Math.max(0, Math.min(t, clip.trimEnd - 0.3));
                syncActiveClipControls();
                renderTimelineUI();
            });
        }

        // Couper après l'instant courant
        if (setEndBtn) {
            setEndBtn.addEventListener('click', () => {
                const clip = getActiveClip();
                if (!clip || !state.videoEl) return;
                const t = state.videoEl.currentTime;
                clip.trimEnd = Math.min(clip.duration, Math.max(t, clip.trimStart + 0.3));
                syncActiveClipControls();
                renderTimelineUI();
            });
        }

        // Scinder le clip en 2 morceaux exactement à l'instant courant
        if (splitBtn) {
            splitBtn.addEventListener('click', () => {
                const clip = getActiveClip();
                if (!clip || !state.videoEl) return;
                const t = state.videoEl.currentTime;
                if (t <= clip.trimStart + 0.3 || t >= clip.trimEnd - 0.3) {
                    const statusEl = document.getElementById('vs-status-msg');
                    if (statusEl) {
                        statusEl.style.display = 'block';
                        statusEl.style.background = '#FEF9E7';
                        statusEl.style.color = '#854D0E';
                        statusEl.textContent = 'Placez le curseur de position au milieu du clip (entre Début et Fin) pour le scinder en 2.';
                    }
                    return;
                }
                const origEnd = clip.trimEnd;
                clip.trimEnd = t;
                const part2 = {
                    ...clip,
                    id: 'clip_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                    name: clip.name.replace(/ \(Partie \d+\)$/, '') + ' (Suite)',
                    trimStart: t,
                    trimEnd: origEnd
                };
                state.clips.splice(state.activeClipIndex + 1, 0, part2);
                syncActiveClipControls();
                renderTimelineUI();

                const statusEl = document.getElementById('vs-status-msg');
                if (statusEl) {
                    statusEl.style.display = 'block';
                    statusEl.style.background = '#ECFDF5';
                    statusEl.style.color = '#065F46';
                    statusEl.textContent = `Clip scindé en 2 à ${formatTime(t)} ! Vous pouvez supprimer ou déplacer l'une des deux parties dans la timeline.`;
                }
            });
        }

        if (trimStartRange) {
            trimStartRange.addEventListener('input', () => {
                const clip = getActiveClip();
                if (!clip) return;
                const val = parseFloat(trimStartRange.value) || 0;
                clip.trimStart = Math.min(val, Math.max(0, clip.trimEnd - 0.3));
                syncActiveClipControls();
                renderTimelineUI();
                if (state.videoEl) {
                    state.videoEl.currentTime = clip.trimStart;
                    state.videoEl.onseeked = () => renderPreviewFrame(false);
                }
            });
        }

        if (trimEndRange) {
            trimEndRange.addEventListener('input', () => {
                const clip = getActiveClip();
                if (!clip) return;
                const val = parseFloat(trimEndRange.value) || clip.duration;
                clip.trimEnd = Math.max(val, Math.min(clip.duration, clip.trimStart + 0.3));
                syncActiveClipControls();
                renderTimelineUI();
            });
        }

        if (formatSelect) {
            formatSelect.addEventListener('change', () => {
                state.format = formatSelect.value;
                renderPreviewFrame(false);
            });
        }

        if (fitSelect) {
            fitSelect.addEventListener('change', () => {
                state.fitMode = fitSelect.value;
                renderPreviewFrame(false);
            });
        }

        if (frameModeSelect) {
            frameModeSelect.addEventListener('change', () => {
                state.frameMode = frameModeSelect.value;
                if (customFrameWrap) customFrameWrap.style.display = state.frameMode === 'custom' ? 'block' : 'none';
                renderPreviewFrame(false);
            });
        }

        if (customFrameInput) {
            customFrameInput.addEventListener('change', async (e) => {
                const f = Array.from(e.target.files || [])[0];
                if (!f) return;
                state.customFrameImg = await loadFileAsImage(f);
                state.frameMode = 'custom';
                if (frameModeSelect) frameModeSelect.value = 'custom';
                renderPreviewFrame(false);
            });
        }

        // Étiquettes multiples colorables et déplaçables
        const LABEL_PRESETS = [
            { bg: '#07220E', text: '#FFFFFF', title: 'Vert Royal' },
            { bg: '#D4A017', text: '#07220E', title: 'Or Kobourou' },
            { bg: '#DC2626', text: '#FFFFFF', title: 'Rouge' },
            { bg: '#FFFFFF', text: '#07220E', title: 'Blanc' },
            { bg: '#0F172A', text: '#FFFFFF', title: 'Noir' },
            { bg: '#1D4ED8', text: '#FFFFFF', title: 'Bleu' }
        ];

        function renderLabelsControls() {
            if (!labelsListEl) return;
            if (state.labels.length === 0) {
                labelsListEl.innerHTML = '<div style="font-size:0.78rem; color:#94A3B8; font-style:italic;">Aucune étiquette ajoutée. Cliquez sur « + Ajouter une étiquette ».</div>';
                return;
            }
            labelsListEl.innerHTML = '';
            state.labels.forEach((lbl, idx) => {
                const row = document.createElement('div');
                row.style.cssText = 'background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:10px; display:flex; flex-direction:column; gap:8px;';

                const presetHtml = LABEL_PRESETS.map(p =>
                    `<button type="button" data-preset-bg="${p.bg}" data-preset-txt="${p.text}" title="${p.title}" style="width:20px; height:20px; border-radius:50%; background:${p.bg}; border:2px solid ${lbl.bgColor.toLowerCase() === p.bg.toLowerCase() ? '#D4A017' : '#CBD5E1'}; cursor:pointer; padding:0;"></button>`
                ).join('');

                row.innerHTML = `
                    <div style="display:flex; gap:6px; align-items:center;">
                        <input type="text" class="vs-lbl-text" value="${(lbl.text || '').replace(/"/g, '&quot;')}" placeholder="Texte de l'étiquette..." style="flex:1; padding:7px 9px; border:1px solid #CBD5E1; border-radius:7px; font-size:0.84rem;">
                        <button type="button" class="vs-lbl-del" title="Supprimer cette étiquette" style="padding:6px 10px; border-radius:7px; border:1px solid #FCA5A5; background:#FEF2F2; color:#B91C1C; font-size:0.78rem; font-weight:700; cursor:pointer;">Suppr.</button>
                    </div>
                    <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; justify-content:space-between;">
                        <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
                            ${presetHtml}
                            <label title="Couleur de fond libre" style="display:inline-flex; align-items:center; gap:3px; font-size:0.74rem; color:#475569; margin-left:4px; cursor:pointer;">
                                Fond <input type="color" class="vs-lbl-bg" value="${lbl.bgColor}" style="width:24px; height:22px; border:none; padding:0; background:none; cursor:pointer;">
                            </label>
                            <label title="Couleur du texte" style="display:inline-flex; align-items:center; gap:3px; font-size:0.74rem; color:#475569; cursor:pointer;">
                                Texte <input type="color" class="vs-lbl-fg" value="${lbl.textColor}" style="width:24px; height:22px; border:none; padding:0; background:none; cursor:pointer;">
                            </label>
                        </div>
                        <select class="vs-lbl-size" style="padding:4px 6px; border:1px solid #CBD5E1; border-radius:6px; font-size:0.76rem; background:#fff;">
                            <option value="0.82" ${lbl.sizeScale === 0.82 ? 'selected' : ''}>Petit</option>
                            <option value="1" ${lbl.sizeScale === 1 ? 'selected' : ''}>Moyen</option>
                            <option value="1.28" ${lbl.sizeScale === 1.28 ? 'selected' : ''}>Grand</option>
                        </select>
                    </div>
                `;

                row.querySelector('.vs-lbl-text').addEventListener('input', (e) => {
                    lbl.text = e.target.value;
                    renderPreviewFrame(false);
                });
                row.querySelector('.vs-lbl-bg').addEventListener('input', (e) => {
                    lbl.bgColor = e.target.value;
                    renderPreviewFrame(false);
                });
                row.querySelector('.vs-lbl-fg').addEventListener('input', (e) => {
                    lbl.textColor = e.target.value;
                    renderPreviewFrame(false);
                });
                row.querySelector('.vs-lbl-size').addEventListener('change', (e) => {
                    lbl.sizeScale = parseFloat(e.target.value) || 1;
                    renderPreviewFrame(false);
                });
                row.querySelectorAll('[data-preset-bg]').forEach(pBtn => {
                    pBtn.addEventListener('click', () => {
                        lbl.bgColor = pBtn.getAttribute('data-preset-bg');
                        lbl.textColor = pBtn.getAttribute('data-preset-txt');
                        renderLabelsControls();
                        renderPreviewFrame(false);
                    });
                });
                row.querySelector('.vs-lbl-del').addEventListener('click', () => {
                    state.labels.splice(idx, 1);
                    renderLabelsControls();
                    renderPreviewFrame(false);
                });

                labelsListEl.appendChild(row);
            });
        }

        if (addLabelBtn) {
            addLabelBtn.addEventListener('click', () => {
                const count = state.labels.length;
                const yPct = Math.max(15, 86 - (count % 5) * 12);
                const preset = LABEL_PRESETS[count % LABEL_PRESETS.length];
                state.labels.push({
                    id: 'lbl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                    text: count === 0 ? 'Explore Parakou' : `Étiquette ${count + 1}`,
                    bgColor: preset.bg,
                    textColor: preset.text,
                    sizeScale: 1,
                    xPct: 50,
                    yPct
                });
                renderLabelsControls();
                renderPreviewFrame(false);
            });
        }

        if (previewCanvas) {
            previewCanvas.style.touchAction = 'none';

            function getCanvasCoords(ev) {
                const rect = previewCanvas.getBoundingClientRect();
                return {
                    x: (ev.clientX - rect.left) * (previewCanvas.width / rect.width),
                    y: (ev.clientY - rect.top) * (previewCanvas.height / rect.height)
                };
            }

            function findLabelAt(cx, cy) {
                const ctx = previewCanvas.getContext('2d');
                for (let i = state.labels.length - 1; i >= 0; i--) {
                    const lbl = state.labels[i];
                    if (!lbl.text || !lbl.text.trim()) continue;
                    const m = computeLabelMetrics(ctx, lbl, previewCanvas.width, previewCanvas.height);
                    if (cx >= m.x && cx <= m.x + m.w && cy >= m.y && cy <= m.y + m.h) {
                        return { lbl, m };
                    }
                }
                return null;
            }

            previewCanvas.addEventListener('pointerdown', (ev) => {
                if (!state.labels.length) return;
                const pt = getCanvasCoords(ev);
                const hit = findLabelAt(pt.x, pt.y);
                if (!hit) return;
                state.draggingLabelId = hit.lbl.id;
                state.dragOffsetX = pt.x - (hit.m.x + hit.m.w / 2);
                state.dragOffsetY = pt.y - (hit.m.y + hit.m.h / 2);
                previewCanvas.setPointerCapture(ev.pointerId);
                previewCanvas.style.cursor = 'grabbing';
                renderPreviewFrame(false);
            });

            previewCanvas.addEventListener('pointermove', (ev) => {
                const pt = getCanvasCoords(ev);
                if (state.draggingLabelId) {
                    const lbl = state.labels.find(l => l.id === state.draggingLabelId);
                    if (!lbl) return;
                    lbl.xPct = Math.max(4, Math.min(96, ((pt.x - state.dragOffsetX) / previewCanvas.width) * 100));
                    lbl.yPct = Math.max(4, Math.min(96, ((pt.y - state.dragOffsetY) / previewCanvas.height) * 100));
                    renderPreviewFrame(false);
                } else {
                    previewCanvas.style.cursor = findLabelAt(pt.x, pt.y) ? 'grab' : 'default';
                }
            });

            const endDrag = (ev) => {
                if (!state.draggingLabelId) return;
                state.draggingLabelId = null;
                previewCanvas.style.cursor = 'default';
                try { previewCanvas.releasePointerCapture(ev.pointerId); } catch (_) {}
                renderPreviewFrame(false);
            };
            previewCanvas.addEventListener('pointerup', endDrag);
            previewCanvas.addEventListener('pointercancel', endDrag);
        }

        const outroEnableCheck = document.getElementById('vs-outro-enable');
        if (outroEnableCheck) {
            outroEnableCheck.addEventListener('change', () => {
                if (!outroEnableCheck.checked) {
                    state.outroMode = 'none';
                } else {
                    state.outroMode = state.customOutroImg ? 'custom' : 'official';
                }
                updateTotalDurationUI();
            });
        }

        if (customOutroInput) {
            customOutroInput.addEventListener('change', async (e) => {
                const f = Array.from(e.target.files || [])[0];
                if (!f) return;
                state.customOutroImg = await loadFileAsImage(f);
                state.outroMode = 'custom';
                if (outroEnableCheck) outroEnableCheck.checked = true;
                renderPreviewFrame(true);
                updateTotalDurationUI();
            });
        }

        if (outroDurRange) {
            outroDurRange.addEventListener('input', () => {
                state.outroDuration = parseFloat(outroDurRange.value) || 0;
                if (outroDurVal) outroDurVal.textContent = state.outroDuration + ' s';
                updateTotalDurationUI();
            });
        }

        if (outroTextInput) {
            outroTextInput.addEventListener('input', () => {
                state.outroSubtitle = outroTextInput.value;
            });
        }

        if (keepAudioCheck) {
            keepAudioCheck.addEventListener('change', () => {
                state.keepVideoAudio = keepAudioCheck.checked;
                if (state.videoEl) state.videoEl.muted = !state.keepVideoAudio;
            });
        }

        if (videoVolRange) {
            videoVolRange.addEventListener('input', () => {
                state.videoAudioVol = parseFloat(videoVolRange.value) / 100;
                if (state.videoEl) state.videoEl.volume = state.videoAudioVol;
            });
        }

        if (audioInput) {
            audioInput.addEventListener('change', (e) => {
                const f = Array.from(e.target.files || [])[0];
                audioInput.value = '';
                if (!f) return;
                if (state.customAudioUrl) URL.revokeObjectURL(state.customAudioUrl);
                state.customAudioFile = f;
                state.customAudioUrl = URL.createObjectURL(f);
                if (audioFilename) audioFilename.textContent = `Son choisi : ${f.name}`;
                if (clearAudioBtn) clearAudioBtn.style.display = 'inline-block';
            });
        }

        if (clearAudioBtn) {
            clearAudioBtn.addEventListener('click', () => {
                if (state.customAudioUrl) URL.revokeObjectURL(state.customAudioUrl);
                state.customAudioFile = null;
                state.customAudioUrl = null;
                if (audioFilename) audioFilename.textContent = 'Aucun son personnalisé choisi';
                clearAudioBtn.style.display = 'none';
            });
        }

        if (customAudioVolRange) {
            customAudioVolRange.addEventListener('input', () => {
                state.customAudioVol = parseFloat(customAudioVolRange.value) / 100;
            });
        }

        if (exportBtn) {
            exportBtn.addEventListener('click', exportEditedVideo);
        }

        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                purgeVideoStudioMemory();
                const statusEl = document.getElementById('vs-status-msg');
                if (statusEl) statusEl.style.display = 'none';
            });
        }

        renderLabelsControls();
        window.addEventListener('pagehide', purgeVideoStudioMemory);
    });
})();

/**
 * Explore Parakou — Studio Vidéo (Montage Rapide, Cadre Transparent, Outro & Audio)
 * 100 % local dans le navigateur (zéro stockage serveur, purge automatique après téléchargement).
 * - Import vidéo + découpe Début/Fin
 * - Formats : Original, 9:16 (Reels/TikTok), 1:1 (Carré), 16:9 (Paysage)
 * - Superposition de cadre PNG transparent (officiel intégré ou importé)
 * - Image de fin personnalisée (Outro officiel Explore Parakou ou image importée) avec fondu
 * - Audio : garder le son original (coché par défaut), possibilité de décocher et/ou choisir son propre son
 */

(function () {
    const state = {
        videoFile: null,
        videoUrl: null,
        videoEl: null,
        duration: 0,
        trimStart: 0,
        trimEnd: 0,
        format: 'original',      // 'original' | '9:16' | '1:1' | '16:9'
        fitMode: 'blur',         // 'blur' | 'cover'
        frameMode: 'official',   // 'official' | 'custom' | 'none'
        customFrameImg: null,
        rubriqueText: '',
        outroMode: 'official',   // 'official' | 'custom' | 'none'
        outroDuration: 3,        // secondes (0 à 6)
        outroSubtitle: 'Parakou, le Cœur battant du Bénin',
        customOutroImg: null,
        keepVideoAudio: true,
        videoAudioVol: 1.0,
        customAudioFile: null,
        customAudioUrl: null,
        customAudioVol: 0.85,
        logoColor: null,
        logoWhite: null,
        isExporting: false,
        previewRaf: null
    };

    function formatTime(sec) {
        if (!isFinite(sec) || sec < 0) return '00:00';
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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

    async function ensureOfficialLogos() {
        if (state.logoColor && state.logoWhite) return;
        const srcColor = (window.EP_OFFICIAL_LOGOS && window.EP_OFFICIAL_LOGOS.color) || 'assets/images/logos/logo-couleur.png';
        const srcWhite = (window.EP_OFFICIAL_LOGOS && window.EP_OFFICIAL_LOGOS.white) || 'assets/images/logos/logo-blanc.png';
        try {
            const [c, w] = await Promise.all([loadImg(srcColor), loadImg(srcWhite)]);
            state.logoColor = c;
            state.logoWhite = w;
        } catch (err) {
            console.warn('[Studio Vidéo] Logos officiels notice:', err);
        }
    }

    function getCanvasDimensions() {
        const vw = (state.videoEl && state.videoEl.videoWidth) || 1280;
        const vh = (state.videoEl && state.videoEl.videoHeight) || 720;

        if (state.format === '9:16') return { w: 720, h: 1280 };
        if (state.format === '1:1') return { w: 1080, h: 1080 };
        if (state.format === '16:9') return { w: 1280, h: 720 };

        // Format original plafonné à 1280px max côté long pour un export fluide sans saccade
        const maxSide = 1280;
        if (vw <= maxSide && vh <= maxSide) {
            // Dimensions paires requises par les codecs vidéo
            return { w: vw - (vw % 2), h: vh - (vh % 2) };
        }
        if (vw >= vh) {
            const h = Math.round((vh / vw) * maxSide);
            return { w: maxSide, h: h - (h % 2) };
        } else {
            const w = Math.round((vw / vh) * maxSide);
            return { w: w - (w % 2), h: maxSide };
        }
    }

    function drawVideoFrame(ctx, w, h) {
        const v = state.videoEl;
        if (!v || !v.videoWidth || !v.videoHeight) {
            ctx.fillStyle = '#07220E';
            ctx.fillRect(0, 0, w, h);
            return;
        }

        const vw = v.videoWidth;
        const vh = v.videoHeight;
        const canvasRatio = w / h;
        const videoRatio = vw / vh;

        if (state.fitMode === 'cover' || Math.abs(canvasRatio - videoRatio) < 0.03) {
            let sx = 0, sy = 0, sw = vw, sh = vh;
            if (videoRatio > canvasRatio) {
                sw = vh * canvasRatio;
                sx = (vw - sw) / 2;
            } else {
                sh = vw / canvasRatio;
                sy = (vh - sh) / 2;
            }
            ctx.drawImage(v, sx, sy, sw, sh, 0, 0, w, h);
        } else {
            // Fond flouté harmonieux + vidéo entière centrée
            ctx.save();
            ctx.filter = 'blur(22px) brightness(0.55)';
            let bsx = 0, bsy = 0, bsw = vw, bsh = vh;
            if (videoRatio > canvasRatio) {
                bsw = vh * canvasRatio;
                bsx = (vw - bsw) / 2;
            } else {
                bsh = vw / canvasRatio;
                bsy = (vh - bsh) / 2;
            }
            ctx.drawImage(v, bsx, bsy, bsw, bsh, -20, -20, w + 40, h + 40);
            ctx.restore();

            let dw = w, dh = h, dx = 0, dy = 0;
            if (videoRatio > canvasRatio) {
                dh = w / videoRatio;
                dy = (h - dh) / 2;
            } else {
                dw = h * videoRatio;
                dx = (w - dw) / 2;
            }
            ctx.drawImage(v, 0, 0, vw, vh, dx, dy, dw, dh);
        }
    }

    function drawOverlayFrame(ctx, w, h) {
        if (state.frameMode === 'none') return;

        if (state.frameMode === 'custom' && state.customFrameImg) {
            ctx.drawImage(state.customFrameImg, 0, 0, w, h);
            return;
        }

        // Cadre officiel Explore Parakou (transparent au centre, filet Or + Logo haut-gauche + rubrique optionnelle)
        const minSide = Math.min(w, h);
        const pad = Math.round(minSide * 0.028);

        ctx.save();
        // Filet doré chic autour de la vidéo
        ctx.strokeStyle = 'rgba(226, 177, 60, 0.85)';
        ctx.lineWidth = Math.max(2, Math.round(minSide * 0.004));
        ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

        // Logo officiel en haut à gauche
        const logo = state.logoWhite || state.logoColor;
        if (logo) {
            const lw = Math.round(minSide * 0.21);
            const lh = Math.round(lw * (logo.naturalHeight / logo.naturalWidth));
            const lx = pad + Math.round(minSide * 0.025);
            const ly = pad + Math.round(minSide * 0.022);
            ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
            ctx.shadowBlur = Math.max(6, Math.round(lw * 0.08));
            ctx.drawImage(logo, lx, ly, lw, lh);
            ctx.shadowColor = 'transparent';
        }

        // Bandeau bas discret avec titre de rubrique (si renseigné) ou signature Explore Parakou
        const label = (state.rubriqueText || '').trim();
        if (label) {
            const barH = Math.round(minSide * 0.075);
            const barY = h - pad - barH - Math.round(minSide * 0.015);
            const barX = pad + Math.round(minSide * 0.025);
            ctx.font = `700 ${Math.max(16, Math.round(minSide * 0.032))}px Aptos, Segoe UI, sans-serif`;
            const textW = ctx.measureText(label).width;
            const pillW = Math.min(w - pad * 3, textW + Math.round(minSide * 0.07));

            ctx.fillStyle = 'rgba(7, 34, 14, 0.82)';
            ctx.beginPath();
            ctx.roundRect(barX, barY, pillW, barH, Math.round(barH * 0.25));
            ctx.fill();
            ctx.strokeStyle = '#E2B13C';
            ctx.lineWidth = Math.max(1.5, Math.round(minSide * 0.0025));
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, barX + Math.round(minSide * 0.035), barY + barH / 2);
        }
        ctx.restore();
    }

    function drawOutroSlide(ctx, w, h, alpha = 1) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

        if (state.outroMode === 'custom' && state.customOutroImg) {
            // Image de fin importée par l'utilisateur (cadrage plein cadre propre)
            const im = state.customOutroImg;
            const cr = w / h;
            const ir = im.naturalWidth / im.naturalHeight;
            ctx.fillStyle = '#07220E';
            ctx.fillRect(0, 0, w, h);
            let dw = w, dh = h, dx = 0, dy = 0;
            if (ir > cr) {
                dh = w / ir;
                dy = (h - dh) / 2;
            } else {
                dw = h * ir;
                dx = (w - dw) / 2;
            }
            ctx.drawImage(im, 0, 0, im.naturalWidth, im.naturalHeight, dx, dy, dw, dh);
            ctx.restore();
            return;
        }

        // Outro Officiel Explore Parakou (Vert Royal + Or Kobourou + Logo officiel + contacts)
        const minSide = Math.min(w, h);
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#07220E');
        grad.addColorStop(1, '#0F3D1C');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Double cadre doré chic
        const m = Math.round(minSide * 0.045);
        ctx.strokeStyle = '#D4A017';
        ctx.lineWidth = Math.max(2, Math.round(minSide * 0.004));
        ctx.strokeRect(m, m, w - m * 2, h - m * 2);

        // Logo officiel centré
        const logo = state.logoWhite || state.logoColor;
        const centerX = w / 2;
        let curY = h * 0.24;

        if (logo) {
            const lw = Math.round(minSide * 0.48);
            const lh = Math.round(lw * (logo.naturalHeight / logo.naturalWidth));
            ctx.drawImage(logo, centerX - lw / 2, curY, lw, lh);
            curY += lh + Math.round(minSide * 0.06);
        } else {
            curY = h * 0.42;
        }

        // Filet doré central
        const lineW = Math.round(minSide * 0.24);
        ctx.fillStyle = '#E2B13C';
        ctx.fillRect(centerX - lineW / 2, curY, lineW, Math.max(3, Math.round(minSide * 0.005)));
        curY += Math.round(minSide * 0.065);

        // Slogan personnalisable
        const slogan = (state.outroSubtitle || 'Parakou, le Cœur battant du Bénin').trim();
        ctx.fillStyle = '#E2B13C';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${Math.max(20, Math.round(minSide * 0.045))}px Aptos, Segoe UI, sans-serif`;
        ctx.fillText(slogan, centerX, curY);
        curY += Math.round(minSide * 0.075);

        // Coordonnées officielles
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 ${Math.max(14, Math.round(minSide * 0.028))}px Aptos, Segoe UI, sans-serif`;
        ctx.fillText('www.exploreparakou.bj   •   @exploreparakou', centerX, curY);
        curY += Math.round(minSide * 0.048);
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.font = `400 ${Math.max(13, Math.round(minSide * 0.024))}px Aptos, Segoe UI, sans-serif`;
        ctx.fillText('Tél / WhatsApp : +229 01 52 81 81 00', centerX, curY);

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
        drawVideoFrame(ctx, dims.w, dims.h);
        drawOverlayFrame(ctx, dims.w, dims.h);
    }

    function startPreviewLoop() {
        stopPreviewLoop();
        const v = state.videoEl;
        if (!v) return;
        const tick = () => {
            if (!v || v.paused || v.ended || state.isExporting) return;
            if (v.currentTime >= state.trimEnd) {
                v.pause();
                if (state.outroMode !== 'none') {
                    renderPreviewFrame(true);
                }
                updatePlayButtonUI();
                return;
            }
            renderPreviewFrame(false);
            const curEl = document.getElementById('vs-time-current');
            if (curEl) curEl.textContent = formatTime(v.currentTime);
            state.previewRaf = requestAnimationFrame(tick);
        };
        state.previewRaf = requestAnimationFrame(tick);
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
        playBtn.textContent = state.videoEl.paused ? 'Lire l\'aperçu' : 'Pause';
    }

    function purgeVideoStudioMemory() {
        stopPreviewLoop();
        try {
            if (state.videoEl) {
                state.videoEl.pause();
                state.videoEl.removeAttribute('src');
                state.videoEl.load();
            }
            if (state.videoUrl) URL.revokeObjectURL(state.videoUrl);
            if (state.customAudioUrl) URL.revokeObjectURL(state.customAudioUrl);
        } catch (_) {}

        state.videoFile = null;
        state.videoUrl = null;
        state.duration = 0;
        state.trimStart = 0;
        state.trimEnd = 0;
        state.customAudioFile = null;
        state.customAudioUrl = null;

        const vInput = document.getElementById('vs-video-input');
        const aInput = document.getElementById('vs-audio-input');
        const workspace = document.getElementById('vs-editor-workspace');
        const audioLabel = document.getElementById('vs-audio-filename');
        if (vInput) vInput.value = '';
        if (aInput) aInput.value = '';
        if (audioLabel) audioLabel.textContent = 'Aucun son personnalisé choisi';
        if (workspace) workspace.style.display = 'none';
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

    async function exportEditedVideo() {
        if (!state.videoEl || !state.videoFile || state.isExporting) return;

        state.isExporting = true;
        stopPreviewLoop();
        state.videoEl.pause();

        const exportBtn = document.getElementById('vs-export-btn');
        const statusEl = document.getElementById('vs-status-msg');
        const progressBarWrap = document.getElementById('vs-progress-wrap');
        const progressBar = document.getElementById('vs-progress-bar');
        const progressLabel = document.getElementById('vs-progress-label');

        if (exportBtn) {
            exportBtn.disabled = true;
            exportBtn.textContent = 'Montage & Export en cours...';
        }
        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = '#FEF9E7';
            statusEl.style.color = '#854D0E';
            statusEl.textContent = 'Export HD en cours... Merci de laisser cet onglet ouvert jusqu\'à la fin.';
        }
        if (progressBarWrap) progressBarWrap.style.display = 'block';

        const dims = getCanvasDimensions();
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = dims.w;
        exportCanvas.height = dims.h;
        const ctx = exportCanvas.getContext('2d');

        // Préparer un lecteur vidéo dédié pour l'export propre (avec Web Audio API)
        const recVideo = document.createElement('video');
        recVideo.src = state.videoUrl;
        recVideo.playsInline = true;
        recVideo.preload = 'auto';
        recVideo.muted = false;

        await new Promise((resolve, reject) => {
            recVideo.onloadeddata = resolve;
            recVideo.onerror = reject;
        });

        let audioCtx = null;
        let destNode = null;
        let customAudioEl = null;
        const streamTracks = [];

        const canvasStream = exportCanvas.captureStream(30);
        canvasStream.getVideoTracks().forEach(t => streamTracks.push(t));

        // Mixage Audio (Son original si coché + Son personnalisé si choisi)
        const needAudio = state.keepVideoAudio || Boolean(state.customAudioUrl);
        if (needAudio) {
            try {
                const AudioContextCls = window.AudioContext || window.webkitAudioContext;
                audioCtx = new AudioContextCls();
                destNode = audioCtx.createMediaStreamDestination();

                if (state.keepVideoAudio) {
                    const vSource = audioCtx.createMediaElementSource(recVideo);
                    const vGain = audioCtx.createGain();
                    vGain.gain.value = state.videoAudioVol;
                    vSource.connect(vGain);
                    vGain.connect(destNode);
                } else {
                    recVideo.muted = true;
                }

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
                console.warn('[Studio Vidéo] Audio mix fallback:', audioErr);
                recVideo.muted = !state.keepVideoAudio;
            }
        } else {
            recVideo.muted = true;
        }

        const combinedStream = new MediaStream(streamTracks);
        const mimeType = pickBestVideoMimeType();
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const chunks = [];

        const recorder = new MediaRecorder(combinedStream, {
            mimeType,
            videoBitsPerSecond: 6500000 // 6.5 Mbps Haute Définition
        });

        recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) chunks.push(e.data);
        };

        const clipDuration = Math.max(0.5, state.trimEnd - state.trimStart);
        const outroDur = state.outroMode === 'none' ? 0 : Math.max(0, state.outroDuration);
        const totalDuration = clipDuration + outroDur;

        // Remplacer temporairement state.videoEl pour drawVideoFrame
        const origPreviewVideo = state.videoEl;
        state.videoEl = recVideo;

        recVideo.currentTime = state.trimStart;
        await new Promise((resolve) => {
            recVideo.onseeked = resolve;
            setTimeout(resolve, 400);
        });

        recorder.start(250);
        if (audioCtx && audioCtx.state === 'suspended') await audioCtx.resume();
        await recVideo.play();
        if (customAudioEl) {
            customAudioEl.currentTime = 0;
            customAudioEl.play().catch(() => {});
        }

        // Phase 1 : Rendu de la vidéo + cadre transparent
        await new Promise((resolve) => {
            const drawStep = () => {
                const elapsed = Math.max(0, recVideo.currentTime - state.trimStart);
                drawVideoFrame(ctx, dims.w, dims.h);
                drawOverlayFrame(ctx, dims.w, dims.h);

                const pct = Math.min(99, Math.round((elapsed / totalDuration) * 100));
                if (progressBar) progressBar.style.width = pct + '%';
                if (progressLabel) progressLabel.textContent = `${pct}% — Montage vidéo (${formatTime(elapsed)} / ${formatTime(totalDuration)})`;

                if (recVideo.currentTime >= state.trimEnd || recVideo.ended) {
                    recVideo.pause();
                    resolve();
                    return;
                }
                requestAnimationFrame(drawStep);
            };
            requestAnimationFrame(drawStep);
        });

        // Phase 2 : Rendu de l'Image de Fin (Outro Explore Parakou) avec fondu enchaîné
        if (outroDur > 0) {
            const outroStartTs = performance.now();
            const outroMs = outroDur * 1000;
            await new Promise((resolve) => {
                const drawOutroStep = (now) => {
                    const dt = now - outroStartTs;
                    const fadeAlpha = Math.min(1, dt / 500); // Fondu doux 0.5s
                    if (fadeAlpha < 1) {
                        drawVideoFrame(ctx, dims.w, dims.h);
                        drawOverlayFrame(ctx, dims.w, dims.h);
                    }
                    drawOutroSlide(ctx, dims.w, dims.h, fadeAlpha);

                    const totalElapsed = clipDuration + (dt / 1000);
                    const pct = Math.min(99, Math.round((totalElapsed / totalDuration) * 100));
                    if (progressBar) progressBar.style.width = pct + '%';
                    if (progressLabel) progressLabel.textContent = `${pct}% — Ajout de l'écran de fin Explore Parakou...`;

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
        state.videoEl = origPreviewVideo;

        // Finalisation du fichier & téléchargement direct
        const blob = await new Promise((resolve) => {
            recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
            recorder.stop();
        });

        if (audioCtx) {
            try { await audioCtx.close(); } catch (_) {}
        }

        const baseName = (state.videoFile.name || 'video').replace(/\.[^/.]+$/, '');
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = `${baseName}_ExploreParakou.${ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(dlUrl), 6000);

        if (progressBar) progressBar.style.width = '100%';
        if (progressLabel) progressLabel.textContent = '100% — Vidéo enregistrée dans Téléchargements !';

        // Purge totale de la mémoire : aucune vidéo ne reste sur la plateforme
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
            statusEl.textContent = `Vidéo « ${baseName}_ExploreParakou.${ext} » téléchargée ! Le fichier a été automatiquement effacé de la plateforme (zéro stockage).`;
        }
        setTimeout(() => {
            if (progressBarWrap) progressBarWrap.style.display = 'none';
        }, 4000);
    }

    document.addEventListener('DOMContentLoaded', () => {
        const panel = document.getElementById('panel-video-studio');
        if (!panel) return;

        ensureOfficialLogos();

        const videoInput = document.getElementById('vs-video-input');
        const workspace = document.getElementById('vs-editor-workspace');
        const playBtn = document.getElementById('vs-play-btn');
        const outroPreviewBtn = document.getElementById('vs-preview-outro-btn');
        const trimStartRange = document.getElementById('vs-trim-start');
        const trimEndRange = document.getElementById('vs-trim-end');
        const trimStartLabel = document.getElementById('vs-trim-start-label');
        const trimEndLabel = document.getElementById('vs-trim-end-label');
        const formatSelect = document.getElementById('vs-format-select');
        const fitSelect = document.getElementById('vs-fit-select');
        const frameModeSelect = document.getElementById('vs-frame-mode');
        const customFrameWrap = document.getElementById('vs-custom-frame-wrap');
        const customFrameInput = document.getElementById('vs-custom-frame-input');
        const rubriqueInput = document.getElementById('vs-rubrique-input');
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

        // Création du lecteur vidéo caché pour prévisualisation
        state.videoEl = document.createElement('video');
        state.videoEl.playsInline = true;
        state.videoEl.preload = 'auto';

        if (videoInput) {
            videoInput.addEventListener('change', async (e) => {
                const files = Array.from(e.target.files || []);
                videoInput.value = '';
                const file = files[0];
                if (!file) return;

                await ensureOfficialLogos();
                if (state.videoUrl) URL.revokeObjectURL(state.videoUrl);

                state.videoFile = file;
                state.videoUrl = URL.createObjectURL(file);
                state.videoEl.src = state.videoUrl;
                state.videoEl.muted = !state.keepVideoAudio;
                state.videoEl.volume = state.videoAudioVol;

                const statusEl = document.getElementById('vs-status-msg');
                if (statusEl) {
                    statusEl.style.display = 'block';
                    statusEl.style.background = '#ECFDF5';
                    statusEl.style.color = '#065F46';
                    statusEl.textContent = `Chargement de « ${file.name} »...`;
                }

                state.videoEl.onloadedmetadata = () => {
                    state.duration = state.videoEl.duration || 0;
                    state.trimStart = 0;
                    state.trimEnd = state.duration;

                    if (trimStartRange) {
                        trimStartRange.max = String(state.duration);
                        trimStartRange.value = '0';
                    }
                    if (trimEndRange) {
                        trimEndRange.max = String(state.duration);
                        trimEndRange.value = String(state.duration);
                    }
                    if (trimStartLabel) trimStartLabel.textContent = formatTime(0);
                    if (trimEndLabel) trimEndLabel.textContent = formatTime(state.duration);

                    const nameEl = document.getElementById('vs-video-filename');
                    if (nameEl) nameEl.textContent = `${file.name} (${state.videoEl.videoWidth}×${state.videoEl.videoHeight} • ${formatTime(state.duration)})`;

                    if (workspace) workspace.style.display = 'block';
                    state.videoEl.currentTime = 0.05;
                    state.videoEl.onseeked = () => {
                        renderPreviewFrame(false);
                        state.videoEl.onseeked = null;
                    };
                    if (statusEl) {
                        statusEl.textContent = 'Vidéo prête ! Ajustez votre cadre, votre son et l\'image de fin puis cliquez sur Exporter.';
                    }
                };
            });
        }

        if (playBtn) {
            playBtn.addEventListener('click', () => {
                if (!state.videoEl || !state.videoUrl) return;
                if (state.videoEl.paused) {
                    if (state.videoEl.currentTime < state.trimStart || state.videoEl.currentTime >= state.trimEnd) {
                        state.videoEl.currentTime = state.trimStart;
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

        if (outroPreviewBtn) {
            outroPreviewBtn.addEventListener('click', () => {
                if (state.videoEl) state.videoEl.pause();
                stopPreviewLoop();
                updatePlayButtonUI();
                renderPreviewFrame(true);
            });
        }

        if (trimStartRange) {
            trimStartRange.addEventListener('input', () => {
                const val = parseFloat(trimStartRange.value) || 0;
                state.trimStart = Math.min(val, Math.max(0, state.trimEnd - 0.5));
                if (trimStartLabel) trimStartLabel.textContent = formatTime(state.trimStart);
                if (state.videoEl) {
                    state.videoEl.currentTime = state.trimStart;
                    state.videoEl.onseeked = () => renderPreviewFrame(false);
                }
            });
        }

        if (trimEndRange) {
            trimEndRange.addEventListener('input', () => {
                const val = parseFloat(trimEndRange.value) || state.duration;
                state.trimEnd = Math.max(val, Math.min(state.duration, state.trimStart + 0.5));
                if (trimEndLabel) trimEndLabel.textContent = formatTime(state.trimEnd);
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

        if (rubriqueInput) {
            rubriqueInput.addEventListener('input', () => {
                state.rubriqueText = rubriqueInput.value;
                renderPreviewFrame(false);
            });
        }

        if (outroModeSelect) {
            outroModeSelect.addEventListener('change', () => {
                state.outroMode = outroModeSelect.value;
                if (customOutroWrap) customOutroWrap.style.display = state.outroMode === 'custom' ? 'block' : 'none';
            });
        }

        if (customOutroInput) {
            customOutroInput.addEventListener('change', async (e) => {
                const f = Array.from(e.target.files || [])[0];
                if (!f) return;
                state.customOutroImg = await loadFileAsImage(f);
                state.outroMode = 'custom';
                if (outroModeSelect) outroModeSelect.value = 'custom';
                renderPreviewFrame(true);
            });
        }

        if (outroDurRange) {
            outroDurRange.addEventListener('input', () => {
                state.outroDuration = parseFloat(outroDurRange.value) || 0;
                if (outroDurVal) outroDurVal.textContent = state.outroDuration + ' s';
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

        window.addEventListener('pagehide', purgeVideoStudioMemory);
    });
})();

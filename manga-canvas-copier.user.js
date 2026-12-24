// ==UserScript==
// @name         Universal Manga Canvas Copier (Auto Split & Spread)
// @name:zh-TW   通用漫畫 Canvas 擷取 (自動拼合與左右頁)
// @name:ja      汎用マンガ Canvas コピー (自動分割・見開き結合)
// @namespace    http://tampermonkey.net/
// @version      9.5.3
// @description  Easily copy split/spread manga pages to your clipboard. Supports Alphapolis puzzle assembly, automatic padding removal, and multiple manga reading sites.
// @description:zh-TW 輕鬆複製拼合跨頁或單頁漫畫到剪貼簿。支援 Alphapolis 拼圖重組、自動去除黑邊，以及多個主流漫畫網站。
// @description:ja 見開きや単一ページのマンガをクリップボードに簡単にコピーします。アルファポリスのパズル再構築、黒枠の自動削除、および複数の主要マンガサイトをサポート。
// @author       Komica
// @match        https://*.bookwalker.com.tw/*
// @match        https://bookwalker.com.tw/*
// @match        https://*.bookwalker.jp/*
// @match        https://bookwalker.jp/*
// @match        https://kuragebunch.com/*
// @match        https://ynjn.jp/*
// @match        https://gorakuweb.com/*
// @match        https://*.gorakuweb.com/*
// @match        https://tonarinoyj.jp/*
// @match        https://manga-one.com/*
// @match        https://yanmaga.jp/*
// @match        https://shonenjumpplus.com/*
// @match        https://magcomi.com/*
// @match        https://ebook.tongli.com.tw/*
// @match        https://comic-earthstar.com/*
// @match        https://comic-walker.com/*
// @match        https://www.alphapolis.co.jp/*
// @match        https://firecross.jp/*
// @match        https://*.firecross.jp/*
// @match        https://pocket.shonenmagazine.com/*
// @allFrames    true
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @grant        GM_setClipboard
// @grant        unsafeWindow
// @license      CC0-1.0
// @connect      *
// @downloadURL https://update.greasyfork.org/scripts/593788/Universal%20Manga%20Canvas%20Copier%20%28Auto%20Split%20%20Spread%29.user.js
// @updateURL https://update.greasyfork.org/scripts/593788/Universal%20Manga%20Canvas%20Copier%20%28Auto%20Split%20%20Spread%29.meta.js
// ==/UserScript==

(function() {
    'use strict';

    const win = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    win.__capturedShadowRoots = win.__capturedShadowRoots || [];

    try {
        const origAttachShadow = win.Element.prototype.attachShadow;
        if (origAttachShadow) {
            win.Element.prototype.attachShadow = function(init) {
                const shadow = origAttachShadow.call(this, { ...init, mode: 'open' });
                if (!win.__capturedShadowRoots.includes(shadow)) {
                    win.__capturedShadowRoots.push(shadow);
                }
                return shadow;
            };
        }
    } catch (e) {
        console.error('[MangaCopier] Hook attachShadow failed:', e);
    }

    try {
        const imgProto = win.HTMLImageElement.prototype;
        const origSrcDesc = Object.getOwnPropertyDescriptor(imgProto, 'src');

        if (origSrcDesc && origSrcDesc.set) {
            Object.defineProperty(imgProto, 'src', {
                get() {
                    return origSrcDesc.get.call(this);
                },
                set(url) {
                    let targetUrl = url;
                    if (typeof targetUrl === 'string' && targetUrl.startsWith('//')) {
                        targetUrl = location.protocol + targetUrl;
                    }

                    if (
                        typeof targetUrl === 'string' &&
                        (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) &&
                        !targetUrl.startsWith(location.origin) &&
                        !targetUrl.includes('google-analytics') &&
                        !targetUrl.includes('doubleclick') &&
                        !targetUrl.includes('st-hatena.com') &&
                        !targetUrl.includes('hatena.ne.jp') &&
                        !targetUrl.includes('twitter.com') &&
                        !targetUrl.includes('facebook.com') &&
                        !targetUrl.includes('line.me') &&
                        !/\.(gif|svg|ico)(\?.*)?$/i.test(targetUrl)
                    ) {
                        GM_xmlhttpRequest({
                            method: 'GET',
                            url: targetUrl,
                            responseType: 'blob',
                            headers: {
                                'Referer': location.href,
                                'User-Agent': navigator.userAgent
                            },
                            onload: (res) => {
                                if (res.status === 200 && res.response) {
                                    try {
                                        const blobUrl = win.URL.createObjectURL(res.response);
                                        const cleanup = () => {
                                            setTimeout(() => win.URL.revokeObjectURL(blobUrl), 10000);
                                            this.removeEventListener('load', cleanup);
                                            this.removeEventListener('error', cleanup);
                                        };
                                        this.addEventListener('load', cleanup);
                                        this.addEventListener('error', cleanup);
                                        origSrcDesc.set.call(this, blobUrl);
                                        return;
                                    } catch (e) {}
                                }
                                origSrcDesc.set.call(this, url);
                            },
                            onerror: () => {
                                origSrcDesc.set.call(this, url);
                            }
                        });
                    } else {
                        origSrcDesc.set.call(this, url);
                    }
                },
                configurable: true,
                enumerable: true
            });
        }
    } catch (e) {
        console.error('[MangaCopier] Hook image src failed:', e);
    }

    const lang = navigator.language.startsWith('ja') ? 'ja' : (navigator.language.startsWith('zh') ? 'zh' : 'en');
    const i18n = {
        en: { spread: '🔗 Copy Spread', left: '◀ Copy Left', right: '▶ Copy Right', processing: 'Processing...', success: '✅ Copied', fail: '❌ Failed (Log Copied)', noPage: 'No manga page detected' },
        zh: { spread: '🔗 複製跨頁', left: '◀ 複製左頁', right: '▶ 複製右頁', processing: '處理中...', success: '✅ 已複製', fail: '❌ 失敗 (已複製Log)', noPage: '未偵測到漫畫頁面' },
        ja: { spread: '🔗 見開きコピー', left: '◀ 左頁コピー', right: '▶ 右頁コピー', processing: '処理中...', success: '✅ コピー完了', fail: '❌ 失敗 (ログ保存)', noPage: 'ページ未検出' }
    };
    const t = i18n[lang];

    let traceLogs = [];
    const logTrace = (msg, obj = null) => {
        const time = new Date().toISOString().split('T')[1].slice(0, 8);
        const logLine = `[${time}] ${msg}` + (obj ? ` -> ${typeof obj === 'object' ? JSON.stringify(obj) : obj}` : '');
        traceLogs.push(logLine);
        console.log(`%c[MangaCopier] ${logLine}`, 'color:#00e5ff;');
    };

    const blockEvents = ['blur', 'mouseleave', 'visibilitychange'];
    blockEvents.forEach(evt => {
        window.addEventListener(evt, (e) => e.stopImmediatePropagation(), true);
    });

    const injectStyle = () => {
        const style = document.createElement('style');
        style.textContent = `
            .protector-content, .protect-message, ._cover_bx4cr_11, .blocker { pointer-events: none !important; }
            .protector-content, .blocker { display: none !important; }
            canvas { visibility: visible !important; opacity: 1 !important; }
        `;
        (document.head || document.documentElement).appendChild(style);
    };
    injectStyle();

    const fetchBlob = (url) => {
        return new Promise((resolve, reject) => {
            logTrace(`Fetch URL: ${url.slice(0, 60)}...`);
            if (typeof GM_xmlhttpRequest === 'undefined') {
                fetch(url).then(r => {
                    if (!r.ok) throw new Error(`HTTP ${r.status}`);
                    return r.blob();
                }).then(resolve).catch(reject);
                return;
            }
            GM_xmlhttpRequest({
                method: 'GET',
                url: url,
                responseType: 'blob',
                headers: { 'Referer': window.location.href, 'User-Agent': navigator.userAgent },
                onload: (res) => {
                    if (res.status === 200) resolve(res.response);
                    else reject(new Error(`HTTP ${res.status}`));
                },
                onerror: () => reject(new Error('Request rejected'))
            });
        });
    };

    const canvasToBlobClean = (canvas) => {
        return new Promise((resolve, reject) => {
            try {
                const sandbox = document.createElement('iframe');
                sandbox.style.display = 'none';
                document.documentElement.appendChild(sandbox);
                const cleanProto = sandbox.contentWindow.HTMLCanvasElement.prototype;
                cleanProto.toBlob.call(canvas, (blob) => {
                    sandbox.remove();
                    if (blob) {
                        resolve(blob);
                    } else {
                        try {
                            const dataUrl = cleanProto.toDataURL.call(canvas, 'image/png');
                            const arr = dataUrl.split(',');
                            const mime = arr[0].match(/:(.*?);/)[1];
                            const bstr = atob(arr[1]);
                            let n = bstr.length;
                            const u8arr = new Uint8Array(n);
                            while (n--) u8arr[n] = bstr.charCodeAt(n);
                            resolve(new Blob([u8arr], { type: mime }));
                        } catch (e2) {
                            reject(new Error('Canvas Base64 Failed'));
                        }
                    }
                }, 'image/png');
            } catch (err) {
                try {
                    canvas.toBlob(b => b ? resolve(b) : reject(new Error('Canvas Blob Failed')), 'image/png');
                } catch (e3) {
                    reject(e3);
                }
            }
        });
    };

    const trimCanvasPadding = (srcCanvas) => {
        const w = srcCanvas.width, h = srcCanvas.height;
        if (w === 0 || h === 0) return srcCanvas;
        if (w / h < 0.85) return srcCanvas;

        const ctx = srcCanvas.getContext('2d');
        let imgData;
        try { imgData = ctx.getImageData(0, 0, w, h); } catch (e) { return srcCanvas; }
        const data = imgData.data;

        const isDark = (idx) => {
            if (data[idx + 3] < 10) return true;
            return data[idx] < 22 && data[idx + 1] < 22 && data[idx + 2] < 22;
        };

        let left = 0, right = w - 1;
        scanLeft: for (let x = 0; x < w; x++) {
            for (let y = 0; y < h; y += 8) {
                if (!isDark((y * w + x) * 4)) { left = x; break scanLeft; }
            }
        }
        scanRight: for (let x = w - 1; x >= left; x--) {
            for (let y = 0; y < h; y += 8) {
                if (!isDark((y * w + x) * 4)) { right = x; break scanRight; }
            }
        }

        const trimW = right - left + 1;
        if (trimW > 200 && trimW < w * 0.99) {
            const out = document.createElement('canvas');
            out.width = trimW;
            out.height = h;
            out.getContext('2d').drawImage(srcCanvas, left, 0, trimW, h, 0, 0, trimW, h);
            return out;
        }
        return srcCanvas;
    };

    const mergeCanvases = (cLeft, cRight) => {
        if (!cLeft || !cRight || cLeft.height === 0 || cRight.height === 0) {
            return cLeft || cRight;
        }

        const targetH = Math.min(cLeft.height, cRight.height);
        const scaleL = targetH / cLeft.height;
        const scaleR = targetH / cRight.height;

        const wL = Math.round(cLeft.width * scaleL);
        const wR = Math.round(cRight.width * scaleR);

        const cvs = document.createElement('canvas');
        cvs.width = wL + wR;
        cvs.height = targetH;

        const ctx = cvs.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        ctx.drawImage(cLeft, 0, 0, wL, targetH);
        ctx.drawImage(cRight, wL, 0, wR, targetH);

        return cvs;
    };

    const renderBookWalkerCanvas = (canvas) => {
        const w = canvas.width, h = canvas.height;
        if (w === 0 || h === 0) return null;

        const ctx = canvas.getContext('2d');
        let imgData;
        try { imgData = ctx.getImageData(0, 0, w, h); } catch (e) { return null; }
        const data = imgData.data;

        const r0 = data[0], g0 = data[1], b0 = data[2], a0 = data[3];
        const r1 = data[(w - 1) * 4], g1 = data[(w - 1) * 4 + 1], b1 = data[(w - 1) * 4 + 2], a1 = data[(w - 1) * 4 + 3];

        const isCornerWhite = (a0 >= 200 && r0 > 240 && g0 > 240 && b0 > 240) || (a1 >= 200 && r1 > 240 && g1 > 240 && b1 > 240);
        const isCornerBlack = (a0 >= 200 && r0 < 25 && g0 < 25 && b0 < 25) || (a1 >= 200 && r1 < 25 && g1 < 25 && b1 < 25);
        const isCornerSame = Math.abs(r0 - r1) < 15 && Math.abs(g0 - g1) < 15 && Math.abs(b0 - b1) < 15;

        const isBg = (idx) => {
            const a = data[idx + 3];
            if (a < 15) return true;
            const r = data[idx], g = data[idx + 1], b = data[idx + 2];
            if (isCornerWhite && r > 240 && g > 240 && b > 240) return true;
            if (isCornerBlack && r < 25 && g < 25 && b < 25) return true;
            if (isCornerSame && Math.abs(r - r0) < 15 && Math.abs(g - g0) < 15 && Math.abs(b - b0) < 15) return true;
            if (r < 22 && g < 22 && b < 22) return true;
            return false;
        };

        let left = 0, right = w - 1;
        scanLeft: for (let x = 0; x < w; x++) {
            for (let y = 0; y < h; y += 2) {
                if (!isBg((y * w + x) * 4)) { left = x; break scanLeft; }
            }
        }
        scanRight: for (let x = w - 1; x >= left; x--) {
            for (let y = 0; y < h; y += 2) {
                if (!isBg((y * w + x) * 4)) { right = x; break scanRight; }
            }
        }

        let top = 0, bottom = h - 1;
        scanTop: for (let y = 0; y < h; y++) {
            for (let x = left; x <= right; x += 4) {
                if (!isBg((y * w + x) * 4)) { top = y; break scanTop; }
            }
        }
        scanBottom: for (let y = h - 1; y >= top; y--) {
            for (let x = left; x <= right; x += 4) {
                if (!isBg((y * w + x) * 4)) { bottom = y; break scanBottom; }
            }
        }

        const xc = w / 2;
        const distLeft = xc - left;
        const distRight = right - xc;
        const maxDistX = Math.max(distLeft, distRight);

        const yc = h / 2;
        const distTop = yc - top;
        const distBottom = bottom - yc;
        const maxDistY = Math.max(distTop, distBottom);

        const trimH = Math.min(h, Math.round(maxDistY * 2));
        const cropY = Math.max(0, Math.round(yc - maxDistY));

        const isSpread = (maxDistX * 2) > (trimH * 1.05);

        if (isSpread) {
            const pageW = Math.round(maxDistX);
            const spreadW = pageW * 2;
            const startX = Math.max(0, Math.round(xc - pageW));

            const spreadCanvas = document.createElement('canvas');
            spreadCanvas.width = spreadW;
            spreadCanvas.height = trimH;
            const sCtx = spreadCanvas.getContext('2d');
            sCtx.drawImage(canvas, startX, cropY, spreadW, trimH, 0, 0, spreadW, trimH);

            const leftCanvas = document.createElement('canvas');
            leftCanvas.width = pageW;
            leftCanvas.height = trimH;
            leftCanvas.getContext('2d').drawImage(spreadCanvas, 0, 0, pageW, trimH, 0, 0, pageW, trimH);

            const rightCanvas = document.createElement('canvas');
            rightCanvas.width = pageW;
            rightCanvas.height = trimH;
            rightCanvas.getContext('2d').drawImage(spreadCanvas, pageW, 0, pageW, trimH, 0, 0, pageW, trimH);

            return { spread: spreadCanvas, left: leftCanvas, right: rightCanvas };
        } else {
            const singleW = Math.min(w, Math.round(right - left + 1));
            const singleCanvas = document.createElement('canvas');
            singleCanvas.width = singleW;
            singleCanvas.height = trimH;
            singleCanvas.getContext('2d').drawImage(canvas, left, cropY, singleW, trimH, 0, 0, singleW, trimH);

            return { spread: singleCanvas, left: singleCanvas, right: singleCanvas };
        }
    };

    const renderAlphapolisPuzzle = async (container) => {
        const rawStyle = container.getAttribute('style') || '';
        const match = rawStyle.match(/--bg:\s*url\((.*?)\)/);
        if (!match) throw new Error('Missing --bg attr');
        const cleanUrl = match[1].replace(/"/g, '').replace(/&/g, '&').replace(/["']/g, '').trim();

        const blob = await fetchBlob(cleanUrl);
        const imgBitmap = await createImageBitmap(blob);

        const containerRect = container.getBoundingClientRect();
        const cW = container.offsetWidth || Math.round(containerRect.width) || 500;
        const cH = container.offsetHeight || Math.round(containerRect.height) || 711;

        const canvas = document.createElement('canvas');
        canvas.width = cW; canvas.height = cH;
        const ctx = canvas.getContext('2d');

        const clips = Array.from(container.querySelectorAll('.clip-container'));
        for (const clip of clips) {
            const piece = clip.querySelector('.piece');
            if (!piece) continue;

            const clipRect = clip.getBoundingClientRect();
            const tX = clipRect.left - containerRect.left;
            const tY = clipRect.top - containerRect.top;
            const w = clipRect.width, h = clipRect.height;
            const pieceStyle = window.getComputedStyle(piece);

            const bgPos = pieceStyle.backgroundPosition.split(' ');
            const bgX = parseFloat(bgPos[0]) || 0, bgY = parseFloat(bgPos[1]) || 0;
            const transformStr = pieceStyle.transform;
            const bgSize = pieceStyle.backgroundSize.split(' ');

            let bgW = imgBitmap.width, bgH = imgBitmap.height;
            if (bgSize[0] && bgSize[0] !== 'auto' && bgSize[0].includes('px')) {
                bgW = parseFloat(bgSize[0]);
                bgH = parseFloat(bgSize[1]);
            }

            ctx.save();
            ctx.beginPath();
            ctx.rect(tX, tY, w, h);
            ctx.clip();
            ctx.translate(tX + w / 2, tY + h / 2);

            if (transformStr && transformStr !== 'none') {
                const mMatch = transformStr.match(/matrix\((.+)\)/);
                if (mMatch) {
                    const [a, b, c, d, e, f] = mMatch[1].split(',').map(parseFloat);
                    ctx.transform(a, b, c, d, e || 0, f || 0);
                }
            }
            ctx.drawImage(imgBitmap, -w / 2 + bgX, -h / 2 + bgY, bgW, bgH);
            ctx.restore();
        }
        return canvas;
    };

    const renderBinbPage = async (container) => {
        const imgEls = Array.from(container.querySelectorAll('img'));
        if (imgEls.length === 0) return null;

        await Promise.all(imgEls.map(img => {
            if (img.complete && img.naturalWidth > 0) return Promise.resolve();
            return new Promise(res => {
                img.addEventListener('load', res, { once: true });
                img.addEventListener('error', res, { once: true });
            });
        }));

        const validImgs = imgEls.filter(img => img.naturalWidth > 0 && img.naturalHeight > 0);
        if (validImgs.length === 0) return null;

        if (validImgs.length === 1) {
            const cvs = document.createElement('canvas');
            cvs.width = validImgs[0].naturalWidth;
            cvs.height = validImgs[0].naturalHeight;
            cvs.getContext('2d').drawImage(validImgs[0], 0, 0);
            return cvs;
        }

        const cRect = container.getBoundingClientRect();
        const slices = validImgs.map(img => {
            const r = img.getBoundingClientRect();
            return {
                img,
                top: r.top - cRect.top,
                left: r.left - cRect.left,
                width: r.width,
                height: r.height,
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight
            };
        });

        slices.sort((a, b) => a.top - b.top);
        const isVerticalStack = slices.every(s => Math.abs(s.left - slices[0].left) < 5) &&
                                slices.every(s => s.naturalWidth === slices[0].naturalWidth);

        if (isVerticalStack) {
            const fullW = slices[0].naturalWidth;
            const fullH = slices.reduce((sum, s) => sum + s.naturalHeight, 0);
            const canvas = document.createElement('canvas');
            canvas.width = fullW;
            canvas.height = fullH;
            const ctx = canvas.getContext('2d');

            let currentY = 0;
            for (const s of slices) {
                ctx.drawImage(s.img, 0, currentY, s.naturalWidth, s.naturalHeight);
                currentY += s.naturalHeight;
            }
            return canvas;
        }

        slices.sort((a, b) => a.left - b.left);
        const isHorizontalStack = slices.every(s => Math.abs(s.top - slices[0].top) < 5) &&
                                  slices.every(s => s.naturalHeight === slices[0].naturalHeight);

        if (isHorizontalStack) {
            const fullW = slices.reduce((sum, s) => sum + s.naturalWidth, 0);
            const fullH = slices[0].naturalHeight;
            const canvas = document.createElement('canvas');
            canvas.width = fullW;
            canvas.height = fullH;
            const ctx = canvas.getContext('2d');

            let currentX = 0;
            for (const s of slices) {
                ctx.drawImage(s.img, currentX, 0, s.naturalWidth, s.naturalHeight);
                currentX += s.naturalWidth;
            }
            return canvas;
        }

        const scaleX = slices[0].naturalWidth / (slices[0].width || 1);
        const scaleY = slices[0].naturalHeight / (slices[0].height || 1);
        const canvasW = Math.round(cRect.width * scaleX);
        const canvasH = Math.round(cRect.height * scaleY);

        const canvas = document.createElement('canvas');
        canvas.width = canvasW;
        canvas.height = canvasH;
        const ctx = canvas.getContext('2d');

        for (const s of slices) {
            const dx = Math.round(s.left * scaleX);
            const dy = Math.round(s.top * scaleY);
            ctx.drawImage(s.img, dx, dy, s.naturalWidth, s.naturalHeight);
        }
        return canvas;
    };

    const deepCollectElements = (selector) => {
        const results = [];
        const searchedRoots = new Set();

        const walk = (root) => {
            if (!root || searchedRoots.has(root)) return;
            searchedRoots.add(root);

            try {
                const els = root.querySelectorAll(selector);
                for (const el of els) results.push(el);
            } catch (e) {}

            try {
                const allNodes = root.querySelectorAll('*');
                for (const node of allNodes) {
                    if (node.shadowRoot) walk(node.shadowRoot);
                }
            } catch (e) {}

            try {
                const iframes = root.querySelectorAll('iframe, frame');
                for (const frame of iframes) {
                    try {
                        if (frame.contentDocument) walk(frame.contentDocument);
                    } catch (e) {}
                }
            } catch (e) {}
        };

        walk(document);
        if (win.__capturedShadowRoots) {
            for (const shadow of win.__capturedShadowRoots) {
                walk(shadow);
            }
        }
        return results;
    };

    const isReaderContext = () => {
        const href = location.href.toLowerCase();
        const path = location.pathname.toLowerCase();

        const isViewerURL = href.includes('viewer') ||
                            href.includes('episode') ||
                            href.includes('chapter') ||
                            href.includes('reader') ||
                            href.includes('/read') ||
                            path.includes('/manga/official/');

        const hasViewerDOM = !!(
            document.querySelector('.currentScreen, .renderer, canvas.painter, [data-ptimg], .pt-img, .puzzle-container, .image-container, .js-page-area, .-KWKsa_spread, ._root_k9w27_1, canvas.page-image, ._pageCanvasWrapper_k9w27_25, .c-viewer__comic') ||
            (win.__capturedShadowRoots && win.__capturedShadowRoots.some(s => s.querySelector && s.querySelector('canvas.painter, .contentWrapper')))
        );

        return isViewerURL || hasViewerDOM;
    };

    const resolvePages = async () => {
        traceLogs = [];
        const winW = window.innerWidth;
        const winH = window.innerHeight;

        // 1. Alphapolis CSS 拼圖專用通道
        const puzzles = deepCollectElements('.puzzle-container').filter(p => {
            const r = p.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return false;
            const viewWin = p.ownerDocument.defaultView || window;
            const vW = Math.min(r.right, viewWin.innerWidth) - Math.max(r.left, 0);
            const vH = Math.min(r.bottom, viewWin.innerHeight) - Math.max(r.top, 0);
            return (vW > r.width * 0.15) && (vH > r.height * 0.15);
        });

        if (puzzles.length > 0) {
            puzzles.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
            const rendered = [];
            for (const p of puzzles.slice(0, 2)) {
                const c = await renderAlphapolisPuzzle(p);
                if (c) rendered.push(c);
            }
            if (rendered.length === 1) return { spread: rendered[0], left: rendered[0], right: rendered[0] };
            else if (rendered.length > 1) {
                return { spread: mergeCanvases(rendered[0], rendered[1]), left: rendered[0], right: rendered[1] };
            }
        }

        // 2. Binb 切片容器專用通道 (Yanmaga)
        const binbNodes = deepCollectElements('[data-ptimg]');
        const binbCandidates = binbNodes.length > 0 ? binbNodes : deepCollectElements('.pt-img');
        const binbPages = binbCandidates.filter(p => {
            const r = p.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return false;
            const viewWin = p.ownerDocument.defaultView || window;
            const vW = Math.min(r.right, viewWin.innerWidth) - Math.max(r.left, 0);
            const vH = Math.min(r.bottom, viewWin.innerHeight) - Math.max(r.top, 0);
            return (vW > r.width * 0.15) && (vH > r.height * 0.15);
        });

        if (binbPages.length > 0) {
            binbPages.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
            const rendered = [];
            for (const p of binbPages.slice(0, 2)) {
                const c = await renderBinbPage(p);
                if (c) rendered.push(c);
            }

            if (rendered.length === 1) {
                const trimmed = trimCanvasPadding(rendered[0]);
                return { spread: trimmed, left: trimmed, right: trimmed };
            } else if (rendered.length > 1) {
                const cLeft = trimCanvasPadding(rendered[0]);
                const cRight = trimCanvasPadding(rendered[1]);
                return { spread: mergeCanvases(cLeft, cRight), left: cLeft, right: cRight };
            }
        }

        // 3. BOOK☆WALKER 專用通道 (對稱半幅精確鏡射)
        const bwCanvases = deepCollectElements('.renderer .currentScreen canvas, .currentScreen canvas').filter(c => {
            const w = c.width || c.naturalWidth || 0;
            const h = c.height || c.naturalHeight || 0;
            return w >= 300 && h >= 300 && !c.classList.contains('dummy');
        });

        if (bwCanvases.length > 0) {
            logTrace(`Matched BookWalker currentScreen canvas: ${bwCanvases.length}`);
            const result = renderBookWalkerCanvas(bwCanvases[0]);
            if (result) return result;
        }

        // 4. Gorakuweb / Painter Canvas 專用通道
        const allPainters = deepCollectElements('canvas.painter').filter(c => {
            const w = c.width || c.naturalWidth || 0;
            const h = c.height || c.naturalHeight || 0;
            return w >= 300 && h >= 300;
        });

        if (allPainters.length > 0) {
            logTrace(`Matched painter canvases in ShadowDOM: ${allPainters.length}`);

            const visiblePainters = allPainters.filter(c => {
                const r = c.getBoundingClientRect();
                const vW = Math.min(r.right, winW) - Math.max(r.left, 0);
                const vH = Math.min(r.bottom, winH) - Math.max(r.top, 0);
                return vW > 100 && vH > 100;
            });

            logTrace(`Visible painter canvases on screen: ${visiblePainters.length}`);

            const targets = (visiblePainters.length > 0 ? visiblePainters : allPainters)
                .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
                .slice(0, 2);

            if (targets.length === 1) {
                const trimmed = trimCanvasPadding(targets[0]);
                return { spread: trimmed, left: trimmed, right: trimmed };
            } else if (targets.length > 1) {
                const cLeft = trimCanvasPadding(targets[0]);
                const cRight = trimCanvasPadding(targets[1]);
                return { spread: mergeCanvases(cLeft, cRight), left: cLeft, right: cRight };
            }
        }

        // 5. 通用標準 Canvas 與 Image 通道
        const rawCandidates = deepCollectElements('canvas, img');
        logTrace(`Raw candidates: ${rawCandidates.length}`);

        const sizedCandidates = rawCandidates.filter(c => {
            if (c.closest('.c-viewer__ads, .c-viewer__last, .c-viewer__first, .c-viewer__last-recommend, header, footer, nav, aside, [data-ptimg], .pt-img, .puzzle-container, .blocker, .dummy')) {
                return false;
            }
            if (c.classList.contains('dummy')) return false;

            const w = c.naturalWidth || c.width || parseInt(c.getAttribute('width')) || 0;
            const h = c.naturalHeight || c.height || parseInt(c.getAttribute('height')) || 0;
            return w >= 300 && h >= 300;
        });

        logTrace(`Sized candidates (>=300px): ${sizedCandidates.length}`);

        let mediaEls = sizedCandidates.filter(c => {
            const isKnownPage = c.classList.contains('page-image') ||
                                c.classList.contains('G54Y0W_page') ||
                                c.classList.contains('painter') ||
                                (typeof c.className === 'string' && c.className.includes('_root_')) ||
                                (c.closest && c.closest('.splide__slide.is-visible, .swiper-slide-active, .swiper-slide-next, .swiper-slide-prev, .is-active'));

            const r = c.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return false;

            const viewWin = c.ownerDocument.defaultView || window;
            const vW = Math.min(r.right, viewWin.innerWidth) - Math.max(r.left, 0);
            const vH = Math.min(r.bottom, viewWin.innerHeight) - Math.max(r.top, 0);
            if (vW <= 0 || vH <= 0) return false;

            const visibleAreaRatio = (vW * vH) / (r.width * r.height);
            const threshold = isKnownPage ? 0.05 : 0.2;
            return visibleAreaRatio > threshold;
        });

        logTrace(`Filtered media elements: ${mediaEls.length}`);
        if (mediaEls.length === 0) return null;

        const center = winW / 2;

        mediaEls.sort((a, b) => {
            const getKnownScore = (c) => {
                if (c.classList.contains('page-image') || c.classList.contains('G54Y0W_page') || c.classList.contains('painter') || (typeof c.className === 'string' && c.className.includes('_root_'))) return 2;
                if (c.closest && c.closest('.splide__slide.is-visible, .swiper-slide-active, .swiper-slide-next, .swiper-slide-prev, .is-active')) return 1;
                return 0;
            };

            const scoreA = getKnownScore(a);
            const scoreB = getKnownScore(b);

            if (scoreA !== scoreB) {
                return scoreB - scoreA;
            }

            const cA = (a.getBoundingClientRect().left + a.getBoundingClientRect().right) / 2;
            const cB = (b.getBoundingClientRect().left + b.getBoundingClientRect().right) / 2;
            return Math.abs(cA - center) - Math.abs(cB - center);
        });

        const targets = mediaEls.slice(0, 2).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);

        const canvases = [];
        for (const el of targets) {
            if (el.tagName.toLowerCase() === 'canvas') {
                canvases.push(el);
            } else {
                if (el.tagName.toLowerCase() === 'img') {
                    if (!el.complete || el.naturalWidth === 0) {
                        await el.decode().catch(() => {});
                    }
                }
                const nW = el.naturalWidth || el.width || parseInt(el.getAttribute('width')) || 0;
                const nH = el.naturalHeight || el.height || parseInt(el.getAttribute('height')) || 0;
                const cvs = document.createElement('canvas');
                cvs.width = nW; cvs.height = nH;
                const ctx = cvs.getContext('2d');
                try {
                    if (el.src && !el.src.startsWith('data:') && !el.src.startsWith('blob:')) {
                        const blob = await fetchBlob(el.src);
                        const bmp = await createImageBitmap(blob);
                        ctx.drawImage(bmp, 0, 0, nW, nH);
                    } else {
                        if (el.decode) await el.decode().catch(() => {});
                        ctx.drawImage(el, 0, 0, nW, nH);
                    }
                } catch (e) {
                    logTrace('Img fetch fallback', e.message);
                    ctx.drawImage(el, 0, 0, nW, nH);
                }
                canvases.push(cvs);
            }
        }

        if (canvases.length === 1 || (canvases.length > 1 && canvases[0].width > canvases[0].height * 1.5)) {
            const trimmed = trimCanvasPadding(canvases[0]);
            return { spread: trimmed, left: trimmed, right: trimmed };
        }

        const cLeft = trimCanvasPadding(canvases[0]);
        const cRight = canvases.length > 1 ? trimCanvasPadding(canvases[1]) : cLeft;

        if (canvases.length > 1) {
            return { spread: mergeCanvases(cLeft, cRight), left: cLeft, right: cRight };
        }

        return { spread: cLeft, left: cLeft, right: cLeft };
    };

    const copyErrorReport = (err) => {
        const report = [
            `==== Universal Manga Copier ====`,
            `URL: ${window.location.href}`,
            `Error: ${err.name} - ${err.message}`,
            `Stack: ${err.stack || 'None'}`,
            `Logs:`, ...traceLogs, `================================`
        ].join('\n');
        console.error(report);
        if (typeof GM_setClipboard !== 'undefined') GM_setClipboard(report);
        else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(report).catch(() => {});
    };

    const copyCanvas = async (canvas, btn, defaultTxt, defaultBg) => {
        try {
            const blob = await canvasToBlobClean(canvas);
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            btn.innerText = t.success;
            btn.style.background = '#4CAF50';
            setTimeout(() => { btn.innerText = defaultTxt; btn.style.background = defaultBg; }, 1500);
        } catch (err) {
            copyErrorReport(err);
            btn.innerText = t.fail;
            btn.style.background = '#F44336';
            setTimeout(() => { btn.innerText = defaultTxt; btn.style.background = defaultBg; }, 3500);
        }
    };

    const updatePanelVisibility = () => {
        const panel = document.getElementById('universal-manga-copier-panel');
        if (!panel) return;
        panel.style.display = isReaderContext() ? 'flex' : 'none';
    };

    const initPanel = () => {
        if (window.top !== window) return;
        if (!isReaderContext()) return;
        if (document.getElementById('universal-manga-copier-panel')) {
            updatePanelVisibility();
            return;
        }
        if (window.innerWidth < 150 || window.innerHeight < 150) return;

        const panel = document.createElement('div');
        panel.id = 'universal-manga-copier-panel';
        panel.style.cssText = `
            position: fixed; top: 20px; right: 20px; z-index: 2147483647;
            background: rgba(15, 15, 15, 0.9); border: 1px solid rgba(255, 255, 255, 0.2);
            backdrop-filter: blur(6px); padding: 8px; border-radius: 8px;
            box-shadow: 0 4px 16px rgba(0,0,0,0.5); display: flex; flex-direction: column;
            gap: 6px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            user-select: none;
        `;

        const createButton = (label, bg, action) => {
            const btn = document.createElement('button');
            btn.innerText = label;
            btn.style.cssText = `
                padding: 6px 12px; background: ${bg}; color: #ffffff;
                border: none; border-radius: 4px; cursor: pointer;
                font-weight: 600; font-size: 12px; white-space: nowrap; transition: opacity 0.2s;
            `;
            btn.onmouseover = () => btn.style.opacity = '0.85';
            btn.onmouseout = () => btn.style.opacity = '1';
            btn.onclick = async () => {
                try { await action(btn); } catch (err) {
                    copyErrorReport(err);
                    btn.innerText = t.fail;
                    btn.style.background = '#F44336';
                    setTimeout(() => { btn.innerText = label; btn.style.background = bg; }, 3500);
                }
            };
            return btn;
        };

        const executeCopy = async (btn, getCanvasCallback, label, bg) => {
            btn.innerText = t.processing;
            const pages = await resolvePages();
            if (!pages) {
                const err = new Error(t.noPage);
                copyErrorReport(err);
                btn.innerText = t.fail;
                btn.style.background = '#F44336';
                setTimeout(() => { btn.innerText = label; btn.style.background = bg; }, 3500);
                return;
            }
            await copyCanvas(getCanvasCallback(pages), btn, label, bg);
        };

        panel.appendChild(createButton(t.spread, '#1976D2', btn => executeCopy(btn, p => p.spread, t.spread, '#1976D2')));
        panel.appendChild(createButton(t.left, '#F57C00', btn => executeCopy(btn, p => p.left, t.left, '#F57C00')));
        panel.appendChild(createButton(t.right, '#7B1FA2', btn => executeCopy(btn, p => p.right, t.right, '#7B1FA2')));
        const modeKey = 'manga-copier-save-mode';
        let saveMode = 'spread';
        try { if (localStorage.getItem(modeKey) === 'split') saveMode = 'split'; } catch (_) {}
        const modeRow = document.createElement('div');
        modeRow.style.cssText = 'display:flex;gap:4px;';
        const modeButtons = {};
        const refreshMode = () => {
            for (const mode of ['spread', 'split']) {
                modeButtons[mode].style.background = mode === saveMode ? '#1976D2' : '#444';
                modeButtons[mode].setAttribute('aria-pressed', String(mode === saveMode));
            }
        };
        for (const mode of ['spread', 'split']) {
            const button = createButton(mode === 'spread' ? 'Spread' : 'Split', '#444', () => {
                saveMode = mode;
                try { localStorage.setItem(modeKey, mode); } catch (_) {}
                refreshMode();
            });
            button.style.flex = '1';
            modeButtons[mode] = button;
            modeRow.appendChild(button);
        }
        refreshMode();
        let downloadDirectory = null;
        let running = false, busy = false;
        const yanmaga = location.hostname === 'yanmaga.jp';
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const db = new Promise((resolve, reject) => {
            const req = indexedDB.open('manga-copier-local', 1);
            req.onupgradeneeded = () => req.result.createObjectStore('settings');
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        db.catch(console.warn);
        const store = async (value) => {
            const d = await db;
            return new Promise((resolve, reject) => {
                const tx = d.transaction('settings', value === undefined ? 'readonly' : 'readwrite');
                const os = tx.objectStore('settings');
                const req = value === undefined ? os.get('directory') : os.put(value, 'directory');
                tx.oncomplete = () => resolve(req.result);
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error);
            });
        };
        let restored = false;
        const restoreDirectory = store().then(h => { if (!downloadDirectory) downloadDirectory = h || null; }).catch(console.warn).finally(() => restored = true);
        const chooseDirectory = async () => {
            if (downloadDirectory) {
                if (await downloadDirectory.queryPermission({mode:'readwrite'}) === 'granted') return downloadDirectory;
                if (await downloadDirectory.requestPermission({mode:'readwrite'}) === 'granted') return downloadDirectory;
            }
            downloadDirectory = await window.showDirectoryPicker({id:'manga-downloads',mode:'readwrite',startIn:'downloads'});
            await store(downloadDirectory);
            return downloadDirectory;
        };
        const visible = () => [...document.querySelectorAll('[data-ptimg][id^="content-p"]')].map(el => ({el, r:el.getBoundingClientRect(), n:Number(el.id.match(/^content-p(\d+)$/)?.[1])})).filter(({r,n}) => Number.isInteger(n) && r.width>0 && r.height>0 && Math.min(r.right,innerWidth)-Math.max(r.left,0)>r.width*.85 && Math.min(r.bottom,innerHeight)-Math.max(r.top,0)>r.height*.85).sort((a,b)=>a.n-b.n);
        const signature = p => p.map(x=>x.n).join(',');
        const ready = p => !!p && p.length>0 && p.every(({el}) => {const imgs=[...el.querySelectorAll('img')]; return imgs.length>0 && imgs.every(i=>i.complete && i.naturalWidth>0 && i.naturalHeight>0);});
        const waitPages = async (previous=null, timeout=15000, endScreen=null) => {
            let last='', stable=0, endSince=null;
            const end=Date.now()+timeout;
            while(Date.now()<end) {
                const p=visible(), key=signature(p);
                if (key && key!==previous && ready(p)) {
                    stable=key===last?stable+1:1;
                    if(stable>=4) return p;
                } else stable=0;
                if (endScreen && !key && endScreen()) {
                    if (endSince === null) endSince = Date.now();
                    if (Date.now() - endSince >= 1000) {
                        console.info('[AutoSave] End screen stable for 1 second');
                        return null;
                    }
                } else endSince = null;
                last=key;
                await sleep(250);
            }
            return null;
        };
        const write = async (dir,name,canvas) => {
            try { const old=await dir.getFileHandle(name); if ((await old.getFile()).size>0) return; } catch(e) {if(e.name!=='NotFoundError') throw e;}
            const blob=await canvasToBlobClean(canvas);
            const file=await dir.getFileHandle(name,{create:true});
            const w=await file.createWritable();
            try {await w.write(blob); await w.close();} catch(e){await w.abort().catch(()=>{});throw e;}
        };
        const saveCurrent = async (root, p, mode) => {
            if (yanmaga) {
                const chapter=document.title.normalize('NFKC').match(/第\s*(\d+)\s*話/)?.[1];
                if(!chapter || !ready(p)) throw new Error('Chapter or loaded pages not detected');
                const dir=await root.getDirectoryHandle('Chapter '+chapter.padStart(3,'0'),{create:true});
                const rendered=[];
                for(const item of p) {
                    const c=await renderBinbPage(item.el);
                    if(!c) throw new Error('Page unavailable: '+item.n);
                    rendered.push({...item,c:trimCanvasPadding(c)});
                }
                if(signature(visible())!==signature(p)) throw new Error('Page changed during capture');
                const name=n=>String(n).padStart(3,'0');
                if(mode==='spread' && rendered.length===2) {
                    const [left,right]=[...rendered].sort((a,b)=>a.r.left-b.r.left);
                    await write(dir,name(p[0].n)+'-'+name(p[1].n)+'.png',mergeCanvases(left.c,right.c));
                } else for(const item of rendered) await write(dir,name(item.n)+'.png',item.c);
            } else {
                const pages=await resolvePages();
                if(!pages?.spread) throw new Error(t.noPage);
                const canvases=mode==='split' && pages.left!==pages.right?[pages.right,pages.left]:[pages.spread];
                const base='manga_'+Date.now()+'_'+crypto.randomUUID().slice(0,8);
                for(let i=0;i<canvases.length;i++) await write(root,base+'_'+(i+1)+'.png',canvases[i]);
            }
        };
        const saveButton=createButton('💾 Save','#388E3C',async btn=>{
            if(busy || running) return;
            busy=true; btn.disabled=true; btn.innerText=t.processing;
            try {
                const root=await chooseDirectory();
                await saveCurrent(root,yanmaga?await waitPages():null,saveMode);
                btn.innerText='✅ Saved';
            } catch(e){console.error(e);btn.innerText='❌ Save failed';}
            finally {busy=false;btn.disabled=false;setTimeout(()=>{if(!busy&&!running)btn.innerText='💾 Save';},1500);}
        });
        const resumeKey = 'manga-copier-resume-v95';
        const chapterNumber = () => Number(document.title.normalize('NFKC').match(/第\s*(\d+)\s*話/)?.[1]);
        const clearResume = () => sessionStorage.removeItem(resumeKey);
        let nextChapter = false;
        const nextToggle = createButton('Next Chapter: OFF', '#444', btn => {
            if (busy) return;
            nextChapter = !nextChapter;
            btn.innerText = 'Next Chapter: ' + (nextChapter ? 'ON' : 'OFF');
            btn.style.background = nextChapter ? '#1976D2' : '#444';
        });
        const nextLink = () => {
            const link = document.querySelector('#js-btn-valid-next-episode');
            if (!link) return null;
            const raw = link.querySelector('input[name="current_user_rental_info"]')?.value;
            let info;
            try { info = JSON.parse(raw); } catch (_) { return null; }
            if (info?.kind !== 'free' || info.point_do_rental !== 0) {
                console.warn('[MangaCopier] Next chapter is not confirmed free');
                return null;
            }
            return link;
        };
        const endScreenVisible = () => {
            if (!running || !nextChapter) return false;
            const link = document.querySelector('#js-btn-valid-next-episode');
            if (!link || !link.getClientRects().length) return false;
            const r = link.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0 || r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight) return false;
            for (let el = link; el; el = el.parentElement) {
                const style = getComputedStyle(el);
                if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) return false;
            }
            return ![...document.querySelectorAll('[data-ptimg]')].some(el => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
            });
        };
        const runAuto = async (btn, resume = null) => {
            if (busy) return;
            busy = true; running = true; saveButton.disabled = true; nextToggle.disabled = true;
            btn.innerText = 'Stop';
            const mode = resume?.mode || saveMode;
            try {
                let root;
                if (resume) {
                    await restoreDirectory;
                    if (!downloadDirectory || await downloadDirectory.queryPermission({mode:'readwrite'}) !== 'granted') throw new Error('Directory permission required; press Auto Save to continue');
                    root = downloadDirectory;
                } else root = await chooseDirectory();
                let p = await waitPages();
                if (!p) throw new Error('No loaded pages');
                while (running && p) {
                    await saveCurrent(root,p,mode);
                    saveButton.innerText='✅ Saved';
                    await sleep(1000);
                    if (!running) break;
                    document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',code:'ArrowLeft',keyCode:37,which:37,bubbles:true,cancelable:true}));
                    const previous = p;
                    p = await waitPages(signature(p),8000,endScreenVisible);
                    if (!p && running && nextChapter) {
                        const link = nextLink();
                        const current = chapterNumber();
                        const remaining = signature(visible());
                        console.info('[AutoSave] Chapter finished', {current, remaining, previous: signature(previous), nextChapter, freeLink: !!link});
                        if (link && Number.isInteger(current) && remaining === '') {
                            console.info('[AutoSave] Next chapter is free; saving session state');
                            sessionStorage.setItem(resumeKey, JSON.stringify({chapter:current,mode,url:location.href,time:Date.now()}));
                            btn.innerText = 'Next chapter...';
                            console.info('[AutoSave] Clicking next chapter');
                            link.click();
                            await sleep(12000);
                            clearResume();
                            throw new Error('Next chapter navigation did not reload the document');
                        }
                    }
                }
                console.info('[AutoSave] Cycle ended', {running, nextChapter, visible: signature(visible())});
                btn.innerText=running?'Finished / no next page':'Stopped';
            } catch(e){console.error('[MangaCopier]',e);btn.innerText='❌ Auto failed';}
            finally {clearResume();running=false;busy=false;saveButton.disabled=false;nextToggle.disabled=false;saveButton.innerText='💾 Save';setTimeout(()=>{if(!running)btn.innerText='Auto Save';},2500);}
        };
        const autoButton=createButton('Auto Save','#795548',async btn=>{
            if(running){running=false;clearResume();btn.innerText='Stopping...';return;}
            await runAuto(btn);
        });
        panel.appendChild(saveButton);
        panel.appendChild(modeRow);
        if(yanmaga){panel.appendChild(autoButton);panel.appendChild(nextToggle);}
        document.body.appendChild(panel);
        if (yanmaga) {
            try {
                const pending = JSON.parse(sessionStorage.getItem(resumeKey) || 'null');
                if (pending) {
                    clearResume();
                    if (Date.now()-pending.time < 120000 && pending.url !== location.href && chapterNumber() === pending.chapter+1) {
                        nextChapter = true;
                        nextToggle.innerText = 'Next Chapter: ON';
                        nextToggle.style.background = '#1976D2';
                        console.info('[AutoSave] Resuming after navigation', chapterNumber());
                        runAuto(autoButton,pending);
                    }
                }
            } catch(e) { console.error('[MangaCopier] Resume failed',e); }
        }
        window.addEventListener('keydown', (event) => {
            if (event.shiftKey && event.key === 'ArrowDown' && !event.repeat && isReaderContext()) {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (!saveButton.disabled) saveButton.click();
            }
        }, true);

        updatePanelVisibility();
    };

    if (window.top === window) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initPanel);
        } else {
            initPanel();
        }

        window.addEventListener('popstate', updatePanelVisibility);
        const timer = setInterval(() => {
            if (document.body && !document.getElementById('universal-manga-copier-panel')) {
                initPanel();
            } else {
                updatePanelVisibility();
            }
        }, 1500);
        setTimeout(() => clearInterval(timer), 30000);
    }
})();
// ==UserScript==
// @name         Yanmaga Canvas Copier
// @namespace    yanmaga-canvas-copier
// @version      0.1.0
// @description  Save authorized Yanmaga pages in native resolution.
// @author       Komica (original); shut56 (Yanmaga adaptation)
// @match        https://yanmaga.jp/*
// @run-at       document-idle
// @grant        none
// @license      CC0-1.0
// @updateURL    https://github.com/shut56/manga-canvas-copier/releases/latest/download/script.user.js
// @downloadURL  https://github.com/shut56/manga-canvas-copier/releases/latest/download/script.user.js
// ==/UserScript==

(function() {
    'use strict';
    const lang = navigator.language.startsWith('ja') ? 'ja' : (navigator.language.startsWith('zh') ? 'zh' : 'en');
    const i18n = {
        en: { spread: '🔗 Copy Spread', left: '◀ Copy Left', right: '▶ Copy Right', processing: 'Processing...', success: '✅ Copied', fail: '❌ Failed (see console)', noPage: 'No manga page detected' },
        zh: { spread: '🔗 複製跨頁', left: '◀ 複製左頁', right: '▶ 複製右頁', processing: '處理中...', success: '✅ 已複製', fail: '❌ 失敗', noPage: '未偵測到漫畫頁面' },
        ja: { spread: '🔗 見開きコピー', left: '◀ 左頁コピー', right: '▶ 右頁コピー', processing: '処理中...', success: '✅ コピー完了', fail: '❌ 失敗', noPage: 'ページ未検出' }
    };
    const t = i18n[lang];

    const canvasToBlobClean = canvas => new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Canvas export failed')), 'image/png');
    });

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
        if (validImgs.length !== imgEls.length) throw new Error("Incomplete page images");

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

    const isReaderContext = () => !!document.querySelector('[data-ptimg][id^="content-p"]');
    const resolvePages = async () => {
        const nodes = [...document.querySelectorAll('[data-ptimg][id^="content-p"]')].filter(el => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && Math.min(r.right, innerWidth)-Math.max(r.left,0)>r.width*.85 && Math.min(r.bottom,innerHeight)-Math.max(r.top,0)>r.height*.85;
        }).sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left);
        if (!nodes.length || nodes.length > 2) return null;
        const canvases = [];
        for (const node of nodes) {
            const imgs = [...node.querySelectorAll('img')];
            if (!imgs.length || !imgs.every(i=>i.complete && i.naturalWidth && i.naturalHeight)) throw new Error('Page not ready');
            canvases.push(trimCanvasPadding(await renderBinbPage(node)));
        }
        const [left,right=left] = canvases;
        return {left,right,spread:left===right?left:mergeCanvases(left,right)};
    };
    const copyErrorReport = err => console.error('[Yanmaga Copier]', err);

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
            width: 248px; box-sizing: border-box; gap: 10px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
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

        const makeColumn = () => {
            const el = document.createElement('div');
            el.style.cssText = 'display:flex;flex-direction:column;gap:8px;';
            return el;
        };
        const saveTab = makeColumn(), copyTab = makeColumn();
        const tabs = document.createElement('div');
        tabs.style.cssText = 'display:flex;gap:4px;';
        const tabButtons = {};
        const selectTab = name => {
            saveTab.style.display = name === 'Save' ? 'flex' : 'none';
            copyTab.style.display = name === 'Copy' ? 'flex' : 'none';
            for (const key of ['Save','Copy']) {
                tabButtons[key].style.background = key === name ? '#1976D2' : '#333';
                tabButtons[key].setAttribute('aria-pressed', String(key === name));
            }
        };
        for (const name of ['Save','Copy']) {
            const button = createButton(name, '#333', () => selectTab(name));
            button.style.flex = '1';
            tabButtons[name] = button;
            tabs.appendChild(button);
        }
        const operationSection = makeColumn();
        const operationTitle = document.createElement('div');
        operationTitle.style.cssText = 'color:#aaa;font-size:11px;font-weight:600;';
        operationTitle.textContent = 'Operation mode';
        operationSection.append(operationTitle, tabs);
        panel.append(operationSection, saveTab, copyTab);
        selectTab('Save');
        const section = label => {
            const el = makeColumn();
            el.style.cssText += 'border-top:1px solid #383838;padding-top:10px;';
            const title = document.createElement('div');
            title.style.cssText = 'color:#aaa;font-size:11px;font-weight:600;';
            title.textContent = label;
            el.appendChild(title);
            saveTab.appendChild(el);
            return el;
        };
        const layoutSection = section('Page layout');
        const directorySection = section('Save directory');
        const manualSection = section('Manual saving');
        const autoSection = section('Automatic saving');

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

        copyTab.appendChild(createButton(t.spread, '#1976D2', btn => executeCopy(btn, p => p.spread, t.spread, '#1976D2')));
        copyTab.appendChild(createButton(t.left, '#F57C00', btn => executeCopy(btn, p => p.left, t.left, '#F57C00')));
        copyTab.appendChild(createButton(t.right, '#7B1FA2', btn => executeCopy(btn, p => p.right, t.right, '#7B1FA2')));
        const modeKey = 'manga-copier-save-mode';
        let saveMode = 'spread';
        try { if (localStorage.getItem(modeKey) === 'split') saveMode = 'split'; } catch (_) {}
        const modeRow = document.createElement('div');
        modeRow.style.cssText = 'display:flex;gap:4px;';
        const modeButtons = {};
        const modeHint = document.createElement('div');
        modeHint.style.cssText = 'color:#aaa;font-size:11px;';
        const refreshMode = () => {
            modeHint.textContent = saveMode === 'split' ? 'Save each page separately' : 'Save two pages as one image';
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
            button.style.padding = '12px 6px';
            modeButtons[mode] = button;
            modeRow.appendChild(button);
        }
        refreshMode();
        let downloadDirectory = null;
        let running = false, busy = false, choosingDirectory = false;
        const folderIcon = document.createElement('span');
        folderIcon.textContent = '📁';
        const directoryName = document.createElement('span');
        directoryName.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#eee;font-size:12px;';
        const directoryButton = createButton('', '#292929', async () => {
            if (busy || running || choosingDirectory) return;
            choosingDirectory = true;
            refreshDirectory();
            try {
                await pickDirectory();
            } catch (e) {
                if (e.name !== 'AbortError') console.error('[Yanmaga Copier] Directory selection failed', e);
            } finally {
                choosingDirectory = false;
                refreshDirectory();
            }
        });
        directoryButton.title = 'Change save directory';
        directoryButton.setAttribute('aria-label', 'Change save directory');
        directoryButton.style.cssText += 'display:flex;align-items:center;gap:8px;width:100%;min-width:0;box-sizing:border-box;padding:8px;text-align:left;border-radius:5px;font-weight:400;';
        directoryButton.onmouseover = () => { if (!directoryButton.disabled) directoryButton.style.background = '#444'; };
        directoryButton.onmouseout = () => { directoryButton.style.background = '#292929'; };
        const refreshDirectory = () => {
            directoryName.textContent = downloadDirectory?.name || 'No directory selected';
            directoryButton.title = directoryName.textContent;
            directoryButton.setAttribute('aria-label', 'Change save directory: ' + directoryName.textContent);
            directoryButton.disabled = busy || running || choosingDirectory;
            directoryButton.style.opacity = directoryButton.disabled ? '0.5' : '1';
        };
        directoryButton.append(folderIcon, directoryName);
        directorySection.appendChild(directoryButton);
        refreshDirectory();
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
        const restoreDirectory = store().then(h => { if (!downloadDirectory) downloadDirectory = h || null; }).catch(console.warn).finally(() => { restored = true; refreshDirectory(); });
        const pickDirectory = async () => {
            downloadDirectory = await window.showDirectoryPicker({id:'manga-downloads',mode:'readwrite',startIn:'downloads'});
            refreshDirectory();
            await store(downloadDirectory);
            return downloadDirectory;
        };
        const chooseDirectory = async () => {
            if (downloadDirectory) {
                if (await downloadDirectory.queryPermission({mode:'readwrite'}) === 'granted') return downloadDirectory;
                if (await downloadDirectory.requestPermission({mode:'readwrite'}) === 'granted') return downloadDirectory;
            }
            return pickDirectory();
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
        };
        const saveButton=createButton('Save current page(s)  ⇧ ↓','#333333',async btn=>{
            if(busy || running || choosingDirectory) return;
            busy=true; refreshDirectory(); btn.disabled=true; btn.innerText=t.processing;
            try {
                const root=await chooseDirectory();
                await saveCurrent(root,await waitPages(),saveMode);
                btn.innerText='✅ Saved';
            } catch(e){console.error(e);btn.innerText='❌ Save failed';}
            finally {busy=false;refreshDirectory();btn.disabled=false;setTimeout(()=>{if(!busy&&!running)btn.innerText='Save current page(s)  ⇧ ↓';},1500);}
        });
        const resumeKey = 'yanmaga-copier-resume-v001';
        const chapterNumber = () => Number(document.title.normalize('NFKC').match(/第\s*(\d+)\s*話/)?.[1]);
        const clearResume = () => sessionStorage.removeItem(resumeKey);
        let nextChapter = false;
        const nextToggle = document.createElement('button');
        nextToggle.type = 'button';
        nextToggle.setAttribute('role', 'switch');
        nextToggle.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;background:transparent;color:#eee;border:0;padding:4px 0;cursor:pointer;font-size:11px;text-align:left;';
        const nextLabel = document.createElement('span');
        nextLabel.textContent = 'Continue to next chapter';
        const track = document.createElement('span');
        track.style.cssText = 'display:flex;align-items:center;width:32px;height:18px;border-radius:12px;padding:2px;box-sizing:border-box;flex-shrink:0;';
        const thumb = document.createElement('span');
        thumb.style.cssText = 'width:14px;height:14px;border-radius:50%;background:white;';
        track.appendChild(thumb);
        nextToggle.append(nextLabel, track);
        const refreshNextToggle = () => {
            nextToggle.setAttribute('aria-checked', String(nextChapter));
            track.style.background = nextChapter ? '#1976D2' : '#555';
            track.style.justifyContent = nextChapter ? 'flex-end' : 'flex-start';
        };
        nextToggle.onclick = () => {
            if (busy) return;
            nextChapter = !nextChapter;
            refreshNextToggle();
        };
        refreshNextToggle();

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
            if (r.width <= 0 || r.height <= 0) return false;
            for (let el = link; el; el = el.parentElement) {
                const style = getComputedStyle(el);
                if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) return false;
            }
            return ![...document.querySelectorAll('[data-ptimg]')].some(el => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
            });
        };
        const lockAutoModes = locked => {
            for (const button of [...Object.values(tabButtons), ...Object.values(modeButtons)]) {
                button.disabled = locked;
                button.style.cursor = locked ? 'not-allowed' : 'pointer';
                button.style.filter = locked ? 'brightness(0.65)' : '';
            }
        };
        const runAuto = async (btn, resume = null) => {
            if (busy || choosingDirectory) return;
            busy = true; running = true; lockAutoModes(true); refreshDirectory(); saveButton.disabled = true; nextToggle.disabled = true;
            btn.innerText = 'Stop Auto Save';
            btn.style.background = '#C62828';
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
            finally {clearResume();running=false;busy=false;lockAutoModes(false);refreshDirectory();saveButton.disabled=false;nextToggle.disabled=false;saveButton.innerText='Save current page(s)  ⇧ ↓';setTimeout(()=>{if(!running){btn.innerText='Start Auto Save';btn.style.background='#388E3C';}},2500);}
        };
        const autoButton=createButton('Start Auto Save','#388E3C',async btn=>{
            if(running){running=false;clearResume();btn.innerText='Stopping...';return;}
            await runAuto(btn);
        });
        layoutSection.append(modeRow, modeHint);
        manualSection.appendChild(saveButton);
        autoSection.append(nextToggle, autoButton);
        document.body.appendChild(panel);
        {
            try {
                const pending = JSON.parse(sessionStorage.getItem(resumeKey) || 'null');
                if (pending) {
                    clearResume();
                    if (Date.now()-pending.time < 120000 && pending.url !== location.href && chapterNumber() === pending.chapter+1) {
                        nextChapter = true;
                        refreshNextToggle();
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
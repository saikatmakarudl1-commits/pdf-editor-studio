/* ==========================================================================
   PDF Editor Studio v2.2 — Exact Vector-Color Scanner (PDF Operator List),
   True Partial-Selection Inline Formatting & Word-Style Blank PDF Editor
   ========================================================================== */

(function () {
  'use strict';

  const EditorCore = {
    renderTask: null,
    pageRenderId: 0,
    thumbObserver: null,
    thumbRenderTasks: new Set(),
    thumbSessionId: 0,
    blankInputTimer: null,
    savedSelection: null, // Preserves highlighted substring across mobile/desktop toolbar taps
    selectionListenerBound: false,
    stageInteractionBound: false,
    pinchState: null,
    pinchRenderTimer: null,
    pinchBaseZoom: null,
    recentPinchEndAt: 0,

    ensureSelectionTracker() {
      this.ensureStageInteractions();
      if (this.selectionListenerBound) return;
      this.selectionListenerBound = true;

      document.addEventListener('selectionchange', () => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
        const range = sel.getRangeAt(0);
        const node = range.commonAncestorContainer;
        const el = node.nodeType === 1 ? node : node.parentElement;
        if (!el) return;

        const textSpan = el.closest('.pdf-text-editable');
        if (textSpan) {
          const blockEl = textSpan.closest('.pdf-text-block');
          this.savedSelection = {
            kind: 'text-block',
            blockId: blockEl?.dataset.blockId || null,
            container: textSpan,
            range: range.cloneRange(),
            timestamp: Date.now()
          };
          return;
        }

        const objSpan = el.closest('.pdf-obj-editable');
        if (objSpan) {
          const objEl = objSpan.closest('.pdf-obj');
          this.savedSelection = {
            kind: 'obj-text',
            objId: objEl?.dataset.objId || null,
            container: objSpan,
            range: range.cloneRange(),
            timestamp: Date.now()
          };
          return;
        }

        const blankSheet = el.closest('.blank-doc-sheet');
        if (blankSheet) {
          this.savedSelection = {
            kind: 'blank-sheet',
            container: blankSheet,
            range: range.cloneRange(),
            timestamp: Date.now()
          };
        }
      });
    },

    deselectAll() {
      const hadSelection = Boolean(window.AppState.selectedObjId || window.AppState.selectedTextBlockId);
      window.AppState.selectedObjId = null;
      window.AppState.selectedTextBlockId = null;
      this.savedSelection = null;
      document.querySelectorAll('.pdf-obj.selected').forEach((n) => n.classList.remove('selected'));
      document.querySelectorAll('.pdf-text-block.editing').forEach((n) => n.classList.remove('editing'));
      const activeEl = document.activeElement;
      if (activeEl && activeEl.closest?.('.pdf-text-editable, .pdf-obj-editable, .blank-doc-sheet')) {
        activeEl.blur();
      }
      document.getElementById('btnDeleteSelected')?.classList.add('hidden');
      return hadSelection;
    },

    ensureStageInteractions() {
      if (this.stageInteractionBound) return;
      const stage = document.getElementById('editorStage');
      if (!stage) return;
      this.stageInteractionBound = true;

      stage.addEventListener('pointerdown', (e) => {
        if (Date.now() - this.recentPinchEndAt < 250) return;
        if (this.pinchState?.active) return;
        if (e.target.closest('.pdf-obj, .pdf-text-block, .blank-doc-sheet, .crop-overlay, #drawPreviewCanvas.active')) {
          return;
        }
        this.deselectAll();
      });

      const getTouchDist = (t1, t2) => Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

      stage.addEventListener('touchstart', (e) => {
        if (!window.AppState.pdfJsDoc || e.touches.length !== 2) return;
        const dist = getTouchDist(e.touches[0], e.touches[1]);
        if (dist < 10) return;
        clearTimeout(this.pinchRenderTimer);
        this.pinchRenderTimer = null;
        if (this.pinchBaseZoom === null) {
          this.pinchBaseZoom = window.AppState.zoom;
        }
        this.pinchState = {
          active: true,
          startDist: dist,
          startZoom: window.AppState.zoom,
          targetZoom: window.AppState.zoom
        };
      }, { passive: true });

      stage.addEventListener('touchmove', (e) => {
        if (!this.pinchState?.active || e.touches.length !== 2) return;
        e.preventDefault();
        const dist = getTouchDist(e.touches[0], e.touches[1]);
        const ratio = dist / this.pinchState.startDist;
        const targetZoom = Math.min(3.0, Math.max(0.4, Math.round(this.pinchState.startZoom * ratio * 100) / 100));
        this.pinchState.targetZoom = targetZoom;

        const baseZoom = this.pinchBaseZoom || this.pinchState.startZoom;
        const cssScale = targetZoom / baseZoom;
        const wrapper = document.getElementById('pdfPageWrapper');
        if (wrapper) {
          wrapper.style.willChange = 'transform';
          wrapper.style.transform = `scale(${cssScale})`;
        }
        const zoomLbl = document.getElementById('zoomLabel');
        if (zoomLbl) zoomLbl.textContent = `${Math.round(targetZoom * 100)}%`;
      }, { passive: false });

      const finishPinch = (e) => {
        if (!this.pinchState?.active || (e.touches && e.touches.length >= 2)) return;
        const finalZoom = this.pinchState.targetZoom ?? this.pinchState.startZoom;
        this.pinchState.active = false;
        this.recentPinchEndAt = Date.now();
        window.AppState.zoom = finalZoom;
        this.updateZoomLabel();

        clearTimeout(this.pinchRenderTimer);
        this.pinchRenderTimer = setTimeout(async () => {
          this.pinchRenderTimer = null;
          this.pinchBaseZoom = null;
          const wrapper = document.getElementById('pdfPageWrapper');
          if (wrapper) {
            wrapper.style.transform = '';
            wrapper.style.willChange = '';
          }
          if (window.AppState.pdfJsDoc) {
            await this.renderPage(window.AppState.currentPage);
          }
        }, 140);
      };

      stage.addEventListener('touchend', finishPinch, { passive: true });
      stage.addEventListener('touchcancel', finishPinch, { passive: true });
    },

    cancelPendingThumbnails() {
      this.thumbSessionId++;
      if (this.thumbObserver) {
        this.thumbObserver.disconnect();
        this.thumbObserver = null;
      }
      if (this.thumbRenderTasks) {
        for (const task of this.thumbRenderTasks) {
          try { task.cancel(); } catch (_) {}
        }
        this.thumbRenderTasks.clear();
      }
    },

    // ==================== LOAD PDF INTO EDITOR ====================
    async loadPdfBytes(bytes, fileName = 'Document.pdf', existingDocId = null, resetEdits = true, options = {}) {
      if (!window.pdfjsLib) {
        window.UI.toast('PDF engine is still loading. Please try again in a second.', 'error');
        return;
      }

      this.ensureSelectionTracker();
      window.UI.showLoader('Scanning PDF fonts, exact colors & layout...');
      try {
        this.cancelPendingThumbnails();
        if (this.renderTask) {
          try { this.renderTask.cancel(); } catch (_) {}
          this.renderTask = null;
        }
        const prevDoc = window.AppState.pdfJsDoc;
        if (prevDoc && typeof prevDoc.destroy === 'function') {
          window.AppState.pdfJsDoc = null;
          try { await prevDoc.destroy(); } catch (e) { console.warn('Previous PDF.js destroy:', e); }
        }

        const safeBytes = bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes);
        const loadingTask = window.pdfjsLib.getDocument({
          data: safeBytes.slice(0),
          cMapPacked: true
        });
        let pdfJsDoc;
        try {
          pdfJsDoc = await loadingTask.promise;
        } catch (loadErr) {
          try { await loadingTask.destroy(); } catch (_) {}
          throw loadErr;
        }

        window.AppState.pdfBytes = safeBytes;
        window.AppState.pdfJsDoc = pdfJsDoc;
        window.AppState.numPages = pdfJsDoc.numPages;
        window.AppState.fileName = window.UI.ensurePdfExtension(fileName);
        window.AppState.fileSize = safeBytes.byteLength;
        window.AppState.docId = existingDocId || window.UI.uid('doc');

        if (resetEdits) {
          window.AppState.currentPage = options.targetPage
            ? Math.min(Math.max(1, options.targetPage), pdfJsDoc.numPages)
            : 1;
          window.AppState.pageViewports = {};
          window.AppState.scannedTextByPage = {};
          window.AppState.docCanvasByPage = {};
          window.AppState.objectsByPage = {};
          window.AppState.watermarks = [];
          window.AppState.selectedObjId = null;
          window.AppState.selectedTextBlockId = null;
          window.AppState.dirty = false;
          this.savedSelection = null;
          if (!options.preserveStructuralStack) {
            window.AppState.structuralUndoStack = [];
          }
          if (!options.preserveAssets) {
            window.AssetStore?.clear();
          }
        } else {
          window.AppState.currentPage = Math.min(window.AppState.currentPage, pdfJsDoc.numPages);
        }

        if (options.restoreSnapshot) {
          window.HistoryManager.applySnapshot(options.restoreSnapshot, true);
          window.AppState.currentPage = Math.min(Math.max(1, options.restorePage || 1), pdfJsDoc.numPages);
          window.AppState.dirty = true;
        }

        document.getElementById('studioHeader')?.classList.add('has-doc');
        document.getElementById('editorEmptyState')?.classList.add('hidden');
        document.getElementById('editorWorkspace')?.classList.remove('hidden');
        document.getElementById('headerDocBar')?.classList.remove('hidden');
        document.getElementById('editorQuickActions')?.classList.remove('hidden');
        document.getElementById('btnDeleteSelected')?.classList.add('hidden');

        const docInput = document.getElementById('docNameInput');
        if (docInput) docInput.value = window.AppState.fileName;

        const banner = document.getElementById('activeDocBanner');
        if (banner) {
          banner.classList.remove('hidden');
          document.getElementById('activeBannerTitle').textContent = window.AppState.fileName;
          document.getElementById('activeBannerPages').textContent =
            `${pdfJsDoc.numPages} Page${pdfJsDoc.numPages > 1 ? 's' : ''}`;
          document.getElementById('activeBannerSize').textContent = window.UI.formatBytes(safeBytes.byteLength);
        }

        if (window.AppRouter) window.AppRouter.switchView('editor');
        if (window.EditorTools) window.EditorTools.setActiveTool('edit-text');

        await this.fitPageToStage(window.AppState.currentPage);
        await this.renderPage(window.AppState.currentPage);
        this.renderThumbnails();

        if (resetEdits) {
          window.HistoryManager.reset();
          if (options.restoreSnapshot) {
            window.AppState.dirty = true;
          }
        }

        window.LocalVault.saveDoc({
          id: window.AppState.docId,
          name: window.AppState.fileName,
          bytes: safeBytes,
          pages: pdfJsDoc.numPages,
          isSaved: true
        })
          .then(() => window.AppHome && window.AppHome.refreshLibraries())
          .catch(() => {});

        const isBlank = (window.AppState.scannedTextByPage[1] || []).length === 0;
        window.UI.toast(
          isBlank
            ? 'Blank PDF ready — tap anywhere on the page to start typing'
            : `Loaded "${window.AppState.fileName}" — tap any text to edit`,
          'success'
        );
      } catch (err) {
        console.error('PDF load failed:', err);
        window.UI.toast(
          `Could not open PDF: ${err.message || 'File may be encrypted or corrupted.'}`,
          'error',
          5000
        );
      } finally {
        window.UI.hideLoader();
      }
    },

    async createBlankPdf() {
      if (!window.PDFLib) {
        window.UI.toast('PDF engine is still loading.', 'error');
        return;
      }
      const pdfDoc = await window.PDFLib.PDFDocument.create();
      pdfDoc.addPage([595.28, 841.89]); // Standard A4
      const bytes = await pdfDoc.save();
      await this.loadPdfBytes(bytes, 'Blank_Document.pdf', null, true);
      setTimeout(() => {
        document.querySelector('#blankDocLayer .blank-doc-sheet')?.focus();
      }, 120);
    },

    async fitPageToStage(pageNum = 1) {
      const doc = window.AppState.pdfJsDoc;
      if (!doc) return;
      const stage = document.getElementById('editorStage');
      const page = await doc.getPage(pageNum);
      const vp1 = page.getViewport({ scale: 1 });
      const padding = window.innerWidth <= 900 ? 22 : 48;
      const availW = Math.max(240, (stage?.clientWidth || window.innerWidth) - padding);
      const fitScale = Math.min(1.4, Math.max(0.45, availW / vp1.width));
      window.AppState.zoom = Math.round(fitScale * 100) / 100;
      this.updateZoomLabel();
    },

    updateZoomLabel() {
      const el = document.getElementById('zoomLabel');
      if (el) el.textContent = `${Math.round(window.AppState.zoom * 100)}%`;
    },

    // ==================== RENDER CURRENT PAGE ====================
    async renderPage(pageNum) {
      const doc = window.AppState.pdfJsDoc;
      if (!doc || pageNum < 1 || pageNum > doc.numPages) return;

      this.ensureSelectionTracker();
      const myRenderId = ++this.pageRenderId;
      window.AppState.currentPage = pageNum;

      if (this.renderTask) {
        try { this.renderTask.cancel(); } catch (_) {}
      }

      const page = await doc.getPage(pageNum);
      const baseVp = page.getViewport({ scale: 1 });
      window.AppState.pageViewports[pageNum] = {
        width: baseVp.width,
        height: baseVp.height
      };

      const zoom = window.AppState.zoom;
      const viewport = page.getViewport({ scale: zoom });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const wrapper = document.getElementById('pdfPageWrapper');
      const canvas = document.getElementById('pdfRenderCanvas');
      const previewCanvas = document.getElementById('drawPreviewCanvas');

      this.pinchBaseZoom = null;
      wrapper.style.transform = '';
      wrapper.style.willChange = '';
      wrapper.style.width = `${viewport.width}px`;
      wrapper.style.height = `${viewport.height}px`;

      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      previewCanvas.width = Math.floor(viewport.width * dpr);
      previewCanvas.height = Math.floor(viewport.height * dpr);
      previewCanvas.style.width = `${viewport.width}px`;
      previewCanvas.style.height = `${viewport.height}px`;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      this.renderTask = page.render({ canvasContext: ctx, viewport });

      try {
        await this.renderTask.promise;
      } catch (e) {
        if (e?.name === 'RenderingCancelledException') return;
        throw e;
      }

      if (myRenderId !== this.pageRenderId) return;

      if (!window.AppState.scannedTextByPage[pageNum]) {
        const blocks = await this.scanPageText(page, pageNum, baseVp, ctx, zoom, dpr);
        window.AppState.scannedTextByPage[pageNum] = blocks;
        if (window.AppState.undoStack.length <= 1) {
          window.HistoryManager.reset();
        }
      }

      this.renderBlankDocLayer(pageNum);
      this.renderTextScanLayer(pageNum);
      this.renderObjectsLayer(pageNum);

      const ind = document.getElementById('pageIndicator');
      if (ind) ind.textContent = `${pageNum} / ${doc.numPages}`;
      this.highlightActiveThumbnail(pageNum);
      this.updateLayerInteractivity();
    },

    // ==================== EXACT PDF OPERATOR-LIST COLOR & IMAGE EXTRACTOR ====================
    parseOpColorHex(fn, args, OPS) {
      if (!args || !args.length) return null;
      const to255 = (v) => (v <= 1 && v >= 0 ? v * 255 : v);

      if (fn === OPS.setFillRGBColor) {
        if (typeof args[0] === 'string' && args[0].startsWith('#')) return args[0];
        if (args.length >= 3) {
          const isUnit = args[0] <= 1 && args[1] <= 1 && args[2] <= 1;
          return window.UI.rgbToHex(
            isUnit ? args[0] * 255 : args[0],
            isUnit ? args[1] * 255 : args[1],
            isUnit ? args[2] * 255 : args[2]
          );
        }
      } else if (fn === OPS.setFillGray) {
        const v = to255(args[0]);
        return window.UI.rgbToHex(v, v, v);
      } else if (fn === OPS.setFillCMYKColor && args.length >= 4) {
        const [c, m, y, k] = args;
        return window.UI.rgbToHex(
          255 * (1 - c) * (1 - k),
          255 * (1 - m) * (1 - k),
          255 * (1 - y) * (1 - k)
        );
      } else if (fn === OPS.setFillColor || fn === OPS.setFillColorN) {
        if (typeof args[0] === 'string' && args[0].startsWith('#')) return args[0];
        if (args.length >= 3 && typeof args[0] === 'number' && typeof args[1] === 'number' && typeof args[2] === 'number') {
          const isUnit = args[0] <= 1 && args[1] <= 1 && args[2] <= 1;
          return window.UI.rgbToHex(
            isUnit ? args[0] * 255 : args[0],
            isUnit ? args[1] * 255 : args[1],
            isUnit ? args[2] * 255 : args[2]
          );
        }
        if (args.length === 1 && typeof args[0] === 'number') {
          const v = to255(args[0]);
          return window.UI.rgbToHex(v, v, v);
        }
      }
      return null;
    },

    async inspectOperatorList(page, baseVp) {
      const textColors = []; // { x, baselineY, color }
      const imageRects = []; // { x, y, width, height }
      try {
        const opList = await page.getOperatorList();
        const OPS = window.pdfjsLib.OPS;
        const Util = window.pdfjsLib.Util;

        let ctm = [1, 0, 0, 1, 0, 0];
        let fillHex = '#000000';
        const stack = [];
        let tm = [1, 0, 0, 1, 0, 0];
        let tlm = [1, 0, 0, 1, 0, 0];
        let leading = 0;

        for (let i = 0; i < opList.fnArray.length; i++) {
          const fn = opList.fnArray[i];
          const args = opList.argsArray[i];

          if (fn === OPS.save) {
            stack.push({ ctm: ctm.slice(), fillHex });
          } else if (fn === OPS.restore) {
            const prev = stack.pop();
            if (prev) {
              ctm = prev.ctm;
              fillHex = prev.fillHex;
            }
          } else if (fn === OPS.transform && args?.length === 6) {
            ctm = Util.transform(ctm, args);
          } else if (fn === OPS.paintFormXObjectBegin) {
            stack.push({ ctm: ctm.slice(), fillHex });
            if (args?.[0]?.length === 6) ctm = Util.transform(ctm, args[0]);
          } else if (fn === OPS.paintFormXObjectEnd) {
            const prev = stack.pop();
            if (prev) {
              ctm = prev.ctm;
              fillHex = prev.fillHex;
            }
          } else if (
            fn === OPS.setFillRGBColor ||
            fn === OPS.setFillGray ||
            fn === OPS.setFillCMYKColor ||
            fn === OPS.setFillColor ||
            fn === OPS.setFillColorN
          ) {
            const parsed = this.parseOpColorHex(fn, args, OPS);
            if (parsed) fillHex = parsed;
          } else if (fn === OPS.beginText) {
            tm = [1, 0, 0, 1, 0, 0];
            tlm = [1, 0, 0, 1, 0, 0];
          } else if (fn === OPS.setTextMatrix && args?.length === 6) {
            tm = args.slice();
            tlm = args.slice();
          } else if (fn === OPS.setLeading && args?.length >= 1) {
            leading = args[0] || 0;
          } else if (fn === OPS.moveText && args?.length >= 2) {
            tlm = Util.transform(tlm, [1, 0, 0, 1, args[0], args[1]]);
            tm = tlm.slice();
          } else if (fn === OPS.moveTextSetLeading && args?.length >= 2) {
            leading = -args[1];
            tlm = Util.transform(tlm, [1, 0, 0, 1, args[0], args[1]]);
            tm = tlm.slice();
          } else if (fn === OPS.nextLine) {
            tlm = Util.transform(tlm, [1, 0, 0, 1, 0, -leading]);
            tm = tlm.slice();
          } else if (
            fn === OPS.showText ||
            fn === OPS.showSpacedText ||
            fn === OPS.nextLineShowText ||
            fn === OPS.nextLineSetSpacingShowText
          ) {
            if (fn === OPS.nextLineShowText || fn === OPS.nextLineSetSpacingShowText) {
              tlm = Util.transform(tlm, [1, 0, 0, 1, 0, -leading]);
              tm = tlm.slice();
            }
            const full = Util.transform(baseVp.transform, Util.transform(ctm, tm));
            textColors.push({ x: full[4], baselineY: full[5], color: fillHex });
          } else if (
            fn === OPS.paintImageXObject ||
            fn === OPS.paintInlineImageXObject ||
            fn === OPS.paintImageMaskXObject ||
            fn === OPS.paintJpegXObject
          ) {
            const m = Util.transform(baseVp.transform, ctm);
            const pts = [
              Util.applyTransform([0, 0], m),
              Util.applyTransform([1, 0], m),
              Util.applyTransform([0, 1], m),
              Util.applyTransform([1, 1], m)
            ];
            const xs = pts.map((p) => p[0]);
            const ys = pts.map((p) => p[1]);
            const minX = Math.max(0, Math.min(...xs));
            const minY = Math.max(0, Math.min(...ys));
            const maxX = Math.min(baseVp.width, Math.max(...xs));
            const maxY = Math.min(baseVp.height, Math.max(...ys));
            const w = maxX - minX;
            const h = maxY - minY;
            if (w >= 6 && h >= 6 && !(w > baseVp.width * 0.92 && h > baseVp.height * 0.92)) {
              imageRects.push({ x: minX, y: minY, width: w, height: h });
            }
          }
        }
      } catch (err) {
        console.warn('Operator list color inspection skipped:', err);
      }
      return { textColors, imageRects };
    },

    matchExactOpColor(runX, runBaselineY, opColors) {
      if (!opColors || !opColors.length) return null;
      let best = null;
      let bestDist = Infinity;
      for (const entry of opColors) {
        const dy = Math.abs(entry.baselineY - runBaselineY);
        if (dy > 5.5) continue;
        const dx = Math.abs(entry.x - runX);
        const dist = dx + dy * 4;
        if (dist < bestDist) {
          bestDist = dist;
          best = entry;
        }
      }
      // Accept match if baseline aligns and x is close (or on same text line run)
      if (best && bestDist < 120) return best.color;
      return null;
    },

    // ==================== PRECISION FONT, COLOR & BACKGROUND SCANNER ====================
    async scanPageText(page, pageNum, baseVp, canvasCtx, zoom, dpr) {
      const [textContent, opInfo] = await Promise.all([
        page.getTextContent({ includeMarkedContent: false }),
        this.inspectOperatorList(page, baseVp)
      ]);
      const styles = textContent.styles || {};
      const items = textContent.items || [];

      const rawRuns = [];
      for (const item of items) {
        if (!item.str || !item.str.trim()) continue;
        const tx = window.pdfjsLib.Util.transform(baseVp.transform, item.transform);
        const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(item.height) || 11;
        const x = tx[4];
        const baselineY = tx[5];
        const y = baselineY - fontHeight * 0.84;
        const width = Math.max(item.width || fontHeight * item.str.length * 0.5, 4);
        const height = Math.max(fontHeight * 1.14, 8);

        const styleObj = styles[item.fontName] || {};
        let realFontName = item.fontName || '';
        try {
          const loadedFont = page.commonObjs?.get(item.fontName);
          if (loadedFont?.name) realFontName = `${loadedFont.name} ${item.fontName}`;
        } catch (_) {}

        const fontMeta = this.detectFontMeta(realFontName, styleObj.fontFamily);
        const exactColor = this.matchExactOpColor(x, baselineY, opInfo.textColors);

        rawRuns.push({
          text: item.str,
          rawFontId: item.fontName || '',
          x,
          y,
          baselineY,
          width,
          height,
          fontSize: Math.round(fontHeight * 10) / 10,
          fontFamily: fontMeta.family,
          bold: fontMeta.bold,
          italic: fontMeta.italic,
          exactColor
        });
      }

      rawRuns.sort((a, b) => {
        if (Math.abs(a.baselineY - b.baselineY) > Math.min(a.fontSize, b.fontSize) * 0.42) {
          return a.baselineY - b.baselineY;
        }
        return a.x - b.x;
      });

      const merged = [];
      for (const run of rawRuns) {
        const prev = merged[merged.length - 1];
        const sameLine =
          prev &&
          Math.abs(prev.baselineY - run.baselineY) <= Math.max(prev.fontSize, run.fontSize) * 0.32;
        const sameStyle =
          prev &&
          Math.abs(prev.fontSize - run.fontSize) <= 1.0 &&
          prev.fontFamily === run.fontFamily &&
          prev.bold === run.bold &&
          prev.italic === run.italic &&
          prev.rawFontId === run.rawFontId &&
          (prev.exactColor || '') === (run.exactColor || '');

        const gap = prev ? run.x - (prev.x + prev.width) : Infinity;
        if (sameLine && sameStyle && gap >= -run.fontSize * 0.35 && gap <= run.fontSize * 1.05) {
          const needsSpace = gap > run.fontSize * 0.16 && !prev.text.endsWith(' ') && !run.text.startsWith(' ');
          prev.text += (needsSpace ? ' ' : '') + run.text;
          prev.width = Math.max(prev.x + prev.width, run.x + run.width) - prev.x;
          prev.height = Math.max(prev.height, run.height);
        } else {
          merged.push({ ...run });
        }
      }

      let frameData = null;
      const cw = canvasCtx.canvas.width;
      const ch = canvasCtx.canvas.height;
      try {
        frameData = canvasCtx.getImageData(0, 0, cw, ch).data;
      } catch (_) {}

      const scale = zoom * dpr;

      return merged.map((m, idx) => {
        const sampled = frameData
          ? this.sampleInteriorColors(frameData, cw, ch, m, scale)
          : { bg: '#FFFFFF', fg: '#111111', heavyInk: false };

        // Prefer exact vector color from PDF content stream over pixel estimation!
        const finalFgColor = m.exactColor || sampled.fg;
        const inferredBold = m.bold || (sampled.heavyInk && m.fontSize >= 8.5);

        const centerX = m.x + m.width / 2;
        let align = 'left';
        if (Math.abs(centerX - baseVp.width / 2) < 16 && m.x > baseVp.width * 0.18) {
          align = 'center';
        } else if (m.x + m.width > baseVp.width * 0.85 && m.x > baseVp.width * 0.52) {
          align = 'right';
        }

        return {
          id: `tb_p${pageNum}_${idx}`,
          page: pageNum,
          originalText: m.text,
          text: m.text,
          html: window.UI.escapeHtml(m.text),
          rawFontId: m.rawFontId,
          origX: m.x,
          origY: m.y,
          origBaselineY: m.baselineY,
          origW: m.width,
          origH: m.height,
          x: m.x,
          y: m.y,
          baselineY: m.baselineY,
          width: m.width,
          height: m.height,
          fontSize: m.fontSize,
          fontFamily: m.fontFamily,
          bold: inferredBold,
          italic: m.italic,
          align,
          color: finalFgColor,
          bgColor: sampled.bg,
          edited: false,
          moved: false,
          deleted: false
        };
      });
    },

    detectFontMeta(fontName = '', cssFamily = '') {
      const combined = `${fontName} ${cssFamily}`.toLowerCase();
      const bold = /bold|black|heavy|semibold|demi|medi|600|700|800|900|-b\b|_b\b/.test(combined);
      const italic = /italic|oblique|slant|-i\b|_i\b/.test(combined);
      let family = 'Helvetica';
      if (/courier|mono|consolas|code|fixed|menlo/.test(combined)) {
        family = 'Courier';
      } else if (/times|serif|georgia|garamond|cambria|palatino/.test(combined) && !/sans/.test(combined)) {
        family = 'Times';
      }
      return { family, bold, italic };
    },

    sampleInteriorColors(data, cw, ch, box, scale) {
      const sx = Math.max(0, Math.floor(box.x * scale));
      const sy = Math.max(0, Math.floor(box.y * scale));
      const sw = Math.max(3, Math.min(cw - sx, Math.ceil(box.width * scale)));
      const sh = Math.max(3, Math.min(ch - sy, Math.ceil(box.height * scale)));

      const stepX = Math.max(1, Math.floor(sw / 40));
      const stepY = Math.max(1, Math.floor(sh / 16));

      const buckets = {};
      const pixels = [];
      for (let y = sy; y < sy + sh; y += stepY) {
        for (let x = sx; x < sx + sw; x += stepX) {
          const i = (y * cw + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          pixels.push(r, g, b);
          const key = `${r >> 3},${g >> 3},${b >> 3}`;
          if (!buckets[key]) buckets[key] = { c: 0, r: 0, g: 0, b: 0 };
          buckets[key].c++;
          buckets[key].r += r;
          buckets[key].g += g;
          buckets[key].b += b;
        }
      }

      let dom = null;
      for (const k in buckets) {
        if (!dom || buckets[k].c > dom.c) dom = buckets[k];
      }
      const bgR = dom ? dom.r / dom.c : 255;
      const bgG = dom ? dom.g / dom.c : 255;
      const bgB = dom ? dom.b / dom.c : 255;

      const inkCandidates = [];
      let maxDist = 0;
      let inkCount = 0;
      const totalPx = pixels.length / 3;

      for (let p = 0; p < pixels.length; p += 3) {
        const r = pixels[p], g = pixels[p + 1], b = pixels[p + 2];
        const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        if (dist > 55) {
          inkCount++;
          if (dist > maxDist) maxDist = dist;
          inkCandidates.push({ r, g, b, dist });
        }
      }

      let fgR = 0, fgG = 0, fgB = 0, coreCount = 0;
      const coreThreshold = Math.max(65, maxDist * 0.72);
      for (const px of inkCandidates) {
        if (px.dist >= coreThreshold) {
          fgR += px.r;
          fgG += px.g;
          fgB += px.b;
          coreCount++;
        }
      }

      return {
        bg: window.UI.rgbToHex(bgR, bgG, bgB),
        fg: coreCount > 0
          ? window.UI.rgbToHex(fgR / coreCount, fgG / coreCount, fgB / coreCount)
          : (bgR + bgG + bgB) / 3 > 128 ? '#111111' : '#FFFFFF',
        heavyInk: totalPx > 0 ? inkCount / totalPx > 0.30 : false
      };
    },

    cssFontForFamily(family, rawFontId = '') {
      const embeddedPrefix = rawFontId ? `"${rawFontId.replace(/"/g, '')}", ` : '';
      if (family === 'Times') return `${embeddedPrefix}Georgia, 'Times New Roman', Times, serif`;
      if (family === 'Courier') return `${embeddedPrefix}'JetBrains Mono', 'Courier New', Courier, monospace`;
      return `${embeddedPrefix}'Roboto', 'Inter', Helvetica, Arial, sans-serif`;
    },

    rescaleInlineFonts(container, zoom) {
      if (!container) return;
      container.querySelectorAll('[data-pdf-font-size]').forEach((el) => {
        const pt = parseFloat(el.dataset.pdfFontSize);
        if (Number.isFinite(pt) && pt > 0) {
          el.style.fontSize = `${pt * zoom}px`;
        }
      });
    },

    attachPasteSanitizer(el) {
      if (!el) return;
      el.addEventListener('paste', (e) => {
        e.preventDefault();
        const rawText = (e.clipboardData || window.clipboardData)?.getData('text/plain') || '';
        const cleanText = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        if (!cleanText) return;
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        if (!el.contains(range.commonAncestorContainer)) return;
        range.deleteContents();
        const textNode = document.createTextNode(cleanText);
        range.insertNode(textNode);
        range.setStartAfter(textNode);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    },

    // ==================== WORD-STYLE DIRECT BLANK PAGE EDITOR ====================
    isBlankEditablePage(pageNum) {
      const blocks = window.AppState.scannedTextByPage[pageNum] || [];
      return blocks.length === 0;
    },

    renderBlankDocLayer(pageNum) {
      const layer = document.getElementById('blankDocLayer');
      if (!layer) return;

      this.savedSelection = null;
      const isBlank = this.isBlankEditablePage(pageNum);
      layer.classList.toggle('hidden', !isBlank);
      if (!isBlank) {
        layer.innerHTML = '';
        return;
      }

      if (!window.AppState.docCanvasByPage[pageNum]) {
        window.AppState.docCanvasByPage[pageNum] = {
          html: '',
          fontFamily: document.getElementById('propFontFamily')?.value || 'Helvetica',
          fontSize: parseFloat(document.getElementById('propFontSize')?.value) || 14,
          color: document.getElementById('propColor')?.value || '#111111',
          align: 'left',
          bold: false,
          italic: false
        };
      }

      const docData = window.AppState.docCanvasByPage[pageNum];
      const zoom = window.AppState.zoom;
      docData.html = window.UI.sanitizeRichHtml(docData.html || '');

      layer.innerHTML = '';
      const sheet = document.createElement('div');
      sheet.className = 'blank-doc-sheet';
      sheet.contentEditable = 'true';
      sheet.spellcheck = true;
      sheet.dataset.placeholder = 'Start typing directly on this page like Microsoft Word...';
      sheet.style.padding = `${48 * zoom}px`;
      sheet.style.fontFamily = this.cssFontForFamily(docData.fontFamily);
      sheet.style.fontSize = `${(docData.fontSize || 14) * zoom}px`;
      sheet.style.color = docData.color || '#111111';
      sheet.style.textAlign = docData.align || 'left';
      sheet.style.fontWeight = docData.bold ? '700' : '400';
      sheet.style.fontStyle = docData.italic ? 'italic' : 'normal';
      sheet.innerHTML = docData.html;
      this.rescaleInlineFonts(sheet, zoom);
      this.attachPasteSanitizer(sheet);

      sheet.addEventListener('focus', () => {
        window.AppState.selectedObjId = null;
        window.AppState.selectedTextBlockId = null;
        this.syncPropsBarFromItem(docData);
      });

      sheet.addEventListener('input', () => {
        docData.html = window.UI.sanitizeRichHtml(sheet.innerHTML);
        clearTimeout(this.blankInputTimer);
        this.blankInputTimer = setTimeout(() => window.HistoryManager.push(), 450);
      });

      sheet.addEventListener('blur', () => {
        clearTimeout(this.blankInputTimer);
        docData.html = window.UI.sanitizeRichHtml(sheet.innerHTML);
        window.HistoryManager.push();
      });

      layer.appendChild(sheet);
    },

    // ==================== RENDER EDITABLE NATIVE TEXT LAYER ====================
    renderTextScanLayer(pageNum) {
      const layer = document.getElementById('textScanLayer');
      if (!layer) return;
      this.savedSelection = null;
      layer.innerHTML = '';

      layer.classList.toggle('hide-text-boxes', !window.AppState.settings.showTextBoxes);
      const blocks = window.AppState.scannedTextByPage[pageNum] || [];
      const zoom = window.AppState.zoom;
      const frag = document.createDocumentFragment();

      for (const b of blocks) {
        if (b.deleted) {
          const mask = document.createElement('div');
          mask.style.position = 'absolute';
          mask.style.left = `${(b.origX - 0.5) * zoom}px`;
          mask.style.top = `${b.origY * zoom}px`;
          mask.style.width = `${(b.origW + 1.2) * zoom}px`;
          mask.style.height = `${(b.origH + 0.8) * zoom}px`;
          mask.style.background = b.bgColor || '#FFFFFF';
          mask.style.pointerEvents = 'none';
          frag.appendChild(mask);
          continue;
        }

        const patch = document.createElement('div');
        patch.className = 'pdf-text-patch';
        patch.dataset.patchFor = b.id;
        patch.style.position = 'absolute';
        patch.style.left = `${(b.origX - 0.5) * zoom}px`;
        patch.style.top = `${b.origY * zoom}px`;
        patch.style.width = `${(b.origW + 1.5) * zoom}px`;
        patch.style.height = `${(b.origH + 0.8) * zoom}px`;
        patch.style.background = b.bgColor || '#FFFFFF';
        patch.style.pointerEvents = 'none';
        patch.style.zIndex = '5';
        patch.style.display = b.edited || b.moved ? 'block' : 'none';
        frag.appendChild(patch);

        const el = document.createElement('div');
        el.className = 'pdf-text-block';
        if (b.edited || b.moved) el.classList.add('edited');
        if (window.AppState.selectedTextBlockId === b.id) el.classList.add('editing');
        el.dataset.blockId = b.id;

        el.style.left = `${b.x * zoom}px`;
        el.style.top = `${b.y * zoom}px`;
        el.style.minWidth = `${Math.max(b.width * zoom, 14)}px`;
        el.style.minHeight = `${Math.max(b.height * zoom, 11)}px`;
        el.style.fontSize = `${b.fontSize * zoom}px`;
        el.style.fontFamily = this.cssFontForFamily(b.fontFamily, b.rawFontId);
        el.style.fontWeight = b.bold ? '700' : '400';
        el.style.fontStyle = b.italic ? 'italic' : 'normal';
        el.style.textAlign = b.align || 'left';
        el.style.color = b.edited || b.moved ? b.color : 'transparent';
        el.style.background = 'transparent';
        el.style.caretColor = b.color || '#111111';
        el.style.zIndex = b.edited || b.moved ? '14' : '10';

        const handle = document.createElement('span');
        handle.className = 'block-drag-handle';
        handle.textContent = '✥ Move';
        handle.contentEditable = 'false';

        const span = document.createElement('span');
        span.className = 'pdf-text-editable';
        span.contentEditable = 'true';
        span.spellcheck = true;
        span.innerHTML = b.html !== undefined
          ? window.UI.sanitizeRichHtml(b.html)
          : window.UI.escapeHtml(b.text);
        this.rescaleInlineFonts(span, zoom);
        this.attachPasteSanitizer(span);

        el.appendChild(handle);
        el.appendChild(span);

        el.addEventListener('click', (e) => {
          if (e.target === handle) return;
          if (window.AppState.activeTool === 'eraser') {
            e.preventDefault();
            e.stopPropagation();
            b.deleted = true;
            window.HistoryManager.push();
            this.renderTextScanLayer(pageNum);
            window.UI.toast('Erased PDF text block', 'info', 1400);
            return;
          }
          if (document.activeElement !== span) span.focus();
        });

        span.addEventListener('focus', () => {
          if (window.AppState.activeTool === 'eraser') {
            span.blur();
            return;
          }
          window.AppState.selectedTextBlockId = b.id;
          window.AppState.selectedObjId = null;
          document.querySelectorAll('.pdf-text-block.editing').forEach((n) => n.classList.remove('editing'));
          el.classList.add('editing');
          patch.style.display = 'block';
          el.style.color = b.color || '#111111';
          this.syncPropsBarFromItem(b);
          document.getElementById('btnDeleteSelected')?.classList.remove('hidden');
        });

        span.addEventListener('input', () => {
          b.html = window.UI.sanitizeRichHtml(span.innerHTML);
          b.text = span.textContent;
          b.edited = true;
          el.classList.add('edited');
          patch.style.display = 'block';
          el.style.color = b.color || '#111111';
        });

        span.addEventListener('blur', () => {
          el.classList.remove('editing');
          if (!b.edited && !b.moved) {
            patch.style.display = 'none';
            el.style.color = 'transparent';
          } else {
            b.html = window.UI.sanitizeRichHtml(span.innerHTML);
            b.text = span.textContent;
            b.width = Math.max(b.width, span.offsetWidth / zoom);
            window.HistoryManager.push();
          }
        });

        this.attachDragToTextBlock(handle, el, patch, b, pageNum);
        frag.appendChild(el);
      }

      layer.appendChild(frag);
    },

    attachDragToTextBlock(handle, el, patch, block, pageNum) {
      let dragging = false, startX = 0, startY = 0, initX = 0, initY = 0, initBaseY = 0;

      handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        handle.setPointerCapture(e.pointerId);
        startX = e.clientX;
        startY = e.clientY;
        initX = block.x;
        initY = block.y;
        initBaseY = block.baselineY || (block.y + block.fontSize * 0.84);
        block.moved = true;
        patch.style.display = 'block';
        el.style.color = block.color;
        el.classList.add('editing');
      });

      handle.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const zoom = window.AppState.zoom;
        const dx = (e.clientX - startX) / zoom;
        const dy = (e.clientY - startY) / zoom;
        block.x = Math.max(0, initX + dx);
        block.y = Math.max(0, initY + dy);
        block.baselineY = Math.max(block.fontSize, initBaseY + dy);
        el.style.left = `${block.x * zoom}px`;
        el.style.top = `${block.y * zoom}px`;
      });

      handle.addEventListener('pointerup', (e) => {
        if (!dragging) return;
        dragging = false;
        try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
        el.classList.remove('editing');
        window.HistoryManager.push();
        this.renderTextScanLayer(pageNum);
      });
    },

    // ==================== RENDER INTERACTIVE OBJECTS LAYER ====================
    renderObjectsLayer(pageNum) {
      const layer = document.getElementById('objectsLayer');
      if (!layer) return;
      this.savedSelection = null;
      layer.innerHTML = '';

      const zoom = window.AppState.zoom;
      const objects = window.AppState.objectsByPage[pageNum] || [];
      const frag = document.createDocumentFragment();

      for (const wm of window.AppState.watermarks) {
        const vp = window.AppState.pageViewports[pageNum];
        if (!vp) continue;
        const wmEl = document.createElement('div');
        wmEl.style.position = 'absolute';
        wmEl.style.inset = '0';
        wmEl.style.display = 'grid';
        wmEl.style.placeItems = 'center';
        wmEl.style.pointerEvents = 'none';
        wmEl.style.overflow = 'hidden';
        wmEl.style.opacity = wm.opacity ?? 0.22;

        const wmSrc = wm.kind === 'image' ? window.AssetStore?.resolve(wm) : null;
        if (wm.kind === 'image' && wmSrc) {
          const img = document.createElement('img');
          img.src = wmSrc;
          img.style.maxWidth = `${(wm.scale || 0.5) * 100}%`;
          img.style.transform = `rotate(${wm.rotation || -35}deg)`;
          wmEl.appendChild(img);
        } else {
          const txt = document.createElement('span');
          txt.textContent = wm.text || 'CONFIDENTIAL';
          txt.style.fontSize = `${(wm.fontSize || 54) * zoom}px`;
          txt.style.fontWeight = '800';
          txt.style.color = wm.color || '#DC2626';
          txt.style.transform = `rotate(${wm.rotation || -35}deg)`;
          txt.style.whiteSpace = 'nowrap';
          wmEl.appendChild(txt);
        }
        frag.appendChild(wmEl);
      }

      for (const obj of objects) {
        const el = document.createElement('div');
        el.className = 'pdf-obj';
        if (window.AppState.selectedObjId === obj.id) el.classList.add('selected');
        el.dataset.objId = obj.id;
        el.style.left = `${obj.x * zoom}px`;
        el.style.top = `${obj.y * zoom}px`;
        el.style.width = `${obj.width * zoom}px`;
        el.style.height = `${obj.height * zoom}px`;

        if (obj.type === 'text') {
          el.style.fontSize = `${(obj.fontSize || 16) * zoom}px`;
          el.style.fontFamily = this.cssFontForFamily(obj.fontFamily);
          el.style.fontWeight = obj.bold ? '700' : '400';
          el.style.fontStyle = obj.italic ? 'italic' : 'normal';
          el.style.textAlign = obj.align || 'left';
          el.style.color = obj.color || '#111111';
          el.style.padding = '2px 4px';
          el.style.lineHeight = '1.25';
          el.style.height = 'auto';
          el.style.minHeight = `${22 * zoom}px`;

          const editable = document.createElement('div');
          editable.className = 'pdf-obj-editable';
          editable.contentEditable = 'true';
          editable.innerHTML = obj.html !== undefined
            ? window.UI.sanitizeRichHtml(obj.html)
            : window.UI.escapeHtml(obj.text || 'New Text');
          this.rescaleInlineFonts(editable, zoom);
          this.attachPasteSanitizer(editable);
          editable.style.outline = 'none';
          editable.style.whiteSpace = 'pre-wrap';
          editable.style.userSelect = 'text';
          editable.style.webkitUserSelect = 'text';
          editable.addEventListener('pointerdown', (e) => {
            if (window.AppState.selectedObjId === obj.id) e.stopPropagation();
          });
          editable.addEventListener('input', () => {
            obj.html = window.UI.sanitizeRichHtml(editable.innerHTML);
            obj.text = editable.textContent;
          });
          editable.addEventListener('blur', () => {
            obj.html = window.UI.sanitizeRichHtml(editable.innerHTML);
            obj.text = editable.textContent;
            obj.height = Math.max(20, editable.offsetHeight / zoom);
            window.HistoryManager.push();
          });
          el.appendChild(editable);
        } else if (obj.type === 'redact') {
          el.style.background = '#000000';
        } else if (obj.type === 'whiteout') {
          el.style.background = obj.color || '#FFFFFF';
        } else if (obj.type === 'highlight') {
          el.style.background = obj.color || '#FDE047';
          el.style.opacity = obj.opacity ?? 0.4;
          el.style.mixBlendMode = 'multiply';
        } else if (obj.type === 'underline') {
          el.style.borderBottom = `${Math.max(2, (obj.strokeWidth || 2) * zoom)}px solid ${obj.color || '#DC2626'}`;
        } else if (obj.type === 'strikeout') {
          const line = document.createElement('div');
          line.style.position = 'absolute';
          line.style.left = '0';
          line.style.right = '0';
          line.style.top = '50%';
          line.style.height = `${Math.max(2, (obj.strokeWidth || 2) * zoom)}px`;
          line.style.background = obj.color || '#DC2626';
          el.appendChild(line);
        } else if (obj.type === 'stamp') {
          el.style.border = `${Math.max(2, 3 * zoom)}px solid ${obj.color || '#DC2626'}`;
          el.style.borderRadius = `${6 * zoom}px`;
          el.style.color = obj.color || '#DC2626';
          el.style.display = 'grid';
          el.style.placeItems = 'center';
          el.style.fontWeight = '800';
          el.style.letterSpacing = '0.08em';
          el.style.fontSize = `${Math.max(11, obj.height * 0.45) * zoom}px`;
          el.style.transform = `rotate(${obj.rotation || -8}deg)`;
          el.style.background = 'rgba(255,255,255,0.65)';
          el.textContent = obj.text || 'APPROVED';
        } else if (obj.type === 'image' || obj.type === 'signature') {
          const img = document.createElement('img');
          img.src = window.AssetStore?.resolve(obj) || '';
          img.draggable = false;
          img.style.width = '100%';
          img.style.height = '100%';
          img.style.objectFit = 'contain';
          img.style.display = 'block';
          el.appendChild(img);
        } else if (obj.type === 'shape' || obj.type === 'drawing') {
          const svgWrap = document.createElement('div');
          svgWrap.className = 'obj-svg-content';
          svgWrap.style.width = '100%';
          svgWrap.style.height = '100%';
          svgWrap.style.pointerEvents = 'none';
          svgWrap.innerHTML = obj.type === 'shape'
            ? this.buildShapeSvg(obj, zoom)
            : this.buildDrawingSvg(obj, zoom);
          el.appendChild(svgWrap);
        } else if (obj.type === 'field') {
          el.style.background = 'rgba(37, 99, 235, 0.12)';
          el.style.border = '1.5px solid #2563EB';
          el.style.borderRadius = '3px';
          el.style.display = 'flex';
          el.style.alignItems = 'center';
          el.style.padding = `0 ${6 * zoom}px`;
          el.style.fontSize = `${11 * zoom}px`;
          el.style.color = '#1E40AF';
          el.style.fontWeight = '600';
          el.textContent =
            obj.fieldType === 'checkbox' ? '☑' :
            obj.fieldType === 'date' ? `📅 ${obj.fieldName || 'Date'}` :
            obj.fieldType === 'dropdown' ? `▾ ${obj.fieldName || 'Select'}` :
            `[ ${obj.fieldName || 'Text Field'} ]`;
        }

        const delBtn = document.createElement('span');
        delBtn.className = 'obj-delete-chip';
        delBtn.textContent = '×';
        delBtn.title = 'Delete';
        delBtn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          this.deleteObject(pageNum, obj.id);
        });

        const resizeHandle = document.createElement('span');
        resizeHandle.className = 'obj-resize-handle';

        el.appendChild(delBtn);
        el.appendChild(resizeHandle);
        this.attachObjectInteraction(el, resizeHandle, obj, pageNum);
        frag.appendChild(el);
      }

      layer.appendChild(frag);
    },

    buildShapeSvg(obj, zoom) {
      const w = Math.max(4, obj.width * zoom);
      const h = Math.max(4, obj.height * zoom);
      const sw = Math.max(1, (obj.strokeWidth || 3) * zoom);
      const stroke = window.UI.sanitizeHexColor(obj.strokeColor, '#DC2626');
      const fill = obj.fillTransparent ? 'none' : window.UI.sanitizeHexColor(obj.fillColor, '#FFFFFF');
      const safeId = String(obj.id || 'shape').replace(/[^A-Za-z0-9_-]/g, '');

      if (obj.shapeType === 'ellipse') {
        return `<svg width="100%" height="100%" viewBox="0 0 ${w} ${h}" style="overflow:visible"><ellipse cx="${w / 2}" cy="${h / 2}" rx="${Math.max(1, w / 2 - sw / 2)}" ry="${Math.max(1, h / 2 - sw / 2)}" stroke="${stroke}" stroke-width="${sw}" fill="${fill}"/></svg>`;
      }
      if (obj.shapeType === 'line') {
        const x1 = (obj.x1Rel !== undefined ? obj.x1Rel : 0) * w;
        const y1 = (obj.y1Rel !== undefined ? obj.y1Rel : 1) * h;
        const x2 = (obj.x2Rel !== undefined ? obj.x2Rel : 1) * w;
        const y2 = (obj.y2Rel !== undefined ? obj.y2Rel : 0) * h;
        return `<svg width="100%" height="100%" viewBox="0 0 ${w} ${h}" style="overflow:visible"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/></svg>`;
      }
      if (obj.shapeType === 'arrow') {
        const mid = `arr_${safeId}`;
        const x1 = (obj.x1Rel !== undefined ? obj.x1Rel : 0) * w;
        const y1 = (obj.y1Rel !== undefined ? obj.y1Rel : 1) * h;
        const x2 = (obj.x2Rel !== undefined ? obj.x2Rel : 1) * w;
        const y2 = (obj.y2Rel !== undefined ? obj.y2Rel : 0) * h;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const pad = Math.min(4, len * 0.15);
        const ax1 = x1 + (dx / len) * pad;
        const ay1 = y1 + (dy / len) * pad;
        const ax2 = x2 - (dx / len) * pad;
        const ay2 = y2 - (dy / len) * pad;
        return `<svg width="100%" height="100%" viewBox="0 0 ${w} ${h}" style="overflow:visible">
          <defs><marker id="${mid}" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="${stroke}"/></marker></defs>
          <line x1="${ax1}" y1="${ay1}" x2="${ax2}" y2="${ay2}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" marker-end="url(#${mid})"/>
        </svg>`;
      }
      return `<svg width="100%" height="100%" viewBox="0 0 ${w} ${h}" style="overflow:visible"><rect x="${sw / 2}" y="${sw / 2}" width="${Math.max(1, w - sw)}" height="${Math.max(1, h - sw)}" stroke="${stroke}" stroke-width="${sw}" fill="${fill}"/></svg>`;
    },

    buildDrawingSvg(obj, zoom) {
      const pts = obj.points || [];
      if (pts.length < 2) return '';
      const w = Math.max(4, obj.width * zoom);
      const h = Math.max(4, obj.height * zoom);
      const sw = Math.max(1, (obj.strokeWidth || 3) * zoom);
      const stroke = window.UI.sanitizeHexColor(obj.strokeColor, '#DC2626');
      const d = pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${((p.x - obj.x) * zoom).toFixed(1)} ${((p.y - obj.y) * zoom).toFixed(1)}`)
        .join(' ');
      return `<svg width="100%" height="100%" viewBox="0 0 ${w} ${h}" style="overflow:visible"><path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    },

    attachObjectInteraction(el, resizeHandle, obj, pageNum) {
      let mode = null;
      let startX = 0, startY = 0, initX = 0, initY = 0, initW = 0, initH = 0, initPoints = null;

      el.addEventListener('pointerdown', (e) => {
        if (window.AppState.activeTool === 'eraser') {
          e.stopPropagation();
          this.deleteObject(pageNum, obj.id);
          return;
        }
        e.stopPropagation();
        window.AppState.selectedObjId = obj.id;
        window.AppState.selectedTextBlockId = null;
        this.syncPropsBarFromItem(obj);
        document.getElementById('btnDeleteSelected')?.classList.remove('hidden');

        document.querySelectorAll('.pdf-obj.selected').forEach((n) => n.classList.remove('selected'));
        el.classList.add('selected');

        mode = e.target === resizeHandle ? 'resize' : 'drag';
        el.setPointerCapture(e.pointerId);
        startX = e.clientX;
        startY = e.clientY;
        initX = obj.x;
        initY = obj.y;
        initW = obj.width;
        initH = obj.height;
        initPoints = obj.points ? obj.points.map((p) => ({ x: p.x, y: p.y })) : null;
      });

      el.addEventListener('pointermove', (e) => {
        if (!mode) return;
        const zoom = window.AppState.zoom;
        const dx = (e.clientX - startX) / zoom;
        const dy = (e.clientY - startY) / zoom;

        if (mode === 'drag') {
          obj.x = Math.max(0, initX + dx);
          obj.y = Math.max(0, initY + dy);
          if (obj.type === 'drawing' && initPoints) {
            const deltaX = obj.x - initX;
            const deltaY = obj.y - initY;
            obj.points = initPoints.map((p) => ({ x: p.x + deltaX, y: p.y + deltaY }));
          }
          el.style.left = `${obj.x * zoom}px`;
          el.style.top = `${obj.y * zoom}px`;
        } else if (mode === 'resize') {
          const newW = Math.max(16, initW + dx);
          const newH = Math.max(14, initH + dy);
          if (obj.type === 'drawing' && initPoints && initW > 0 && initH > 0) {
            const sx = newW / initW;
            const sy = newH / initH;
            obj.points = initPoints.map((p) => ({
              x: initX + (p.x - initX) * sx,
              y: initY + (p.y - initY) * sy
            }));
          }
          obj.width = newW;
          obj.height = newH;
          el.style.width = `${obj.width * zoom}px`;
          el.style.height = `${obj.height * zoom}px`;
          if (obj.type === 'shape' || obj.type === 'drawing') {
            const svgContent = el.querySelector('.obj-svg-content');
            if (svgContent) {
              svgContent.innerHTML = obj.type === 'shape'
                ? this.buildShapeSvg(obj, zoom)
                : this.buildDrawingSvg(obj, zoom);
            }
          }
        }
      });

      el.addEventListener('pointerup', (e) => {
        if (!mode) return;
        const moved = Math.abs(e.clientX - startX) > 2 || Math.abs(e.clientY - startY) > 2;
        mode = null;
        initPoints = null;
        try { el.releasePointerCapture(e.pointerId); } catch (_) {}
        if (moved) {
          window.HistoryManager.push();
          this.renderObjectsLayer(pageNum);
        }
      });

      el.addEventListener('pointercancel', (e) => {
        mode = null;
        initPoints = null;
        try { el.releasePointerCapture(e.pointerId); } catch (_) {}
      });
    },

    deleteObject(pageNum, objId) {
      const arr = window.AppState.objectsByPage[pageNum] || [];
      window.AppState.objectsByPage[pageNum] = arr.filter((o) => o.id !== objId);
      if (window.AppState.selectedObjId === objId) {
        window.AppState.selectedObjId = null;
        document.getElementById('btnDeleteSelected')?.classList.add('hidden');
      }
      window.HistoryManager.push();
      this.renderObjectsLayer(pageNum);
    },

    deleteSelected() {
      const pageNum = window.AppState.currentPage;
      if (window.AppState.selectedObjId) {
        this.deleteObject(pageNum, window.AppState.selectedObjId);
        return;
      }
      if (window.AppState.selectedTextBlockId) {
        const blocks = window.AppState.scannedTextByPage[pageNum] || [];
        const b = blocks.find((x) => x.id === window.AppState.selectedTextBlockId);
        if (b) {
          b.deleted = true;
          window.AppState.selectedTextBlockId = null;
          document.getElementById('btnDeleteSelected')?.classList.add('hidden');
          window.HistoryManager.push();
          this.renderTextScanLayer(pageNum);
        }
      }
    },

    syncPropsBarFromItem(item) {
      if (!item) return;
      const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el && val !== undefined) el.value = val;
      };
      if (item.fontFamily) setVal('propFontFamily', item.fontFamily);
      if (item.fontSize) setVal('propFontSize', Math.round(item.fontSize));
      if (item.color) setVal('propColor', item.color);
      document.getElementById('propBold')?.classList.toggle('active', !!item.bold);
      document.getElementById('propItalic')?.classList.toggle('active', !!item.italic);
      document.getElementById('propAlignLeft')?.classList.toggle('active', (item.align || 'left') === 'left');
      document.getElementById('propAlignCenter')?.classList.toggle('active', item.align === 'center');
      document.getElementById('propAlignRight')?.classList.toggle('active', item.align === 'right');
    },

    // ==================== PARTIAL-SELECTION INLINE FORMATTING ENGINE ====================
    getActiveRangeInContainer(container) {
      if (!container || !document.body.contains(container)) return null;
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed && container.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        return sel.getRangeAt(0);
      }
      if (
        this.savedSelection &&
        this.savedSelection.container === container &&
        document.body.contains(this.savedSelection.range.commonAncestorContainer) &&
        !this.savedSelection.range.collapsed
      ) {
        return this.savedSelection.range;
      }
      return null;
    },

    applyInlinePatchToRange(container, range, patch) {
      const sel = window.getSelection();
      const zoom = window.AppState.zoom;

      if (patch.bold !== undefined || patch.italic !== undefined) {
        container.focus({ preventScroll: true });
        sel.removeAllRanges();
        sel.addRange(range);
        try { document.execCommand('styleWithCSS', false, true); } catch (_) {}
        document.execCommand(patch.bold !== undefined ? 'bold' : 'italic', false, null);
      } else if (patch.color) {
        const span = document.createElement('span');
        span.style.color = window.UI.sanitizeHexColor(patch.color, '#111111');
        const frag = range.extractContents();
        frag.querySelectorAll?.('[style], font[color]').forEach((child) => {
          if (child.style) child.style.removeProperty('color');
          if (child.tagName.toLowerCase() === 'font') child.removeAttribute('color');
        });
        span.appendChild(frag);
        range.insertNode(span);
        const newRange = document.createRange();
        newRange.selectNodeContents(span);
        if (document.activeElement?.id !== 'propColor') {
          sel.removeAllRanges();
          sel.addRange(newRange);
        } else {
          this.savedSelection = {
            ...(this.savedSelection || {}),
            container,
            range: newRange,
            timestamp: Date.now()
          };
          return;
        }
      } else if (patch.fontSize) {
        container.focus({ preventScroll: true });
        sel.removeAllRanges();
        sel.addRange(range);
        const span = document.createElement('span');
        span.dataset.pdfFontSize = String(patch.fontSize);
        span.style.fontSize = `${patch.fontSize * zoom}px`;
        const frag = range.extractContents();
        frag.querySelectorAll?.('[data-pdf-font-size], [style]').forEach((child) => {
          child.removeAttribute('data-pdf-font-size');
          if (child.style) child.style.removeProperty('font-size');
        });
        span.appendChild(frag);
        range.insertNode(span);
        const newRange = document.createRange();
        newRange.selectNodeContents(span);
        sel.removeAllRanges();
        sel.addRange(newRange);
      } else if (patch.fontFamily) {
        container.focus({ preventScroll: true });
        sel.removeAllRanges();
        sel.addRange(range);
        const span = document.createElement('span');
        span.dataset.pdfFontFamily = patch.fontFamily;
        span.style.fontFamily = this.cssFontForFamily(patch.fontFamily);
        const frag = range.extractContents();
        frag.querySelectorAll?.('[data-pdf-font-family], [style], font[face]').forEach((child) => {
          child.removeAttribute('data-pdf-font-family');
          if (child.style) child.style.removeProperty('font-family');
          if (child.tagName.toLowerCase() === 'font') child.removeAttribute('face');
        });
        span.appendChild(frag);
        range.insertNode(span);
        const newRange = document.createRange();
        newRange.selectNodeContents(span);
        sel.removeAllRanges();
        sel.addRange(newRange);
      }

      // Refresh savedSelection so chaining (e.g. Bold + Color on the same substring) works seamlessly
      if (sel.rangeCount > 0 && !sel.isCollapsed) {
        this.savedSelection = {
          ...(this.savedSelection || {}),
          container,
          range: sel.getRangeAt(0).cloneRange(),
          timestamp: Date.now()
        };
      }
    },

    updateHtmlForWholeBlockPatch(html, patch) {
      const root = document.createElement('div');
      root.innerHTML = window.UI.sanitizeRichHtml(html || '');

      const unwrapEl = (el) => {
        const parent = el.parentNode;
        if (!parent) return;
        while (el.firstChild) parent.insertBefore(el.firstChild, el);
        parent.removeChild(el);
      };

      const replaceTagWithSpan = (el) => {
        const span = document.createElement('span');
        for (const attr of Array.from(el.attributes)) {
          span.setAttribute(attr.name, attr.value);
        }
        while (el.firstChild) span.appendChild(el.firstChild);
        el.parentNode.replaceChild(span, el);
        return span;
      };

      const walk = (parent) => {
        const children = Array.from(parent.childNodes);
        for (const node of children) {
          if (node.nodeType !== 1) continue;
          walk(node);

          let el = node;
          const tag = el.tagName.toLowerCase();

          if (patch.bold !== undefined) {
            if (el.style) el.style.removeProperty('font-weight');
            if (tag === 'b' || tag === 'strong') {
              el = replaceTagWithSpan(el);
            }
          }
          if (patch.italic !== undefined) {
            if (el.style) el.style.removeProperty('font-style');
            if (tag === 'i' || tag === 'em') {
              el = replaceTagWithSpan(el);
            }
          }
          if (patch.color !== undefined) {
            if (el.style) el.style.removeProperty('color');
            if (el.tagName.toLowerCase() === 'font') el.removeAttribute('color');
          }
          if (patch.fontSize !== undefined) {
            if (el.style) el.style.removeProperty('font-size');
            el.removeAttribute('data-pdf-font-size');
          }
          if (patch.fontFamily !== undefined) {
            if (el.style) el.style.removeProperty('font-family');
            el.removeAttribute('data-pdf-font-family');
            if (el.tagName.toLowerCase() === 'font') el.removeAttribute('face');
          }

          if (el.getAttribute('style') === '') {
            el.removeAttribute('style');
          }

          const finalTag = el.tagName.toLowerCase();
          if ((finalTag === 'span' || finalTag === 'font') && el.attributes.length === 0) {
            unwrapEl(el);
          }
        }
      };

      walk(root);
      return window.UI.sanitizeRichHtml(root.innerHTML);
    },

    applyPropChangeToSelection(patch, options = {}) {
      const pageNum = window.AppState.currentPage;
      const skipHistory = !!options.skipHistory;
      const previewOnly = !!options.previewOnly;
      const isInlineCapable =
        patch.bold !== undefined ||
        patch.italic !== undefined ||
        patch.color !== undefined ||
        patch.fontSize !== undefined ||
        patch.fontFamily !== undefined;

      // 1. Native Scanned PDF Text Block (supports BOTH partial highlighted substring & full-block formatting)
      const targetBlockId =
        window.AppState.selectedTextBlockId ||
        (this.savedSelection?.kind === 'text-block' ? this.savedSelection.blockId : null);

      if (targetBlockId) {
        const b = (window.AppState.scannedTextByPage[pageNum] || []).find((x) => x.id === targetBlockId);
        if (b) {
          const blockEl = document.querySelector(`.pdf-text-block[data-block-id="${b.id}"]`);
          const span = blockEl?.querySelector('.pdf-text-editable');
          const activeRange = isInlineCapable && span ? this.getActiveRangeInContainer(span) : null;

          // Only apply partial inline formatting if user selected a strict substring (not the entire block text)
          const selectedLen = activeRange ? activeRange.toString().length : 0;
          const totalLen = (span?.textContent || '').length;

          if (activeRange && selectedLen > 0 && selectedLen < totalLen) {
            this.applyInlinePatchToRange(span, activeRange, patch);
            b.html = window.UI.sanitizeRichHtml(span.innerHTML);
            b.text = span.textContent;
            b.edited = true;
            blockEl.classList.add('edited');
            blockEl.style.color = b.color || '#111111';
            const patchEl = document.querySelector(`.pdf-text-patch[data-patch-for="${b.id}"]`);
            if (patchEl) patchEl.style.display = 'block';
            if (!skipHistory) window.HistoryManager.push();
            return;
          }

          // Whole-block formatting: update matching inline property overrides while preserving unrelated partial styles
          Object.assign(b, patch, { edited: true });
          if (isInlineCapable) {
            const baseHtml = b.html !== undefined ? b.html : window.UI.escapeHtml(b.text || '');
            b.html = this.updateHtmlForWholeBlockPatch(baseHtml, patch);
          }
          if (!skipHistory) window.HistoryManager.push();

          if (previewOnly && blockEl && span) {
            const zoom = window.AppState.zoom;
            blockEl.classList.add('edited');
            blockEl.style.fontSize = `${b.fontSize * zoom}px`;
            blockEl.style.fontFamily = this.cssFontForFamily(b.fontFamily, b.rawFontId);
            blockEl.style.fontWeight = b.bold ? '700' : '400';
            blockEl.style.fontStyle = b.italic ? 'italic' : 'normal';
            blockEl.style.textAlign = b.align || 'left';
            blockEl.style.color = b.color || '#111111';
            blockEl.style.caretColor = b.color || '#111111';
            const patchEl = document.querySelector(`.pdf-text-patch[data-patch-for="${b.id}"]`);
            if (patchEl) patchEl.style.display = 'block';
            span.innerHTML = window.UI.sanitizeRichHtml(b.html);
            this.rescaleInlineFonts(span, zoom);
          } else {
            this.renderTextScanLayer(pageNum);
          }
          return;
        }
      }

      // 2. Floating Add-Text Object (supports partial highlighted substring & whole-box formatting)
      const targetObjId =
        window.AppState.selectedObjId ||
        (this.savedSelection?.kind === 'obj-text' ? this.savedSelection.objId : null);

      if (targetObjId) {
        const o = (window.AppState.objectsByPage[pageNum] || []).find((x) => x.id === targetObjId);
        if (o) {
          const objEl = document.querySelector(`.pdf-obj[data-obj-id="${o.id}"]`);
          const editable = objEl?.querySelector('.pdf-obj-editable');
          const activeRange = o.type === 'text' && isInlineCapable && editable
            ? this.getActiveRangeInContainer(editable)
            : null;
          const selectedLen = activeRange ? activeRange.toString().length : 0;
          const totalLen = (editable?.textContent || '').length;

          if (activeRange && selectedLen > 0 && selectedLen < totalLen) {
            this.applyInlinePatchToRange(editable, activeRange, patch);
            o.html = window.UI.sanitizeRichHtml(editable.innerHTML);
            o.text = editable.textContent;
            if (!skipHistory) window.HistoryManager.push();
            return;
          }

          Object.assign(o, patch);
          if (o.type === 'text' && isInlineCapable) {
            const baseHtml = o.html !== undefined ? o.html : window.UI.escapeHtml(o.text || '');
            o.html = this.updateHtmlForWholeBlockPatch(baseHtml, patch);
          }
          if (!skipHistory) window.HistoryManager.push();

          if (previewOnly && o.type === 'text' && objEl && editable) {
            const zoom = window.AppState.zoom;
            objEl.style.fontSize = `${(o.fontSize || 16) * zoom}px`;
            objEl.style.fontFamily = this.cssFontForFamily(o.fontFamily);
            objEl.style.fontWeight = o.bold ? '700' : '400';
            objEl.style.fontStyle = o.italic ? 'italic' : 'normal';
            objEl.style.textAlign = o.align || 'left';
            objEl.style.color = o.color || '#111111';
            editable.innerHTML = window.UI.sanitizeRichHtml(o.html);
            this.rescaleInlineFonts(editable, zoom);
          } else {
            this.renderObjectsLayer(pageNum);
          }
          return;
        }
      }

      // 3. Word-Style Blank Document Page (supports partial highlighted substring & whole-page styling)
      if (this.isBlankEditablePage(pageNum)) {
        const docData = window.AppState.docCanvasByPage[pageNum];
        const sheet = document.querySelector('#blankDocLayer .blank-doc-sheet');
        if (!docData || !sheet) return;

        const activeRange = this.getActiveRangeInContainer(sheet);
        if (activeRange && isInlineCapable) {
          this.applyInlinePatchToRange(sheet, activeRange, patch);
          docData.html = window.UI.sanitizeRichHtml(sheet.innerHTML);
          if (!skipHistory) window.HistoryManager.push();
          return;
        }

        if (patch.align) {
          sheet.focus({ preventScroll: true });
          const cmd = patch.align === 'center' ? 'justifyCenter' : patch.align === 'right' ? 'justifyRight' : 'justifyLeft';
          try { document.execCommand(cmd, false, null); } catch (_) {}
          docData.align = patch.align;
          sheet.style.textAlign = patch.align;
          docData.html = window.UI.sanitizeRichHtml(sheet.innerHTML);
          if (!skipHistory) window.HistoryManager.push();
          return;
        }

        Object.assign(docData, patch);
        const zoom = window.AppState.zoom;
        sheet.style.fontFamily = this.cssFontForFamily(docData.fontFamily);
        sheet.style.fontSize = `${(docData.fontSize || 14) * zoom}px`;
        sheet.style.color = docData.color || '#111111';
        sheet.style.textAlign = docData.align || 'left';
        sheet.style.fontWeight = docData.bold ? '700' : '400';
        sheet.style.fontStyle = docData.italic ? 'italic' : 'normal';
        if (!skipHistory) window.HistoryManager.push();
      }
    },

    updateLayerInteractivity() {
      const tool = window.AppState.activeTool;
      const blankLayer = document.getElementById('blankDocLayer');
      const textLayer = document.getElementById('textScanLayer');
      const drawCanvas = document.getElementById('drawPreviewCanvas');
      if (!textLayer || !drawCanvas) return;

      const isDrawDragTool =
        [
          'add-text',
          'redact',
          'highlight',
          'underline',
          'strikeout',
          'stamp',
          'shapes',
          'drawing',
          'fields'
        ].includes(tool) ||
        (tool === 'eraser' && document.getElementById('propEraserMode')?.value === 'whiteout');

      textLayer.classList.toggle('interactive', tool === 'edit-text' || (tool === 'eraser' && !isDrawDragTool));
      if (blankLayer) blankLayer.classList.toggle('interactive', tool === 'edit-text');
      drawCanvas.classList.toggle('active', isDrawDragTool);
    },

    renderThumbnails() {
      const list = document.getElementById('thumbnailsList');
      const doc = window.AppState.pdfJsDoc;
      if (!list || !doc) return;
      this.cancelPendingThumbnails();
      list.innerHTML = '';
      const mySession = this.thumbSessionId;

      const renderThumb = async (item) => {
        if (item.dataset.rendered || mySession !== this.thumbSessionId) return;
        item.dataset.rendered = '1';
        const pNum = parseInt(item.dataset.page, 10);
        const canvas = item.querySelector('canvas');
        try {
          const page = await doc.getPage(pNum);
          if (mySession !== this.thumbSessionId || window.AppState.pdfJsDoc !== doc) return;
          const vp = page.getViewport({ scale: 0.25 });
          canvas.width = vp.width;
          canvas.height = vp.height;
          const task = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp });
          this.thumbRenderTasks.add(task);
          try {
            await task.promise;
          } finally {
            this.thumbRenderTasks.delete(task);
          }
        } catch (err) {
          if (err?.name !== 'RenderingCancelledException') {
            console.warn('Thumbnail render skipped:', err?.message || err);
          }
        }
      };

      this.thumbObserver = new IntersectionObserver(
        (entries) => entries.forEach((e) => e.isIntersecting && renderThumb(e.target)),
        { rootMargin: '120px' }
      );

      for (let i = 1; i <= doc.numPages; i++) {
        const item = document.createElement('div');
        item.className = `thumb-item ${i === window.AppState.currentPage ? 'active' : ''}`;
        item.dataset.page = i;

        const canvas = document.createElement('canvas');
        canvas.width = 140;
        canvas.height = 190;
        const footer = document.createElement('div');
        footer.className = 'thumb-footer';
        footer.innerHTML = `<span>Page ${i}</span>`;

        item.appendChild(canvas);
        item.appendChild(footer);
        item.addEventListener('click', () => this.renderPage(i));
        list.appendChild(item);
        this.thumbObserver.observe(item);
      }
    },

    highlightActiveThumbnail(pageNum) {
      document.querySelectorAll('#thumbnailsList .thumb-item').forEach((el) => {
        el.classList.toggle('active', parseInt(el.dataset.page, 10) === pageNum);
      });
    },

    async extractAllDocumentText() {
      const doc = window.AppState.pdfJsDoc;
      if (!doc) return '';
      const out = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const blank = window.AppState.docCanvasByPage[p];
        if (blank && blank.html) {
          const tmp = document.createElement('div');
          tmp.innerHTML = window.UI.sanitizeRichHtml(blank.html);
          out.push(`--- Page ${p} ---\n${tmp.innerText || tmp.textContent || ''}`);
        } else if (window.AppState.scannedTextByPage[p]) {
          const lines = window.AppState.scannedTextByPage[p].filter((b) => !b.deleted).map((b) => b.text);
          out.push(`--- Page ${p} ---\n${lines.join(' ')}`);
        } else {
          const page = await doc.getPage(p);
          const tc = await page.getTextContent();
          out.push(`--- Page ${p} ---\n${tc.items.map((it) => it.str).join(' ')}`);
        }
      }
      return out.join('\n\n');
    }
  };

  window.EditorCore = EditorCore;
})();

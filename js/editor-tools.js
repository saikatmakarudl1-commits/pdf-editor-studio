/* ==========================================================================
   PDF Editor Studio v2.2 — Selection-Preserving Properties Bar, Ribbon Tools,
   Batched Translator, Page Organizer, Crop, E-Sign, Forms & Security
   ========================================================================== */

(function () {
  'use strict';

  const EditorTools = {
    drawingState: null,
    signState: {
      mode: 'draw',
      isDrawing: false,
      hasStroke: false,
      uploadedDataUrl: null,
      batchCallback: null
    },
    cropRect: { x: 0.08, y: 0.08, w: 0.84, h: 0.84 },

    init() {
      this.bindRibbonTools();
      this.bindPropsBar();
      this.bindLeftRail();
      this.bindDrawCanvasEvents();
      this.bindCropOverlay();
      this.bindSignatureModal();
      this.bindKeyboardShortcuts();
    },

    // ==================== RIBBON TOOL SWITCHING ====================
    bindRibbonTools() {
      document.querySelectorAll('.ribbon-btn[data-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tool = btn.dataset.tool;
          if (tool === 'add-image') {
            document.getElementById('editorImageUpload')?.click();
            return;
          }
          if (tool === 'spellcheck') {
            this.openSpellCheckPanel();
            return;
          }
          this.setActiveTool(tool);
        });
      });

      document.getElementById('editorImageUpload')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const check = await window.Validator.validateFile(file, 'image');
        if (!check.valid) return window.UI.toast(check.error, 'error', 4500);
        const dataUrl = await this.readFileAsDataUrl(file);
        await this.insertImageObject(dataUrl, 'image');
      });
    },

    setActiveTool(tool) {
      window.AppState.activeTool = tool;
      document.querySelectorAll('.ribbon-btn[data-tool]').forEach((b) => {
        b.classList.toggle('active', b.dataset.tool === tool);
      });

      [
        'propsTextControls',
        'propsShapeControls',
        'propsStampControls',
        'propsFieldControls',
        'propsEraserControls',
        'propsHighlightControls'
      ].forEach((id) => document.getElementById(id)?.classList.add('hidden'));

      if (['edit-text', 'add-text', 'underline', 'strikeout'].includes(tool)) {
        document.getElementById('propsTextControls')?.classList.remove('hidden');
      } else if (['shapes', 'drawing'].includes(tool)) {
        document.getElementById('propsShapeControls')?.classList.remove('hidden');
      } else if (tool === 'stamp') {
        document.getElementById('propsStampControls')?.classList.remove('hidden');
      } else if (tool === 'fields') {
        document.getElementById('propsFieldControls')?.classList.remove('hidden');
      } else if (tool === 'eraser') {
        document.getElementById('propsEraserControls')?.classList.remove('hidden');
      } else if (tool === 'highlight') {
        document.getElementById('propsHighlightControls')?.classList.remove('hidden');
      }

      window.EditorCore?.updateLayerInteractivity();
    },

    // ==================== SELECTION-PRESERVING PROPERTIES BAR ====================
    bindPropsBar() {
      // Prevent desktop mousedown on format buttons from collapsing active text selection
      ['propBold', 'propItalic', 'propAlignLeft', 'propAlignCenter', 'propAlignRight'].forEach((id) => {
        document.getElementById(id)?.addEventListener('mousedown', (e) => e.preventDefault());
      });

      document.getElementById('propFontFamily')?.addEventListener('change', (e) => {
        window.EditorCore?.applyPropChangeToSelection({ fontFamily: e.target.value });
      });

      document.getElementById('propFontSize')?.addEventListener('change', (e) => {
        const size = Math.max(6, Math.min(144, parseFloat(e.target.value) || 14));
        window.EditorCore?.applyPropChangeToSelection({ fontSize: size });
      });

      const colorInput = document.getElementById('propColor');
      let colorHistoryTimer = null;
      let colorHistoryPending = false;
      const commitColorHistory = () => {
        clearTimeout(colorHistoryTimer);
        colorHistoryTimer = null;
        if (colorHistoryPending) {
          colorHistoryPending = false;
          window.HistoryManager.push();
        }
      };
      colorInput?.addEventListener('input', (e) => {
        colorHistoryPending = true;
        window.EditorCore?.applyPropChangeToSelection(
          { color: e.target.value },
          { skipHistory: true, previewOnly: true }
        );
        clearTimeout(colorHistoryTimer);
        colorHistoryTimer = setTimeout(commitColorHistory, 300);
      });
      colorInput?.addEventListener('change', (e) => {
        window.EditorCore?.applyPropChangeToSelection(
          { color: e.target.value },
          { skipHistory: true, previewOnly: false }
        );
        colorHistoryPending = true;
        commitColorHistory();
      });

      document.getElementById('propBold')?.addEventListener('click', (e) => {
        const btn = e.currentTarget;
        const next = !btn.classList.contains('active');
        btn.classList.toggle('active', next);
        window.EditorCore?.applyPropChangeToSelection({ bold: next });
      });

      document.getElementById('propItalic')?.addEventListener('click', (e) => {
        const btn = e.currentTarget;
        const next = !btn.classList.contains('active');
        btn.classList.toggle('active', next);
        window.EditorCore?.applyPropChangeToSelection({ italic: next });
      });

      ['Left', 'Center', 'Right'].forEach((dir) => {
        document.getElementById(`propAlign${dir}`)?.addEventListener('click', () => {
          const align = dir.toLowerCase();
          ['Left', 'Center', 'Right'].forEach((d) => {
            document.getElementById(`propAlign${d}`)?.classList.toggle('active', d === dir);
          });
          window.EditorCore?.applyPropChangeToSelection({ align });
        });
      });

      document.getElementById('propStampPreset')?.addEventListener('change', (e) => {
        document.getElementById('propStampCustom')?.classList.toggle('hidden', e.target.value !== 'CUSTOM');
      });

      document.getElementById('propEraserMode')?.addEventListener('change', () => {
        window.EditorCore?.updateLayerInteractivity();
      });

      document.getElementById('btnDeleteSelected')?.addEventListener('click', () => {
        window.EditorCore?.deleteSelected();
      });

      document.getElementById('btnPrevPage')?.addEventListener('click', () => {
        if (window.AppState.currentPage > 1) {
          window.EditorCore?.renderPage(window.AppState.currentPage - 1);
        }
      });

      document.getElementById('btnNextPage')?.addEventListener('click', () => {
        if (window.AppState.currentPage < window.AppState.numPages) {
          window.EditorCore?.renderPage(window.AppState.currentPage + 1);
        }
      });

      document.getElementById('btnZoomOut')?.addEventListener('click', () => {
        window.AppState.zoom = Math.max(0.4, Math.round((window.AppState.zoom - 0.15) * 100) / 100);
        window.EditorCore?.updateZoomLabel();
        window.EditorCore?.renderPage(window.AppState.currentPage);
      });

      document.getElementById('btnZoomIn')?.addEventListener('click', () => {
        window.AppState.zoom = Math.min(3.0, Math.round((window.AppState.zoom + 0.15) * 100) / 100);
        window.EditorCore?.updateZoomLabel();
        window.EditorCore?.renderPage(window.AppState.currentPage);
      });

      document.getElementById('btnZoomFit')?.addEventListener('click', async () => {
        await window.EditorCore?.fitPageToStage(window.AppState.currentPage);
        await window.EditorCore?.renderPage(window.AppState.currentPage);
      });

      document.getElementById('btnToggleThumbPanel')?.addEventListener('click', () => {
        document.getElementById('editorRightPanel')?.classList.toggle('collapsed');
      });

      document.getElementById('btnCloseRightPanel')?.addEventListener('click', () => {
        document.getElementById('editorRightPanel')?.classList.add('collapsed');
      });
    },

    // ==================== DRAW / DRAG CREATION ON CANVAS ====================
    bindDrawCanvasEvents() {
      const canvas = document.getElementById('drawPreviewCanvas');
      if (!canvas) return;

      const getPdfPoint = (e) => {
        const rect = canvas.getBoundingClientRect();
        const zoom = window.AppState.zoom;
        return {
          x: Math.max(0, (e.clientX - rect.left) / zoom),
          y: Math.max(0, (e.clientY - rect.top) / zoom)
        };
      };

      canvas.addEventListener('pointerdown', (e) => {
        if (!window.AppState.pdfJsDoc) return;
        const tool = window.AppState.activeTool;
        const pt = getPdfPoint(e);
        canvas.setPointerCapture(e.pointerId);

        if (tool === 'add-text') {
          this.addObjectToCurrentPage({
            type: 'text',
            x: pt.x,
            y: pt.y,
            width: 180,
            height: 28,
            text: 'Type text here',
            html: 'Type text here',
            fontFamily: document.getElementById('propFontFamily')?.value || 'Helvetica',
            fontSize: parseFloat(document.getElementById('propFontSize')?.value) || 16,
            color: document.getElementById('propColor')?.value || '#111111',
            bold: document.getElementById('propBold')?.classList.contains('active') || false,
            italic: document.getElementById('propItalic')?.classList.contains('active') || false,
            align: 'left'
          });
          this.setActiveTool('edit-text');
          return;
        }

        if (tool === 'stamp') {
          const preset = document.getElementById('propStampPreset')?.value || 'APPROVED';
          const custom = document.getElementById('propStampCustom')?.value?.trim();
          const text = preset === 'CUSTOM' ? custom || 'CUSTOM' : preset;
          const color = document.getElementById('propStampColor')?.value || '#DC2626';
          this.addObjectToCurrentPage({
            type: 'stamp',
            x: Math.max(0, pt.x - 75),
            y: Math.max(0, pt.y - 24),
            width: 155,
            height: 46,
            text: text.toUpperCase(),
            color,
            rotation: -8
          });
          this.setActiveTool('edit-text');
          return;
        }

        if (tool === 'fields') {
          const fieldType = document.getElementById('propFieldType')?.value || 'text';
          const rawName = document.getElementById('propFieldName')?.value?.trim();
          const fieldName = rawName || `${fieldType}_${Date.now().toString(36).slice(-4)}`;
          const isCheck = fieldType === 'checkbox';
          this.addObjectToCurrentPage({
            type: 'field',
            fieldType,
            fieldName,
            x: pt.x,
            y: pt.y,
            width: isCheck ? 22 : 165,
            height: isCheck ? 22 : 26
          });
          window.UI.toast(`Added fillable ${fieldType} field "${fieldName}"`, 'success', 1800);
          return;
        }

        this.drawingState = {
          tool,
          startX: pt.x,
          startY: pt.y,
          currX: pt.x,
          currY: pt.y,
          points: [pt]
        };
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!this.drawingState) return;
        const pt = getPdfPoint(e);
        this.drawingState.currX = pt.x;
        this.drawingState.currY = pt.y;
        if (this.drawingState.tool === 'drawing') this.drawingState.points.push(pt);
        this.paintDrawPreview();
      });

      canvas.addEventListener('pointerup', (e) => {
        if (!this.drawingState) return;
        try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}

        const st = this.drawingState;
        this.drawingState = null;
        this.clearDrawPreview();

        const x = Math.min(st.startX, st.currX);
        const y = Math.min(st.startY, st.currY);
        const w = Math.abs(st.currX - st.startX);
        const h = Math.abs(st.currY - st.startY);

        if (st.tool === 'drawing') {
          if (st.points.length < 2) return;
          const xs = st.points.map((p) => p.x);
          const ys = st.points.map((p) => p.y);
          const minX = Math.min(...xs), maxX = Math.max(...xs);
          const minY = Math.min(...ys), maxY = Math.max(...ys);
          this.addObjectToCurrentPage({
            type: 'drawing',
            x: minX,
            y: minY,
            width: Math.max(8, maxX - minX),
            height: Math.max(8, maxY - minY),
            points: st.points,
            strokeColor: document.getElementById('propStrokeColor')?.value || '#DC2626',
            strokeWidth: parseFloat(document.getElementById('propStrokeWidth')?.value) || 3
          });
          return;
        }

        if (w < 6 && h < 6) return;

        if (st.tool === 'redact') {
          this.addObjectToCurrentPage({ type: 'redact', x, y, width: Math.max(10, w), height: Math.max(8, h) });
        } else if (st.tool === 'eraser') {
          this.addObjectToCurrentPage({ type: 'whiteout', x, y, width: Math.max(10, w), height: Math.max(8, h), color: '#FFFFFF' });
        } else if (st.tool === 'highlight') {
          this.addObjectToCurrentPage({
            type: 'highlight',
            x, y,
            width: Math.max(12, w),
            height: Math.max(10, h),
            color: document.getElementById('propHighlightColor')?.value || '#FDE047',
            opacity: parseFloat(document.getElementById('propHighlightOpacity')?.value) || 0.4
          });
        } else if (st.tool === 'underline' || st.tool === 'strikeout') {
          this.addObjectToCurrentPage({
            type: st.tool,
            x, y,
            width: Math.max(16, w),
            height: Math.max(12, h),
            color: document.getElementById('propColor')?.value || '#DC2626',
            strokeWidth: 2
          });
        } else if (st.tool === 'shapes') {
          const shapeType = document.getElementById('propShapeType')?.value || 'rect';
          this.addObjectToCurrentPage({
            type: 'shape',
            shapeType,
            x, y,
            width: Math.max(12, w),
            height: Math.max(12, h),
            x1Rel: st.startX <= st.currX ? 0 : 1,
            y1Rel: st.startY <= st.currY ? 0 : 1,
            x2Rel: st.startX <= st.currX ? 1 : 0,
            y2Rel: st.startY <= st.currY ? 1 : 0,
            strokeColor: document.getElementById('propStrokeColor')?.value || '#DC2626',
            fillColor: document.getElementById('propFillColor')?.value || '#ffffff',
            fillTransparent: document.getElementById('propFillTransparent')?.checked !== false,
            strokeWidth: parseFloat(document.getElementById('propStrokeWidth')?.value) || 3
          });
        }
      });
    },

    paintDrawPreview() {
      const canvas = document.getElementById('drawPreviewCanvas');
      if (!canvas || !this.drawingState) return;
      const ctx = canvas.getContext('2d');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const zoom = window.AppState.zoom;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const st = this.drawingState;
      ctx.save();

      if (st.tool === 'drawing') {
        ctx.strokeStyle = document.getElementById('propStrokeColor')?.value || '#DC2626';
        ctx.lineWidth = (parseFloat(document.getElementById('propStrokeWidth')?.value) || 3) * zoom;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        st.points.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x * zoom, p.y * zoom);
          else ctx.lineTo(p.x * zoom, p.y * zoom);
        });
        ctx.stroke();
      } else {
        const x = Math.min(st.startX, st.currX) * zoom;
        const y = Math.min(st.startY, st.currY) * zoom;
        const w = Math.abs(st.currX - st.startX) * zoom;
        const h = Math.abs(st.currY - st.startY) * zoom;

        if (st.tool === 'redact') {
          ctx.fillStyle = 'rgba(0,0,0,0.85)';
          ctx.fillRect(x, y, w, h);
        } else if (st.tool === 'eraser') {
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.strokeStyle = '#71717A';
          ctx.setLineDash([4, 3]);
          ctx.fillRect(x, y, w, h);
          ctx.strokeRect(x, y, w, h);
        } else if (st.tool === 'highlight') {
          ctx.fillStyle = document.getElementById('propHighlightColor')?.value || '#FDE047';
          ctx.globalAlpha = parseFloat(document.getElementById('propHighlightOpacity')?.value) || 0.4;
          ctx.fillRect(x, y, w, h);
        } else if (st.tool === 'underline') {
          ctx.strokeStyle = document.getElementById('propColor')?.value || '#DC2626';
          ctx.lineWidth = 2.5 * zoom;
          ctx.beginPath();
          ctx.moveTo(x, y + h);
          ctx.lineTo(x + w, y + h);
          ctx.stroke();
        } else if (st.tool === 'strikeout') {
          ctx.strokeStyle = document.getElementById('propColor')?.value || '#DC2626';
          ctx.lineWidth = 2.5 * zoom;
          ctx.beginPath();
          ctx.moveTo(x, y + h / 2);
          ctx.lineTo(x + w, y + h / 2);
          ctx.stroke();
        } else if (st.tool === 'shapes') {
          const type = document.getElementById('propShapeType')?.value || 'rect';
          ctx.strokeStyle = document.getElementById('propStrokeColor')?.value || '#DC2626';
          ctx.lineWidth = (parseFloat(document.getElementById('propStrokeWidth')?.value) || 3) * zoom;
          if (!document.getElementById('propFillTransparent')?.checked) {
            ctx.fillStyle = document.getElementById('propFillColor')?.value || '#ffffff';
          }
          if (type === 'ellipse') {
            ctx.beginPath();
            ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
            if (!document.getElementById('propFillTransparent')?.checked) ctx.fill();
            ctx.stroke();
          } else if (type === 'line' || type === 'arrow') {
            ctx.beginPath();
            ctx.moveTo(st.startX * zoom, st.startY * zoom);
            ctx.lineTo(st.currX * zoom, st.currY * zoom);
            ctx.stroke();
          } else {
            if (!document.getElementById('propFillTransparent')?.checked) ctx.fillRect(x, y, w, h);
            ctx.strokeRect(x, y, w, h);
          }
        }
      }
      ctx.restore();
    },

    clearDrawPreview() {
      const canvas = document.getElementById('drawPreviewCanvas');
      if (!canvas) return;
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    },

    addObjectToCurrentPage(objData) {
      const pageNum = window.AppState.currentPage;
      if (!window.AppState.objectsByPage[pageNum]) {
        window.AppState.objectsByPage[pageNum] = [];
      }
      const obj = { id: window.UI.uid('obj'), ...objData };
      window.AppState.objectsByPage[pageNum].push(obj);
      window.AppState.selectedObjId = obj.id;
      window.AppState.selectedTextBlockId = null;
      document.getElementById('btnDeleteSelected')?.classList.remove('hidden');
      window.HistoryManager.push();
      window.EditorCore?.renderObjectsLayer(pageNum);
      return obj;
    },

    async insertImageObject(dataUrl, type = 'image') {
      const dims = await this.getImageDimensions(dataUrl);
      const vp = window.AppState.pageViewports[window.AppState.currentPage] || { width: 595, height: 842 };
      const maxW = type === 'signature' ? 180 : Math.min(260, vp.width * 0.45);
      const ratio = dims.width > 0 ? dims.height / dims.width : 0.45;
      const width = Math.min(maxW, dims.width || maxW);
      const height = Math.max(24, width * ratio);
      const assetId = window.AssetStore.put(dataUrl);

      this.addObjectToCurrentPage({
        type,
        assetId,
        x: Math.max(20, (vp.width - width) / 2),
        y: Math.max(20, (vp.height - height) / 2),
        width,
        height
      });
      this.setActiveTool('edit-text');
      window.UI.toast(type === 'signature' ? 'Signature placed! Drag or resize freely.' : 'Image inserted! Drag or resize on page.', 'success');
    },

    getImageDimensions(dataUrl) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => resolve({ width: 200, height: 100 });
        img.src = dataUrl;
      });
    },

    readFileAsDataUrl(file) {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
    },

    // ==================== LEFT VERTICAL RAIL MODULES ====================
    bindLeftRail() {
      document.querySelectorAll('.rail-btn[data-side]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const side = btn.dataset.side;
          window.AppState.activeSide = side;
          document.querySelectorAll('.rail-btn').forEach((b) => b.classList.toggle('active', b === btn));

          if (side === 'edit') this.showPagesPanel();
          else if (side === 'convert') this.openConvertSidePanel();
          else if (side === 'translate') this.openTranslateSidePanel();
          else if (side === 'organize') this.openOrganizeSidePanel();
          else if (side === 'sign') this.openSignSidePanel();
          else if (side === 'fields') {
            this.setActiveTool('fields');
            this.openFieldsSidePanel();
          } else if (side === 'share') this.openShareSidePanel();
          else if (side === 'secure') this.openSecureSidePanel();
        });
      });
    },

    showPagesPanel() {
      document.getElementById('editorRightPanel')?.classList.remove('collapsed');
      document.getElementById('rightPanelTitle').textContent = 'Pages';
      document.getElementById('panelPages')?.classList.remove('hidden');
      document.getElementById('panelContextual')?.classList.add('hidden');
    },

    openContextPanel(title, html) {
      document.getElementById('editorRightPanel')?.classList.remove('collapsed');
      document.getElementById('rightPanelTitle').textContent = title;
      document.getElementById('panelPages')?.classList.add('hidden');
      const ctx = document.getElementById('panelContextual');
      ctx.classList.remove('hidden');
      ctx.innerHTML = html;
      window.UI.refreshIcons();
      return ctx;
    },

    // ---- 1. SPELL CHECK ----
    openSpellCheckPanel() {
      const pageNum = window.AppState.currentPage;
      const blocks = (window.AppState.scannedTextByPage[pageNum] || []).filter((b) => !b.deleted);
      const typosMap = {
        teh: 'the', recieve: 'receive', occured: 'occurred', seperate: 'separate',
        definately: 'definitely', accomodate: 'accommodate', acheive: 'achieve',
        untill: 'until', wierd: 'weird', neccessary: 'necessary', goverment: 'government',
        enviroment: 'environment', calender: 'calendar', adress: 'address',
        arguement: 'argument', begining: 'beginning', beleive: 'believe',
        buisness: 'business', commitee: 'committee', completly: 'completely',
        concious: 'conscious', diffrent: 'different', embarass: 'embarrass',
        existance: 'existence', foriegn: 'foreign', freind: 'friend',
        gaurantee: 'guarantee', imediately: 'immediately', independant: 'independent',
        knowlege: 'knowledge', maintenence: 'maintenance', mispell: 'misspell',
        noticable: 'noticeable', ocasion: 'occasion', ocurrence: 'occurrence',
        persistant: 'persistent', publically: 'publicly', recomend: 'recommend',
        refered: 'referred', relevent: 'relevant', succesful: 'successful',
        suprise: 'surprise', thier: 'their', tommorow: 'tomorrow',
        truely: 'truly', wich: 'which', writting: 'writing',
        aduit: 'adult', aouit: 'adult', travller: 'traveller', pasenger: 'passenger',
        cancelation: 'cancellation', bording: 'boarding', departur: 'departure'
      };

      const issues = [];
      for (const b of blocks) {
        const words = b.text.match(/\b[A-Za-z']+\b/g) || [];
        for (const w of words) {
          const low = w.toLowerCase();
          if (typosMap[low]) {
            const replacement = w[0] === w[0].toUpperCase()
              ? typosMap[low][0].toUpperCase() + typosMap[low].slice(1)
              : typosMap[low];
            issues.push({ block: b, word: w, suggestion: replacement, reason: 'Spelling' });
          }
        }
        const dupMatch = b.text.match(/\b([A-Za-z]+)\s+\1\b/i);
        if (dupMatch) {
          issues.push({ block: b, word: dupMatch[0], suggestion: dupMatch[1], reason: 'Repeated word' });
        }
      }

      const listHtml = issues.length
        ? issues
            .map(
              (iss, idx) => `
          <div class="context-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <strong style="color:var(--accent);">${window.UI.escapeHtml(iss.word)}</strong>
              <span class="tag-neutral">${iss.reason}</span>
            </div>
            <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">
              Suggestion: <strong>${window.UI.escapeHtml(iss.suggestion)}</strong>
            </div>
            <button class="btn-primary btn-sm" data-fix-idx="${idx}" style="width:100%;">Replace &amp; Keep Format</button>
          </div>`
            )
            .join('')
        : `<div class="context-card"><strong>No spelling issues found on Page ${pageNum}.</strong><p style="margin:6px 0 0;color:var(--text-secondary);">Tap any text block to edit with live browser spellcheck.</p></div>`;

      const ctx = this.openContextPanel(
        'Spell Check',
        `<div class="context-section">
          <div class="context-card">
            <h4>Page ${pageNum} Scan</h4>
            <p style="margin:0;color:var(--text-secondary);">Scanned ${blocks.length} detected text blocks.</p>
          </div>
          ${listHtml}
        </div>`
      );

      ctx.querySelectorAll('[data-fix-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const iss = issues[parseInt(btn.dataset.fixIdx, 10)];
          if (!iss) return;
          iss.block.text = iss.block.text.replace(iss.word, iss.suggestion);
          if (iss.block.html !== undefined) {
            const tmp = document.createElement('div');
            tmp.innerHTML = window.UI.sanitizeRichHtml(iss.block.html, 'editor');
            let replaced = false;
            const walkReplace = (node) => {
              if (replaced) return;
              if (node.nodeType === 3) {
                if (node.nodeValue && node.nodeValue.includes(iss.word)) {
                  node.nodeValue = node.nodeValue.replace(iss.word, iss.suggestion);
                  replaced = true;
                }
                return;
              }
              if (node.nodeType === 1) {
                for (const ch of Array.from(node.childNodes)) walkReplace(ch);
              }
            };
            walkReplace(tmp);
            iss.block.html = replaced ? window.UI.sanitizeRichHtml(tmp.innerHTML, 'editor') : window.UI.escapeHtml(iss.block.text);
            iss.block.text = tmp.textContent || iss.block.text;
          } else {
            iss.block.html = window.UI.escapeHtml(iss.block.text);
          }
          iss.block.edited = true;
          window.HistoryManager.push();
          window.EditorCore?.renderTextScanLayer(pageNum);
          window.UI.toast(`Replaced "${iss.word}" with "${iss.suggestion}"`, 'success');
          this.openSpellCheckPanel();
        });
      });
    },

    // ---- 2. CONVERT ACTIVE PDF ----
    openConvertSidePanel() {
      const ctx = this.openContextPanel(
        'Convert Active PDF',
        `<div class="context-section">
          <p style="margin:0;font-size:12.5px;color:var(--text-secondary);">Export your current edited PDF directly:</p>
          <button class="btn-outline btn-sm" data-direct-conv="pdf-to-word">Convert to Word (.docx)</button>
          <button class="btn-outline btn-sm" data-direct-conv="pdf-to-excel">Convert to Excel (.xlsx)</button>
          <button class="btn-outline btn-sm" data-direct-conv="pdf-to-ppt">Convert to PowerPoint (.pptx)</button>
          <button class="btn-outline btn-sm" data-direct-conv="pdf-to-txt">Convert to Plain Text (.txt)</button>
          <button class="btn-outline btn-sm" data-direct-conv="pdf-to-rtf">Convert to Rich Text (.rtf)</button>
          <button class="btn-outline btn-sm" data-direct-conv="pdf-to-jpg">Export Pages as JPG (.zip)</button>
          <button class="btn-outline btn-sm" data-direct-conv="pdf-to-png">Export Pages as PNG (.zip)</button>
        </div>`
      );

      ctx.querySelectorAll('[data-direct-conv]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const toolKey = btn.dataset.directConv;
          if (!window.PdfExporter || !window.Converters) return;
          try {
            window.UI.showLoader('Preparing edited PDF for conversion...');
            const editedBytes = await window.PdfExporter.exportEditedPdfBytes();
            const file = new File([editedBytes], window.AppState.fileName, { type: 'application/pdf' });
            await window.Converters.runSingleDirect(toolKey, [file]);
          } catch (err) {
            window.UI.toast(`Conversion error: ${err.message}`, 'error');
          } finally {
            window.UI.hideLoader();
          }
        });
      });
    },

    // ---- 3. BATCHED TRANSLATOR ----
    openTranslateSidePanel() {
      const ctx = this.openContextPanel(
        'Translate PDF',
        `<div class="context-section">
          <div class="context-card">
            <h4>High-Accuracy PDF Translator</h4>
            <p style="margin:0 0 10px;color:var(--text-secondary);font-size:12px;">Translates 100% of text blocks cleanly in fast batches while keeping layout, colors, and fonts intact.</p>
            <label class="field-label" for="translateSourceLang">Source Language</label>
            <select id="translateSourceLang" class="prop-select" style="width:100%;margin:5px 0 10px;">
              <option value="auto" selected>Auto-Detect</option>
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="bn">Bengali (বাংলা)</option>
              <option value="es">Spanish (Español)</option>
              <option value="fr">French (Français)</option>
              <option value="de">German (Deutsch)</option>
              <option value="ar">Arabic (العربية)</option>
            </select>
            <label class="field-label" for="translateTargetLang">Target Language</label>
            <select id="translateTargetLang" class="prop-select" style="width:100%;margin:5px 0 10px;">
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="bn">Bengali (বাংলা)</option>
              <option value="en">English</option>
              <option value="es">Spanish (Español)</option>
              <option value="fr">French (Français)</option>
              <option value="de">German (Deutsch)</option>
              <option value="ta">Tamil (தமிழ்)</option>
              <option value="te">Telugu (తెలుగు)</option>
              <option value="mr">Marathi (मराठी)</option>
              <option value="gu">Gujarati (ગુજરાતી)</option>
              <option value="ar">Arabic (العربية)</option>
              <option value="zh-CN">Chinese (中文)</option>
              <option value="ja">Japanese (日本語)</option>
              <option value="ko">Korean (한국어)</option>
              <option value="pt">Portuguese (Português)</option>
              <option value="ru">Russian (Русский)</option>
              <option value="it">Italian (Italiano)</option>
            </select>
            <label class="field-label" for="translateScope">Scope</label>
            <select id="translateScope" class="prop-select" style="width:100%;margin:5px 0 12px;">
              <option value="page">Current Page (Page ${window.AppState.currentPage})</option>
              <option value="all">Entire Document (All ${window.AppState.numPages} Pages)</option>
            </select>
            <button class="btn-primary btn-sm" id="btnRunPageTranslate" style="width:100%;">Translate Now</button>
          </div>
          <div id="translateOutputBox" class="context-card hidden"></div>
        </div>`
      );

      ctx.querySelector('#btnRunPageTranslate')?.addEventListener('click', async () => {
        if (!navigator.onLine) return window.UI.toast('Translation requires an internet connection.', 'error', 4000);

        const sourceLang = ctx.querySelector('#translateSourceLang')?.value || 'auto';
        const targetLang = ctx.querySelector('#translateTargetLang').value;
        const scope = ctx.querySelector('#translateScope').value;
        const origPage = window.AppState.currentPage;
        const pagesToRun = scope === 'all'
          ? Array.from({ length: window.AppState.numPages }, (_, i) => i + 1)
          : [origPage];

        window.UI.showLoader('Preparing text blocks for translation...');
        let totalTranslated = 0;

        try {
          for (const pNum of pagesToRun) {
            if (!window.AppState.scannedTextByPage[pNum]) {
              window.UI.showLoader(`Scanning Page ${pNum} of ${window.AppState.numPages}...`);
              await window.EditorCore.renderPage(pNum);
            }
            const blocks = (window.AppState.scannedTextByPage[pNum] || []).filter(
              (b) => !b.deleted && b.text && b.text.trim() && /[a-zA-Z\u00C0-\u024F\u0600-\u06FF\u0900-\u09FF\u4E00-\u9FFF]/.test(b.text)
            );
            if (!blocks.length) continue;

            window.UI.showLoader(`Translating Page ${pNum} (${blocks.length} blocks)...`);
            const translatedTexts = await this.translateBatchSmart(blocks.map((b) => b.text), targetLang, sourceLang);

            blocks.forEach((b, idx) => {
              const nextText = translatedTexts[idx];
              if (nextText && nextText.trim() && nextText.trim() !== b.text.trim()) {
                b.text = nextText.trim();
                b.html = window.UI.escapeHtml(b.text);
                b.edited = true;
                totalTranslated++;
              }
            });
          }

          if (window.AppState.currentPage !== origPage) await window.EditorCore.renderPage(origPage);
          else window.EditorCore.renderTextScanLayer(origPage);

          window.HistoryManager.push();
          const outBox = ctx.querySelector('#translateOutputBox');
          outBox.classList.remove('hidden');
          outBox.innerHTML = `<strong>Translation Complete!</strong><p style="margin:6px 0 0;">Translated <strong>${totalTranslated}</strong> text blocks seamlessly across ${pagesToRun.length} page(s). Press Undo anytime to restore original text.</p>`;
          window.UI.toast(`Translated ${totalTranslated} text blocks cleanly`, 'success');
        } catch (err) {
          window.UI.toast(`Translation error: ${err.message}`, 'error', 5000);
        } finally {
          window.UI.hideLoader();
        }
      });
    },

    inferFallbackSourceLang(text, targetLang) {
      const sample = String(text || '');
      if (/[\u0900-\u097F]/.test(sample)) return 'hi';
      if (/[\u0980-\u09FF]/.test(sample)) return 'bn';
      if (/[\u0600-\u06FF]/.test(sample)) return 'ar';
      if (/[\u0400-\u04FF]/.test(sample)) return 'ru';
      if (/[\u4E00-\u9FFF]/.test(sample)) return 'zh';
      if (/[\u3040-\u30FF]/.test(sample)) return 'ja';
      if (/[\uAC00-\uD7AF]/.test(sample)) return 'ko';
      return (targetLang || '').split('-')[0] === 'en' ? 'es' : 'en';
    },

    async translateBatchSmart(strings, targetLang, sourceLang = 'auto') {
      const results = new Array(strings.length).fill(null);
      const geminiKey = window.AppState.settings.geminiKey;
      const geminiModel = window.AppState.settings.geminiModel || 'gemini-2.5-flash';
      const srcLabel = sourceLang && sourceLang !== 'auto' ? `from language "${sourceLang}" ` : '';

      if (geminiKey) {
        const chunkSize = 55;
        for (let start = 0; start < strings.length; start += chunkSize) {
          const slice = strings.slice(start, start + chunkSize);
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': geminiKey
              },
              body: JSON.stringify({
                contents: [{
                  parts: [{
                    text: `Translate every string in this JSON array ${srcLabel}into language code "${targetLang}". Keep codes, flight numbers, PNRs, emails, and numbers accurate. Return ONLY a valid JSON array of the exact same length (${slice.length}):\n${JSON.stringify(slice)}`
                  }]
                }]
              })
            }
          );
          if (!res.ok) {
            let errMsg = `HTTP ${res.status}`;
            try {
              const errJson = await res.json();
              if (errJson?.error?.message) errMsg = `HTTP ${res.status}: ${errJson.error.message}`;
            } catch (_) {}
            window.UI.toast(`Gemini translation failed (${errMsg}); using fallback translator.`, 'error', 4500);
            break;
          }
          const json = await res.json();
          const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const match = raw.match(/\[[\s\S]*\]/);
          if (match) {
            try {
              const parsed = JSON.parse(match[0]);
              if (Array.isArray(parsed)) {
                parsed.forEach((val, idx) => { if (typeof val === 'string') results[start + idx] = val; });
              }
            } catch (_) {}
          }
        }
      }

      const missingIndices = [];
      for (let i = 0; i < strings.length; i++) if (!results[i]) missingIndices.push(i);

      if (missingIndices.length) {
        const batches = [];
        let currBatch = [], currLen = 0;
        for (const idx of missingIndices) {
          const clean = strings[idx].replace(/\r?\n/g, ' ').trim();
          if (currBatch.length >= 25 || currLen + clean.length > 1200) {
            if (currBatch.length) batches.push(currBatch);
            currBatch = [];
            currLen = 0;
          }
          currBatch.push({ idx, text: clean });
          currLen += clean.length + 2;
        }
        if (currBatch.length) batches.push(currBatch);

        const gtxSource = sourceLang || 'auto';
        const targetShort = (targetLang || 'en').split('-')[0];

        for (const batch of batches) {
          const joined = batch.map((b) => b.text).join('\n');
          let translatedJoined = null;
          try {
            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(gtxSource)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(joined)}`;
            const resp = await fetch(url);
            if (resp.ok) {
              const data = await resp.json();
              if (Array.isArray(data?.[0])) translatedJoined = data[0].map((seg) => seg[0] || '').join('');
            }
          } catch (_) {}

          if (translatedJoined) {
            const lines = translatedJoined.split('\n');
            if (lines.length === batch.length) {
              batch.forEach((b, k) => { results[b.idx] = lines[k]; });
              continue;
            }
          }

          for (const item of batch) {
            try {
              const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(gtxSource)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(item.text)}`;
              const r = await fetch(url);
              if (r.ok) {
                const d = await r.json();
                const t = Array.isArray(d?.[0]) ? d[0].map((s) => s[0] || '').join('') : '';
                if (t) { results[item.idx] = t; continue; }
              }
            } catch (_) {}

            try {
              const myMemSource = sourceLang && sourceLang !== 'auto'
                ? sourceLang.split('-')[0]
                : this.inferFallbackSourceLang(item.text, targetLang);
              if (myMemSource !== targetShort) {
                const r2 = await fetch(
                  `https://api.mymemory.translated.net/get?q=${encodeURIComponent(item.text.slice(0, 450))}&langpair=${encodeURIComponent(myMemSource)}|${encodeURIComponent(targetShort)}`
                );
                if (r2.ok) {
                  const d2 = await r2.json();
                  if (d2?.responseStatus === 200 && d2?.responseData?.translatedText) {
                    results[item.idx] = d2.responseData.translatedText;
                    continue;
                  }
                }
              }
              results[item.idx] = item.text;
            } catch (_) {
              results[item.idx] = item.text;
            }
          }
        }
      }

      return results.map((r, i) => r || strings[i]);
    },

    // ---- 4. ORGANIZE, ROTATE, REORDER & CROP PAGES ----
    openOrganizeSidePanel() {
      const p = window.AppState.currentPage;
      const total = window.AppState.numPages;
      const structCount = window.AppState.structuralUndoStack?.length || 0;

      const ctx = this.openContextPanel(
        'Organize Pages',
        `<div class="context-section">
          <div class="context-card">
            <h4>Current Page: ${p} of ${total}</h4>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <button class="btn-outline btn-sm" id="orgRotLeft">↺ Rotate -90°</button>
              <button class="btn-outline btn-sm" id="orgRotRight">↻ Rotate +90°</button>
              <button class="btn-outline btn-sm" id="orgMoveUp" ${p <= 1 ? 'disabled' : ''}>↑ Move Up</button>
              <button class="btn-outline btn-sm" id="orgMoveDown" ${p >= total ? 'disabled' : ''}>↓ Move Down</button>
              <button class="btn-outline btn-sm" id="orgDuplicate">Duplicate</button>
              <button class="btn-outline btn-sm" id="orgDelete" ${total <= 1 ? 'disabled' : ''} style="color:var(--accent);">Delete Page</button>
            </div>
            ${structCount > 0 ? `<button class="btn-outline btn-sm" id="orgUndoStructure" style="width:100%;margin-top:8px;">↶ Undo Page Change (${structCount})</button>` : ''}
          </div>

          <div class="context-card">
            <h4>Insert &amp; Crop</h4>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <button class="btn-outline btn-sm" id="orgAddBlank">+ Insert Blank Page After</button>
              <button class="btn-outline btn-sm" id="orgMergeAnother">+ Append Another PDF</button>
              <input type="file" id="orgMergeFileInput" accept=".pdf,application/pdf" hidden />
              <button class="btn-primary btn-sm" id="orgStartCrop">Crop Page Margins</button>
            </div>
          </div>
        </div>`
      );

      ctx.querySelector('#orgRotLeft')?.addEventListener('click', () => this.modifyPdfStructure('rotate', -90));
      ctx.querySelector('#orgRotRight')?.addEventListener('click', () => this.modifyPdfStructure('rotate', 90));
      ctx.querySelector('#orgMoveUp')?.addEventListener('click', () => this.modifyPdfStructure('move', -1));
      ctx.querySelector('#orgMoveDown')?.addEventListener('click', () => this.modifyPdfStructure('move', 1));
      ctx.querySelector('#orgDuplicate')?.addEventListener('click', () => this.modifyPdfStructure('duplicate'));
      ctx.querySelector('#orgDelete')?.addEventListener('click', () => this.modifyPdfStructure('delete'));
      ctx.querySelector('#orgUndoStructure')?.addEventListener('click', () => this.undoPdfStructure());
      ctx.querySelector('#orgAddBlank')?.addEventListener('click', () => this.modifyPdfStructure('add-blank'));
      ctx.querySelector('#orgStartCrop')?.addEventListener('click', () => this.startCropMode());

      const mergeInput = ctx.querySelector('#orgMergeFileInput');
      ctx.querySelector('#orgMergeAnother')?.addEventListener('click', () => mergeInput?.click());
      mergeInput?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const v = await window.Validator.validateFile(file, 'pdf');
        if (!v.valid) return window.UI.toast(v.error, 'error');
        const extraBytes = new Uint8Array(await file.arrayBuffer());
        await this.modifyPdfStructure('append-pdf', extraBytes);
      });
    },

    pushStructuralUndoSnapshot(actionLabel) {
      if (!window.AppState.pdfBytes) return;
      const stack = window.AppState.structuralUndoStack || (window.AppState.structuralUndoStack = []);
      stack.push({
        bytes: new Uint8Array(window.AppState.pdfBytes),
        currentPage: window.AppState.currentPage,
        docId: window.AppState.docId,
        fileName: window.AppState.fileName,
        snapshot: window.HistoryManager.captureSnapshot(),
        actionLabel
      });
      const maxLen = window.AppState.maxStructuralHistory || 5;
      while (stack.length > maxLen) stack.shift();
      window.HistoryManager.syncButtons();
    },

    async undoPdfStructure() {
      const stack = window.AppState.structuralUndoStack || [];
      if (!stack.length) return window.UI.toast('No page structure changes to undo.', 'info');
      const entry = stack.pop();
      await window.EditorCore.loadPdfBytes(entry.bytes, entry.fileName, entry.docId, true, {
        preserveStructuralStack: true,
        preserveAssets: true,
        restoreSnapshot: entry.snapshot,
        restorePage: entry.currentPage
      });
      if (window.AppState.activeSide === 'organize') {
        this.openOrganizeSidePanel();
      }
      window.HistoryManager.syncButtons();
      window.UI.toast(`Undid page ${entry.actionLabel || 'change'}`, 'info', 2000);
    },

    async modifyPdfStructure(action, payload) {
      if (action === 'delete') {
        if (window.AppState.numPages <= 1) {
          return window.UI.toast('Cannot delete the last page.', 'error');
        }
        const ok = window.confirm(
          `Delete Page ${window.AppState.currentPage} of ${window.AppState.numPages}? You can undo this page change afterward.`
        );
        if (!ok) return;
      }

      window.UI.showLoader('Updating PDF pages...');
      try {
        const prevPage = window.AppState.currentPage;
        const prevSnapshot = window.HistoryManager.captureSnapshot();
        const prevBytes = new Uint8Array(window.AppState.pdfBytes);
        const currentBytes = await window.PdfExporter.exportEditedPdfBytes();
        const doc = await window.PDFLib.PDFDocument.load(currentBytes, { ignoreEncryption: true });
        const idx = prevPage - 1;

        if (action === 'rotate') {
          const page = doc.getPage(idx);
          const currAngle = page.getRotation().angle || 0;
          page.setRotation(window.PDFLib.degrees((currAngle + payload + 360) % 360));
        } else if (action === 'duplicate') {
          const [copied] = await doc.copyPages(doc, [idx]);
          doc.insertPage(idx + 1, copied);
          window.AppState.currentPage = idx + 2;
        } else if (action === 'delete') {
          if (doc.getPageCount() <= 1) return window.UI.toast('Cannot delete the last page.', 'error');
          doc.removePage(idx);
          window.AppState.currentPage = Math.max(1, idx);
        } else if (action === 'add-blank') {
          const ref = doc.getPage(idx);
          const { width, height } = ref.getSize();
          doc.insertPage(idx + 1, [width, height]);
          window.AppState.currentPage = idx + 2;
        } else if (action === 'move') {
          const target = idx + payload;
          if (target < 0 || target >= doc.getPageCount()) return;
          const [copied] = await doc.copyPages(doc, [idx]);
          doc.removePage(idx);
          doc.insertPage(target, copied);
          window.AppState.currentPage = target + 1;
        } else if (action === 'append-pdf') {
          const src = await window.PDFLib.PDFDocument.load(payload, { ignoreEncryption: true });
          const copied = await doc.copyPages(src, src.getPageIndices());
          copied.forEach((p) => doc.addPage(p));
        } else if (action === 'crop') {
          const { rect, allPages } = payload;
          const indices = allPages ? doc.getPageIndices() : [idx];
          for (const pi of indices) {
            const pg = doc.getPage(pi);
            const cropBox = pg.getCropBox() || pg.getMediaBox();
            const rotAngle = ((pg.getRotation()?.angle || 0) % 360 + 360) % 360;
            const vpW = rotAngle === 90 || rotAngle === 270 ? cropBox.height : cropBox.width;
            const vpH = rotAngle === 90 || rotAngle === 270 ? cropBox.width : cropBox.height;
            const mapped = window.PdfExporter.viewportToPdfRect(
              rect.x * vpW,
              rect.y * vpH,
              rect.w * vpW,
              rect.h * vpH,
              cropBox,
              rotAngle
            );
            const cw = Math.max(36, mapped.width);
            const ch = Math.max(36, mapped.height);
            pg.setCropBox(mapped.x, mapped.y, cw, ch);
            pg.setMediaBox(mapped.x, mapped.y, cw, ch);
          }
        }

        const stack = window.AppState.structuralUndoStack || (window.AppState.structuralUndoStack = []);
        stack.push({
          bytes: prevBytes,
          currentPage: prevPage,
          docId: window.AppState.docId,
          fileName: window.AppState.fileName,
          snapshot: prevSnapshot,
          actionLabel: action
        });
        const maxLen = window.AppState.maxStructuralHistory || 5;
        while (stack.length > maxLen) stack.shift();

        const updatedBytes = await doc.save();
        const nextTargetPage = window.AppState.currentPage;
        await window.EditorCore.loadPdfBytes(updatedBytes, window.AppState.fileName, window.AppState.docId, true, {
          preserveStructuralStack: true,
          preserveAssets: true,
          targetPage: nextTargetPage
        });
        window.AppState.dirty = true;
        window.HistoryManager.syncButtons();
        this.openOrganizeSidePanel();
        window.UI.toast('Page layout updated', 'success');
      } catch (err) {
        window.UI.toast(`Page update failed: ${err.message}`, 'error');
      } finally {
        window.UI.hideLoader();
      }
    },

    startCropMode() {
      window.AppState.cropActive = true;
      this.cropRect = { x: 0.08, y: 0.08, w: 0.84, h: 0.84 };
      document.getElementById('cropOverlay')?.classList.remove('hidden');
      if (window.innerWidth <= 900) document.getElementById('editorRightPanel')?.classList.add('collapsed');
      this.syncCropBoxDom();
    },

    syncCropBoxDom() {
      const box = document.getElementById('cropBox');
      if (!box) return;
      box.style.left = `${this.cropRect.x * 100}%`;
      box.style.top = `${this.cropRect.y * 100}%`;
      box.style.width = `${this.cropRect.w * 100}%`;
      box.style.height = `${this.cropRect.h * 100}%`;
    },

    bindCropOverlay() {
      const overlay = document.getElementById('cropOverlay');
      const box = document.getElementById('cropBox');
      if (!overlay || !box) return;

      let dragMode = null, startX = 0, startY = 0, init = null;

      box.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dragMode = e.target.dataset.cropHandle || 'move';
        box.setPointerCapture(e.pointerId);
        startX = e.clientX;
        startY = e.clientY;
        init = { ...this.cropRect };
      });

      box.addEventListener('pointermove', (e) => {
        if (!dragMode || !init) return;
        const rect = overlay.getBoundingClientRect();
        const dx = (e.clientX - startX) / rect.width;
        const dy = (e.clientY - startY) / rect.height;

        if (dragMode === 'move') {
          this.cropRect.x = Math.max(0, Math.min(1 - init.w, init.x + dx));
          this.cropRect.y = Math.max(0, Math.min(1 - init.h, init.y + dy));
        } else {
          let { x, y, w, h } = init;
          if (dragMode.includes('e')) w = Math.max(0.1, Math.min(1 - x, w + dx));
          if (dragMode.includes('s')) h = Math.max(0.1, Math.min(1 - y, h + dy));
          if (dragMode.includes('w')) {
            const nx = Math.max(0, Math.min(x + w - 0.1, x + dx));
            w = w + (x - nx);
            x = nx;
          }
          if (dragMode.includes('n')) {
            const ny = Math.max(0, Math.min(y + h - 0.1, y + dy));
            h = h + (y - ny);
            y = ny;
          }
          this.cropRect = { x, y, w, h };
        }
        this.syncCropBoxDom();
      });

      box.addEventListener('pointerup', (e) => {
        dragMode = null;
        try { box.releasePointerCapture(e.pointerId); } catch (_) {}
      });

      document.getElementById('btnCancelCrop')?.addEventListener('click', () => {
        window.AppState.cropActive = false;
        overlay.classList.add('hidden');
      });

      document.getElementById('btnApplyCropPage')?.addEventListener('click', async () => {
        overlay.classList.add('hidden');
        window.AppState.cropActive = false;
        await this.modifyPdfStructure('crop', { rect: this.cropRect, allPages: false });
      });

      document.getElementById('btnApplyCropAll')?.addEventListener('click', async () => {
        overlay.classList.add('hidden');
        window.AppState.cropActive = false;
        await this.modifyPdfStructure('crop', { rect: this.cropRect, allPages: true });
      });
    },

    // ---- 5. E-SIGN PANEL & MODAL ----
    loadSavedSignatures() {
      try {
        const parsed = JSON.parse(localStorage.getItem('pdfstudio_signatures') || '[]');
        return Array.isArray(parsed)
          ? parsed.filter((x) => window.UI.isValidSignatureDataUrl(x))
          : [];
      } catch (err) {
        console.warn('Signature storage read error:', err);
        return [];
      }
    },

    saveSavedSignatures(list) {
      const trimmed = Array.isArray(list)
        ? list.filter((x) => window.UI.isValidSignatureDataUrl(x)).slice(0, 6)
        : [];
      while (trimmed.length >= 0) {
        try {
          localStorage.setItem('pdfstudio_signatures', JSON.stringify(trimmed));
          return true;
        } catch (err) {
          const isQuota = err && (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
          if (isQuota && trimmed.length > 0) {
            trimmed.pop();
            continue;
          }
          console.warn('Signature storage write error:', err);
          return false;
        }
      }
      return false;
    },

    downscaleSignatureImage(dataUrl, maxWidth = 600) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const natW = img.naturalWidth || maxWidth;
          const natH = img.naturalHeight || 200;
          const targetW = Math.min(maxWidth, natW);
          const targetH = Math.max(1, Math.round(targetW * (natH / natW)));
          const c = document.createElement('canvas');
          c.width = targetW;
          c.height = targetH;
          c.getContext('2d').drawImage(img, 0, 0, targetW, targetH);
          resolve(c.toDataURL('image/png'));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      });
    },

    openSignSidePanel() {
      const savedSigs = this.loadSavedSignatures().filter((url) => window.UI.isValidSignatureDataUrl(url));
      const savedHtml = savedSigs.length
        ? savedSigs
            .map(
              (url, idx) => `
          <div class="context-card" style="text-align:center;">
            <img src="${window.UI.escapeHtml(url)}" alt="Saved signature ${idx + 1}" style="max-width:100%;max-height:56px;background:#fff;padding:4px;border-radius:6px;" />
            <div style="display:flex;gap:6px;margin-top:8px;">
              <button class="btn-primary btn-sm" style="flex:1;" data-use-sig="${idx}">Place</button>
              <button class="btn-outline btn-sm" data-del-sig="${idx}">×</button>
            </div>
          </div>`
            )
            .join('')
        : `<p style="font-size:12px;color:var(--text-muted);margin:0;">No saved signatures yet.</p>`;

      const ctx = this.openContextPanel(
        'E-Sign PDF',
        `<div class="context-section">
          <button class="btn-primary btn-sm" id="btnOpenNewSignModal">+ Create New Signature</button>
          <h4 style="margin:6px 0 0;font-size:12px;color:var(--text-secondary);">Saved Signatures</h4>
          ${savedHtml}
        </div>`
      );

      ctx.querySelector('#btnOpenNewSignModal')?.addEventListener('click', () => this.openSignatureModal());
      ctx.querySelectorAll('[data-use-sig]').forEach((b) => {
        b.addEventListener('click', () => this.insertImageObject(savedSigs[parseInt(b.dataset.useSig, 10)], 'signature'));
      });
      ctx.querySelectorAll('[data-del-sig]').forEach((b) => {
        b.addEventListener('click', () => {
          savedSigs.splice(parseInt(b.dataset.delSig, 10), 1);
          this.saveSavedSignatures(savedSigs);
          this.openSignSidePanel();
        });
      });
    },

    openSignatureModal(batchCallback = null) {
      this.signState.batchCallback = batchCallback;
      document.getElementById('signatureModal')?.classList.remove('hidden');
      this.clearSignaturePad();
    },

    bindSignatureModal() {
      const modal = document.getElementById('signatureModal');
      const canvas = document.getElementById('signatureCanvas');
      if (!modal || !canvas) return;
      const ctx = canvas.getContext('2d');

      const closeModal = () => {
        modal.classList.add('hidden');
        this.signState.batchCallback = null;
      };
      document.getElementById('btnCloseSignModal')?.addEventListener('click', closeModal);
      document.getElementById('btnCancelSignModal')?.addEventListener('click', closeModal);

      document.querySelectorAll('#signModeTabs [data-sign-mode]').forEach((tab) => {
        tab.addEventListener('click', () => {
          const mode = tab.dataset.signMode;
          this.signState.mode = mode;
          document.querySelectorAll('#signModeTabs .filter-tab').forEach((t) => t.classList.toggle('active', t === tab));
          document.getElementById('signPaneDraw')?.classList.toggle('hidden', mode !== 'draw');
          document.getElementById('signPaneType')?.classList.toggle('hidden', mode !== 'type');
          document.getElementById('signPaneUpload')?.classList.toggle('hidden', mode !== 'upload');
        });
      });

      const getPos = (e) => {
        const r = canvas.getBoundingClientRect();
        return {
          x: ((e.clientX - r.left) / r.width) * canvas.width,
          y: ((e.clientY - r.top) / r.height) * canvas.height
        };
      };

      canvas.addEventListener('pointerdown', (e) => {
        this.signState.isDrawing = true;
        this.signState.hasStroke = true;
        canvas.setPointerCapture(e.pointerId);
        const p = getPos(e);
        ctx.strokeStyle = document.getElementById('signInkColor')?.value || '#0f172a';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!this.signState.isDrawing) return;
        const p = getPos(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      });

      canvas.addEventListener('pointerup', (e) => {
        this.signState.isDrawing = false;
        try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      });

      document.getElementById('btnClearSignPad')?.addEventListener('click', () => this.clearSignaturePad());

      const updateTypePreview = () => {
        const preview = document.getElementById('signTypePreview');
        if (!preview) return;
        preview.textContent = document.getElementById('signTypeInput')?.value || 'Your Signature';
        preview.style.fontFamily = document.getElementById('signFontSelect')?.value || "'Caveat', cursive";
        preview.style.color = document.getElementById('signTypeColor')?.value || '#0f172a';
      };
      document.getElementById('signTypeInput')?.addEventListener('input', updateTypePreview);
      document.getElementById('signFontSelect')?.addEventListener('change', updateTypePreview);
      document.getElementById('signTypeColor')?.addEventListener('input', updateTypePreview);

      document.getElementById('signUploadInput')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const v = await window.Validator.validateFile(file, 'image');
        if (!v.valid) return window.UI.toast(v.error, 'error');
        const rawUrl = await this.readFileAsDataUrl(file);
        const url = await this.downscaleSignatureImage(rawUrl, 600);
        if (!window.UI.isValidSignatureDataUrl(url)) {
          return window.UI.toast('Unsupported signature image format.', 'error');
        }
        this.signState.uploadedDataUrl = url;
        const prev = document.getElementById('signUploadPreview');
        if (prev) {
          prev.innerHTML = '';
          const img = document.createElement('img');
          img.src = url;
          img.alt = 'Uploaded signature';
          prev.appendChild(img);
        }
      });

      document.getElementById('btnApplySignature')?.addEventListener('click', async () => {
        let sigUrl = null;
        if (this.signState.mode === 'draw') {
          if (!this.signState.hasStroke) return window.UI.toast('Draw your signature first.', 'error');
          sigUrl = canvas.toDataURL('image/png');
        } else if (this.signState.mode === 'type') {
          const text = document.getElementById('signTypeInput')?.value?.trim();
          if (!text) return window.UI.toast('Type your name first.', 'error');
          sigUrl = this.renderTypedSignatureToPng(
            text,
            document.getElementById('signFontSelect')?.value || "'Caveat', cursive",
            document.getElementById('signTypeColor')?.value || '#0f172a'
          );
        } else {
          if (!this.signState.uploadedDataUrl) return window.UI.toast('Upload a signature image first.', 'error');
          sigUrl = this.signState.uploadedDataUrl;
        }

        const saved = this.loadSavedSignatures();
        if (!saved.includes(sigUrl)) {
          saved.unshift(sigUrl);
          this.saveSavedSignatures(saved);
        }

        const cb = this.signState.batchCallback;
        closeModal();
        if (cb) cb(sigUrl);
        else {
          await this.insertImageObject(sigUrl, 'signature');
          this.openSignSidePanel();
        }
      });
    },

    clearSignaturePad() {
      const canvas = document.getElementById('signatureCanvas');
      if (!canvas) return;
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      this.signState.hasStroke = false;
    },

    renderTypedSignatureToPng(text, fontFamily, color) {
      const c = document.createElement('canvas');
      c.width = 560;
      c.height = 150;
      const ctx = c.getContext('2d');
      ctx.font = `italic 64px ${fontFamily}`;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, c.width / 2, c.height / 2);
      return c.toDataURL('image/png');
    },

    // ---- 6. INTERACTIVE FORM FIELDS ----
    openFieldsSidePanel() {
      const ctx = this.openContextPanel(
        'Interactive Fields',
        `<div class="context-section">
          <div class="context-card">
            <h4>AcroForm Mode Active</h4>
            <p style="margin:0;color:var(--text-secondary);font-size:12px;">Tap anywhere on the PDF to drop a fillable field, or pick a preset:</p>
          </div>
          <button class="btn-outline btn-sm" data-quick-field="text:Full Name">+ Full Name Field</button>
          <button class="btn-outline btn-sm" data-quick-field="text:Email Address">+ Email Field</button>
          <button class="btn-outline btn-sm" data-quick-field="date:Date Signed">+ Date Field</button>
          <button class="btn-outline btn-sm" data-quick-field="checkbox:Agree">+ Checkbox</button>
          <button class="btn-outline btn-sm" data-quick-field="dropdown:Status">+ Dropdown Field</button>
        </div>`
      );

      ctx.querySelectorAll('[data-quick-field]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [fieldType, fieldName] = btn.dataset.quickField.split(':');
          const isCheck = fieldType === 'checkbox';
          this.addObjectToCurrentPage({
            type: 'field',
            fieldType,
            fieldName,
            x: 80,
            y: 120,
            width: isCheck ? 22 : 175,
            height: isCheck ? 22 : 26
          });
          this.setActiveTool('edit-text');
        });
      });
    },

    // ---- 7. SHARE & EXPORT ----
    openShareSidePanel() {
      const ctx = this.openContextPanel(
        'Share & Export',
        `<div class="context-section">
          <button class="btn-primary btn-sm" id="shareNativeBtn">Share File (Mobile / OS)</button>
          <button class="btn-outline btn-sm" id="shareDownloadPdf">Download Edited PDF</button>
          <button class="btn-outline btn-sm" id="shareDownloadZip">Download as ZIP Archive</button>
          <button class="btn-outline btn-sm" id="shareCopyText">Copy All Document Text</button>
        </div>`
      );

      ctx.querySelector('#shareDownloadPdf')?.addEventListener('click', () => window.PdfExporter?.downloadEditedPdf());

      ctx.querySelector('#shareDownloadZip')?.addEventListener('click', async () => {
        window.UI.showLoader('Packing ZIP archive...');
        try {
          const bytes = await window.PdfExporter.exportEditedPdfBytes();
          const zip = new window.JSZip();
          zip.file(window.UI.sanitizeArchiveName(window.AppState.fileName, 'document.pdf'), bytes);
          const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
          window.UI.downloadBlob(blob, `${window.UI.stripExtension(window.AppState.fileName)}.zip`);
          window.UI.toast('Downloaded ZIP archive', 'success');
        } finally {
          window.UI.hideLoader();
        }
      });

      ctx.querySelector('#shareNativeBtn')?.addEventListener('click', async () => {
        try {
          const bytes = await window.PdfExporter.exportEditedPdfBytes();
          const file = new File([bytes], window.AppState.fileName, { type: 'application/pdf' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: window.AppState.fileName });
          } else {
            window.UI.downloadBlob(file, window.AppState.fileName);
            window.UI.toast('Downloaded PDF (native share unsupported on this browser).', 'info');
          }
        } catch (err) {
          if (err.name !== 'AbortError') window.UI.toast(err.message, 'error');
        }
      });

      ctx.querySelector('#shareCopyText')?.addEventListener('click', async () => {
        const text = await window.EditorCore.extractAllDocumentText();
        await navigator.clipboard.writeText(text);
        window.UI.toast('Copied full PDF text to clipboard', 'success');
      });
    },

    // ---- 8. SECURE & WATERMARK ----
    openSecureSidePanel() {
      const wmCount = window.AppState.watermarks.length;
      const ctx = this.openContextPanel(
        'Secure & Watermark',
        `<div class="context-section">
          <div class="context-card">
            <h4>Add Watermark</h4>
            <input type="text" id="secWmText" class="text-input" value="CONFIDENTIAL" placeholder="Watermark text" style="margin-bottom:8px;" />
            <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">
              <label class="prop-label">Color <input type="color" id="secWmColor" value="#DC2626" /></label>
              <label class="prop-label">Opacity <input type="range" id="secWmOpacity" min="0.08" max="0.65" step="0.04" value="0.22" class="prop-range" /></label>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn-primary btn-sm" id="btnAddTextWm" style="flex:1;">Apply Text</button>
              <button class="btn-outline btn-sm" id="btnAddImgWm">Image</button>
              <input type="file" id="secWmImgInput" accept="image/png,image/jpeg,image/webp" hidden />
            </div>
          </div>

          <div class="context-card">
            <h4>Remove Watermark (${wmCount} active)</h4>
            <p style="margin:0 0 8px;font-size:12px;color:var(--text-secondary);">Clears studio watermarks and scans for embedded watermark text.</p>
            <button class="btn-outline btn-sm" id="btnRemoveWatermarks" style="width:100%;">Remove Watermarks</button>
          </div>

          <div class="context-card">
            <h4>Privacy &amp; Flattening</h4>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <button class="btn-outline btn-sm" id="btnStripMetaDownload">Strip Metadata &amp; Download</button>
              <button class="btn-primary btn-sm" id="btnFlattenDownload">Flatten Forms &amp; Download</button>
            </div>
          </div>
        </div>`
      );

      ctx.querySelector('#btnAddTextWm')?.addEventListener('click', () => {
        const text = ctx.querySelector('#secWmText').value.trim() || 'CONFIDENTIAL';
        const color = ctx.querySelector('#secWmColor').value;
        const opacity = parseFloat(ctx.querySelector('#secWmOpacity').value) || 0.22;
        window.AppState.watermarks.push({
          id: window.UI.uid('wm'),
          kind: 'text',
          text,
          color,
          opacity,
          fontSize: 54,
          rotation: -35
        });
        window.HistoryManager.push();
        window.EditorCore?.renderObjectsLayer(window.AppState.currentPage);
        this.openSecureSidePanel();
        window.UI.toast(`Added "${text}" watermark across all pages`, 'success');
      });

      const imgInput = ctx.querySelector('#secWmImgInput');
      ctx.querySelector('#btnAddImgWm')?.addEventListener('click', () => imgInput?.click());
      imgInput?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const v = await window.Validator.validateFile(file, 'image');
        if (!v.valid) return window.UI.toast(v.error, 'error');
        const dataUrl = await this.readFileAsDataUrl(file);
        const assetId = window.AssetStore.put(dataUrl);
        window.AppState.watermarks.push({
          id: window.UI.uid('wm'),
          kind: 'image',
          assetId,
          opacity: parseFloat(ctx.querySelector('#secWmOpacity').value) || 0.22,
          scale: 0.45,
          rotation: -30
        });
        window.HistoryManager.push();
        window.EditorCore?.renderObjectsLayer(window.AppState.currentPage);
        this.openSecureSidePanel();
        window.UI.toast('Added image watermark across all pages', 'success');
      });

      ctx.querySelector('#btnRemoveWatermarks')?.addEventListener('click', () => {
        let removed = window.AppState.watermarks.length;
        window.AppState.watermarks = [];
        const wmRegex = /\b(confidential|draft|sample|watermark|do not copy|preview|internal only)\b/i;
        for (const p in window.AppState.scannedTextByPage) {
          for (const b of window.AppState.scannedTextByPage[p]) {
            if (!b.deleted && wmRegex.test(b.text)) {
              b.deleted = true;
              removed++;
            }
          }
        }
        window.HistoryManager.push();
        window.EditorCore?.renderTextScanLayer(window.AppState.currentPage);
        window.EditorCore?.renderObjectsLayer(window.AppState.currentPage);
        this.openSecureSidePanel();
        window.UI.toast(removed > 0 ? `Removed ${removed} watermark element(s)` : 'No watermark layers found', 'info');
      });

      ctx.querySelector('#btnStripMetaDownload')?.addEventListener('click', () => {
        window.PdfExporter?.downloadEditedPdf({ stripMetadata: true });
      });

      ctx.querySelector('#btnFlattenDownload')?.addEventListener('click', () => {
        window.PdfExporter?.downloadEditedPdf({ flatten: true });
      });
    },

    bindKeyboardShortcuts() {
      document.addEventListener('keydown', (e) => {
        const tag = document.activeElement?.tagName;
        const isEditingText =
          tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isEditingText) {
          e.preventDefault();
          if (e.shiftKey) window.HistoryManager.redo();
          else window.HistoryManager.undo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !isEditingText) {
          e.preventDefault();
          window.HistoryManager.redo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          if (window.AppState.pdfJsDoc) {
            e.preventDefault();
            window.PdfExporter?.saveToLocalLibrary();
          }
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && !isEditingText && window.AppState.selectedObjId) {
          e.preventDefault();
          window.EditorCore?.deleteSelected();
        } else if (e.key === 'Escape' && !isEditingText) {
          window.EditorCore?.deselectAll();
        }
      });
    }
  };

  window.EditorTools = EditorTools;
})();

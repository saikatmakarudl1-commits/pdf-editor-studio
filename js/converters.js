/* ==========================================================================
   PDF Editor Studio v2.2 — Native Google Docs / Word PDF-to-DOCX Engine
   + Full Audited Suite of 23 Client-Side Converters & PDF Utilities
   ========================================================================== */

(function () {
  'use strict';

  const TOOL_META = {
    'pdf-to-word': {
      title: 'PDF to Word',
      desc: 'Converts PDFs directly into editable Word (.docx) documents using native tables, paragraphs, cell shading, exact colors, and inline images (Google Docs & MS Word compatible).',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    },
    'pdf-to-excel': {
      title: 'PDF to Excel',
      desc: 'Extracts structured rows and columns from PDFs into Excel (.xlsx) sheets.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    },
    'pdf-to-ppt': {
      title: 'PDF to PowerPoint',
      desc: 'Converts PDF pages into crisp PowerPoint (.pptx) slides.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    },
    'pdf-to-txt': {
      title: 'PDF to TXT',
      desc: 'Extracts clean plain text (.txt) from one or multiple PDFs.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    },
    'pdf-to-rtf': {
      title: 'PDF to RTF',
      desc: 'Converts PDF documents into Rich Text Format (.rtf) with full Unicode support.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    },
    'pdf-to-jpg': {
      title: 'PDF to JPG',
      desc: 'Renders every PDF page into high-DPI JPG images (auto-zipped).',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    },
    'pdf-to-png': {
      title: 'PDF to PNG',
      desc: 'Renders every PDF page into lossless PNG images (auto-zipped).',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    },
    'word-to-pdf': {
      title: 'Word to PDF',
      desc: 'Converts Word (.docx) documents into print-ready PDFs.',
      expectedType: 'word',
      accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      acceptLabel: 'Accepted: .docx (single or multiple)',
      multiple: true
    },
    'excel-to-pdf': {
      title: 'Excel to PDF',
      desc: 'Converts Excel (.xlsx, .xls) or CSV spreadsheets into formatted PDFs.',
      expectedType: 'excel',
      accept: '.xlsx,.xls,.csv,text/csv',
      acceptLabel: 'Accepted: .xlsx, .xls, .csv',
      multiple: true
    },
    'ppt-to-pdf': {
      title: 'PowerPoint to PDF',
      desc: 'Converts PowerPoint (.pptx) decks into slide-by-slide PDF documents.',
      expectedType: 'ppt',
      accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
      acceptLabel: 'Accepted: .pptx (single or multiple)',
      multiple: true
    },
    'txt-to-pdf': {
      title: 'TXT to PDF',
      desc: 'Converts plain text (.txt) files into paginated PDFs.',
      expectedType: 'txt',
      accept: '.txt,.log,text/plain',
      acceptLabel: 'Accepted: .txt (single or multiple)',
      multiple: true
    },
    'rtf-to-pdf': {
      title: 'RTF to PDF',
      desc: 'Converts Rich Text (.rtf) documents into PDF.',
      expectedType: 'rtf',
      accept: '.rtf,application/rtf,text/rtf',
      acceptLabel: 'Accepted: .rtf (single or multiple)',
      multiple: true
    },
    'md-to-pdf': {
      title: 'Markdown to PDF',
      desc: 'Renders Markdown (.md) with headings, tables, and code blocks into PDF.',
      expectedType: 'md',
      accept: '.md,.markdown,text/markdown',
      acceptLabel: 'Accepted: .md, .markdown',
      multiple: true
    },
    'images-to-pdf': {
      title: 'Images to PDF',
      desc: 'Combines JPG, PNG, WebP, GIF, or BMP images into PDF.',
      expectedType: 'image',
      accept: 'image/jpeg,image/png,image/webp,image/gif,image/bmp',
      acceptLabel: 'Accepted: .jpg, .png, .webp, .gif, .bmp',
      multiple: true
    },
    'merge-pdf': {
      title: 'Merge PDFs',
      desc: 'Combines two or more PDFs into one unified document.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: 2+ .pdf files',
      multiple: true
    },
    'split-pdf': {
      title: 'Split PDF',
      desc: 'Splits a PDF into individual pages or custom page ranges (ZIP).',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf',
      multiple: false
    },
    'compress-pdf': {
      title: 'Reduce File Size',
      desc: 'Compresses PDF files locally while balancing size and clarity.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    },
    'compress-zip': {
      title: 'Compress to ZIP',
      desc: 'Bundles one or multiple documents into a compressed .ZIP archive.',
      expectedType: 'any',
      accept: '*/*',
      acceptLabel: 'Accepted: Any files',
      multiple: true
    },
    'extract-pages': {
      title: 'Extract Pages',
      desc: 'Extracts selected pages (e.g. 1, 3-5) into a clean new PDF.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf',
      multiple: false
    },
    'crop-pages': {
      title: 'Crop Pages',
      desc: 'Trims margins uniformly across all pages of one or multiple PDFs.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    },
    'esign-pdf': {
      title: 'E-Sign PDF',
      desc: 'Signs a PDF with your drawn, typed, or uploaded signature.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf',
      multiple: false
    },
    'add-watermark': {
      title: 'Add Watermark',
      desc: 'Stamps a custom watermark across every page of one or multiple PDFs.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    },
    'remove-watermark': {
      title: 'Remove Watermark',
      desc: 'Scans and removes common watermark overlays from PDFs.',
      expectedType: 'pdf',
      accept: '.pdf,application/pdf',
      acceptLabel: 'Accepted: .pdf (single or multiple)',
      multiple: true
    }
  };

  const Converters = {
    TOOL_META,
    activeToolKey: null,
    selectedFiles: [],
    batchSignatureUrl: null,

    init() {
      document.querySelectorAll('.tool-card[data-batch-tool]').forEach((card) => {
        card.addEventListener('click', () => this.openModal(card.dataset.batchTool));
      });

      const dropzone = document.getElementById('batchDropzone');
      const fileInput = document.getElementById('batchFileInput');

      dropzone?.addEventListener('click', () => fileInput?.click());
      dropzone?.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('drag-over');
      });
      dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
      dropzone?.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('drag-over');
        this.addFiles(Array.from(e.dataTransfer.files || []));
      });

      fileInput?.addEventListener('change', (e) => {
        this.addFiles(Array.from(e.target.files || []));
        e.target.value = '';
      });

      document.getElementById('btnCloseBatchModal')?.addEventListener('click', () => this.closeModal());
      document.getElementById('btnCancelBatchModal')?.addEventListener('click', () => this.closeModal());
      document.getElementById('btnRunBatchTool')?.addEventListener('click', () => this.executeActiveTool());
    },

    openModal(toolKey) {
      const meta = TOOL_META[toolKey];
      if (!meta) return;

      this.activeToolKey = toolKey;
      this.selectedFiles = [];
      this.batchSignatureUrl = null;

      document.getElementById('batchModalTitle').textContent = meta.title;
      document.getElementById('batchModalDesc').textContent = meta.desc;
      document.getElementById('batchAcceptedLabel').textContent = meta.acceptLabel;

      const input = document.getElementById('batchFileInput');
      input.accept = meta.accept;
      input.multiple = !!meta.multiple;

      document.getElementById('batchFileList').innerHTML = '';
      document.getElementById('batchFileList').classList.add('hidden');
      document.getElementById('batchProgressWrap').classList.add('hidden');
      document.getElementById('batchForceZip').checked = false;
      document.getElementById('btnRunBatchTool').disabled = true;

      this.renderToolOptions(toolKey);
      document.getElementById('batchToolModal')?.classList.remove('hidden');
      window.UI.refreshIcons();
    },

    closeModal() {
      document.getElementById('batchToolModal')?.classList.add('hidden');
      this.activeToolKey = null;
      this.selectedFiles = [];
    },

    renderToolOptions(toolKey) {
      const box = document.getElementById('batchToolOptions');
      const zipRow = document.getElementById('batchZipOptionRow');
      box.innerHTML = '';
      box.classList.add('hidden');
      zipRow.classList.toggle('hidden', ['merge-pdf', 'compress-zip', 'esign-pdf'].includes(toolKey));

      if (toolKey === 'split-pdf') {
        box.classList.remove('hidden');
        box.innerHTML = `
          <label class="field-label">Split Mode</label>
          <select id="optSplitMode" class="prop-select">
            <option value="all">Every page as a separate PDF (ZIP)</option>
            <option value="ranges">Custom Ranges (e.g. 1-2, 3-5)</option>
          </select>
          <input type="text" id="optSplitRanges" class="text-input hidden" placeholder="e.g. 1-2, 3-5, 6" />
        `;
        box.querySelector('#optSplitMode').addEventListener('change', (e) => {
          box.querySelector('#optSplitRanges').classList.toggle('hidden', e.target.value !== 'ranges');
        });
      } else if (toolKey === 'extract-pages') {
        box.classList.remove('hidden');
        box.innerHTML = `
          <label class="field-label">Pages to Extract (1-indexed, comma/dash separated)</label>
          <input type="text" id="optExtractRanges" class="text-input" value="1" placeholder="e.g. 1, 3-5, 8" />
        `;
      } else if (toolKey === 'compress-pdf') {
        box.classList.remove('hidden');
        box.innerHTML = `
          <label class="field-label">Compression Mode</label>
          <select id="optCompressLevel" class="prop-select">
            <option value="lossless">Lossless Structure Optimization (100% Vector)</option>
            <option value="balanced" selected>Balanced Compression (1.5x DPI, JPEG 75%)</option>
            <option value="maximum">Maximum Size Reduction (1.15x DPI, JPEG 55%)</option>
          </select>
        `;
      } else if (toolKey === 'images-to-pdf') {
        box.classList.remove('hidden');
        box.innerHTML = `
          <label class="prop-check">
            <input type="checkbox" id="optImagesMergeSingle" checked />
            <span>Combine all uploaded images into one single PDF</span>
          </label>
        `;
      } else if (toolKey === 'crop-pages') {
        box.classList.remove('hidden');
        box.innerHTML = `
          <label class="field-label">Trim Margins (% from each edge)</label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label class="prop-label">Top % <input type="number" id="optCropTop" class="prop-num" value="5" min="0" max="40" /></label>
            <label class="prop-label">Bottom % <input type="number" id="optCropBottom" class="prop-num" value="5" min="0" max="40" /></label>
            <label class="prop-label">Left % <input type="number" id="optCropLeft" class="prop-num" value="5" min="0" max="40" /></label>
            <label class="prop-label">Right % <input type="number" id="optCropRight" class="prop-num" value="5" min="0" max="40" /></label>
          </div>
        `;
      } else if (toolKey === 'add-watermark') {
        box.classList.remove('hidden');
        box.innerHTML = `
          <label class="field-label">Watermark Text</label>
          <input type="text" id="optBatchWmText" class="text-input" value="CONFIDENTIAL" />
          <div style="display:flex;gap:12px;align-items:center;">
            <label class="prop-label">Color <input type="color" id="optBatchWmColor" value="#DC2626" /></label>
            <label class="prop-label">Opacity <input type="range" id="optBatchWmOpacity" min="0.1" max="0.6" step="0.05" value="0.22" class="prop-range" /></label>
          </div>
        `;
      } else if (toolKey === 'remove-watermark') {
        box.classList.remove('hidden');
        box.innerHTML = `
          <label class="field-label">Optional Watermark Text to Match</label>
          <input type="text" id="optRemoveWmTerm" class="text-input" placeholder="Leave blank for automatic detection" />
        `;
      } else if (toolKey === 'esign-pdf') {
        box.classList.remove('hidden');
        box.innerHTML = `
          <p style="margin:0;font-size:12.5px;color:var(--text-secondary);">Create a signature to quick-stamp the last page, or click Process to sign interactively in the Editor.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn-outline btn-sm" id="btnBatchCreateSig">Create / Pick Signature</button>
            <span id="batchSigStatus" style="font-size:12px;align-self:center;color:var(--text-muted);">Interactive mode</span>
          </div>
        `;
        box.querySelector('#btnBatchCreateSig')?.addEventListener('click', () => {
          window.EditorTools?.openSignatureModal((url) => {
            this.batchSignatureUrl = url;
            const st = document.getElementById('batchSigStatus');
            if (st) st.textContent = '✓ Signature ready';
          });
        });
      }
    },

    async addFiles(files) {
      const meta = TOOL_META[this.activeToolKey];
      if (!meta || !files.length) return;

      const rejected = [];
      for (const file of files) {
        const res = await window.Validator.validateFile(file, meta.expectedType);
        if (!res.valid) rejected.push(res.error);
        else {
          if (!meta.multiple) this.selectedFiles = [file];
          else this.selectedFiles.push(file);
        }
      }
      if (rejected.length) window.UI.toast(rejected[0], 'error', 5000);
      this.renderFileList();
    },

    renderFileList() {
      const list = document.getElementById('batchFileList');
      const runBtn = document.getElementById('btnRunBatchTool');
      if (!this.selectedFiles.length) {
        list.classList.add('hidden');
        runBtn.disabled = true;
        return;
      }

      list.classList.remove('hidden');
      runBtn.disabled = false;

      list.innerHTML = this.selectedFiles
        .map(
          (f, i) => `
        <div class="batch-file-row">
          <span class="batch-file-name" title="${window.UI.escapeHtml(f.name)}">${window.UI.escapeHtml(f.name)}</span>
          <span class="tag-neutral" style="flex-shrink:0;">${window.UI.formatBytes(f.size)}</span>
          ${
            this.activeToolKey === 'merge-pdf' || this.activeToolKey === 'images-to-pdf'
              ? `<button class="prop-btn" data-mv-up="${i}" title="Move Up">↑</button>
                 <button class="prop-btn" data-mv-dn="${i}" title="Move Down">↓</button>`
              : ''
          }
          <button class="prop-btn" data-rm-file="${i}" title="Remove">×</button>
        </div>`
        )
        .join('');

      list.querySelectorAll('[data-rm-file]').forEach((b) => {
        b.addEventListener('click', () => {
          this.selectedFiles.splice(parseInt(b.dataset.rmFile, 10), 1);
          this.renderFileList();
        });
      });

      list.querySelectorAll('[data-mv-up]').forEach((b) => {
        b.addEventListener('click', () => {
          const idx = parseInt(b.dataset.mvUp, 10);
          if (idx > 0) {
            [this.selectedFiles[idx - 1], this.selectedFiles[idx]] = [this.selectedFiles[idx], this.selectedFiles[idx - 1]];
            this.renderFileList();
          }
        });
      });

      list.querySelectorAll('[data-mv-dn]').forEach((b) => {
        b.addEventListener('click', () => {
          const idx = parseInt(b.dataset.mvDn, 10);
          if (idx < this.selectedFiles.length - 1) {
            [this.selectedFiles[idx + 1], this.selectedFiles[idx]] = [this.selectedFiles[idx], this.selectedFiles[idx + 1]];
            this.renderFileList();
          }
        });
      });
    },

    setProgress(pct, text) {
      const wrap = document.getElementById('batchProgressWrap');
      const fill = document.getElementById('batchProgressFill');
      const label = document.getElementById('batchProgressText');
      if (wrap) wrap.classList.remove('hidden');
      if (fill) fill.style.width = `${Math.max(4, Math.min(100, pct))}%`;
      if (label) label.textContent = text;
    },

    async runSingleDirect(toolKey, files, opts = {}) {
      const outputs = await this.processTool(toolKey, files, () => {}, opts);
      return this.deliverOutputs(outputs, toolKey, opts.forceZip || outputs.length > 1);
    },

    async runProgrammatic(toolKey, files, opts = {}, onProgress = () => {}) {
      const meta = TOOL_META[toolKey];
      if (!meta) throw new Error(`Unknown tool "${toolKey}".`);
      for (const f of files) {
        const check = await window.Validator.validateFile(f, meta.expectedType);
        if (!check.valid) throw new Error(check.error);
      }
      const outputs = await this.processTool(toolKey, files, onProgress, opts);
      return this.packageOutputs(outputs, toolKey, opts.forceZip || outputs.length > 1);
    },

    async executeActiveTool() {
      if (!this.selectedFiles.length) return;
      const toolKey = this.activeToolKey;
      const runBtn = document.getElementById('btnRunBatchTool');
      runBtn.disabled = true;

      try {
        if (toolKey === 'esign-pdf' && !this.batchSignatureUrl) {
          const file = this.selectedFiles[0];
          const bytes = new Uint8Array(await file.arrayBuffer());
          this.closeModal();
          await window.EditorCore.loadPdfBytes(bytes, file.name, null, true);
          window.EditorTools?.openSignSidePanel();
          window.EditorTools?.openSignatureModal();
          return;
        }

        const outputs = await this.processTool(toolKey, this.selectedFiles, (pct, msg) =>
          this.setProgress(pct, msg)
        );
        const forceZip = document.getElementById('batchForceZip')?.checked || false;
        await this.deliverOutputs(outputs, toolKey, forceZip || outputs.length > 1);
        window.UI.toast(`Completed "${TOOL_META[toolKey].title}"!`, 'success');
        this.closeModal();
      } catch (err) {
        console.error('Batch tool failed:', err);
        window.UI.toast(`Failed: ${err.message}`, 'error', 5200);
      } finally {
        runBtn.disabled = false;
      }
    },

    async packageOutputs(outputs, toolKey, asZip) {
      if (!outputs || !outputs.length) throw new Error('No output files were produced.');
      if (!asZip && outputs.length === 1) {
        const out = outputs[0];
        const blob = out.blob instanceof Blob
          ? out.blob
          : new Blob([out.bytes], { type: out.mime || 'application/octet-stream' });
        return { blob, fileName: out.name, count: 1 };
      }

      const zip = new window.JSZip();
      const used = new Set();
      for (const out of outputs) {
        const cleanOrig = window.UI.sanitizeArchiveName(out.name, 'output');
        let name = cleanOrig;
        let c = 1;
        while (used.has(name)) {
          const dot = cleanOrig.lastIndexOf('.');
          name = dot > 0 ? `${cleanOrig.slice(0, dot)}_${c++}${cleanOrig.slice(dot)}` : `${cleanOrig}_${c++}`;
        }
        used.add(name);
        zip.file(name, out.blob || out.bytes);
      }
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      return { blob, fileName: `${window.UI.sanitizeArchiveName(toolKey, 'results')}_results.zip`, count: outputs.length };
    },

    async deliverOutputs(outputs, toolKey, asZip) {
      const pkg = await this.packageOutputs(outputs, toolKey, asZip);
      window.UI.downloadBlob(pkg.blob, pkg.fileName);
      return pkg;
    },

    // ==================== MASTER TOOL DISPATCHER ====================
    async processTool(toolKey, files, onProgress, opts = {}) {
      const outputs = [];
      const total = files.length;

      if (toolKey === 'compress-zip') {
        const zip = new window.JSZip();
        const used = new Set();
        for (let i = 0; i < total; i++) {
          onProgress(((i + 1) / total) * 85, `Packing ${files[i].name}...`);
          const cleanName = window.UI.sanitizeArchiveName(files[i].name, `file_${i + 1}`);
          let uniqueName = cleanName;
          let c = 1;
          while (used.has(uniqueName)) {
            const dot = cleanName.lastIndexOf('.');
            uniqueName = dot > 0 ? `${cleanName.slice(0, dot)}_${c++}${cleanName.slice(dot)}` : `${cleanName}_${c++}`;
          }
          used.add(uniqueName);
          zip.file(uniqueName, await files[i].arrayBuffer());
        }
        return [{ name: 'compressed_files.zip', blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }) }];
      }

      if (toolKey === 'merge-pdf') {
        if (files.length < 2) throw new Error('Please upload at least 2 PDF files to merge.');
        const merged = await window.PDFLib.PDFDocument.create();
        for (let i = 0; i < total; i++) {
          onProgress(((i + 1) / total) * 90, `Merging ${files[i].name}...`);
          const src = await window.PDFLib.PDFDocument.load(await files[i].arrayBuffer(), { ignoreEncryption: true });
          const copied = await merged.copyPages(src, src.getPageIndices());
          copied.forEach((p) => merged.addPage(p));
        }
        return [{ name: 'merged_document.pdf', bytes: await merged.save({ useObjectStreams: true }), mime: 'application/pdf' }];
      }

      if (toolKey === 'split-pdf') {
        const src = await window.PDFLib.PDFDocument.load(await files[0].arrayBuffer(), { ignoreEncryption: true });
        const pageCount = src.getPageCount();
        const base = window.UI.stripExtension(files[0].name);
        const mode = opts.splitRanges ? 'ranges' : (document.getElementById('optSplitMode')?.value || 'all');

        if (mode === 'ranges') {
          const raw = opts.splitRanges || document.getElementById('optSplitRanges')?.value || `1-${pageCount}`;
          const groups = raw.split(',').map((s) => s.trim()).filter(Boolean);
          for (let g = 0; g < groups.length; g++) {
            const indices = this.parsePageRange(groups[g], pageCount);
            if (!indices.length) continue;
            onProgress(((g + 1) / groups.length) * 90, `Building split part ${g + 1}...`);
            const outDoc = await window.PDFLib.PDFDocument.create();
            const copied = await outDoc.copyPages(src, indices);
            copied.forEach((p) => outDoc.addPage(p));
            outputs.push({
              name: `${base}_part_${g + 1}_p${groups[g].replace(/\s+/g, '')}.pdf`,
              bytes: await outDoc.save(),
              mime: 'application/pdf'
            });
          }
          if (!outputs.length) throw new Error('No valid pages matched the specified ranges.');
          return outputs;
        }

        for (let p = 0; p < pageCount; p++) {
          onProgress(((p + 1) / pageCount) * 95, `Splitting page ${p + 1} of ${pageCount}...`);
          const outDoc = await window.PDFLib.PDFDocument.create();
          const [copied] = await outDoc.copyPages(src, [p]);
          outDoc.addPage(copied);
          outputs.push({ name: `${base}_page_${p + 1}.pdf`, bytes: await outDoc.save(), mime: 'application/pdf' });
        }
        return outputs;
      }

      if (toolKey === 'extract-pages') {
        const src = await window.PDFLib.PDFDocument.load(await files[0].arrayBuffer(), { ignoreEncryption: true });
        const raw = opts.extractRanges || document.getElementById('optExtractRanges')?.value || '1';
        const indices = this.parsePageRange(raw, src.getPageCount());
        if (!indices.length) throw new Error(`Invalid page selection. Document has ${src.getPageCount()} pages.`);
        onProgress(60, `Extracting ${indices.length} page(s)...`);
        const outDoc = await window.PDFLib.PDFDocument.create();
        const copied = await outDoc.copyPages(src, indices);
        copied.forEach((p) => outDoc.addPage(p));
        return [{
          name: `${window.UI.stripExtension(files[0].name)}_extracted.pdf`,
          bytes: await outDoc.save(),
          mime: 'application/pdf'
        }];
      }

      if (toolKey === 'images-to-pdf') {
        const mergeSingle = opts.mergeSingle !== undefined
          ? opts.mergeSingle
          : document.getElementById('optImagesMergeSingle')?.checked !== false;

        if (mergeSingle) {
          const pdfDoc = await window.PDFLib.PDFDocument.create();
          for (let i = 0; i < total; i++) {
            onProgress(((i + 1) / total) * 90, `Embedding ${files[i].name}...`);
            await this.appendImageFileAsPage(pdfDoc, files[i]);
          }
          return [{ name: 'images_combined.pdf', bytes: await pdfDoc.save(), mime: 'application/pdf' }];
        }
        for (let i = 0; i < total; i++) {
          onProgress(((i + 1) / total) * 90, `Converting ${files[i].name}...`);
          const pdfDoc = await window.PDFLib.PDFDocument.create();
          await this.appendImageFileAsPage(pdfDoc, files[i]);
          outputs.push({ name: `${window.UI.stripExtension(files[i].name)}.pdf`, bytes: await pdfDoc.save(), mime: 'application/pdf' });
        }
        return outputs;
      }

      if (toolKey === 'esign-pdf' && (opts.signatureUrl || this.batchSignatureUrl)) {
        const sigUrl = opts.signatureUrl || this.batchSignatureUrl;
        if (!window.UI.isValidSignatureDataUrl(sigUrl)) {
          throw new Error('Invalid signature image format.');
        }
        onProgress(50, 'Embedding signature...');
        const doc = await window.PDFLib.PDFDocument.load(await files[0].arrayBuffer(), { ignoreEncryption: true });
        const img = await window.PdfExporter.embedDataUrlImage(doc, sigUrl);
        const lastPage = doc.getPage(doc.getPageCount() - 1);
        const cropBox = lastPage.getCropBox() || lastPage.getMediaBox();
        const rotAngle = ((lastPage.getRotation()?.angle || 0) % 360 + 360) % 360;
        const vpW = rotAngle === 90 || rotAngle === 270 ? cropBox.height : cropBox.width;
        const vpH = rotAngle === 90 || rotAngle === 270 ? cropBox.width : cropBox.height;
        const drawW = Math.min(160, vpW * 0.4);
        const drawH = (img.height / img.width) * drawW;
        const vx = Math.max(20, vpW - drawW - 36);
        const vy = Math.max(20, vpH - drawH - 36);
        const pt = window.PdfExporter.viewportToPdfPoint(vx, vy + drawH, cropBox, rotAngle);
        lastPage.drawImage(img, {
          x: pt.x,
          y: pt.y,
          width: drawW,
          height: drawH,
          ...(rotAngle ? { rotate: window.PDFLib.degrees(rotAngle) } : {})
        });
        return [{ name: `${window.UI.stripExtension(files[0].name)}_signed.pdf`, bytes: await doc.save(), mime: 'application/pdf' }];
      }

      for (let i = 0; i < total; i++) {
        const file = files[i];
        const base = window.UI.stripExtension(file.name);
        onProgress((i / total) * 90 + 5, `Processing ${file.name} (${i + 1}/${total})...`);

        if (toolKey === 'pdf-to-word') {
          const docxBlob = await this.convertPdfToNativeDocx(file, (p, maxP) => {
            onProgress(((i + p / maxP) / total) * 92, `Building Word layout for ${file.name} (Page ${p}/${maxP})...`);
          });
          outputs.push({ name: `${base}.docx`, blob: docxBlob });
        } else if (toolKey === 'pdf-to-txt') {
          const pagesText = await this.extractPdfPagesText(file);
          const content = pagesText.map((t, idx) => `===== Page ${idx + 1} =====\n${t}`).join('\n\n');
          outputs.push({ name: `${base}.txt`, blob: new Blob([content], { type: 'text/plain;charset=utf-8' }) });
        } else if (toolKey === 'pdf-to-rtf') {
          const pagesText = await this.extractPdfPagesText(file);
          outputs.push({ name: `${base}.rtf`, blob: new Blob([this.buildRtfFromPages(pagesText)], { type: 'application/rtf' }) });
        } else if (toolKey === 'pdf-to-excel') {
          if (!window.XLSX) throw new Error('Excel library is still loading.');
          const rowsByPage = await this.extractPdfRows(file);
          outputs.push({
            name: `${base}.xlsx`,
            bytes: this.buildXlsxFromRows(rowsByPage),
            mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          });
        } else if (toolKey === 'pdf-to-ppt') {
          outputs.push({ name: `${base}.pptx`, blob: await this.convertPdfToPptx(file) });
        } else if (toolKey === 'pdf-to-jpg' || toolKey === 'pdf-to-png') {
          const fmt = toolKey === 'pdf-to-jpg' ? 'jpeg' : 'png';
          const ext = fmt === 'jpeg' ? 'jpg' : 'png';
          const imgs = await this.renderPdfToImages(file, fmt, window.AppState.settings.exportScale || 2);
          imgs.forEach((blob, idx) => outputs.push({ name: `${base}_page_${idx + 1}.${ext}`, blob }));
        } else if (toolKey === 'word-to-pdf') {
          if (!window.mammoth) throw new Error('Word parser library is still loading.');
          const res = await window.mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
          const cleanBody = window.UI.sanitizeRichHtml(res.value || '', 'document');
          outputs.push({ name: `${base}.pdf`, bytes: await this.htmlToPdfBytes(cleanBody, 'offscreen-word'), mime: 'application/pdf' });
        } else if (toolKey === 'excel-to-pdf') {
          if (!window.XLSX) throw new Error('Excel library is still loading.');
          const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
          const htmlParts = wb.SheetNames.map((sn) => {
            const rawTableHtml = window.XLSX.utils.sheet_to_html(wb.Sheets[sn]);
            const cleanTableHtml = window.UI.sanitizeRichHtml(rawTableHtml, 'document');
            return `<h2>${window.UI.escapeHtml(sn)}</h2>${cleanTableHtml}`;
          });
          outputs.push({ name: `${base}.pdf`, bytes: await this.htmlToPdfBytes(htmlParts.join(''), 'offscreen-excel'), mime: 'application/pdf' });
        } else if (toolKey === 'ppt-to-pdf') {
          outputs.push({ name: `${base}.pdf`, bytes: await this.convertPptxToPdfBytes(file), mime: 'application/pdf' });
        } else if (toolKey === 'txt-to-pdf') {
          outputs.push({ name: `${base}.pdf`, bytes: await this.plainTextToPdfBytes(await file.text()), mime: 'application/pdf' });
        } else if (toolKey === 'rtf-to-pdf') {
          outputs.push({ name: `${base}.pdf`, bytes: await this.plainTextToPdfBytes(this.stripRtfToPlainText(await file.text())), mime: 'application/pdf' });
        } else if (toolKey === 'md-to-pdf') {
          const md = await file.text();
          const rawHtml = window.marked ? window.marked.parse(md) : `<pre>${window.UI.escapeHtml(md)}</pre>`;
          const cleanHtml = window.UI.sanitizeRichHtml(rawHtml, 'document');
          outputs.push({ name: `${base}.pdf`, bytes: await this.htmlToPdfBytes(cleanHtml, 'offscreen-md'), mime: 'application/pdf' });
        } else if (toolKey === 'compress-pdf') {
          const level = opts.compressLevel || document.getElementById('optCompressLevel')?.value || 'balanced';
          outputs.push({ name: `${base}_compressed.pdf`, bytes: await this.compressPdfFile(file, level), mime: 'application/pdf' });
        } else if (toolKey === 'crop-pages') {
          const pct = opts.cropPercent;
          const t = Math.max(0, Math.min(0.4, (pct !== undefined ? pct : parseFloat(document.getElementById('optCropTop')?.value) || 0) / 100));
          const b = Math.max(0, Math.min(0.4, (pct !== undefined ? pct : parseFloat(document.getElementById('optCropBottom')?.value) || 0) / 100));
          const l = Math.max(0, Math.min(0.4, (pct !== undefined ? pct : parseFloat(document.getElementById('optCropLeft')?.value) || 0) / 100));
          const r = Math.max(0, Math.min(0.4, (pct !== undefined ? pct : parseFloat(document.getElementById('optCropRight')?.value) || 0) / 100));
          const doc = await window.PDFLib.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
          doc.getPages().forEach((pg) => {
            const cropBox = pg.getCropBox() || pg.getMediaBox();
            const rotAngle = ((pg.getRotation()?.angle || 0) % 360 + 360) % 360;
            const vpW = rotAngle === 90 || rotAngle === 270 ? cropBox.height : cropBox.width;
            const vpH = rotAngle === 90 || rotAngle === 270 ? cropBox.width : cropBox.height;
            const wFrac = Math.max(0.1, 1 - l - r);
            const hFrac = Math.max(0.1, 1 - t - b);
            const mapped = window.PdfExporter.viewportToPdfRect(
              l * vpW,
              t * vpH,
              wFrac * vpW,
              hFrac * vpH,
              cropBox,
              rotAngle
            );
            const nw = Math.max(36, mapped.width);
            const nh = Math.max(36, mapped.height);
            pg.setCropBox(mapped.x, mapped.y, nw, nh);
            pg.setMediaBox(mapped.x, mapped.y, nw, nh);
          });
          outputs.push({ name: `${base}_cropped.pdf`, bytes: await doc.save(), mime: 'application/pdf' });
        } else if (toolKey === 'add-watermark') {
          const text = opts.watermarkText || document.getElementById('optBatchWmText')?.value?.trim() || 'CONFIDENTIAL';
          const colorHex = opts.watermarkColor || document.getElementById('optBatchWmColor')?.value || '#DC2626';
          const opacity = opts.watermarkOpacity ?? (parseFloat(document.getElementById('optBatchWmOpacity')?.value) || 0.22);
          const doc = await window.PDFLib.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
          const font = await doc.embedFont(window.PDFLib.StandardFonts.HelveticaBold);
          const c = window.UI.hexToRgb01(colorHex);
          const safeWm = window.PdfExporter.sanitizeWinAnsi(text);
          doc.getPages().forEach((pg) => {
            const cropBox = pg.getCropBox() || pg.getMediaBox();
            const rotAngle = ((pg.getRotation()?.angle || 0) % 360 + 360) % 360;
            const vpW = rotAngle === 90 || rotAngle === 270 ? cropBox.height : cropBox.width;
            const vpH = rotAngle === 90 || rotAngle === 270 ? cropBox.width : cropBox.height;
            const fSize = Math.min(64, vpW * 0.1);
            const drawLabel = window.PdfExporter.isWinAnsiSafe(safeWm) ? safeWm : 'CONFIDENTIAL';
            const tw = font.widthOfTextAtSize(drawLabel, fSize);
            const vx = Math.max(20, (vpW - tw * 0.78) / 2);
            const vy = vpH * 0.55;
            const pt = window.PdfExporter.viewportToPdfPoint(vx, vy, cropBox, rotAngle);
            pg.drawText(drawLabel, {
              x: pt.x,
              y: pt.y,
              size: fSize,
              font,
              color: window.PDFLib.rgb(c.r, c.g, c.b),
              opacity,
              rotate: window.PDFLib.degrees(rotAngle + 35)
            });
          });
          outputs.push({ name: `${base}_watermarked.pdf`, bytes: await doc.save(), mime: 'application/pdf' });
        } else if (toolKey === 'remove-watermark') {
          const term = opts.watermarkTerm || document.getElementById('optRemoveWmTerm')?.value?.trim() || '';
          outputs.push({ name: `${base}_cleaned.pdf`, bytes: await this.removeWatermarkFromPdfFile(file, term), mime: 'application/pdf' });
        }
      }

      onProgress(100, 'Packaging output...');
      return outputs;
    },

    // ========================================================================
    // NATIVE WORDPROCESSINGML PDF -> DOCX ENGINE (100% Google Docs + Word Ready)
    // Uses native <w:tbl> grids, <w:p> paragraphs, cell shading/borders, exact
    // vector text colors/fonts, and <wp:inline> cropped PNGs for logos & barcodes
    // ========================================================================
    dedupeImageRects(rects) {
      const sorted = [...rects].sort((a, b) => b.width * b.height - a.width * a.height);
      const kept = [];
      for (const r of sorted) {
        if (r.width < 6 || r.height < 6) continue;
        const area = r.width * r.height;
        const isDup = kept.some((k) => {
          const ix = Math.max(0, Math.min(k.x + k.width, r.x + r.width) - Math.max(k.x, r.x));
          const iy = Math.max(0, Math.min(k.y + k.height, r.y + r.height) - Math.max(k.y, r.y));
          return ix * iy >= area * 0.72;
        });
        if (!isDup) kept.push(r);
      }
      return kept;
    },

    isNonWhiteHex(hex) {
      if (!hex) return false;
      const c = window.UI.hexToRgb01(hex);
      return !(c.r > 0.96 && c.g > 0.96 && c.b > 0.96);
    },

    async convertPdfToNativeDocx(file, onPage = () => {}) {
      const data = new Uint8Array(await file.arrayBuffer());
      const loadingTask = window.pdfjsLib.getDocument({ data, cMapPacked: true });
      let doc = null;
      try {
        doc = await loadingTask.promise;

        const escXml = (s) =>
          String(s || '')
            .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');

        const wordFontName = (family) => {
          if (family === 'Times') return 'Times New Roman';
          if (family === 'Courier') return 'Courier New';
          return 'Calibri';
        };

        const zip = new window.JSZip();
        const rels = [];
        let relCounter = 1;
        let docPrCounter = 1;
        let bodyXml = '';
        let firstPageW = 595.28;
        let firstPageH = 841.89;

        const renderScale = Math.min(window.AppState.settings.exportScale || 2, 2.25);

      const buildInlineImgRun = (imgItem) => {
        const cx = Math.max(9525, Math.round(imgItem.width * 12700));
        const cy = Math.max(9525, Math.round(imgItem.height * 12700));
        const id = docPrCounter++;
        return `<w:r><w:drawing>
          <wp:inline distT="0" distB="0" distL="0" distR="0">
            <wp:extent cx="${cx}" cy="${cy}"/>
            <wp:effectExtent l="0" t="0" r="0" b="0"/>
            <wp:docPr id="${id}" name="${escXml(imgItem.fileName)}"/>
            <wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>
            <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
              <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                  <pic:nvPicPr><pic:cNvPr id="${id}" name="${escXml(imgItem.fileName)}"/><pic:cNvPicPr/></pic:nvPicPr>
                  <pic:blipFill><a:blip r:embed="${imgItem.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
                  <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
                </pic:pic>
              </a:graphicData>
            </a:graphic>
          </wp:inline>
        </w:drawing></w:r>`;
      };

      const buildTextRun = (b) => {
        const halfPts = Math.max(12, Math.round((b.fontSize || 10.5) * 2));
        let rawHex = (b.color || '#111111').replace('#', '').toUpperCase();
        if (rawHex.length === 3) rawHex = rawHex.split('').map((ch) => ch + ch).join('');
        const hexColor = /^[0-9A-F]{6}$/.test(rawHex) ? rawHex : '111111';
        const fName = wordFontName(b.fontFamily);
        return `<w:r>
          <w:rPr>
            <w:rFonts w:ascii="${fName}" w:hAnsi="${fName}" w:cs="${fName}"/>
            ${b.bold ? '<w:b/>' : ''}${b.italic ? '<w:i/>' : ''}
            <w:color w:val="${hexColor}"/>
            <w:sz w:val="${halfPts}"/><w:szCs w:val="${halfPts}"/>
          </w:rPr>
          <w:t xml:space="preserve">${escXml(b.text)}</w:t>
        </w:r>`;
      };

      const buildCellParagraphsXml = (items, cellAlign = 'left') => {
        if (!items.length) return '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>';

        // Sub-group items inside a cell by same baseline / line so inline icons & text sit on one line
        const sorted = [...items].sort((a, b) => (Math.abs(a.y - b.y) > 4 ? a.y - b.y : a.x - b.x));
        const lines = [];
        for (const it of sorted) {
          const prevLine = lines[lines.length - 1];
          const prev = prevLine?.[0];
          const overlapY = prev
            ? Math.min(prev.y + prev.height, it.y + it.height) - Math.max(prev.y, it.y)
            : -999;
          if (prev && overlapY >= Math.min(prev.height, it.height) * 0.45 && it.x >= prev.x + prev.width - 4) {
            prevLine.push(it);
          } else {
            lines.push([it]);
          }
        }

        return lines
          .map((lineItems, li) => {
            lineItems.sort((a, b) => a.x - b.x);
            const runsXml = lineItems
              .map((it, idx) => {
                const spacer = idx > 0 ? '<w:r><w:t xml:space="preserve"> </w:t></w:r>' : '';
                return spacer + (it.kind === 'image' ? buildInlineImgRun(it) : buildTextRun(it));
              })
              .join('');
            const spaceAfter = li < lines.length - 1 ? 45 : 20;
            return `<w:p><w:pPr><w:jc w:val="${cellAlign}"/><w:spacing w:before="0" w:after="${spaceAfter}"/></w:pPr>${runsXml}</w:p>`;
          })
          .join('');
      };

      for (let p = 1; p <= doc.numPages; p++) {
        onPage(p, doc.numPages);
        const page = await doc.getPage(p);
        const baseVp = page.getViewport({ scale: 1 });
        if (p === 1) {
          firstPageW = baseVp.width;
          firstPageH = baseVp.height;
        }

        const vp = page.getViewport({ scale: renderScale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;

        // Scan all text blocks (with exact operator-list colors) and embedded image rects
        const [blocks, opInfo] = await Promise.all([
          window.EditorCore.scanPageText(page, p, baseVp, ctx, renderScale, 1),
          window.EditorCore.inspectOperatorList(page, baseVp)
        ]);

        // Crop every detected logo, barcode, photo, and icon from the rendered page canvas
        const cleanRects = this.dedupeImageRects(opInfo.imageRects || []);
        const imageItems = [];
        for (let rIdx = 0; rIdx < cleanRects.length; rIdx++) {
          const rect = cleanRects[rIdx];
          const cx = Math.max(0, Math.floor(rect.x * renderScale));
          const cy = Math.max(0, Math.floor(rect.y * renderScale));
          const cw = Math.max(4, Math.min(canvas.width - cx, Math.ceil(rect.width * renderScale)));
          const ch = Math.max(4, Math.min(canvas.height - cy, Math.ceil(rect.height * renderScale)));

          const cropCanvas = document.createElement('canvas');
          cropCanvas.width = cw;
          cropCanvas.height = ch;
          cropCanvas.getContext('2d').drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);

          // Skip completely blank solid-white image artifacts
          const pxData = cropCanvas.getContext('2d').getImageData(0, 0, cw, ch).data;
          let hasVisual = false;
          for (let k = 0; k < pxData.length; k += 16) {
            if (pxData[k] < 248 || pxData[k + 1] < 248 || pxData[k + 2] < 248) {
              hasVisual = true;
              break;
            }
          }
          if (!hasVisual) continue;

          const fileName = `img_p${p}_${rIdx}.png`;
          const rId = `rId${relCounter++}`;
          zip.file(`word/media/${fileName}`, window.PdfExporter.dataUrlToUint8Array(cropCanvas.toDataURL('image/png')));
          rels.push({
            id: rId,
            type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
            target: `media/${fileName}`
          });

          imageItems.push({
            kind: 'image',
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rId,
            fileName
          });
        }

        const allItems = [
          ...blocks.map((b) => ({ kind: 'text', ...b })),
          ...imageItems
        ];

        // Image-only scanned PDF page fallback: embed clean full-page image inline
        if (!blocks.length && !imageItems.length) {
          const fileName = `scan_p${p}.png`;
          const rId = `rId${relCounter++}`;
          zip.file(`word/media/${fileName}`, window.PdfExporter.dataUrlToUint8Array(canvas.toDataURL('image/png')));
          canvas.width = 0;
          canvas.height = 0;
          rels.push({
            id: rId,
            type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
            target: `media/${fileName}`
          });
          const fitW = Math.max(72, baseVp.width - 72);
          const fitH = (baseVp.height / baseVp.width) * fitW;
          bodyXml += `<w:p>${buildInlineImgRun({ width: fitW, height: fitH, rId, fileName })}</w:p>`;
          if (p < doc.numPages) bodyXml += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
          continue;
        }

        canvas.width = 0;
        canvas.height = 0;

        // Group items into horizontal bands (top-to-bottom)
        allItems.sort((a, b) => (Math.abs(a.y - b.y) > 2 ? a.y - b.y : a.x - b.x));
        const bands = [];
        for (const item of allItems) {
          const itemBottom = item.y + item.height;
          let placed = false;
          if (bands.length) {
            const band = bands[bands.length - 1];
            const overlap = Math.min(band.bottom, itemBottom) - Math.max(band.top, item.y);
            if (overlap >= 3 && band.bottom - band.top < 150) {
              band.items.push(item);
              band.top = Math.min(band.top, item.y);
              band.bottom = Math.max(band.bottom, itemBottom);
              placed = true;
            }
          }
          if (!placed) {
            bands.push({ top: item.y, bottom: itemBottom, items: [item] });
          }
        }

        const contentMarginPts = 36;
        const contentWidthPts = Math.max(300, baseVp.width - contentMarginPts * 2);
        const totalTableTwips = Math.round(contentWidthPts * 20);
        let prevBandBottom = 0;

        for (const band of bands) {
          const gapBeforeTwips = prevBandBottom > 0
            ? Math.max(40, Math.min(360, Math.round((band.top - prevBandBottom) * 15)))
            : 0;
          prevBandBottom = band.bottom;

          // Cluster items in this band into horizontal columns by X interval
          const sortedX = [...band.items].sort((a, b) => a.x - b.x);
          const cols = [];
          for (const it of sortedX) {
            const prevCol = cols[cols.length - 1];
            // Items overlapping horizontally stack in the same column; side-by-side items open a new column
            if (prevCol && it.x < prevCol.right - 2) {
              prevCol.items.push(it);
              prevCol.right = Math.max(prevCol.right, it.x + it.width);
            } else {
              cols.push({ left: it.x, right: it.x + it.width, items: [it] });
            }
          }

          // Case A: Single-column band -> Native flowing Word paragraph(s) (with shading & indentation if applicable)
          if (cols.length === 1) {
            const colItems = cols[0].items;
            const firstText = colItems.find((x) => x.kind === 'text');
            const bgHex = firstText && this.isNonWhiteHex(firstText.bgColor)
              ? firstText.bgColor.replace('#', '').toUpperCase()
              : null;
            const leftIndTwips = Math.max(0, Math.round((cols[0].left - contentMarginPts) * 16));
            const align = firstText?.align || (cols[0].left > baseVp.width * 0.62 ? 'right' : 'left');

            if (bgHex) {
              // Shaded full-width banner card (like Baggage Allowance / Other Add-ons) -> clean 1-cell shaded table
              bodyXml += `<w:tbl>
                <w:tblPr>
                  <w:tblW w:w="${totalTableTwips}" w:type="dxa"/>
                  <w:tblBorders>
                    <w:top w:val="single" w:sz="4" w:space="0" w:color="E5E7EB"/>
                    <w:bottom w:val="single" w:sz="4" w:space="0" w:color="E5E7EB"/>
                    <w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
                  </w:tblBorders>
                  <w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="130" w:type="dxa"/><w:right w:w="130" w:type="dxa"/></w:tblCellMar>
                </w:tblPr>
                <w:tblGrid><w:gridCol w:w="${totalTableTwips}"/></w:tblGrid>
                <w:tr><w:tc>
                  <w:tcPr><w:tcW w:w="${totalTableTwips}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${bgHex}"/></w:tcPr>
                  ${buildCellParagraphsXml(colItems, align)}
                </w:tc></w:tr>
              </w:tbl>`;
            } else {
              const sortedLines = [...colItems].sort((a, b) => (Math.abs(a.y - b.y) > 4 ? a.y - b.y : a.x - b.x));
              sortedLines.forEach((it, idx) => {
                const runXml = it.kind === 'image' ? buildInlineImgRun(it) : buildTextRun(it);
                const before = idx === 0 ? gapBeforeTwips : 30;
                bodyXml += `<w:p>
                  <w:pPr>
                    <w:jc w:val="${align}"/>
                    <w:spacing w:before="${before}" w:after="55"/>
                    ${leftIndTwips > 80 && align === 'left' ? `<w:ind w:left="${Math.min(leftIndTwips, 2400)}"/>` : ''}
                  </w:pPr>
                  ${runXml}
                </w:p>`;
              });
            }
            continue;
          }

          // Case B: Multi-column band -> Native Word Table (<w:tbl>) with proportional column widths & shading
          const colWidthsTwips = [];
          let assignedTwips = 0;
          for (let cIdx = 0; cIdx < cols.length; cIdx++) {
            const startX = cIdx === 0 ? contentMarginPts : (cols[cIdx - 1].right + cols[cIdx].left) / 2;
            const endX = cIdx === cols.length - 1 ? baseVp.width - contentMarginPts : (cols[cIdx].right + cols[cIdx + 1].left) / 2;
            const spanRatio = Math.max(0.08, (endX - startX) / contentWidthPts);
            const wTwips = cIdx === cols.length - 1
              ? Math.max(700, totalTableTwips - assignedTwips)
              : Math.max(700, Math.round(totalTableTwips * spanRatio));
            colWidthsTwips.push(wTwips);
            assignedTwips += wTwips;
          }

          // Normalize sum exactly to totalTableTwips
          const sumW = colWidthsTwips.reduce((a, b) => a + b, 0);
          if (sumW !== totalTableTwips && colWidthsTwips.length) {
            const scaleRatio = totalTableTwips / sumW;
            let acc = 0;
            for (let k = 0; k < colWidthsTwips.length; k++) {
              colWidthsTwips[k] = k === colWidthsTwips.length - 1
                ? Math.max(400, totalTableTwips - acc)
                : Math.max(400, Math.round(colWidthsTwips[k] * scaleRatio));
              acc += colWidthsTwips[k];
            }
          }

          // Detect if this band belongs to a shaded header/data row
          const bandBgText = band.items.find((x) => x.kind === 'text' && this.isNonWhiteHex(x.bgColor));
          const bandBgHex = bandBgText ? bandBgText.bgColor.replace('#', '').toUpperCase() : null;
          const showRowBorder = cols.length >= 3 || !!bandBgHex;

          const gridColsXml = colWidthsTwips.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
          const cellsXml = cols
            .map((col, cIdx) => {
              const firstTxt = col.items.find((x) => x.kind === 'text');
              const cellBg = firstTxt && this.isNonWhiteHex(firstTxt.bgColor)
                ? firstTxt.bgColor.replace('#', '').toUpperCase()
                : bandBgHex;
              let cellAlign = 'left';
              if (cIdx === cols.length - 1 && col.left > baseVp.width * 0.58) cellAlign = 'right';
              else if (firstTxt?.align === 'center') cellAlign = 'center';

              return `<w:tc>
                <w:tcPr>
                  <w:tcW w:w="${colWidthsTwips[cIdx]}" w:type="dxa"/>
                  ${cellBg ? `<w:shd w:val="clear" w:color="auto" w:fill="${cellBg}"/>` : ''}
                  <w:vAlign w:val="center"/>
                </w:tcPr>
                ${buildCellParagraphsXml(col.items, cellAlign)}
              </w:tc>`;
            })
            .join('');

          if (gapBeforeTwips > 140) {
            bodyXml += `<w:p><w:pPr><w:spacing w:before="0" w:after="${Math.min(140, gapBeforeTwips)}"/></w:pPr></w:p>`;
          }

          bodyXml += `<w:tbl>
            <w:tblPr>
              <w:tblW w:w="${totalTableTwips}" w:type="dxa"/>
              <w:tblLayout w:type="fixed"/>
              <w:tblBorders>
                <w:top w:val="none"/>
                <w:bottom w:val="${showRowBorder ? 'single' : 'none'}" w:sz="4" w:space="0" w:color="E5E7EB"/>
                <w:left w:val="none"/><w:right w:val="none"/>
                <w:insideH w:val="none"/><w:insideV w:val="none"/>
              </w:tblBorders>
              <w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar>
            </w:tblPr>
            <w:tblGrid>${gridColsXml}</w:tblGrid>
            <w:tr>${cellsXml}</w:tr>
          </w:tbl>`;
        }

        if (p < doc.numPages) {
          bodyXml += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
        }
      }

      const pgWTwips = Math.round(firstPageW * 20);
      const pgHTwips = Math.round(firstPageH * 20);
      const marginTwips = 720; // Clean 0.5-inch page margin

      const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document
        xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
        xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
        xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
        xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
        xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
        <w:body>
          ${bodyXml}
          <w:sectPr>
            <w:pgSz w:w="${pgWTwips}" w:h="${pgHTwips}"/>
            <w:pgMar w:top="${marginTwips}" w:right="${marginTwips}" w:bottom="${marginTwips}" w:left="${marginTwips}" w:header="360" w:footer="360" w:gutter="0"/>
          </w:sectPr>
        </w:body>
      </w:document>`;

      const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:docDefaults>
          <w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault>
          <w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault>
        </w:docDefaults>
      </w:styles>`;

      const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
        ${rels.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${r.target}"/>`).join('\n')}
      </Relationships>`;

      zip.file(
        '[Content_Types].xml',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
          <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
          <Default Extension="xml" ContentType="application/xml"/>
          <Default Extension="png" ContentType="image/png"/>
          <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
          <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
        </Types>`
      );
      zip.file(
        '_rels/.rels',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
          <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
        </Relationships>`
      );
      zip.file('word/document.xml', documentXml);
      zip.file('word/styles.xml', stylesXml);
      zip.file('word/_rels/document.xml.rels', docRelsXml);

      return zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
      } finally {
        if (doc) {
          try { await doc.destroy(); } catch (_) {}
        } else if (loadingTask) {
          try { await loadingTask.destroy(); } catch (_) {}
        }
      }
    },

    // ==================== AUDITED CONVERSION HELPERS ====================
    parsePageRange(input, maxPages) {
      const set = new Set();
      for (const p of String(input || '').split(',')) {
        const trimmed = p.trim();
        if (!trimmed) continue;
        if (trimmed.includes('-')) {
          const [aStr, bStr] = trimmed.split('-');
          const a = Math.max(1, parseInt(aStr, 10) || 1);
          const b = Math.min(maxPages, parseInt(bStr, 10) || maxPages);
          for (let k = Math.min(a, b); k <= Math.max(a, b); k++) set.add(k - 1);
        } else {
          const n = parseInt(trimmed, 10);
          if (n >= 1 && n <= maxPages) set.add(n - 1);
        }
      }
      return Array.from(set).sort((a, b) => a - b);
    },

    async extractPdfPagesText(file) {
      const data = new Uint8Array(await file.arrayBuffer());
      const loadingTask = window.pdfjsLib.getDocument({ data });
      let doc = null;
      try {
        doc = await loadingTask.promise;
        const pages = [];
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const tc = await page.getTextContent();
          let lastY = null, out = '';
          for (const item of tc.items) {
            const y = item.transform?.[5];
            if (lastY !== null && Math.abs(y - lastY) > 6) out += '\n';
            else if (out && !out.endsWith(' ') && !out.endsWith('\n')) out += ' ';
            out += item.str;
            lastY = y;
          }
          pages.push(out.trim());
        }
        return pages;
      } finally {
        if (doc) {
          try { await doc.destroy(); } catch (_) {}
        } else if (loadingTask) {
          try { await loadingTask.destroy(); } catch (_) {}
        }
      }
    },

    async extractPdfRows(file) {
      const data = new Uint8Array(await file.arrayBuffer());
      const loadingTask = window.pdfjsLib.getDocument({ data });
      let doc = null;
      try {
        doc = await loadingTask.promise;
        const allSheets = [];
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const tc = await page.getTextContent();
          const linesMap = [];
          for (const item of tc.items) {
            if (!item.str.trim()) continue;
            const x = item.transform[4];
            const y = Math.round(item.transform[5] / 5) * 5;
            let row = linesMap.find((r) => Math.abs(r.y - y) <= 5);
            if (!row) { row = { y, cells: [] }; linesMap.push(row); }
            row.cells.push({ x, text: item.str.trim() });
          }
          linesMap.sort((a, b) => b.y - a.y);
          const matrix = linesMap.map((r) => r.cells.sort((a, b) => a.x - b.x).map((c) => c.text));
          allSheets.push({ name: `Page_${p}`, matrix: matrix.length ? matrix : [['(No text detected)']] });
        }
        return allSheets;
      } finally {
        if (doc) {
          try { await doc.destroy(); } catch (_) {}
        } else if (loadingTask) {
          try { await loadingTask.destroy(); } catch (_) {}
        }
      }
    },

    buildXlsxFromRows(sheets) {
      const wb = window.XLSX.utils.book_new();
      sheets.forEach((s) => {
        const ws = window.XLSX.utils.aoa_to_sheet(s.matrix);
        window.XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
      });
      return new Uint8Array(window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
    },

    buildRtfFromPages(pagesText) {
      const escRtf = (s) => {
        const str = String(s || '');
        let out = '';
        for (let i = 0; i < str.length; i++) {
          const ch = str[i];
          const code = str.charCodeAt(i);
          if (ch === '\\') out += '\\\\';
          else if (ch === '{') out += '\\{';
          else if (ch === '}') out += '\\}';
          else if (ch === '\n') out += '\\par\n';
          else if (code > 127) out += `\\u${code > 32767 ? code - 65536 : code}?`;
          else out += ch;
        }
        return out;
      };
      return `{\\rtf1\\ansi\\ansicpg1252\\uc1\\deff0{\\fonttbl{\\f0 Helvetica;}}\\f0\\fs22 ${pagesText.map(escRtf).join('\\page\n')}}`;
    },

    stripRtfToPlainText(rtf) {
      const str = String(rtf || '');
      const skipGroups = new Set([
        'fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object',
        'header', 'footer', 'headerl', 'headerr', 'headerf',
        'footerl', 'footerr', 'footerf', 'footnote', 'fldinst', 'themedata',
        'colorschememapping', 'datastore', 'latentstyles'
      ]);
      const stack = [];
      let out = '';
      let i = 0;

      const isSkipping = () => stack.some((s) => s.skip);

      while (i < str.length) {
        const ch = str[i];
        if (ch === '{') {
          let j = i + 1;
          while (j < str.length && (str[j] === ' ' || str[j] === '\r' || str[j] === '\n')) j++;
          let skip = false;
          if (str.slice(j, j + 2) === '\\*') {
            skip = true;
          } else if (str[j] === '\\') {
            const m = str.slice(j + 1, j + 32).match(/^([a-z]+)/i);
            if (m && skipGroups.has(m[1].toLowerCase())) skip = true;
          }
          stack.push({ skip, uc: stack.length ? stack[stack.length - 1].uc : 1 });
          i++;
          continue;
        }
        if (ch === '}') {
          stack.pop();
          i++;
          continue;
        }
        if (isSkipping()) {
          i++;
          continue;
        }
        if (ch === '\\') {
          const next = str[i + 1];
          if (next === '\\' || next === '{' || next === '}') {
            out += next;
            i += 2;
            continue;
          }
          if (next === "'") {
            const hex = str.slice(i + 2, i + 4);
            if (/^[0-9a-fA-F]{2}$/.test(hex)) {
              out += String.fromCharCode(parseInt(hex, 16));
              i += 4;
              continue;
            }
          }
          if (next === '~') { out += ' '; i += 2; continue; }
          if (next === '-') { i += 2; continue; }
          if (next === '\r' || next === '\n') { out += '\n'; i += 2; continue; }

          const ctrl = str.slice(i + 1, i + 40).match(/^([a-z]+)(-?\d+)? ?/i);
          if (ctrl) {
            const word = ctrl[1].toLowerCase();
            const param = ctrl[2] ? parseInt(ctrl[2], 10) : null;
            i += 1 + ctrl[0].length;
            if (word === 'par' || word === 'line') out += '\n';
            else if (word === 'tab') out += '\t';
            else if (word === 'page') out += '\n\n';
            else if (word === 'uc' && param !== null && stack.length) stack[stack.length - 1].uc = param;
            else if (word === 'u' && param !== null) {
              out += String.fromCharCode(param < 0 ? param + 65536 : param);
              const ucCount = stack.length ? stack[stack.length - 1].uc : 1;
              let skipped = 0;
              while (skipped < ucCount && i < str.length && str[i] !== '{' && str[i] !== '}') {
                i++;
                skipped++;
              }
            }
            continue;
          }
          i += 2;
          continue;
        }
        if (ch !== '\r' && ch !== '\n') {
          out += ch;
        }
        i++;
      }

      return out.replace(/\n{3,}/g, '\n\n').trim();
    },

    async renderPdfToImages(file, format = 'jpeg', scale = 2) {
      const data = new Uint8Array(await file.arrayBuffer());
      const loadingTask = window.pdfjsLib.getDocument({ data });
      let doc = null;
      try {
        doc = await loadingTask.promise;
        const blobs = [];
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const vp = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(vp.width);
          canvas.height = Math.floor(vp.height);
          const ctx = canvas.getContext('2d');
          // Always fill crisp white background so JPG exports never render transparent regions as black
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          const mime = format === 'png' ? 'image/png' : 'image/jpeg';
          blobs.push(await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.92)));
          canvas.width = 0;
          canvas.height = 0;
        }
        return blobs;
      } finally {
        if (doc) {
          try { await doc.destroy(); } catch (_) {}
        } else if (loadingTask) {
          try { await loadingTask.destroy(); } catch (_) {}
        }
      }
    },

    async convertPdfToPptx(file) {
      if (!window.PptxGenJS) throw new Error('PowerPoint generator library is not loaded.');
      const data = new Uint8Array(await file.arrayBuffer());
      const loadingTask = window.pdfjsLib.getDocument({ data });
      let doc = null;
      try {
        doc = await loadingTask.promise;
        const pptx = new window.PptxGenJS();
        pptx.layout = 'LAYOUT_16x9';
        const slideW = 10, slideH = 5.625;

        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const vp = page.getViewport({ scale: 1.8 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(vp.width);
          canvas.height = Math.floor(vp.height);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;

          // Fit image cleanly centered without stretching portrait pages
          const imgAspect = canvas.width / canvas.height;
          const slideAspect = slideW / slideH;
          let drawW = slideW, drawH = slideH;
          if (imgAspect > slideAspect) drawH = slideW / imgAspect;
          else drawW = slideH * imgAspect;
          const offsetX = (slideW - drawW) / 2;
          const offsetY = (slideH - drawH) / 2;

          const slide = pptx.addSlide();
          slide.addImage({
            data: canvas.toDataURL('image/png'),
            x: offsetX,
            y: offsetY,
            w: drawW,
            h: drawH
          });
          canvas.width = 0;
          canvas.height = 0;
        }
        return pptx.write({ outputType: 'blob' });
      } finally {
        if (doc) {
          try { await doc.destroy(); } catch (_) {}
        } else if (loadingTask) {
          try { await loadingTask.destroy(); } catch (_) {}
        }
      }
    },

    async convertPptxToPdfBytes(file) {
      const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
      const slideNames = Object.keys(zip.files)
        .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
        .sort((a, b) => parseInt(a.match(/\d+/)?.[0] || '0', 10) - parseInt(b.match(/\d+/)?.[0] || '0', 10));

      if (!slideNames.length) throw new Error('No slides found inside the .pptx presentation.');

      const pdfDoc = await window.PDFLib.PDFDocument.create();
      const fontBold = await pdfDoc.embedFont(window.PDFLib.StandardFonts.HelveticaBold);
      const fontReg = await pdfDoc.embedFont(window.PDFLib.StandardFonts.Helvetica);

      for (let i = 0; i < slideNames.length; i++) {
        const xml = await zip.files[slideNames[i]].async('string');
        const dom = new DOMParser().parseFromString(xml, 'application/xml');
        const nsNodes = Array.from(dom.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main', 't'));
        const textNodes = nsNodes.length ? nsNodes : Array.from(dom.getElementsByTagName('a:t'));
        const texts = textNodes.map((n) => (n.textContent || '').trim()).filter(Boolean);

        const page = pdfDoc.addPage([960, 540]);
        page.drawRectangle({ x: 0, y: 500, width: 960, height: 40, color: window.PDFLib.rgb(0.08, 0.08, 0.09) });
        page.drawText(`Slide ${i + 1}`, { x: 36, y: 514, size: 13, font: fontBold, color: window.PDFLib.rgb(1, 1, 1) });

        let cursorY = 460;
        for (let idx = 0; idx < texts.length; idx++) {
          const line = texts[idx];
          const isTitle = idx === 0;
          const size = isTitle ? 24 : 15;
          const font = isTitle ? fontBold : fontReg;
          const safe = window.PdfExporter.sanitizeWinAnsi(line);

          if (window.PdfExporter.isWinAnsiSafe(safe)) {
            for (const wLine of this.wrapText(safe, 860, font, size)) {
              if (cursorY < 40) break;
              page.drawText(wLine, { x: 48, y: cursorY, size, font, color: window.PDFLib.rgb(0.08, 0.08, 0.1) });
              cursorY -= size * 1.45;
            }
          } else if (cursorY >= 40) {
            const png = window.PdfExporter.renderUnicodeTextToPngBytes(line, { fontSize: size, bold: isTitle, color: '#141418' });
            const img = await pdfDoc.embedPng(png.bytes);
            const w = Math.min(860, png.widthPts);
            const h = (png.heightPts / png.widthPts) * w;
            page.drawImage(img, { x: 48, y: cursorY - h + size, width: w, height: h });
            cursorY -= h + 8;
          }
          cursorY -= 8;
        }
      }
      return pdfDoc.save();
    },

    async plainTextToPdfBytes(text) {
      const pdfDoc = await window.PDFLib.PDFDocument.create();
      const font = await pdfDoc.embedFont(window.PDFLib.StandardFonts.Helvetica);
      const pageW = 595.28, pageH = 841.89, margin = 48, fontSize = 11.5, lineH = 16.5;
      const maxW = pageW - margin * 2;

      let page = pdfDoc.addPage([pageW, pageH]);
      let y = pageH - margin;

      for (const rl of String(text || '').replace(/\r\n/g, '\n').split('\n')) {
        if (!rl.trim()) {
          y -= lineH;
          if (y < margin) { page = pdfDoc.addPage([pageW, pageH]); y = pageH - margin; }
          continue;
        }
        const safe = window.PdfExporter.sanitizeWinAnsi(rl);
        if (window.PdfExporter.isWinAnsiSafe(safe)) {
          for (const line of this.wrapText(safe, maxW, font, fontSize)) {
            if (y < margin) { page = pdfDoc.addPage([pageW, pageH]); y = pageH - margin; }
            page.drawText(line, { x: margin, y, size: fontSize, font, color: window.PDFLib.rgb(0.07, 0.07, 0.08) });
            y -= lineH;
          }
        } else {
          if (y < margin + fontSize) { page = pdfDoc.addPage([pageW, pageH]); y = pageH - margin; }
          const png = window.PdfExporter.renderUnicodeTextToPngBytes(rl, { fontSize, color: '#111114' });
          const img = await pdfDoc.embedPng(png.bytes);
          const drawW = Math.min(maxW, png.widthPts);
          const drawH = (png.heightPts / png.widthPts) * drawW;
          page.drawImage(img, { x: margin, y: y - drawH + fontSize, width: drawW, height: drawH });
          y -= drawH + 4;
        }
      }
      return pdfDoc.save();
    },

    wrapText(text, maxWidth, font, fontSize) {
      const lines = [];
      let current = '';
      for (const w of String(text || '').split(/\s+/)) {
        if (!w) continue;
        const test = current ? `${current} ${w}` : w;
        if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
          current = test;
          continue;
        }
        if (current) {
          lines.push(current);
          current = '';
        }
        if (font.widthOfTextAtSize(w, fontSize) <= maxWidth) {
          current = w;
        } else {
          let chunk = '';
          for (const ch of w) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      }
      if (current) lines.push(current);
      return lines;
    },

    async htmlToPdfBytes(html, modeClass = 'offscreen-word') {
      const host = document.getElementById('offscreenRenderHost');
      const safeHtml = window.UI?.sanitizeRichHtml
        ? window.UI.sanitizeRichHtml(html || '', 'document')
        : window.UI.escapeHtml(html || '');
      let canvas = null;
      let pageW = 595.28;
      let pageH = 841.89;

      try {
        if (modeClass) host.classList.add(modeClass);
        host.style.width = '794px';
        host.innerHTML = safeHtml;

        const measuredWidth = Math.max(794, host.scrollWidth || 794);
        const isWide = measuredWidth > 794;
        if (isWide) {
          pageW = 841.89;
          pageH = 595.28;
          host.style.width = `${Math.max(1123, measuredWidth)}px`;
        }
        const captureW = Math.max(isWide ? 1123 : 794, host.scrollWidth || 794);
        const captureH = Math.max(100, host.scrollHeight || 100);

        canvas = await window.html2canvas(host, {
          scale: captureW > 1400 || captureH > 6000 ? 1.5 : 2,
          width: captureW,
          height: captureH,
          windowWidth: captureW,
          backgroundColor: '#ffffff',
          useCORS: false,
          allowTaint: false,
          logging: false
        });
      } finally {
        host.innerHTML = '';
        host.style.width = '';
        if (modeClass) host.classList.remove(modeClass);
      }

      const pdfDoc = await window.PDFLib.PDFDocument.create();
      const sliceHeightPx = Math.floor((canvas.width / pageW) * pageH);
      let yOffset = 0;

      while (yOffset < canvas.height) {
        const sliceH = Math.min(sliceHeightPx, canvas.height - yOffset);
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = sliceH;
        const sCtx = sliceCanvas.getContext('2d');
        sCtx.fillStyle = '#ffffff';
        sCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        sCtx.drawImage(canvas, 0, yOffset, canvas.width, sliceH, 0, 0, canvas.width, sliceH);

        const img = await pdfDoc.embedPng(window.PdfExporter.dataUrlToUint8Array(sliceCanvas.toDataURL('image/png')));
        const drawH = (sliceH / canvas.width) * pageW;
        const page = pdfDoc.addPage([pageW, pageH]);
        page.drawImage(img, { x: 0, y: pageH - drawH, width: pageW, height: drawH });
        yOffset += sliceHeightPx;
      }
      return pdfDoc.save();
    },

    async appendImageFileAsPage(pdfDoc, file) {
      const dataUrl = await window.EditorTools.readFileAsDataUrl(file);
      const img = await window.PdfExporter.embedDataUrlImage(pdfDoc, dataUrl);
      const page = pdfDoc.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    },

    async compressPdfFile(file, level = 'balanced') {
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      if (level === 'lossless') {
        const doc = await window.PDFLib.PDFDocument.load(rawBytes, { ignoreEncryption: true });
        doc.setCreator('');
        doc.setProducer('PDF Editor Studio');
        return doc.save({ useObjectStreams: true });
      }
      const scale = level === 'maximum' ? 1.15 : 1.5;
      const quality = level === 'maximum' ? 0.55 : 0.75;
      const loadingTask = window.pdfjsLib.getDocument({ data: rawBytes.slice(0) });
      let srcDoc = null;
      try {
        srcDoc = await loadingTask.promise;
        const outDoc = await window.PDFLib.PDFDocument.create();

        for (let p = 1; p <= srcDoc.numPages; p++) {
          const page = await srcDoc.getPage(p);
          const vp1 = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(vp.width);
          canvas.height = Math.floor(vp.height);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          const img = await outDoc.embedJpg(window.PdfExporter.dataUrlToUint8Array(canvas.toDataURL('image/jpeg', quality)));
          canvas.width = 0;
          canvas.height = 0;
          const outPage = outDoc.addPage([vp1.width, vp1.height]);
          outPage.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
        }
        return outDoc.save({ useObjectStreams: true });
      } finally {
        if (srcDoc) {
          try { await srcDoc.destroy(); } catch (_) {}
        } else if (loadingTask) {
          try { await loadingTask.destroy(); } catch (_) {}
        }
      }
    },

    async removeWatermarkFromPdfFile(file, customTerm = '') {
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      const loadingTask = window.pdfjsLib.getDocument({ data: rawBytes.slice(0) });
      let jsDoc = null;
      try {
        jsDoc = await loadingTask.promise;
        const libDoc = await window.PDFLib.PDFDocument.load(rawBytes, { ignoreEncryption: true });
        const wmRegex = customTerm
          ? new RegExp(customTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
          : /\b(confidential|draft|sample|watermark|do not copy|preview|internal only)\b/i;

        for (let p = 1; p <= jsDoc.numPages; p++) {
          const page = await jsDoc.getPage(p);
          const vp = page.getViewport({ scale: 1 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(vp.width);
          canvas.height = Math.floor(vp.height);
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;

          const blocks = await window.EditorCore.scanPageText(page, p, vp, ctx, 1, 1);
          const libPage = libDoc.getPage(p - 1);
          const cropBox = libPage.getCropBox() || libPage.getMediaBox();
          const rotAngle = ((libPage.getRotation()?.angle || 0) % 360 + 360) % 360;

          for (const b of blocks) {
            if (!b.text || !wmRegex.test(b.text)) continue;
            const bg = window.UI.hexToRgb01(b.bgColor || '#FFFFFF');
            const rect = window.PdfExporter.viewportToPdfRect(
              Math.max(0, b.x - 2),
              Math.max(0, b.y - 2),
              b.width + 4,
              b.height + 4,
              cropBox,
              rotAngle
            );
            libPage.drawRectangle({
              x: rect.x,
              y: rect.y,
              width: rect.width,
              height: rect.height,
              color: window.PDFLib.rgb(bg.r, bg.g, bg.b)
            });
          }
        }
        return libDoc.save({ useObjectStreams: true });
      } finally {
        if (jsDoc) {
          try { await jsDoc.destroy(); } catch (_) {}
        } else if (loadingTask) {
          try { await loadingTask.destroy(); } catch (_) {}
        }
      }
    }
  };

  window.Converters = Converters;
})();

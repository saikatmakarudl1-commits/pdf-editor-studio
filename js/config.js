/* ==========================================================================
   PDF Editor Studio v3.1 — Core Config, State, Sanitization, AssetStore & Vault
   ========================================================================== */

(function () {
  'use strict';

  function readStorage(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (_) {
      return fallback;
    }
  }

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  window.AppState = {
    view: 'files',
    docId: null,
    fileName: 'Untitled.pdf',
    fileSize: 0,
    pdfBytes: null,
    pdfJsDoc: null,
    numPages: 0,
    currentPage: 1,
    zoom: 1.0,
    pageViewports: {},
    scannedTextByPage: {},
    docCanvasByPage: {},   // pageNum -> { html, fontFamily, fontSize, color, align } for direct Word-like typing on blank pages
    objectsByPage: {},
    watermarks: [],
    activeTool: 'edit-text',
    activeSide: 'edit',
    selectedObjId: null,
    selectedTextBlockId: null,
    undoStack: [],
    redoStack: [],
    maxHistory: 50,
    structuralUndoStack: [],
    maxStructuralHistory: 5,
    dirty: false,
    cropActive: false,
    deferredInstallPrompt: null,
    settings: {
      theme: readStorage('pdfstudio_theme', 'light'),
      exportScale: parseFloat(readStorage('pdfstudio_export_scale', '2')) || 2,
      showTextBoxes: readStorage('pdfstudio_show_boxes', 'true') !== 'false',
      geminiKey: readStorage('pdfstudio_gemini_key', ''),
      geminiModel: readStorage('pdfstudio_gemini_model', 'gemini-2.5-flash') || 'gemini-2.5-flash'
    }
  };

  // In-memory store for large Base64 data URLs so Undo/Redo snapshots only hold short assetId keys
  window.AssetStore = {
    _byId: new Map(),
    _byDataUrl: new Map(),
    _seq: 1,

    put(dataUrl) {
      if (!dataUrl || typeof dataUrl !== 'string') return null;
      const existing = this._byDataUrl.get(dataUrl);
      if (existing) return existing;
      const id = `asset_${Date.now().toString(36)}_${this._seq++}`;
      this._byId.set(id, dataUrl);
      this._byDataUrl.set(dataUrl, id);
      return id;
    },

    get(assetId) {
      if (!assetId) return null;
      return this._byId.get(assetId) || null;
    },

    resolve(item) {
      if (!item) return null;
      if (item.assetId) {
        const stored = this.get(item.assetId);
        if (stored) return stored;
      }
      return item.dataUrl || null;
    },

    clear() {
      this._byId.clear();
      this._byDataUrl.clear();
    }
  };

  window.UI = {
    uid(prefix = 'id') {
      return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    },

    refreshIcons() {
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    },

    toast(message, type = 'success', duration = 3800) {
      const container = document.getElementById('toastContainer');
      if (!container) return;
      const el = document.createElement('div');
      el.className = `toast ${type}`;
      el.textContent = message;
      container.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateX(16px)';
        el.style.transition = 'opacity 0.2s, transform 0.2s';
        setTimeout(() => el.remove(), 220);
      }, duration);
    },

    showLoader(text = 'Processing PDF...') {
      const loader = document.getElementById('globalLoader');
      const label = document.getElementById('globalLoaderText');
      if (label) label.textContent = text;
      if (loader) loader.classList.remove('hidden');
    },

    hideLoader() {
      const loader = document.getElementById('globalLoader');
      if (loader) loader.classList.add('hidden');
    },

    formatBytes(bytes) {
      if (!bytes || bytes <= 0) return '0 B';
      const units = ['B', 'KB', 'MB', 'GB'];
      const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
      return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
    },

    ensurePdfExtension(name) {
      const clean = (name || 'Untitled').trim().replace(/[<>:"/\\|?*]+/g, '_');
      return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
    },

    stripExtension(name) {
      return (name || 'document').replace(/\.[^/.]+$/, '');
    },

    downloadBlob(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 1500);
    },

    hexToRgb01(hex) {
      const h = (hex || '#111111').replace('#', '');
      const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
      const num = parseInt(full, 16) || 0;
      return {
        r: ((num >> 16) & 255) / 255,
        g: ((num >> 8) & 255) / 255,
        b: (num & 255) / 255
      };
    },

    rgbToHex(r, g, b) {
      const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
      return (
        '#' +
        [clamp(r), clamp(g), clamp(b)]
          .map((x) => x.toString(16).padStart(2, '0'))
          .join('')
      );
    },

    escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    sanitizeRichHtml(html) {
      if (html === null || html === undefined || html === '') return '';
      const str = String(html);
      const ALLOWED_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'br', 'div', 'p', 'span', 'font']);
      const DROP_TAGS = new Set([
        'script', 'style', 'iframe', 'object', 'embed', 'noscript',
        'template', 'svg', 'math', 'meta', 'link', 'base', 'textarea', 'title'
      ]);
      const ALLOWED_CSS = ['font-weight', 'font-style', 'color', 'font-size', 'font-family', 'text-align'];
      const UNSAFE_CSS = /url\s*\(|expression\s*\(|javascript:|@import|[<>]/i;

      const parsed = new DOMParser().parseFromString(str, 'text/html');
      const cleanRoot = document.createElement('div');

      const walk = (srcNode, destParent) => {
        for (const child of srcNode.childNodes) {
          if (child.nodeType === 3) {
            destParent.appendChild(document.createTextNode(child.nodeValue || ''));
            continue;
          }
          if (child.nodeType !== 1) continue;

          const tag = child.tagName.toLowerCase();
          if (DROP_TAGS.has(tag)) continue;

          if (!ALLOWED_TAGS.has(tag)) {
            walk(child, destParent);
            continue;
          }

          const cleanEl = document.createElement(tag);
          if (tag === 'br') {
            destParent.appendChild(cleanEl);
            continue;
          }

          if (child.style) {
            for (const prop of ALLOWED_CSS) {
              const val = child.style.getPropertyValue(prop);
              if (val && !UNSAFE_CSS.test(val)) {
                cleanEl.style.setProperty(prop, val);
              }
            }
          }

          if (child.hasAttribute('data-pdf-font-size')) {
            const parsedSize = parseFloat(child.getAttribute('data-pdf-font-size'));
            if (Number.isFinite(parsedSize) && parsedSize >= 1 && parsedSize <= 500) {
              cleanEl.setAttribute('data-pdf-font-size', String(parsedSize));
            }
          }

          if (child.hasAttribute('data-pdf-font-family')) {
            const fam = String(child.getAttribute('data-pdf-font-family') || '').trim();
            if (fam && /^[A-Za-z0-9 _-]+$/.test(fam)) {
              cleanEl.setAttribute('data-pdf-font-family', fam);
            }
          }

          if (tag === 'font') {
            const c = (child.getAttribute('color') || '').trim();
            if (c && /^#[0-9a-fA-F]{3,8}$|^(?:rgb|hsl)a?\(\s*[0-9.,%\s]+\)$|^[a-zA-Z]{3,24}$/.test(c)) {
              cleanEl.setAttribute('color', c);
            }
            const f = (child.getAttribute('face') || '').trim();
            if (f && !/[<>;"']/.test(f)) {
              cleanEl.setAttribute('face', f);
            }
          }

          walk(child, cleanEl);
          destParent.appendChild(cleanEl);
        }
      };

      walk(parsed.body, cleanRoot);
      return cleanRoot.innerHTML;
    }
  };

  window.Validator = {
    async readHeader(file, length = 16) {
      const slice = file.slice(0, length);
      return new Uint8Array(await slice.arrayBuffer());
    },

    startsWithBytes(bytes, sig) {
      if (bytes.length < sig.length) return false;
      for (let i = 0; i < sig.length; i++) {
        if (bytes[i] !== sig[i]) return false;
      }
      return true;
    },

    async validateFile(file, expectedType) {
      if (!file || !(file instanceof File)) {
        return { valid: false, error: 'No valid file object received.' };
      }
      if (file.size === 0) {
        return { valid: false, error: `"${file.name}" is empty (0 bytes) and cannot be processed.` };
      }

      const name = file.name.toLowerCase();
      const ext = name.includes('.') ? name.split('.').pop() : '';
      const header = await this.readHeader(file, 16);
      const headerAscii = new TextDecoder('ascii', { fatal: false }).decode(header);

      if (expectedType === 'any') return { valid: true };

      if (expectedType === 'pdf') {
        if (ext !== 'pdf' && file.type !== 'application/pdf') {
          return { valid: false, error: `Invalid file "${file.name}". Only valid .PDF documents are allowed.` };
        }
        const probe = await this.readHeader(file, Math.min(1024, file.size));
        const probeStr = new TextDecoder('ascii', { fatal: false }).decode(probe);
        if (!probeStr.includes('%PDF-')) {
          return { valid: false, error: `"${file.name}" failed PDF header verification. File may be corrupted.` };
        }
        return { valid: true };
      }

      if (expectedType === 'word') {
        if (ext !== 'docx' || !this.startsWithBytes(header, [0x50, 0x4b, 0x03, 0x04])) {
          return { valid: false, error: `Invalid file "${file.name}". Please upload a valid Word (.docx) document.` };
        }
        return { valid: true };
      }

      if (expectedType === 'excel') {
        if (!['xlsx', 'xls', 'csv'].includes(ext)) {
          return { valid: false, error: `Invalid file "${file.name}". Allowed: .xlsx, .xls, .csv.` };
        }
        if (ext === 'xlsx' && !this.startsWithBytes(header, [0x50, 0x4b, 0x03, 0x04])) {
          return { valid: false, error: `"${file.name}" has an invalid .xlsx signature.` };
        }
        return { valid: true };
      }

      if (expectedType === 'ppt') {
        if (ext !== 'pptx' || !this.startsWithBytes(header, [0x50, 0x4b, 0x03, 0x04])) {
          return { valid: false, error: `Invalid file "${file.name}". Please upload a valid PowerPoint (.pptx) file.` };
        }
        return { valid: true };
      }

      if (expectedType === 'txt') {
        if (!['txt', 'log', 'text'].includes(ext) || header.includes(0x00)) {
          return { valid: false, error: `Invalid file "${file.name}". Please upload a valid .txt file.` };
        }
        return { valid: true };
      }

      if (expectedType === 'rtf') {
        if (ext !== 'rtf' || !headerAscii.trimStart().startsWith('{\\rtf')) {
          return { valid: false, error: `Invalid file "${file.name}". Please upload a valid .rtf file.` };
        }
        return { valid: true };
      }

      if (expectedType === 'md') {
        if (!['md', 'markdown'].includes(ext) || header.includes(0x00)) {
          return { valid: false, error: `Invalid file "${file.name}". Please upload a valid .md Markdown file.` };
        }
        return { valid: true };
      }

      if (expectedType === 'image') {
        const isPng = this.startsWithBytes(header, [0x89, 0x50, 0x4e, 0x47]);
        const isJpg = this.startsWithBytes(header, [0xff, 0xd8, 0xff]);
        const isWebp = headerAscii.startsWith('RIFF') && headerAscii.includes('WEBP');
        const isGif = headerAscii.startsWith('GIF8');
        const isBmp = headerAscii.startsWith('BM');
        if (!['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(ext) || !(isPng || isJpg || isWebp || isGif || isBmp)) {
          return { valid: false, error: `Invalid image "${file.name}". Upload a valid JPG, PNG, WebP, GIF, or BMP.` };
        }
        return { valid: true };
      }

      return { valid: true };
    }
  };

  window.LocalVault = {
    dbName: 'PDFEditorStudioDB',
    storeName: 'documents',
    db: null,

    async open() {
      if (this.db) return this.db;
      return new Promise((resolve, reject) => {
        const req = indexedDB.open(this.dbName, 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(this.storeName)) {
            const store = db.createObjectStore(this.storeName, { keyPath: 'id' });
            store.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
        };
        req.onsuccess = (e) => { this.db = e.target.result; resolve(this.db); };
        req.onerror = (e) => reject(e.target.error);
      });
    },

    async saveDoc({ id, name, bytes, pages, isSaved = true }) {
      const db = await this.open();
      const record = {
        id: id || window.UI.uid('doc'),
        name: window.UI.ensurePdfExtension(name),
        bytes: bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes),
        size: bytes.byteLength,
        pages: pages || 1,
        isSaved,
        updatedAt: Date.now()
      };
      return new Promise((resolve, reject) => {
        const tx = db.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).put(record);
        tx.oncomplete = () => resolve(record);
        tx.onerror = (e) => reject(e.target.error);
      });
    },

    async getAll() {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(this.storeName, 'readonly');
        const req = tx.objectStore(this.storeName).getAll();
        req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.updatedAt - a.updatedAt));
        req.onerror = (e) => reject(e.target.error);
      });
    },

    async getById(id) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(this.storeName, 'readonly');
        const req = tx.objectStore(this.storeName).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = (e) => reject(e.target.error);
      });
    },

    async deleteById(id) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = (e) => reject(e.target.error);
      });
    },

    async clearAll() {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = (e) => reject(e.target.error);
      });
    }
  };

  window.HistoryManager = {
    compactAssetItem(item) {
      if (!item || typeof item !== 'object') return item;
      const copy = { ...item };
      if (copy.dataUrl) {
        if (!copy.assetId) copy.assetId = window.AssetStore.put(copy.dataUrl);
        delete copy.dataUrl;
      }
      return copy;
    },

    captureSnapshot() {
      const compactObjects = {};
      for (const [pageKey, list] of Object.entries(window.AppState.objectsByPage || {})) {
        compactObjects[pageKey] = Array.isArray(list)
          ? list.map((obj) => this.compactAssetItem(obj))
          : [];
      }
      const compactWatermarks = Array.isArray(window.AppState.watermarks)
        ? window.AppState.watermarks.map((wm) => this.compactAssetItem(wm))
        : [];

      return JSON.stringify({
        scannedTextByPage: window.AppState.scannedTextByPage,
        docCanvasByPage: window.AppState.docCanvasByPage,
        objectsByPage: compactObjects,
        watermarks: compactWatermarks,
        fileName: window.AppState.fileName
      });
    },

    push() {
      const snap = this.captureSnapshot();
      const stack = window.AppState.undoStack;
      if (stack.length && stack[stack.length - 1] === snap) return;
      stack.push(snap);
      if (stack.length > window.AppState.maxHistory) stack.shift();
      window.AppState.redoStack = [];
      window.AppState.dirty = true;
      this.syncButtons();
    },

    undo() {
      const { undoStack, redoStack, structuralUndoStack } = window.AppState;
      if (undoStack.length <= 1) {
        if (structuralUndoStack && structuralUndoStack.length > 0 && window.EditorTools?.undoPdfStructure) {
          window.EditorTools.undoPdfStructure();
        }
        return;
      }
      redoStack.push(undoStack.pop());
      this.applySnapshot(undoStack[undoStack.length - 1]);
      this.syncButtons();
      window.UI.toast('Undid last action', 'info', 1500);
    },

    redo() {
      const { undoStack, redoStack } = window.AppState;
      if (!redoStack.length) return;
      const next = redoStack.pop();
      undoStack.push(next);
      this.applySnapshot(next);
      this.syncButtons();
      window.UI.toast('Redid action', 'info', 1500);
    },

    applySnapshot(jsonStr, skipRender = false) {
      try {
        const data = JSON.parse(jsonStr);
        const scanned = data.scannedTextByPage || {};
        for (const blocks of Object.values(scanned)) {
          if (!Array.isArray(blocks)) continue;
          for (const b of blocks) {
            if (b && b.html !== undefined) b.html = window.UI.sanitizeRichHtml(b.html);
          }
        }

        const docCanvas = data.docCanvasByPage || {};
        for (const docData of Object.values(docCanvas)) {
          if (docData && docData.html !== undefined) {
            docData.html = window.UI.sanitizeRichHtml(docData.html);
          }
        }

        const objs = data.objectsByPage || {};
        for (const list of Object.values(objs)) {
          if (!Array.isArray(list)) continue;
          for (const obj of list) {
            if (!obj) continue;
            if (obj.html !== undefined) obj.html = window.UI.sanitizeRichHtml(obj.html);
            if (obj.dataUrl && !obj.assetId) {
              obj.assetId = window.AssetStore.put(obj.dataUrl);
              delete obj.dataUrl;
            }
          }
        }

        const wms = Array.isArray(data.watermarks) ? data.watermarks : [];
        for (const wm of wms) {
          if (wm && wm.dataUrl && !wm.assetId) {
            wm.assetId = window.AssetStore.put(wm.dataUrl);
            delete wm.dataUrl;
          }
        }

        window.AppState.scannedTextByPage = scanned;
        window.AppState.docCanvasByPage = docCanvas;
        window.AppState.objectsByPage = objs;
        window.AppState.watermarks = wms;
        if (data.fileName) {
          window.AppState.fileName = data.fileName;
          const inp = document.getElementById('docNameInput');
          if (inp) inp.value = data.fileName;
        }
        window.AppState.selectedObjId = null;
        window.AppState.selectedTextBlockId = null;
        document.getElementById('btnDeleteSelected')?.classList.add('hidden');
        if (!skipRender && window.EditorCore) {
          window.EditorCore.renderBlankDocLayer(window.AppState.currentPage);
          window.EditorCore.renderTextScanLayer(window.AppState.currentPage);
          window.EditorCore.renderObjectsLayer(window.AppState.currentPage);
        }
      } catch (err) {
        console.error('History restore error:', err);
      }
    },

    reset() {
      window.AppState.undoStack = [this.captureSnapshot()];
      window.AppState.redoStack = [];
      this.syncButtons();
    },

    syncButtons() {
      const btnUndo = document.getElementById('btnUndo');
      const btnRedo = document.getElementById('btnRedo');
      const hasStruct = (window.AppState.structuralUndoStack?.length || 0) > 0;
      if (btnUndo) btnUndo.disabled = window.AppState.undoStack.length <= 1 && !hasStruct;
      if (btnRedo) btnRedo.disabled = window.AppState.redoStack.length === 0;
    }
  };
})();

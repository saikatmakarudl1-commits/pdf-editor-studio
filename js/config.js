/* ==========================================================================
   PDF Editor Studio v2.1 — Core Config, State, File Validation & Offline Vault
   ========================================================================== */

(function () {
  'use strict';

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
    dirty: false,
    cropActive: false,
    deferredInstallPrompt: null,
    settings: {
      theme: localStorage.getItem('pdfstudio_theme') || 'light',
      exportScale: parseFloat(localStorage.getItem('pdfstudio_export_scale') || '2'),
      showTextBoxes: localStorage.getItem('pdfstudio_show_boxes') !== 'false',
      geminiKey: localStorage.getItem('pdfstudio_gemini_key') || ''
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
    captureSnapshot() {
      return JSON.stringify({
        scannedTextByPage: window.AppState.scannedTextByPage,
        docCanvasByPage: window.AppState.docCanvasByPage,
        objectsByPage: window.AppState.objectsByPage,
        watermarks: window.AppState.watermarks,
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
      const { undoStack, redoStack } = window.AppState;
      if (undoStack.length <= 1) return;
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

    applySnapshot(jsonStr) {
      try {
        const data = JSON.parse(jsonStr);
        window.AppState.scannedTextByPage = data.scannedTextByPage || {};
        window.AppState.docCanvasByPage = data.docCanvasByPage || {};
        window.AppState.objectsByPage = data.objectsByPage || {};
        window.AppState.watermarks = data.watermarks || [];
        if (data.fileName) {
          window.AppState.fileName = data.fileName;
          const inp = document.getElementById('docNameInput');
          if (inp) inp.value = data.fileName;
        }
        window.AppState.selectedObjId = null;
        window.AppState.selectedTextBlockId = null;
        if (window.EditorCore) {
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
      if (btnUndo) btnUndo.disabled = window.AppState.undoStack.length <= 1;
      if (btnRedo) btnRedo.disabled = window.AppState.redoStack.length === 0;
    }
  };
})();

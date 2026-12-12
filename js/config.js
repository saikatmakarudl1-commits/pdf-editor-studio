/* ==========================================================================
   PDF Editor Studio v3.2 — Core Config, State, Sanitization, AssetStore & Vault
   ========================================================================== */

(function () {
  'use strict';

  window.APP_VERSION = '3.2.0';
  window.APP_BUILD = '20261212.1';
  window.APP_RELEASED_AT = '2026-12-12';
  window.APP_UPDATE_NOTES =
    'Auto-update engine, WebAPK install verification, security hardening, and full 23-tool audit fixes.';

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
    allowUnloadForUpdate: false,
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

    sanitizeArchiveName(name, fallback = 'document') {
      let clean = String(name || '')
        .replace(/[\x00-\x1f\x7f]/g, '')
        .replace(/\\/g, '/');

      // Strip path traversal segments & leading slashes
      const parts = clean
        .split('/')
        .map((seg) => seg.trim())
        .filter((seg) => seg && seg !== '.' && seg !== '..');
      clean = parts.length ? parts[parts.length - 1] : '';

      clean = clean
        .replace(/\.\.+/g, '.')
        .replace(/[<>:"/\\|?*]+/g, '_')
        .replace(/^\.+/, '')
        .trim();

      if (!clean) clean = fallback;
      if (clean.length > 160) {
        const dot = clean.lastIndexOf('.');
        if (dot > 0 && clean.length - dot <= 16) {
          const ext = clean.slice(dot);
          clean = clean.slice(0, 160 - ext.length) + ext;
        } else {
          clean = clean.slice(0, 160);
        }
      }
      return clean;
    },

    ensurePdfExtension(name) {
      const clean = this.sanitizeArchiveName(name, 'Untitled.pdf');
      return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
    },

    stripExtension(name) {
      return (name || 'document').replace(/\.[^/.]+$/, '');
    },

    downloadBlob(blob, filename) {
      const safeName = this.sanitizeArchiveName(filename, 'download');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName;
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

    sanitizeHexColor(hex, fallback = '#DC2626') {
      const s = String(hex || '').trim();
      if (/^#[0-9a-fA-F]{3}$|^#[0-9a-fA-F]{6}$/.test(s)) return s;
      return fallback;
    },

    isValidSignatureDataUrl(url) {
      if (typeof url !== 'string') return false;
      const trimmed = url.trim();
      return /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
    },

    escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    sanitizeRichHtml(html, mode = 'editor') {
      if (html === null || html === undefined || html === '') return '';
      const str = String(html);
      const isDocMode = mode === 'document' || mode === 'converter';

      const ALLOWED_TAGS = isDocMode
        ? new Set([
            'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
            'p', 'div', 'span', 'br', 'hr',
            'b', 'strong', 'i', 'em', 'u', 's', 'del', 'ins', 'sub', 'sup',
            'blockquote', 'pre', 'code',
            'ul', 'ol', 'li',
            'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
            'a', 'img', 'font'
          ])
        : new Set(['b', 'strong', 'i', 'em', 'u', 'br', 'div', 'p', 'span', 'font']);

      const DROP_TAGS = new Set([
        'script', 'style', 'iframe', 'object', 'embed', 'noscript',
        'template', 'svg', 'math', 'form', 'input', 'button', 'select',
        'textarea', 'meta', 'link', 'base', 'title', 'audio', 'video',
        'source', 'track', 'applet', 'frame', 'frameset'
      ]);

      const ALLOWED_CSS = isDocMode
        ? [
            'font-weight', 'font-style', 'text-decoration', 'text-align', 'vertical-align',
            'color', 'background-color', 'font-size', 'font-family',
            'margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
            'padding', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right',
            'border', 'border-collapse', 'width', 'max-width', 'height', 'line-height',
            'white-space', 'list-style-type'
          ]
        : ['font-weight', 'font-style', 'color', 'font-size', 'font-family', 'text-align'];

      const UNSAFE_CSS = /url\s*\(|expression\s*\(|javascript:|vbscript:|@import|behavior:|-moz-binding|[<>]/i;
      const SAFE_IMG_DATA_URL = /^data:image\/(?:png|jpeg|jpg|webp|gif|bmp);base64,[A-Za-z0-9+/=\s]+$/i;

      const parsed = document.implementation.createHTMLDocument('');
      parsed.body.innerHTML = str;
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

          if (tag === 'img') {
            const rawSrc = (child.getAttribute('src') || '').trim();
            if (!SAFE_IMG_DATA_URL.test(rawSrc)) {
              // Strictly drop remote http(s):, javascript:, vbscript:, and SVG data URIs
              continue;
            }
            const imgEl = document.createElement('img');
            imgEl.setAttribute('src', rawSrc.replace(/\s+/g, ''));
            const alt = child.getAttribute('alt');
            if (alt) imgEl.setAttribute('alt', String(alt).slice(0, 200));
            const w = parseInt(child.getAttribute('width') || '', 10);
            const h = parseInt(child.getAttribute('height') || '', 10);
            if (Number.isFinite(w) && w > 0 && w <= 4000) imgEl.setAttribute('width', String(w));
            if (Number.isFinite(h) && h > 0 && h <= 4000) imgEl.setAttribute('height', String(h));
            destParent.appendChild(imgEl);
            continue;
          }

          const cleanEl = document.createElement(tag);
          if (tag === 'br' || tag === 'hr') {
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

          if (isDocMode) {
            if (tag === 'td' || tag === 'th') {
              const cs = parseInt(child.getAttribute('colspan') || '', 10);
              const rs = parseInt(child.getAttribute('rowspan') || '', 10);
              if (Number.isFinite(cs) && cs > 1 && cs <= 100) cleanEl.setAttribute('colspan', String(cs));
              if (Number.isFinite(rs) && rs > 1 && rs <= 100) cleanEl.setAttribute('rowspan', String(rs));
            }
            if (tag === 'a') {
              const href = (child.getAttribute('href') || '').trim();
              if (/^(?:https?:\/\/|mailto:|#)/i.test(href)) {
                cleanEl.setAttribute('href', href);
                cleanEl.setAttribute('rel', 'noopener noreferrer');
              }
            }
            const alignAttr = (child.getAttribute('align') || '').trim().toLowerCase();
            if (['left', 'center', 'right', 'justify'].includes(alignAttr)) {
              cleanEl.style.textAlign = alignAttr;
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
    MAX_ARCHIVE_BYTES: 150 * 1024 * 1024,
    MAX_ARCHIVE_UNCOMPRESSED: 250 * 1024 * 1024,
    MAX_ARCHIVE_ENTRIES: 5000,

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

    async inspectOpenXmlArchive(file, kind) {
      if (file.size > this.MAX_ARCHIVE_BYTES) {
        return { valid: false, error: `"${file.name}" exceeds the 150 MB Office file size limit.` };
      }

      const tailLen = Math.min(file.size, 65557);
      const tailBytes = new Uint8Array(await file.slice(file.size - tailLen, file.size).arrayBuffer());
      const tailView = new DataView(tailBytes.buffer, tailBytes.byteOffset, tailBytes.byteLength);

      let eocdOffset = -1;
      for (let i = tailBytes.length - 22; i >= 0; i--) {
        if (
          tailBytes[i] === 0x50 &&
          tailBytes[i + 1] === 0x4b &&
          tailBytes[i + 2] === 0x05 &&
          tailBytes[i + 3] === 0x06
        ) {
          const commentLen = tailView.getUint16(i + 20, true);
          if (i + 22 + commentLen === tailBytes.length) {
            eocdOffset = i;
            break;
          }
        }
      }

      if (eocdOffset === -1) {
        return { valid: false, error: `"${file.name}" is corrupted or not a valid ZIP-based Office file.` };
      }

      const entryCount = tailView.getUint16(eocdOffset + 10, true);
      const cdSize = tailView.getUint32(eocdOffset + 12, true);
      const cdOffset = tailView.getUint32(eocdOffset + 16, true);

      if (entryCount > this.MAX_ARCHIVE_ENTRIES) {
        return { valid: false, error: `"${file.name}" contains too many archive entries (suspected Zip Bomb).` };
      }

      if (entryCount !== 0xffff && cdOffset !== 0xffffffff) {
        if (cdOffset + cdSize > file.size || cdSize > 32 * 1024 * 1024) {
          return { valid: false, error: `"${file.name}" has an invalid or oversized ZIP directory.` };
        }

        const cdBytes = new Uint8Array(await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer());
        const cdView = new DataView(cdBytes.buffer, cdBytes.byteOffset, cdBytes.byteLength);
        const decoder = new TextDecoder('utf-8', { fatal: false });

        let pos = 0;
        let totalUncompressed = 0;
        let hasExpected = false;

        for (let idx = 0; idx < entryCount && pos + 46 <= cdBytes.length; idx++) {
          if (cdView.getUint32(pos, true) !== 0x02014b50) {
            return { valid: false, error: `"${file.name}" has a malformed archive header.` };
          }
          const compressedSize = cdView.getUint32(pos + 20, true);
          const uncompressedSize = cdView.getUint32(pos + 24, true);
          const nameLen = cdView.getUint16(pos + 28, true);
          const extraLen = cdView.getUint16(pos + 30, true);
          const commentLen = cdView.getUint16(pos + 32, true);

          if (pos + 46 + nameLen > cdBytes.length) break;
          const entryName = decoder.decode(cdBytes.subarray(pos + 46, pos + 46 + nameLen));
          const low = entryName.toLowerCase();

          if (
            entryName.includes('..') ||
            entryName.startsWith('/') ||
            entryName.startsWith('\\') ||
            entryName.includes('\0')
          ) {
            return { valid: false, error: `"${file.name}" contains an unsafe archive path.` };
          }

          totalUncompressed += uncompressedSize;
          if (
            totalUncompressed > this.MAX_ARCHIVE_UNCOMPRESSED ||
            (uncompressedSize > 20 * 1024 * 1024 && compressedSize > 0 && uncompressedSize / compressedSize > 120)
          ) {
            return {
              valid: false,
              error: `"${file.name}" exceeded safe uncompressed limits (suspected Zip Bomb).`
            };
          }

          if (kind === 'word' && low === 'word/document.xml') hasExpected = true;
          else if (kind === 'excel' && low.startsWith('xl/')) hasExpected = true;
          else if (kind === 'ppt' && low.startsWith('ppt/')) hasExpected = true;

          pos += 46 + nameLen + extraLen + commentLen;
        }

        if (!hasExpected) {
          const expectedLabel =
            kind === 'word' ? 'Word (word/document.xml)' : kind === 'excel' ? 'Excel (xl/)' : 'PowerPoint (ppt/)';
          return { valid: false, error: `"${file.name}" is missing expected ${expectedLabel} contents.` };
        }
      }

      return { valid: true };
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
        return this.inspectOpenXmlArchive(file, 'word');
      }

      if (expectedType === 'excel') {
        if (!['xlsx', 'xls', 'csv'].includes(ext)) {
          return { valid: false, error: `Invalid file "${file.name}". Allowed: .xlsx, .xls, .csv.` };
        }
        if (ext === 'xlsx') {
          if (!this.startsWithBytes(header, [0x50, 0x4b, 0x03, 0x04])) {
            return { valid: false, error: `"${file.name}" has an invalid .xlsx signature.` };
          }
          return this.inspectOpenXmlArchive(file, 'excel');
        }
        if (ext === 'xls' && !this.startsWithBytes(header, [0xd0, 0xcf, 0x11, 0xe0])) {
          return { valid: false, error: `"${file.name}" has an invalid legacy .xls signature.` };
        }
        return { valid: true };
      }

      if (expectedType === 'ppt') {
        if (ext !== 'pptx' || !this.startsWithBytes(header, [0x50, 0x4b, 0x03, 0x04])) {
          return { valid: false, error: `Invalid file "${file.name}". Please upload a valid PowerPoint (.pptx) file.` };
        }
        return this.inspectOpenXmlArchive(file, 'ppt');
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
            if (b && b.html !== undefined) b.html = window.UI.sanitizeRichHtml(b.html, 'editor');
          }
        }

        const docCanvas = data.docCanvasByPage || {};
        for (const docData of Object.values(docCanvas)) {
          if (docData && docData.html !== undefined) {
            docData.html = window.UI.sanitizeRichHtml(docData.html, 'editor');
          }
        }

        const objs = data.objectsByPage || {};
        for (const list of Object.values(objs)) {
          if (!Array.isArray(list)) continue;
          for (const obj of list) {
            if (!obj) continue;
            if (obj.html !== undefined) obj.html = window.UI.sanitizeRichHtml(obj.html, 'editor');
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

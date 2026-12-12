/* ==========================================================================
   PDF Editor Studio v2.2 — Lossless Vector Exporter (pdf-lib)
   Supports partial inline formatting (bold, italic, color, font, size within
   a single text block), exact vector color matching, and Word-style blank pages
   ========================================================================== */

(function () {
  'use strict';

  const PdfExporter = {
    isWinAnsiSafe(text) {
      for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        if (code > 255 && ![8211, 8212, 8216, 8217, 8220, 8221, 8226, 8364].includes(code)) {
          return false;
        }
      }
      return true;
    },

    sanitizeWinAnsi(text) {
      return String(text || '')
        .replace(/\r\n/g, '\n')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/\u2026/g, '...')
        .replace(/\u00A0/g, ' ');
    },

    cssColorToHex(cssColor, fallback = '#111111') {
      if (!cssColor) return fallback;
      const str = String(cssColor).trim();
      if (str.startsWith('#')) return str;
      const m = str.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
      if (m) return window.UI.rgbToHex(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10));
      return fallback;
    },

    // Parses rich HTML (from partial inline formatting like "CCU <b>06:35</b>") into lines of styled runs
    extractStyledLinesFromHtml(html, baseStyle) {
      const host = document.createElement('div');
      host.innerHTML = window.UI?.sanitizeRichHtml ? window.UI.sanitizeRichHtml(html || '') : (html || '');

      const lines = [[]];
      const pushLine = () => lines.push([]);

      const walk = (node, style) => {
        if (node.nodeType === 3) {
          const val = node.nodeValue;
          if (!val) return;
          const parts = val.split('\n');
          parts.forEach((part, idx) => {
            if (idx > 0) pushLine();
            if (part) lines[lines.length - 1].push({ text: part, ...style });
          });
          return;
        }

        if (node.nodeType !== 1) return;
        const tag = node.tagName.toUpperCase();

        if (tag === 'BR') {
          pushLine();
          return;
        }

        const isBlock = ['DIV', 'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(tag);
        if (isBlock && lines[lines.length - 1].length > 0) {
          pushLine();
        }

        const next = { ...style };
        if (tag === 'B' || tag === 'STRONG') next.bold = true;
        if (tag === 'I' || tag === 'EM') next.italic = true;

        if (tag === 'FONT') {
          const cAttr = node.getAttribute('color');
          if (cAttr) next.color = this.cssColorToHex(cAttr, next.color);
          const face = (node.getAttribute('face') || '').toLowerCase();
          if (face.includes('times') || face.includes('serif') || face.includes('georgia')) next.fontFamily = 'Times';
          else if (face.includes('courier') || face.includes('mono')) next.fontFamily = 'Courier';
          else if (face) next.fontFamily = 'Helvetica';
        }

        const st = node.style;
        if (st) {
          if (st.fontWeight) {
            const fw = st.fontWeight.toLowerCase();
            if (fw === 'bold' || fw === 'bolder' || parseInt(fw, 10) >= 600) next.bold = true;
            else if (fw === 'normal' || fw === 'lighter' || (parseInt(fw, 10) > 0 && parseInt(fw, 10) < 600)) next.bold = false;
          }
          if (st.fontStyle) {
            const fs = st.fontStyle.toLowerCase();
            if (fs === 'italic' || fs === 'oblique') next.italic = true;
            else if (fs === 'normal') next.italic = false;
          }
          if (st.color) {
            next.color = this.cssColorToHex(st.color, next.color);
          }
          if (st.fontFamily) {
            const ff = st.fontFamily.toLowerCase();
            if (ff.includes('times') || ff.includes('georgia') || (ff.includes('serif') && !ff.includes('sans'))) {
              next.fontFamily = 'Times';
            } else if (ff.includes('courier') || ff.includes('mono')) {
              next.fontFamily = 'Courier';
            } else {
              next.fontFamily = 'Helvetica';
            }
          }
          if (st.textAlign && ['left', 'center', 'right'].includes(st.textAlign.toLowerCase())) {
            next.align = st.textAlign.toLowerCase();
          }
        }

        if (node.dataset?.pdfFontSize) {
          const parsed = parseFloat(node.dataset.pdfFontSize);
          if (parsed >= 6 && parsed <= 144) next.fontSize = parsed;
        }
        if (node.dataset?.pdfFontFamily) {
          next.fontFamily = node.dataset.pdfFontFamily;
        }

        for (const child of node.childNodes) {
          walk(child, next);
        }

        if (isBlock) {
          pushLine();
        }
      };

      walk(host, {
        bold: !!baseStyle.bold,
        italic: !!baseStyle.italic,
        color: baseStyle.color || '#111111',
        fontSize: baseStyle.fontSize || 14,
        fontFamily: baseStyle.fontFamily || 'Helvetica',
        align: baseStyle.align || 'left'
      });

      while (lines.length > 1 && lines[lines.length - 1].length === 0) {
        lines.pop();
      }
      return lines;
    },

    renderUnicodeTextToPngBytes(text, opts) {
      const scale = 3;
      const fontSize = (opts.fontSize || 14) * scale;
      const cssFont = `${opts.italic ? 'italic ' : ''}${opts.bold ? '700 ' : '400 '}${fontSize}px ${
        window.EditorCore?.cssFontForFamily(opts.fontFamily, opts.rawFontId) || 'sans-serif'
      }`;
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d');
      ctx.font = cssFont;
      const lines = String(text || '').split('\n');
      const maxW = Math.max(8, ...lines.map((l) => ctx.measureText(l).width));
      const lineH = fontSize * 1.24;
      c.width = Math.ceil(maxW + 6 * scale);
      c.height = Math.ceil(lines.length * lineH + 4 * scale);

      ctx.font = cssFont;
      ctx.fillStyle = opts.color || '#111111';
      ctx.textBaseline = 'top';
      lines.forEach((line, idx) => ctx.fillText(line, scale, idx * lineH + scale));

      return {
        bytes: this.dataUrlToUint8Array(c.toDataURL('image/png')),
        widthPts: c.width / scale,
        heightPts: c.height / scale
      };
    },

    dataUrlToUint8Array(dataUrl) {
      const base64 = dataUrl.split(',')[1];
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    },

    async embedDataUrlImage(pdfDoc, dataUrl) {
      const isJpg = dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg');
      if (isJpg) return pdfDoc.embedJpg(this.dataUrlToUint8Array(dataUrl));
      if (dataUrl.startsWith('data:image/png')) return pdfDoc.embedPng(this.dataUrlToUint8Array(dataUrl));

      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = dataUrl;
      });
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || 300;
      c.height = img.naturalHeight || 200;
      c.getContext('2d').drawImage(img, 0, 0);
      return pdfDoc.embedPng(this.dataUrlToUint8Array(c.toDataURL('image/png')));
    },

    async getStandardFonts(pdfDoc) {
      const SF = window.PDFLib.StandardFonts;
      return {
        Helvetica: {
          regular: await pdfDoc.embedFont(SF.Helvetica),
          bold: await pdfDoc.embedFont(SF.HelveticaBold),
          italic: await pdfDoc.embedFont(SF.HelveticaOblique),
          boldItalic: await pdfDoc.embedFont(SF.HelveticaBoldOblique)
        },
        Times: {
          regular: await pdfDoc.embedFont(SF.TimesRoman),
          bold: await pdfDoc.embedFont(SF.TimesRomanBold),
          italic: await pdfDoc.embedFont(SF.TimesRomanItalic),
          boldItalic: await pdfDoc.embedFont(SF.TimesRomanBoldItalic)
        },
        Courier: {
          regular: await pdfDoc.embedFont(SF.Courier),
          bold: await pdfDoc.embedFont(SF.CourierBold),
          italic: await pdfDoc.embedFont(SF.CourierOblique),
          boldItalic: await pdfDoc.embedFont(SF.CourierBoldOblique)
        }
      };
    },

    pickFont(fonts, family, bold, italic) {
      const group = fonts[family] || fonts.Helvetica;
      if (bold && italic) return group.boldItalic;
      if (bold) return group.bold;
      if (italic) return group.italic;
      return group.regular;
    },

    viewportToPdfPoint(x, y, cropBox, rotAngle = 0) {
      const cx = cropBox?.x || 0;
      const cy = cropBox?.y || 0;
      const cw = cropBox?.width || 595.28;
      const ch = cropBox?.height || 841.89;
      const angle = ((rotAngle || 0) % 360 + 360) % 360;

      if (angle === 90) {
        return { x: cx + y, y: cy + x };
      }
      if (angle === 180) {
        return { x: cx + cw - x, y: cy + y };
      }
      if (angle === 270) {
        return { x: cx + cw - y, y: cy + ch - x };
      }
      return { x: cx + x, y: cy + ch - y };
    },

    viewportToPdfRect(x, y, width, height, cropBox, rotAngle = 0) {
      const p1 = this.viewportToPdfPoint(x, y, cropBox, rotAngle);
      const p2 = this.viewportToPdfPoint(x + width, y + height, cropBox, rotAngle);
      return {
        x: Math.min(p1.x, p2.x),
        y: Math.min(p1.y, p2.y),
        width: Math.abs(p2.x - p1.x),
        height: Math.abs(p2.y - p1.y)
      };
    },

    // Draws an array of styled inline runs sequentially on a single baseline with alignment support
    async drawStyledRunLine(pdfDoc, page, fonts, runs, x, baselineTopY, boxWidth, align, coordOrFn) {
      const { rgb, degrees } = window.PDFLib;
      const isCoord = typeof coordOrFn === 'object' && coordOrFn !== null;
      const cropBox = isCoord ? coordOrFn.cropBox : null;
      const rotAngle = isCoord ? coordOrFn.rotAngle || 0 : 0;
      const toPdfY = typeof coordOrFn === 'function' ? coordOrFn : null;

      const prepared = [];
      let totalWidth = 0;

      for (const r of runs) {
        if (!r.text) continue;
        const safe = this.sanitizeWinAnsi(r.text);
        const fSize = r.fontSize || 14;
        if (this.isWinAnsiSafe(safe)) {
          const font = this.pickFont(fonts, r.fontFamily, r.bold, r.italic);
          const w = font.widthOfTextAtSize(safe, fSize);
          prepared.push({ kind: 'vector', text: safe, font, fontSize: fSize, color: r.color, width: w });
          totalWidth += w;
        } else {
          const png = this.renderUnicodeTextToPngBytes(r.text, r);
          const img = await pdfDoc.embedPng(png.bytes);
          prepared.push({ kind: 'png', img, width: png.widthPts, height: png.heightPts, fontSize: fSize });
          totalWidth += png.widthPts;
        }
      }

      let cursorX = x;
      if (align === 'center') cursorX = x + Math.max(0, (boxWidth - totalWidth) / 2);
      else if (align === 'right') cursorX = x + Math.max(0, boxWidth - totalWidth);

      for (const item of prepared) {
        if (item.kind === 'vector') {
          const fg = window.UI.hexToRgb01(item.color || '#111111');
          const pt = isCoord
            ? this.viewportToPdfPoint(cursorX, baselineTopY, cropBox, rotAngle)
            : { x: cursorX, y: toPdfY(baselineTopY) };
          page.drawText(item.text, {
            x: pt.x,
            y: pt.y,
            size: item.fontSize,
            font: item.font,
            color: rgb(fg.r, fg.g, fg.b),
            ...(rotAngle ? { rotate: degrees(rotAngle) } : {})
          });
        } else {
          const imgTopY = baselineTopY - item.fontSize * 0.84;
          const pt = isCoord
            ? this.viewportToPdfPoint(cursorX, imgTopY + item.height, cropBox, rotAngle)
            : { x: cursorX, y: toPdfY(imgTopY, item.height) };
          page.drawImage(item.img, {
            x: pt.x,
            y: pt.y,
            width: item.width,
            height: item.height,
            ...(rotAngle ? { rotate: degrees(rotAngle) } : {})
          });
        }
        cursorX += item.width;
      }
    },

    // Wraps a line of styled runs cleanly across maxWidth for blank Word-style pages
    wrapStyledRunLine(runs, fonts, maxWidth) {
      const wrappedLines = [[]];
      let currWidth = 0;

      for (const r of runs) {
        const tokens = r.text.split(/(\s+)/).filter(Boolean);
        for (const tok of tokens) {
          const safe = this.sanitizeWinAnsi(tok);
          const fSize = r.fontSize || 14;
          const font = this.pickFont(fonts, r.fontFamily, r.bold, r.italic);
          const tokW = this.isWinAnsiSafe(safe)
            ? font.widthOfTextAtSize(safe, fSize)
            : tok.length * fSize * 0.58;

          if (currWidth + tokW > maxWidth && wrappedLines[wrappedLines.length - 1].length > 0 && tok.trim()) {
            wrappedLines.push([]);
            currWidth = 0;
          }
          if (wrappedLines[wrappedLines.length - 1].length === 0 && !tok.trim()) continue;
          wrappedLines[wrappedLines.length - 1].push({ ...r, text: tok });
          currWidth += tokW;
        }
      }
      return wrappedLines;
    },

    // ==================== CORE LOSSLESS EXPORT ====================
    async exportEditedPdfBytes(options = {}) {
      if (!window.AppState.pdfBytes || !window.PDFLib) {
        throw new Error('No PDF document is loaded.');
      }

      const { rgb, degrees } = window.PDFLib;
      const pdfDoc = await window.PDFLib.PDFDocument.load(window.AppState.pdfBytes, {
        ignoreEncryption: true,
        updateMetadata: !options.stripMetadata
      });
      const fonts = await this.getStandardFonts(pdfDoc);
      const pages = pdfDoc.getPages();
      const form = pdfDoc.getForm();

      for (let idx = 0; idx < pages.length; idx++) {
        const pageNum = idx + 1;
        const page = pages[idx];
        const cropBox = page.getCropBox() || page.getMediaBox();
        const rotAngle = ((page.getRotation()?.angle || 0) % 360 + 360) % 360;
        const vpW = rotAngle === 90 || rotAngle === 270 ? cropBox.height : cropBox.width;
        const vpH = rotAngle === 90 || rotAngle === 270 ? cropBox.width : cropBox.height;
        const coordCtx = { cropBox, rotAngle };

        // 0. Export Word-style direct text typed on blank pages (with partial inline styles)
        const blankData = window.AppState.docCanvasByPage[pageNum];
        if (blankData && blankData.html && blankData.html.replace(/<[^>]+>/g, '').trim()) {
          const margin = 48;
          const maxW = vpW - margin * 2;
          const baseSize = blankData.fontSize || 14;
          const styledParas = this.extractStyledLinesFromHtml(blankData.html, blankData);

          let cursorTop = margin + baseSize;
          for (const paraRuns of styledParas) {
            if (!paraRuns.length) {
              cursorTop += baseSize * 1.2;
              continue;
            }
            const paraAlign = paraRuns[0].align || blankData.align || 'left';
            const subLines = this.wrapStyledRunLine(paraRuns, fonts, maxW);
            for (const subRuns of subLines) {
              if (cursorTop > vpH - margin) break;
              const lineFontSize = Math.max(baseSize, ...subRuns.map((r) => r.fontSize || baseSize));
              await this.drawStyledRunLine(pdfDoc, page, fonts, subRuns, margin, cursorTop, maxW, paraAlign, coordCtx);
              cursorTop += lineFontSize * 1.42;
            }
          }
        }

        // 1. Export modified, moved, or deleted scanned native text blocks (with partial inline styles!)
        const blocks = window.AppState.scannedTextByPage[pageNum] || [];
        for (const b of blocks) {
          if (!b.edited && !b.moved && !b.deleted) continue;

          // Tight interior-matched background patch strictly over original glyph area
          const bg = window.UI.hexToRgb01(b.bgColor || '#FFFFFF');
          const patchRect = this.viewportToPdfRect(
            Math.max(0, b.origX - 0.5),
            Math.max(0, b.origY - 0.4),
            b.origW + 1.5,
            b.origH + 1.0,
            cropBox,
            rotAngle
          );
          page.drawRectangle({
            x: patchRect.x,
            y: patchRect.y,
            width: patchRect.width,
            height: patchRect.height,
            color: rgb(bg.r, bg.g, bg.b)
          });

          if (b.deleted || !b.text) continue;

          const styledLines = this.extractStyledLinesFromHtml(
            b.html !== undefined ? b.html : window.UI.escapeHtml(b.text),
            b
          );
          const baseBaselineY = b.baselineY || (b.y + b.fontSize * 0.84);

          for (let li = 0; li < styledLines.length; li++) {
            const lineRuns = styledLines[li];
            if (!lineRuns.length) continue;
            await this.drawStyledRunLine(
              pdfDoc,
              page,
              fonts,
              lineRuns,
              b.x,
              baseBaselineY + li * b.fontSize * 1.2,
              b.width,
              b.align || 'left',
              coordCtx
            );
          }
        }

        // 2. Export floating objects, annotations, signatures, shapes, drawings, and AcroForm fields
        const objects = window.AppState.objectsByPage[pageNum] || [];
        for (const obj of objects) {
          if (obj.type === 'text') {
            const fSize = obj.fontSize || 16;
            const styledLines = this.extractStyledLinesFromHtml(
              obj.html !== undefined ? obj.html : window.UI.escapeHtml(obj.text || ''),
              obj
            );
            for (let li = 0; li < styledLines.length; li++) {
              if (!styledLines[li].length) continue;
              await this.drawStyledRunLine(
                pdfDoc,
                page,
                fonts,
                styledLines[li],
                obj.x,
                obj.y + (li + 1) * fSize * 1.15,
                obj.width,
                obj.align || 'left',
                coordCtx
              );
            }
          } else if (obj.type === 'redact') {
            const r = this.viewportToPdfRect(obj.x, obj.y, obj.width, obj.height, cropBox, rotAngle);
            page.drawRectangle({ x: r.x, y: r.y, width: r.width, height: r.height, color: rgb(0, 0, 0) });
          } else if (obj.type === 'whiteout') {
            const c = window.UI.hexToRgb01(obj.color || '#FFFFFF');
            const r = this.viewportToPdfRect(obj.x, obj.y, obj.width, obj.height, cropBox, rotAngle);
            page.drawRectangle({ x: r.x, y: r.y, width: r.width, height: r.height, color: rgb(c.r, c.g, c.b) });
          } else if (obj.type === 'highlight') {
            const c = window.UI.hexToRgb01(obj.color || '#FDE047');
            const r = this.viewportToPdfRect(obj.x, obj.y, obj.width, obj.height, cropBox, rotAngle);
            page.drawRectangle({ x: r.x, y: r.y, width: r.width, height: r.height, color: rgb(c.r, c.g, c.b), opacity: obj.opacity ?? 0.4 });
          } else if (obj.type === 'underline') {
            const c = window.UI.hexToRgb01(obj.color || '#DC2626');
            const p1 = this.viewportToPdfPoint(obj.x, obj.y + obj.height, cropBox, rotAngle);
            const p2 = this.viewportToPdfPoint(obj.x + obj.width, obj.y + obj.height, cropBox, rotAngle);
            page.drawLine({ start: p1, end: p2, thickness: obj.strokeWidth || 2, color: rgb(c.r, c.g, c.b) });
          } else if (obj.type === 'strikeout') {
            const c = window.UI.hexToRgb01(obj.color || '#DC2626');
            const p1 = this.viewportToPdfPoint(obj.x, obj.y + obj.height / 2, cropBox, rotAngle);
            const p2 = this.viewportToPdfPoint(obj.x + obj.width, obj.y + obj.height / 2, cropBox, rotAngle);
            page.drawLine({ start: p1, end: p2, thickness: obj.strokeWidth || 2, color: rgb(c.r, c.g, c.b) });
          } else if (obj.type === 'stamp') {
            const c = window.UI.hexToRgb01(obj.color || '#DC2626');
            const font = fonts.Helvetica.bold;
            const label = this.sanitizeWinAnsi(obj.text || 'APPROVED');
            const fSize = Math.max(11, obj.height * 0.42);
            const tw = font.widthOfTextAtSize(label, fSize);
            const stampRot = rotAngle - (obj.rotation || -8);
            const boxOrigin = this.viewportToPdfPoint(obj.x, obj.y + obj.height, cropBox, rotAngle);
            const textOrigin = this.viewportToPdfPoint(
              obj.x + Math.max(6, (obj.width - tw) / 2),
              obj.y + obj.height * 0.68,
              cropBox,
              rotAngle
            );
            page.drawRectangle({
              x: boxOrigin.x, y: boxOrigin.y, width: obj.width, height: obj.height,
              borderColor: rgb(c.r, c.g, c.b), borderWidth: 2.5, color: rgb(1, 1, 1), opacity: 0.72,
              rotate: degrees(stampRot)
            });
            page.drawText(label, {
              x: textOrigin.x, y: textOrigin.y,
              size: fSize, font, color: rgb(c.r, c.g, c.b), rotate: degrees(stampRot)
            });
          } else if (obj.type === 'image' || obj.type === 'signature') {
            const imgDataUrl = window.AssetStore?.resolve(obj) || obj.dataUrl;
            if (imgDataUrl) {
              const img = await this.embedDataUrlImage(pdfDoc, imgDataUrl);
              const pt = this.viewportToPdfPoint(obj.x, obj.y + obj.height, cropBox, rotAngle);
              page.drawImage(img, {
                x: pt.x,
                y: pt.y,
                width: obj.width,
                height: obj.height,
                ...(rotAngle ? { rotate: degrees(rotAngle) } : {})
              });
            }
          } else if (obj.type === 'shape') {
            const sc = window.UI.hexToRgb01(obj.strokeColor || '#DC2626');
            const fc = window.UI.hexToRgb01(obj.fillColor || '#ffffff');
            const sw = obj.strokeWidth || 3;
            const fillOpt = obj.fillTransparent ? {} : { color: rgb(fc.r, fc.g, fc.b) };

            if (obj.shapeType === 'ellipse') {
              const center = this.viewportToPdfPoint(obj.x + obj.width / 2, obj.y + obj.height / 2, cropBox, rotAngle);
              const swapAxes = rotAngle === 90 || rotAngle === 270;
              page.drawEllipse({
                x: center.x, y: center.y,
                xScale: (swapAxes ? obj.height : obj.width) / 2,
                yScale: (swapAxes ? obj.width : obj.height) / 2,
                borderColor: rgb(sc.r, sc.g, sc.b), borderWidth: sw, ...fillOpt
              });
            } else if (obj.shapeType === 'line' || obj.shapeType === 'arrow') {
              const x1r = obj.x1Rel !== undefined ? obj.x1Rel : 0;
              const y1r = obj.y1Rel !== undefined ? obj.y1Rel : 1;
              const x2r = obj.x2Rel !== undefined ? obj.x2Rel : 1;
              const y2r = obj.y2Rel !== undefined ? obj.y2Rel : 0;
              const p1 = this.viewportToPdfPoint(obj.x + obj.width * x1r, obj.y + obj.height * y1r, cropBox, rotAngle);
              const p2 = this.viewportToPdfPoint(obj.x + obj.width * x2r, obj.y + obj.height * y2r, cropBox, rotAngle);
              page.drawLine({ start: p1, end: p2, thickness: sw, color: rgb(sc.r, sc.g, sc.b) });
              if (obj.shapeType === 'arrow') {
                const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
                const head = Math.max(10, sw * 3.5);
                for (const delta of [Math.PI * 0.82, -Math.PI * 0.82]) {
                  page.drawLine({
                    start: p2,
                    end: { x: p2.x + Math.cos(angle + delta) * head, y: p2.y + Math.sin(angle + delta) * head },
                    thickness: sw, color: rgb(sc.r, sc.g, sc.b)
                  });
                }
              }
            } else {
              const r = this.viewportToPdfRect(obj.x, obj.y, obj.width, obj.height, cropBox, rotAngle);
              page.drawRectangle({
                x: r.x, y: r.y, width: r.width, height: r.height,
                borderColor: rgb(sc.r, sc.g, sc.b), borderWidth: sw, ...fillOpt
              });
            }
          } else if (obj.type === 'drawing' && obj.points?.length > 1) {
            const sc = window.UI.hexToRgb01(obj.strokeColor || '#DC2626');
            const sw = obj.strokeWidth || 3;
            for (let k = 1; k < obj.points.length; k++) {
              const start = this.viewportToPdfPoint(obj.points[k - 1].x, obj.points[k - 1].y, cropBox, rotAngle);
              const end = this.viewportToPdfPoint(obj.points[k].x, obj.points[k].y, cropBox, rotAngle);
              page.drawLine({
                start,
                end,
                thickness: sw, color: rgb(sc.r, sc.g, sc.b)
              });
            }
          } else if (obj.type === 'field') {
            const uniqueName = `${(obj.fieldName || 'field').replace(/\W+/g, '_')}_p${pageNum}_${obj.id.slice(-4)}`;
            const fr = this.viewportToPdfRect(obj.x, obj.y, obj.width, obj.height, cropBox, rotAngle);
            const boxOpts = { x: fr.x, y: fr.y, width: fr.width, height: fr.height };
            if (obj.fieldType === 'checkbox') {
              form.createCheckBox(uniqueName).addToPage(page, boxOpts);
            } else if (obj.fieldType === 'dropdown') {
              const dd = form.createDropdown(uniqueName);
              dd.addOptions(['Option 1', 'Option 2', 'Option 3']);
              dd.addToPage(page, boxOpts);
            } else {
              const tf = form.createTextField(uniqueName);
              if (obj.fieldType === 'date') tf.setText(new Date().toISOString().slice(0, 10));
              tf.addToPage(page, boxOpts);
            }
          }
        }

        // 3. Export Watermarks
        for (const wm of window.AppState.watermarks) {
          const wmImgUrl = wm.kind === 'image' ? (window.AssetStore?.resolve(wm) || wm.dataUrl) : null;
          if (wm.kind === 'image' && wmImgUrl) {
            const img = await this.embedDataUrlImage(pdfDoc, wmImgUrl);
            const drawW = vpW * (wm.scale || 0.45);
            const drawH = (img.height / img.width) * drawW;
            const vx = (vpW - drawW) / 2;
            const vy = (vpH - drawH) / 2;
            const pt = this.viewportToPdfPoint(vx, vy + drawH, cropBox, rotAngle);
            page.drawImage(img, {
              x: pt.x, y: pt.y, width: drawW, height: drawH,
              opacity: wm.opacity ?? 0.22, rotate: degrees(rotAngle - (wm.rotation || -30))
            });
          } else {
            const c = window.UI.hexToRgb01(wm.color || '#DC2626');
            const fSize = wm.fontSize || 54;
            const label = this.sanitizeWinAnsi(wm.text || 'CONFIDENTIAL');
            const font = fonts.Helvetica.bold;
            const tw = font.widthOfTextAtSize(label, fSize);
            const vx = Math.max(20, (vpW - tw * 0.78) / 2);
            const vy = vpH * 0.55;
            const pt = this.viewportToPdfPoint(vx, vy, cropBox, rotAngle);
            page.drawText(label, {
              x: pt.x, y: pt.y,
              size: fSize, font, color: rgb(c.r, c.g, c.b), opacity: wm.opacity ?? 0.22,
              rotate: degrees(rotAngle - (wm.rotation || -35))
            });
          }
        }
      }

      if (options.flatten) {
        try { form.flatten(); } catch (_) {}
      }

      if (options.stripMetadata) {
        const { PDFName } = window.PDFLib;
        try {
          const info = pdfDoc.getInfoDict();
          ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate'].forEach((k) => {
            info.delete(PDFName.of(k));
          });
          pdfDoc.catalog.delete(PDFName.of('Metadata'));
        } catch (_) {}
      }

      return pdfDoc.save({ useObjectStreams: true });
    },

    async downloadEditedPdf(options = {}) {
      if (!window.AppState.pdfBytes) return window.UI.toast('No PDF loaded to download.', 'error');
      window.UI.showLoader('Generating lossless PDF...');
      try {
        const bytes = await this.exportEditedPdfBytes(options);
        window.UI.downloadBlob(new Blob([bytes], { type: 'application/pdf' }), window.UI.ensurePdfExtension(window.AppState.fileName));
        window.UI.toast(`Downloaded "${window.AppState.fileName}"`, 'success');
      } catch (err) {
        console.error('Export failed:', err);
        window.UI.toast(`Export error: ${err.message}`, 'error', 5000);
      } finally {
        window.UI.hideLoader();
      }
    },

    async saveToLocalLibrary() {
      if (!window.AppState.pdfBytes) return;
      window.UI.showLoader('Saving document offline...');
      try {
        const bytes = await this.exportEditedPdfBytes();
        const saved = await window.LocalVault.saveDoc({
          id: window.AppState.docId,
          name: window.AppState.fileName,
          bytes,
          pages: window.AppState.numPages,
          isSaved: true
        });
        window.AppState.pdfBytes = bytes;
        window.AppState.dirty = false;
        window.AppHome?.refreshLibraries();
        window.UI.toast(`Saved "${saved.name}" to offline library`, 'success');
      } catch (err) {
        window.UI.toast(`Save failed: ${err.message}`, 'error');
      } finally {
        window.UI.hideLoader();
      }
    }
  };

  window.PdfExporter = PdfExporter;
})();

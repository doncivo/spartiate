/**
 * PDF-0330 (ADR 0020, D-1100) : écrivain de PDF maison, minimal. PDF 1.4, A4 portrait, objets non compressés, polices standard Helvetica et
 * Helvetica-Bold non embarquées en WinAnsiEncoding ; texte, traits fins et rectangles pleins seulement : ni image, ni JavaScript, ni lien,
 * ni action, ni pièce jointe. Aucune date ni donnée personnelle dans les métadonnées (`/Producer` et `/Title`) : même document, mêmes octets.
 * N'importe jamais `pdfjs-dist` (lecture : `./index.ts`, D-676). Sans Tauri ni React : le même code tourne dans WKWebView et WebView2.
 */

export type PdfBlock =
  | { readonly kind: 'title'; readonly text: string }
  | { readonly kind: 'heading'; readonly text: string }
  | { readonly kind: 'text'; readonly text: string; readonly muted?: boolean }
  /** Libellé à gauche, valeur alignée à droite. */
  | { readonly kind: 'row'; readonly label: string; readonly value: string }
  /** Libellé, barre (part de 0 à 1) et valeur ; la valeur est toujours écrite (jamais l'information par la barre seule). */
  | { readonly kind: 'bar'; readonly label: string; readonly value: string; readonly ratio: number }
  | { readonly kind: 'space' };

export interface PdfDocumentSpec {
  readonly title: string;
  readonly blocks: readonly PdfBlock[];
  /** Pied de page, par exemple « Page 1 sur 2 ». */
  readonly footer: (page: number, pages: number) => string;
}

export const PDF_PAGE = { width: 595, height: 842, margin: 56 } as const;

const SIZE = { title: 18, heading: 12.5, text: 10, footer: 8 } as const;
const LEADING = 1.4;
const BAR_WIDTH = 140;
const GRAY_MUTED = 0.4;
const GRAY_TRACK = 0.88;
const GRAY_FILL = 0.25;

/** Caractères de la page de code 1252 hors Latin-1 (`WinAnsiEncoding`, annexe D de la spécification PDF). */
const WIN_ANSI_EXTRA: Readonly<Record<string, number>> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
  ' ': 0xa0, ' ': 0x20, ' ': 0x20, '−': 0x2d,
};
const QUESTION = 0x3f;

/** Codes WinAnsi d'un texte : espaces insécables en U+00A0, contrôles retirés, tout autre caractère hors WinAnsi en « ? ». */
export function winAnsiBytes(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const extra = WIN_ANSI_EXTRA[ch];
    if (extra !== undefined) {
      out.push(extra);
      continue;
    }
    const code = ch.codePointAt(0) ?? QUESTION;
    if (code < 0x20 || (code >= 0x7f && code < 0xa0)) continue;
    out.push(code <= 0xff ? code : QUESTION);
  }
  return out;
}

// Largeurs de Helvetica en millièmes d'em (métriques AFM standard), codes 32 à 126.
const ASCII_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const HIGH_WIDTHS: Readonly<Record<number, number>> = {
  0x80: 556, 0x85: 1000, 0x8c: 1000, 0x91: 222, 0x92: 222, 0x93: 333, 0x94: 333, 0x95: 350, 0x96: 556, 0x97: 1000, 0x9c: 944, 0xa0: 278, 0xab: 556, 0xbb: 556,
  0xb0: 400, 0xb1: 584, 0xb2: 333, 0xb7: 278, 0xd7: 584, 0xc7: 722, 0xe7: 500, 0xd4: 778, 0xd6: 778,
};
const DEFAULT_WIDTH = 556;
const BOLD_FACTOR = 1.1;

function charWidth(code: number): number {
  if (code >= 0x20 && code <= 0x7e) return ASCII_WIDTHS[code - 0x20] ?? DEFAULT_WIDTH;
  const high = HIGH_WIDTHS[code];
  if (high !== undefined) return high;
  if ((code >= 0xc0 && code <= 0xc6) || (code >= 0xc8 && code <= 0xcb)) return 667;
  if (code >= 0xcc && code <= 0xcf) return 278;
  if (code >= 0xd9 && code <= 0xdc) return 722;
  if (code >= 0xec && code <= 0xef) return 278;
  return DEFAULT_WIDTH;
}

/** Largeur (points) d'un texte ; le gras compte 10 % de plus (marge prudente, ADR 0020). */
export function textWidth(text: string, size: number, bold = false): number {
  const units = winAnsiBytes(text).reduce((sum, code) => sum + charWidth(code), 0);
  return (units / 1000) * size * (bold ? BOLD_FACTOR : 1);
}

/** Lignes d'au plus `width` points, coupées aux espaces ; un mot trop long est coupé où il déborde. */
export function wrapText(text: string, width: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/ +/).filter((w) => w.length > 0)) {
    const candidate = line === '' ? word : `${line} ${word}`;
    if (textWidth(candidate, size, bold) <= width) {
      line = candidate;
      continue;
    }
    if (line !== '') lines.push(line);
    let rest = word;
    while (textWidth(rest, size, bold) > width && rest.length > 1) {
      let cut = rest.length - 1;
      while (cut > 1 && textWidth(rest.slice(0, cut), size, bold) > width) cut -= 1;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  }
  if (line !== '') lines.push(line);
  return lines.length === 0 ? [''] : lines;
}

const num = (n: number): string => {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
};

/** Chaîne littérale PDF : octets WinAnsi, `(`, `)` et `\` échappés. */
function literal(text: string): number[] {
  const out: number[] = [0x28];
  for (const code of winAnsiBytes(text)) {
    if (code === 0x28 || code === 0x29 || code === 0x5c) out.push(0x5c);
    out.push(code);
  }
  out.push(0x29);
  return out;
}

const ascii = (s: string): number[] => Array.from(s, (c) => c.charCodeAt(0));

/** Ajout sans `push(...grand tableau)` : JavaScriptCore (WKWebView) limite le nombre d'arguments d'un appel. */
function append(out: number[], ...parts: readonly (readonly number[])[]): void {
  for (const part of parts) for (const byte of part) out.push(byte);
}

class Page {
  readonly ops: number[] = [];
  text(x: number, y: number, size: number, text: string, bold = false, gray = 0): void {
    append(this.ops, ascii(`BT /${bold ? 'F2' : 'F1'} ${num(size)} Tf ${num(gray)} g 1 0 0 1 ${num(x)} ${num(y)} Tm `), literal(text), ascii(' Tj ET\n'));
  }
  rect(x: number, y: number, w: number, h: number, gray: number): void {
    append(this.ops, ascii(`${num(gray)} g ${num(x)} ${num(y)} ${num(w)} ${num(h)} re f\n`));
  }
  rule(x1: number, x2: number, y: number): void {
    append(this.ops, ascii(`${num(GRAY_TRACK)} G 0.6 w ${num(x1)} ${num(y)} m ${num(x2)} ${num(y)} l S\n`));
  }
}

/** Mise en page : blocs en colonne, page suivante quand un bloc ne tient plus ; renvoie les pages (sans pied). */
function layout(blocks: readonly PdfBlock[]): Page[] {
  const left = PDF_PAGE.margin;
  const right = PDF_PAGE.width - PDF_PAGE.margin;
  const width = right - left;
  const bottom = PDF_PAGE.margin + SIZE.footer * 3;
  const pages: Page[] = [new Page()];
  let y = PDF_PAGE.height - PDF_PAGE.margin;
  const page = (): Page => pages[pages.length - 1] as Page;
  const need = (h: number): void => {
    if (y - h >= bottom) return;
    pages.push(new Page());
    y = PDF_PAGE.height - PDF_PAGE.margin;
  };
  const lineHeight = (size: number): number => size * LEADING;

  for (const block of blocks) {
    switch (block.kind) {
      case 'title': {
        for (const line of wrapText(block.text, width, SIZE.title, true)) {
          need(lineHeight(SIZE.title));
          y -= SIZE.title;
          page().text(left, y, SIZE.title, line, true);
          y -= lineHeight(SIZE.title) - SIZE.title;
        }
        break;
      }
      case 'heading': {
        // Un titre de section n'est jamais seul en bas de page : il réserve aussi la place d'une ligne de texte.
        need(lineHeight(SIZE.heading) + 6 + lineHeight(SIZE.text) * 2);
        y -= 6 + SIZE.heading;
        page().text(left, y, SIZE.heading, block.text, true);
        y -= 4;
        page().rule(left, right, y);
        y -= lineHeight(SIZE.text) - SIZE.text + 2;
        break;
      }
      case 'text': {
        for (const line of wrapText(block.text, width, SIZE.text)) {
          need(lineHeight(SIZE.text));
          y -= SIZE.text;
          page().text(left, y, SIZE.text, line, false, block.muted === true ? GRAY_MUTED : 0);
          y -= lineHeight(SIZE.text) - SIZE.text;
        }
        break;
      }
      case 'row':
      case 'bar': {
        const valueWidth = textWidth(block.value, SIZE.text, true);
        const labelWidth = Math.max(width - valueWidth - 12 - (block.kind === 'bar' ? BAR_WIDTH + 12 : 0), width / 4);
        const lines = wrapText(block.label, labelWidth, SIZE.text);
        need(lineHeight(SIZE.text) * lines.length);
        const top = y - SIZE.text;
        lines.forEach((line, i) => page().text(left, top - i * lineHeight(SIZE.text), SIZE.text, line));
        page().text(right - valueWidth, top, SIZE.text, block.value, true);
        if (block.kind === 'bar') {
          const x = right - valueWidth - 12 - BAR_WIDTH;
          const ratio = Number.isFinite(block.ratio) ? Math.min(1, Math.max(0, block.ratio)) : 0;
          page().rect(x, top, BAR_WIDTH, 6, GRAY_TRACK);
          if (ratio > 0) page().rect(x, top, BAR_WIDTH * ratio, 6, GRAY_FILL);
        }
        y -= lineHeight(SIZE.text) * lines.length;
        break;
      }
      case 'space': {
        y -= lineHeight(SIZE.text) / 2;
        break;
      }
    }
  }
  return pages;
}

/** Octets du PDF : en-tête `%PDF-1.4`, objets, table `xref` aux décalages exacts, `trailer`, `%%EOF`. */
export function writePdf(spec: PdfDocumentSpec): Uint8Array {
  const pages = layout(spec.blocks);
  pages.forEach((p, i) => {
    const footer = spec.footer(i + 1, pages.length);
    p.text(PDF_PAGE.width - PDF_PAGE.margin - textWidth(footer, SIZE.footer), PDF_PAGE.margin, SIZE.footer, footer, false, GRAY_MUTED);
  });
  // Objets : 1 catalogue, 2 arbre des pages, 3 et 4 polices, 5 informations, puis page et contenu par page.
  const pageIds = pages.map((_, i) => 6 + i * 2);
  const objects: number[][] = [
    ascii('<< /Type /Catalog /Pages 2 0 R >>'),
    ascii(`<< /Type /Pages /Kids [${pageIds.map((id) => `${String(id)} 0 R`).join(' ')}] /Count ${String(pages.length)} >>`),
    ascii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),
    ascii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'),
    [...ascii('<< /Producer (Spartiate) /Title '), ...literal(spec.title), ...ascii(' >>')],
  ];
  pages.forEach((p, i) => {
    objects.push(ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${String(PDF_PAGE.width)} ${String(PDF_PAGE.height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${String((pageIds[i] ?? 0) + 1)} 0 R >>`));
    const content: number[] = [];
    append(content, ascii(`<< /Length ${String(p.ops.length)} >>\nstream\n`), p.ops, ascii('\nendstream'));
    objects.push(content);
  });

  const out: number[] = [...ascii('%PDF-1.4\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 0x0a];
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    append(out, ascii(`${String(i + 1)} 0 obj\n`), body, ascii('\nendobj\n'));
  });
  const xref = out.length;
  append(out, ascii(`xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n`));
  for (const offset of offsets) append(out, ascii(`${String(offset).padStart(10, '0')} 00000 n \n`));
  append(out, ascii(`trailer\n<< /Size ${String(objects.length + 1)} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`));
  return Uint8Array.from(out);
}

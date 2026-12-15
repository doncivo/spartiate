import { beforeAll, describe, expect, it } from 'vitest';
import { PDF_IMPORT_LIMITS } from '../../domain/training/pdfImport';
import { extractPdfText } from './index';
import { textWidth, winAnsiBytes, wrapText, writePdf, type PdfBlock, type PdfDocumentSpec } from './writer';

/**
 * PDF-0330 (ADR 0020, D-1100) : écrivain de PDF maison. Structure vérifiée octet par octet (en-tête, xref, trailer), puis relue par pdf.js
 * réel (lecteur indépendant, déjà dans le dépôt) : le texte écrit est le texte lu. Valeurs inventées.
 */

beforeAll(async () => {
  (globalThis as Record<string, unknown>)['pdfjsWorker'] = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs');
});

const latin1 = (bytes: Uint8Array): string => Array.from(bytes, (b) => String.fromCharCode(b)).join('');
const spec = (blocks: readonly PdfBlock[], title = 'Essai'): PdfDocumentSpec => ({ title, blocks, footer: (page, pages) => `Page ${String(page)} sur ${String(pages)}` });
const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();

async function pagesOf(bytes: Uint8Array): Promise<string[][]> {
  const result = await extractPdfText(bytes, PDF_IMPORT_LIMITS);
  if (!('pages' in result)) throw new Error(`refus : ${JSON.stringify(result)}`);
  return result.pages.map((lines) => lines.map(norm));
}

describe('winAnsiBytes', () => {
  it('Given du français, Then Latin-1 et signes de la page 1252 ; insécables en 0xA0 ; hors WinAnsi en « ? » ; contrôles retirés', () => {
    expect(winAnsiBytes('é à ç Œ œ « » ’ – — … €')).toEqual([0xe9, 0x20, 0xe0, 0x20, 0xe7, 0x20, 0x8c, 0x20, 0x9c, 0x20, 0xab, 0x20, 0xbb, 0x20, 0x92, 0x20, 0x96, 0x20, 0x97, 0x20, 0x85, 0x20, 0x80]);
    expect(winAnsiBytes('1 250 kg')).toEqual([0x31, 0xa0, 0x32, 0x35, 0x30, 0xa0, 0x6b, 0x67]);
    expect(winAnsiBytes('a−b')).toEqual([0x61, 0x2d, 0x62]);
    expect(winAnsiBytes('💪Ж')).toEqual([0x3f, 0x3f]);
    expect(winAnsiBytes('a\nb\tc\u0085')).toEqual([0x61, 0x62, 0x63]);
  });
});

describe('largeurs et retour à la ligne', () => {
  it('Given Helvetica, Then largeurs AFM (« Ab » = 0,667 + 0,556 em), gras 10 % de plus', () => {
    expect(textWidth('Ab', 10)).toBeCloseTo(12.23, 2);
    expect(textWidth('Ab', 10, true)).toBeCloseTo(13.453, 2);
  });
  it('Given un texte long, Then coupé aux espaces sous la largeur ; un mot trop long est coupé', () => {
    const lines = wrapText('un deux trois quatre cinq six sept huit neuf dix', 60, 10);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(textWidth(line, 10)).toBeLessThanOrEqual(60);
    expect(lines.join(' ')).toBe('un deux trois quatre cinq six sept huit neuf dix');
    const cut = wrapText('a'.repeat(40), 50, 10);
    expect(cut.join('')).toBe('a'.repeat(40));
    for (const line of cut) expect(textWidth(line, 10)).toBeLessThanOrEqual(50);
    expect(wrapText('', 50, 10)).toEqual(['']);
  });
});

describe('writePdf : structure', () => {
  const bytes = writePdf(spec([{ kind: 'title', text: 'Bilan (essai) \\ fin' }, { kind: 'text', text: 'Ligne' }]));
  const text = latin1(bytes);

  it('Given un document, Then en-tête %PDF-1.4, %%EOF final, trailer avec /Root et /Info, aucune date ni action', () => {
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.endsWith('%%EOF\n')).toBe(true);
    expect(text).toMatch(/trailer\n<< \/Size 8 \/Root 1 0 R \/Info 5 0 R >>/);
    expect(text).toContain('/Producer (Spartiate)');
    for (const forbidden of ['/CreationDate', '/ModDate', '/JavaScript', '/JS', '/URI', '/Launch', '/OpenAction', '/AA', '/EmbeddedFile', '/Encrypt']) expect(text).not.toContain(forbidden);
  });

  it('Given la table xref, Then chaque décalage pointe exactement « n 0 obj » et startxref pointe « xref »', () => {
    const startxref = Number(/startxref\n(\d+)\n%%EOF/.exec(text)?.[1]);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');
    const entries = [...text.slice(startxref).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    expect(entries).toHaveLength(7);
    entries.forEach((offset, i) => expect(text.slice(offset, offset + `${String(i + 1)} 0 obj`.length)).toBe(`${String(i + 1)} 0 obj`));
  });

  it('Given des parenthèses et une barre oblique inverse, Then échappées dans la chaîne littérale', () => {
    expect(text).toContain('(Bilan \\(essai\\) \\\\ fin) Tj');
  });

  it('Given le même document deux fois, Then les mêmes octets (déterministe)', () => {
    expect(writePdf(spec([{ kind: 'title', text: 'Bilan (essai) \\ fin' }, { kind: 'text', text: 'Ligne' }]))).toEqual(bytes);
  });

  it('Given /Length de chaque flux, Then égale au nombre d’octets entre stream et endstream', () => {
    for (const m of text.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
      const start = (m.index ?? 0) + m[0].length;
      expect(text.slice(start + Number(m[1]), start + Number(m[1]) + 10)).toBe('\nendstream');
    }
  });
});

describe('writePdf relu par pdf.js', () => {
  it('Given titre, texte, lignes et barres en français, Then pdf.js lit le même texte', async () => {
    const pages = await pagesOf(
      writePdf(
        spec([
          { kind: 'title', text: 'Bilan de novembre 2026' },
          { kind: 'heading', text: 'Poids (tendance)' },
          { kind: 'row', label: 'Tendance au 1er novembre 2026', value: '80,4 kg' },
          // Séparateur de milliers du formateur français (U+202F) : écrit 0xA0 en WinAnsi, relu comme une espace.
          { kind: 'row', label: 'Énergie par jour', value: `2${String.fromCharCode(0x202f)}501 kcal` },
          { kind: 'bar', label: 'Pectoraux', value: '62 · Intermédiaire', ratio: 0.62 },
          { kind: 'space' },
          { kind: 'text', text: 'Pas de données ce mois-ci. Côté « récupération » : œdème, été, ça – rien…', muted: true },
        ]),
      ),
    );
    expect(pages).toHaveLength(1);
    const all = (pages[0]?.join('\n') ?? '').replace(/\u00a0/g, ' ');
    expect(all).toContain('2 501 kcal');
    for (const expected of ['Bilan de novembre 2026', 'Poids (tendance)', 'Tendance au 1er novembre 2026', '80,4 kg', 'Énergie par jour', 'Pectoraux', '62 · Intermédiaire', 'Côté « récupération » : œdème, été, ça – rien…', 'Page 1 sur 1']) {
      expect(all).toContain(expected);
    }
  });

  it('Given plus de lignes qu’une page n’en tient, Then plusieurs pages, chaque ligne lue une fois, pied « Page n sur N »', async () => {
    const blocks: PdfBlock[] = Array.from({ length: 120 }, (_, i) => ({ kind: 'row', label: `Ligne ${String(i + 1)}`, value: String(i + 1) }));
    const pages = await pagesOf(writePdf(spec(blocks)));
    expect(pages.length).toBeGreaterThanOrEqual(2);
    const lines = pages.flat();
    for (let i = 1; i <= 120; i += 1) expect(lines.filter((l) => l.startsWith(`Ligne ${String(i)} `) && l.endsWith(` ${String(i)}`))).toHaveLength(1);
    pages.forEach((p, i) => expect(p).toContain(`Page ${String(i + 1)} sur ${String(pages.length)}`));
  });

  it('Given une barre de part invalide (NaN, < 0, > 1), Then bornée ; le PDF reste lisible', async () => {
    const pages = await pagesOf(writePdf(spec([{ kind: 'bar', label: 'Pectoraux du mois', value: '1 série', ratio: Number.NaN }, { kind: 'bar', label: 'Dorsaux du mois', value: '2 séries', ratio: 4 }, { kind: 'bar', label: 'Épaules du mois', value: '3 séries', ratio: -1 }])));
    expect(pages[0]?.join(' ')).toContain('Pectoraux du mois 1 série');
    expect(pages[0]?.join(' ')).toContain('Épaules du mois 3 séries');
  });
});

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PDFFont } from 'pdf-lib';

function printable(value: string, font: PDFFont) {
  const clean = value.normalize('NFC')
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[contato omitido]')
    .replace(/\b(?:\d{3}\.?){2}\d{3}-?\d{2}\b/g, '[documento omitido]')
    .replace(/(?:\+55[ .-]?)?(?:\(\d{2}\)|\b\d{2})?[ .-]?\d{4,5}[ .-]?\d{4}\b/g, '[contato omitido]');
  return [...clean].map(character => {
    if (character === '\n') return character;
    try {
      font.encodeText(character);
      return character;
    } catch {
      return '?';
    }
  }).join('');
}

export async function courtesyPdf(source: ArrayBuffer, recipient: string, serial: string, message?: string, sender?: string) {
  const pdf = await PDFDocument.load(source);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const ink = rgb(.07, .2, .25);
  const gold = rgb(.65, .48, .21);
  const titleFont = await pdf.embedFont(StandardFonts.TimesRoman);
  const signature = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const name = printable(recipient, font);
  const original = pdf.getPages();
  if (!original.length || original.length > 500) throw new Error('Unsupported page count');
  const footer = (page: (typeof original)[number]) => {
    const box = page.getCropBox();
    const label = 'BIO-IA™ · ' + name + ' · Exemplar ' + serial;
    const size = Math.min(8, (box.width - 24) / font.widthOfTextAtSize(label, 1));
    if (size < 4 || box.height < 40) throw new Error('Unsupported page dimensions');
    const width = font.widthOfTextAtSize(label, size);
    page.drawText(label, { x: box.x + (box.width - width) / 2, y: box.y + 8, size, font, color: ink, opacity: .83 });
  };
  for (const page of original) footer(page);
  pdf.setTitle('Biologia da IA · ' + serial);
  pdf.setAuthor('Mayla de Oliveira Lemos');
  if (!message) return pdf.save();

  const dedication = pdf.insertPage(1, [595, 842]);
  dedication.drawRectangle({ x: 24, y: 24, width: 547, height: 794, borderColor: gold, borderWidth: .8 });
  dedication.drawText('BIOLOGIA DA IA', { x: 52, y: 779, size: 11, font, color: gold });
  dedication.drawText(sender ? 'Um presente para você' : 'Um presente da autora', {
    x: 52, y: 732, size: 31, font: titleFont, color: ink,
  });
  dedication.drawLine({ start: { x: 52, y: 713 }, end: { x: 142, y: 713 }, color: gold, thickness: 1 });
  const paragraphs = [name + ',', '', printable(message, font), '', 'Com carinho,'];
  let y = 673;
  for (const paragraph of paragraphs.join('\n').split('\n')) {
    let line = '';
    const width = (text: string) => font.widthOfTextAtSize(text, 12);
    const writeLine = () => {
      dedication.drawText(line, { x: 52, y, size: 12, font, color: ink });
      y -= 16;
      line = '';
    };
    for (const word of paragraph.split(/ +/)) {
      const candidate = line ? line + ' ' + word : word;
      if (width(candidate) <= 480) {
        line = candidate;
        continue;
      }
      if (line) writeLine();
      if (width(word) <= 480) {
        line = word;
        continue;
      }
      for (const character of word) {
        if (width(line + character) > 480) writeLine();
        line += character;
      }
    }
    dedication.drawText(line, { x: 52, y, size: 12, font, color: ink });
    y -= 16;
  }
  dedication.drawText(printable(sender ?? 'Mayla de Oliveira Lemos', signature), {
    x: 52, y: y - 10, size: 16, font: signature, color: ink,
  });
  dedication.drawText('Exemplar ' + serial, { x: 52, y: 54, size: 9, font, color: gold });
  footer(dedication);
  return pdf.save();
}

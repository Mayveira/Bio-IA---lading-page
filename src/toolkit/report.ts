import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { fields, cycles } from './project';
import { instruments } from './instruments';
import { gates } from './gates';
import type { Initiative } from './project';

export async function projectReport(project: Initiative) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const color = rgb(.07, .20, .25);
  pdf.setTitle('Prontuário Digital BIO-IA');
  pdf.setAuthor('Mayla de Oliveira Lemos');
  let page = pdf.addPage([595, 842]);
  let y = 780;

  function print(value: string, heading = false) {
    const face = heading ? bold : font;
    const size = heading ? 14 : 11;
    // Standard PDF fonts support Western European accents but have limited Unicode coverage.
    const clean = [...value].map(character => {
      try { face.encodeText(character); return character; } catch { return ' '; }
    }).join('');
    const lines: string[] = [];
    let line = '';
    for (const character of clean) {
      if (character === '\n' || face.widthOfTextAtSize(line + character, size) > 490) {
        lines.push(line.trimEnd());
        line = character === '\n' ? '' : character;
      } else {
        line += character;
      }
    }
    lines.push(line);
    for (const text of lines) {
      if (y < 62) {
        page = pdf.addPage([595, 842]);
        y = 780;
      }
      page.drawText(text, { x: 52, y, size, font: face, color });
      y -= heading ? 22 : 16;
    }
  }

  print('BIO-IA™ Toolkit · Prontuário Digital', true);
  print('Mayla de Oliveira Lemos · Versão ' + project.revision);
  print(project.fields.name, true);
  print(project.status + ' · ' + cycles[project.cycle]);
  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    if (key !== 'name' && project.fields[key].trim()) print(fields[key] + ' — ' + project.fields[key]);
  }
  for (const instrument of instruments) {
    const response = project.responses[instrument.id];
    if (!response || !Object.values(response).some(value => value.trim())) continue;
    print(instrument.id + ' · ' + instrument.title, true);
    instrument.fields.forEach((label, index) => {
      const answer = response['f' + index];
      if (answer?.trim()) print(label + ' — ' + answer);
    });
  }
  if (project.records.length) {
    print('Registros da iniciativa', true);
    for (const record of project.records) print([record.kind, record.text, record.owner, record.date.slice(0, 10)].filter(Boolean).join(' · '));
  }
  if (project.gates?.length) {
    print('Histórico de gates declarados', true);
    for (const decision of project.gates) print([gates[decision.gate][0], decision.state, decision.owner, decision.at.slice(0, 10),
      decision.rationale, decision.evidence, decision.conditions, decision.pending].filter(Boolean).join(' · '));
  }
  return pdf.save();
}

import { rankOpportunities } from './planning';
import { assessPlan, scenarioNames } from './finance';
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
  for (const name of scenarioNames) {
    const plan = project.financial?.[name];
    if (!plan) continue;
    const result = assessPlan(plan);
    const money = (value: number) => (value / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    print('Cenário ' + name, true);
    print([plan.basis, 'Confiança ' + plan.confidence, plan.months + ' meses'].join(' · '));
    print('Custo total ' + money(result.cost) + ' · Benefícios ' + money(result.benefit) + ' · Líquido ' + money(result.net));
    print('ROI ' + (result.roi === null ? 'indefinido' : result.roi.toFixed(1) + '%') +
      ' · Payback ' + (result.payback === null ? 'fora do horizonte' : result.payback + ' mês(es)'));
    if (plan.assumptions) print('Premissas — ' + plan.assumptions);
    if (plan.source) print('Fontes — ' + plan.source);
    if (plan.capacity) print('Capacidade liberada — ' + plan.capacity);
    if (plan.qualitative) print('Benefícios qualitativos — ' + plan.qualitative);
  }
  if (project.planning?.opportunities.length) {
    print('Matriz de Oportunidades', true);
    for (const item of rankOpportunities(project.planning)) {
      print(item.name + ' · ' + (item.score === null ? 'Eliminada: ' + item.blocker : item.score + '/100'));
    }
  }
  if (project.planning?.milestones.length) {
    print('Roadmap por ciclos', true);
    const milestones = [...project.planning.milestones].sort((a, b) => a.due.localeCompare(b.due));
    for (const item of milestones) {
      print([item.due, item.name, cycles[item.cycle], item.done ? 'Concluído' : 'Pendente', item.owner,
        item.deliverable, item.dependency].filter(Boolean).join(' · '));
    }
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

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PDFFont } from 'pdf-lib';
import { point } from '../src/discover/radar';
import type { Result } from '../src/discover/scoring';
import { scoringVersion } from '../src/discover/content';

const ink = rgb(0.07, 0.2, 0.25);
const paper = rgb(0.977, 0.979, 0.968);
const forest = rgb(0.09, 0.25, 0.20);
const ivory = rgb(0.99, 0.99, 0.96);
const gold = rgb(0.94, 0.85, 0.60);
const colors = [rgb(0.34, 0.52, 0.42), rgb(0.22, 0.49, 0.65), rgb(0.54, 0.45, 0.67)];

function supported(font: PDFFont, text: string) {
  return Array.from(text.normalize('NFC'))
    .map((character) => {
      try {
        font.encodeText(character);
        return character;
      } catch {
        return '?';
      }
    })
    .join('');
}

export async function discoverPdf(name: string, title: string, version: string, outcome: Result,
  responses: { title: string; items: { question: string; answer: string }[] }[] = []) {
  const document = await PDFDocument.create();
  document.setTitle('BIO-IA Discovery');
  const normal = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const width = 595;
  const height = 842;
  const margin = 48;
  const lineWidth = width - 2 * margin;
  let page = document.addPage([width, height]);
  let y = height - margin;
  function background() {
    page.drawRectangle({ x: 0, y: 0, width, height, color: paper });
  }
  background();

  function print(text: string, size = 11, font = normal, color = ink) {
    const lines: string[] = [];
    let line = '';
    for (const word of supported(font, text).split(/\s+/)) {
      const candidate = line ? line + ' ' + word : word;
      if (font.widthOfTextAtSize(candidate, size) > lineWidth && line) {
        lines.push(line);
        line = word;
      } else line = candidate;
      while (font.widthOfTextAtSize(line, size) > lineWidth) {
        let end = line.length - 1;
        while (font.widthOfTextAtSize(line.slice(0, end), size) > lineWidth) end--;
        lines.push(line.slice(0, end));
        line = line.slice(end);
      }
    }
    if (line) lines.push(line);
    for (const entry of lines) {
      if (y < margin + size) {
        page = document.addPage([width, height]);
        background();
        y = height - margin;
      }
      page.drawText(entry, { x: margin, y, size, font, color });
      y -= size * 1.45;
    }
    y -= 4;
  }

  page.drawRectangle({ x: 30, y: 672, width: width - 60, height: 140, color: forest, borderWidth: 0 });
  y = 778;
  print('BIO-IA™ DISCOVERY', 11, bold, gold);
  print('Seu diagnóstico de maturidade em IA', 24, bold, ivory);
  print(title, 13, normal, ivory);
  y = 644;
  print('Participante: ' + name, 12, bold);
  print(
    outcome.profile
      ? `Perfil de evolução: ${outcome.profile} (${outcome.total}/100)`
      : 'Perfil geral indisponível por falta de respostas válidas.',
  );
  print(
    'Dimensões prioritárias: ' +
      outcome.results
        .filter(({ id }) => outcome.priorities.includes(id))
        .map(({ title }) => title)
        .join(', ') +
      '.',
  );
  if (outcome.results.every(({ score }) => score !== null)) {
    const centerX = 155;
    const centerY = y - 96;
    for (const range of [0.25, 0.5, 0.75, 1, -1]) {
      const nodes = outcome.results.map(({ score }, index) => {
        const [dx, dy] = point(index, range === -1 ? score! / 100 : range, 0, 67);
        return { x: centerX + dx, y: centerY - dy };
      });
      for (const [index, start] of nodes.entries()) {
        page.drawLine({
          start,
          end: nodes[(index + 1) % nodes.length],
          thickness: range === -1 ? 2 : 0.5,
          color: ink,
          opacity: range === -1 ? 0.9 : 0.35,
        });
        if (range === -1) page.drawCircle({ ...start, size: 3, color: colors[index] });
      }
    }
    outcome.results.forEach(({ title, score }, index) => {
      page.drawText(`${title}  ${score}/100`, {
        x: 275,
        y: centerY + 20 - index * 20,
        font: bold,
        size: 11,
        color: colors[index],
      });
    });
    y -= 162;
  } else print('Radar indisponível enquanto houver dimensões sem pontuação.');

  for (const [index, area] of outcome.results.entries()) {
    if (y < 160) {
      page = document.addPage([width, height]);
      background();
      y = height - margin;
    }
    page.drawRectangle({ x: margin, y: y - 5, width: lineWidth, height: 24, color: rgb(.91, .94, .91) });
    print(
      `${area.title}: ${area.score === null ? 'evidências insuficientes' : area.score + '/100'} · ${area.valid} respostas válidas`,
      13,
      bold,
      colors[index],
    );
    print('Pontos fortes percebidos', 11, bold);
    if (!area.strengths.length) print('Nenhum ponto forte foi destacado nas respostas válidas.');
    for (const strength of area.strengths) print('• ' + strength);
    print('Oportunidades e passos práticos', 11, bold);
    if (!area.recommendations.length)
      print(
        area.score === null
          ? 'Confirme exemplos com a equipe para responder aos itens em aberto.'
          : 'Mantenha as práticas regulares e revise quando houver mudanças.',
      );
    for (const action of area.recommendations) print('• ' + action);
  }
  print('Jornada de leitura', 14, bold);
  outcome.reading.forEach(({ title, chapters }, index) => print(`${index + 1}. ${chapters} — ${title}.`));
  if (!outcome.reading.length)
    print('Revise as respostas sem evidências para receber indicações personalizadas.');
  print(
    'Biologia da IA apresenta Base, Inteligência e Organização. O BIO-IA™ Toolkit é uma proposta de materiais para aplicar o framework.',
  );
  print('Limitações metodológicas', 14, bold);
  print(
    'Autoavaliação orientativa baseada nas respostas do participante. Não representa validação científica, auditoria ou certificação profissional. Respostas não aplicáveis não entram no cálculo.',
  );
  print(`Questionário ${version} · pontuação ${scoringVersion}`, 9);
  if (responses.length) {
    page = document.addPage([width, height]);
    background();
    y = height - margin;
    print('Suas respostas', 20, bold, forest);
    for (const { title, items } of responses) {
      if (y < 180) {
        page = document.addPage([width, height]);
        background();
        y = height - margin;
      }
      print(title, 14, bold, forest);
      for (const { question, answer } of items) {
        print(question, 11, bold);
        print(answer);
      }
    }
  }
  const pages = document.getPages();
  pages.forEach((sheet, index) => {
    sheet.drawLine({ start: { x: margin, y: 34 }, end: { x: width - margin, y: 34 }, color: forest, thickness: .45 });
    sheet.drawText('BIO-IA™ Discovery  •  ' + (index + 1) + '/' + pages.length,
      { x: margin, y: 20, size: 8, font: normal, color: forest });
  });
  return document.save();
}

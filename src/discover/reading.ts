export const readingMap = {
  fundamentals: { title: 'Fundamentos e estratégia', chapters: 'Capítulos 1 e 2' },
  data: { title: 'Conhecimento em dados', chapters: 'Capítulo 3' },
  models: { title: 'Modelos e inteligência', chapters: 'Capítulo 4' },
  integration: { title: 'Integrações e memória', chapters: 'Capítulos 5 a 7' },
  governance: { title: 'Governança, segurança e ética', chapters: 'Capítulos 8 a 10' },
  architecture: { title: 'Arquitetura e agentes', chapters: 'Capítulos 11 a 13' },
  adoption: { title: 'Adoção, competências e métricas', chapters: 'Capítulos 14 a 16' },
  evolution: { title: 'Evolução da IA', chapters: 'Capítulos 17 a 19' },
} as const;

export type ReadingTopic = keyof typeof readingMap;

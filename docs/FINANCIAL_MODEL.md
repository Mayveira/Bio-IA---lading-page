# Modelo financeiro

O motor TypeScript usa centavos inteiros. Soma investimento inicial e custos por período, calcula benefícios financeiros, líquido e ROI, e devolve o fluxo acumulado. O ROI é indefinido com custo zero. O payback é o primeiro período da recuperação que se mantém até o fim do horizonte. Benefícios qualitativos e capacidade liberada ficam fora do cálculo. Classifique cada valor em uma única categoria para evitar dupla contagem.

Os cenários Conservador, Intermediário e Otimista são opcionais e persistem no Prontuário. Cada cenário informa horizonte, valores mensais constantes, investimento inicial e custo de descontinuação no último mês. Registre premissas, fonte, confiança e caráter estimado ou observado. Horas liberadas e benefícios qualitativos são documentados separadamente. O resumo vai para o PDF e o cenário completo para o backup JSON. Valores diferentes a cada mês permanecem como extensão futura.

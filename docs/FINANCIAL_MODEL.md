# Modelo financeiro

O motor TypeScript usa centavos inteiros. Soma investimento inicial e custos por período, calcula benefícios financeiros, líquido e ROI, e devolve o fluxo acumulado. O ROI é indefinido com custo zero. O payback é o primeiro período da recuperação que se mantém até o fim do horizonte. Benefícios qualitativos e capacidade liberada ficam fora do cálculo. Classifique cada valor em uma única categoria para evitar dupla contagem.

O motor está coberto por testes unitários. Cadastro dos três cenários, premissas e integração visual com o Prontuário estão pendentes.

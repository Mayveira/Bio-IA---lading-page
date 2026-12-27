# Instrumentos

O catálogo T01–T12 está em src/toolkit/instruments.ts. Cada formulário grava seus campos no prontuário pelo identificador do instrumento e exporta as respostas no mesmo backup. A ordem dos campos é parte do esquema v1. O contador mede preenchimento.

Os formulários atuais registram textos. Matrizes com linhas repetíveis, critérios eliminatórios automatizados, comparadores, representação visual da arquitetura e checklists estruturados exigem implementação própria.

A T02 também tem uma matriz no Prontuário. Ela compara oportunidades por impacto, viabilidade, complexidade e risco, com pesos configuráveis. Complexidade e risco são invertidos no cálculo. Uma oportunidade com critério eliminatório registrado aparece como eliminada e fica fora da classificação numérica.

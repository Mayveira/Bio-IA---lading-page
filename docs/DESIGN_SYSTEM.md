# Sistema visual

Fundo #F6F5F2, texto #12343F, Base #56846A, Inteligência #397EA5 e Organização #8974AB. A interface usa Lato hospedada localmente, fundos claros, formas translúcidas, navegação minimalista e espaçamento amplo. A animação orgânica respeita `prefers-reduced-motion`.

O nome da marca aparece em texto enquanto o BIO Origin oficial estiver pendente. A capa mantém um espaço reservado identificado na interface. Use exclusivamente a arte autorizada para esses elementos.

| Arquivo autorizado em `public/oficial/` | Uso |
| --- | --- |
| `bio-origin.svg` ou variante WebP, PNG ou JPG | Cabeçalho e rodapé |
| `capa.webp` ou variante PNG ou JPG | Mockup com a capa original |
| `key-visual.webp` ou variante PNG, JPG ou SVG | Visual do hero |
| `manifesto.mp4` + `manifesto.pt.vtt` | Vídeo e legendas acessíveis |
| `sumario.html` | Sumário validado, em HTML independente |
| `capitulo-demonstrativo.pdf` | Trecho público autorizado, incluído explicitamente pelo Git |

A regra do Git ignora PDFs por padrão, com exceção do caminho exato do capítulo demonstrativo. O Pages aceita arquivos estáticos de até 25 MiB. Confirme dimensões, legenda e comportamento responsivo com os arquivos oficiais. Use `PUBLIC_SUPPORT_EMAIL` para exibir o canal aprovado.

## Heurísticas de Nielsen na landing page

| Heurística | Aplicação |
| --- | --- |
| Visibilidade do status | A oferta comunica pré-lançamento ou preço disponível. Formulários anunciam envio, sucesso e falha. |
| Correspondência com o mundo real | Um assistente de documentos ilustra o que acontece nas três dimensões. |
| Controle e liberdade | Links de seção e painéis nativos permitem explorar e voltar sem se cadastrar. |
| Consistência e padrões | Hierarquia de links e botões, etiquetas e estados em português são consistentes. |
| Prevenção de erros | A interface apresenta ações comerciais quando disponíveis, exige campos essenciais e bloqueia envios simultâneos. |
| Reconhecimento | Menu, nomes das dimensões e perguntas orientam o visitante sem exigir memorização. |
| Flexibilidade | Leitura linear, atalhos para conteúdo e operação por teclado. |
| Estética e minimalismo | Uma ação principal no hero, benefícios concretos e materiais editoriais em uma seção própria. |
| Recuperação de erros | Mensagens contextualizadas orientam a nova tentativa e mantêm os dados do formulário. |
| Ajuda | FAQ, condições comerciais, política de privacidade e suporte quando configurado. |

A demonstração de um assistente de documentos é um exemplo didático da landing. A capa original pode aparecer na abertura e no bloco do livro quando o arquivo estiver disponível. O painel de direção visual e os cartazes enviados orientam composição e copy sem serem usados como capa.

[NN/g · 10 Usability Heuristics for User Interface Design](https://www.nngroup.com/articles/ten-usability-heuristics/)

## Referência comercial

A página segue a composição apresentada para BIO-IA™ com uma abertura em creme, detalhes dourados, três cartões do framework, um diagnóstico inicial e as opções de jornada. O diagnóstico é uma autoavaliação no navegador com sugestões por dimensão. Ele não persiste as respostas. A oferta do livro exibe o preço apenas quando a API habilita vendas. O Toolkit e o conjunto aparecem como propostas, sem valores ou links de compra. O visual da capa na abertura está identificado como provisório até o recebimento do arquivo original.

## Navegação do site

A inicial resume o framework, o diagnóstico e as opções de jornada. As páginas `/livro`, `/diagnostico`, `/toolkit`, `/autora` e `/faq` aprofundam os assuntos e compartilham navegação, rodapé e identidade visual. A navegação marca a página atual. O formulário de compra e o cadastro ficam em `/livro` e dependem do estado retornado pelo Worker. A consulta pós-pagamento permanece em `/pedido`.

A capa em creme ganha contraste sobre um painel verde-floresta na página inicial e na página do livro. O componente compartilha a mesma moldura, preserva a proporção do arquivo original e aceita WebP, PNG ou JPEG. Enquanto o arquivo não estiver no projeto, o painel exibe uma capa provisória identificada.

A referência aprovada combina folhas para Base, rede luminosa para Inteligência e uma estrutura de células para Organização. A versão de revisão usa motivos em CSS quando as artes ainda não estão no projeto. Para usar os arquivos autorizados, coloque em `public/oficial/` as artes `base.webp`, `inteligencia.webp`, `organizacao.webp` e `diagnostico.webp` ou as respectivas versões PNG/JPG. A capa e o logo oficiais mantêm as convenções de arquivo descritas acima.

## Discovery

A interface usa Lato, fundo #F6F5F2 e texto #12343F. Base usa #56846A, Inteligência #397EA5 e Organização #8974AB. Cada etapa anuncia avanço, suporta teclado, permite retornar e exibe opções explícitas de resposta. O radar tem pontuações equivalentes em texto. O PDF usa a mesma paleta e tipografia embutida padrão para manter o arquivo leve. A identidade usa os arquivos oficiais quando disponíveis no site. Referência de acessibilidade para o lançamento: WCAG 2.2 AA.

## BIO-IA™ Toolkit

O Prontuário reutiliza SiteLayout, Lato e a paleta BIO-IA™. Estados têm texto, foco visível, rótulos e layout responsivo.

O Toolkit concentra os tokens de cor, contorno, raio, foco e área de toque em `src/styles/toolkit.css`. A abertura usa sobreposições translúcidas da paleta oficial. A página utiliza títulos em Lato, botões primários para criação e gravação, ações secundárias contornadas e indicação textual de iniciativa selecionada. Os atalhos de seção e os painéis expansíveis permitem explorar formulários longos com teclado e em telas pequenas.

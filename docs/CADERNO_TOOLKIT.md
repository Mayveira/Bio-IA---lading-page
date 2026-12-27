# Caderno de Aplicação no Toolkit

A fonte desta revisão foi o PDF de 18 páginas anexado por Mayla de Oliveira Lemos. A primeira página foi renderizada como imagem da capa do Caderno. O PDF integral e os documentos editáveis ficam fora dos arquivos públicos e do Git.

Os instrumentos E1–E11 preservam os nomes do Caderno. O Prontuário Digital já usa uma sequência T01–T12. A tabela em `src/toolkit/caderno.ts` relaciona as funções sem tratar as duas numerações como equivalentes. A escala cumulativa por evidência do Caderno é diferente da autoavaliação gratuita Discovery.

## Biblioteca privada

O pacote de revisão tem 15 arquivos DOCX, incluindo os 11 modelos e as quatro seções complementares. A versão Word é uma conversão editorial, sujeita à conferência autoral. Em homologação, extrair o pacote e gravar os arquivos com as chaves `toolkit/word/v1/<id>.docx` no bucket privado já usado pelo Worker. Confirmar todos os arquivos antes de ativar as vendas.

A biblioteca usa o token individual de entrega enviado por e-mail. O Worker exige pedido pago, entrega com token válido e produto `bio-ia-toolkit` ou `biologia-da-ia-com-toolkit`. O acesso do livro isolado não inclui Word. Reembolso, revogação ou expiração impedem o download. Links de download e respostas são privados e sem cache. A página pública lista títulos e resumos. Os arquivos requerem autorização do Worker.

A loja ainda cria pedidos apenas para o livro. O catálogo comercial, o checkout do Toolkit e do conjunto, os preços e a homologação em Cloudflare continuam pendentes. Nenhum arquivo deve ser copiado para um Site estático público.

## Campanha e cortesia

A proposta da Semana do Natal (21–27/12/2026) usa o conceito **Presenteie com novas perspectivas** e os fluxos Comprar para mim e Comprar para presentear alguém. O cartão digital deve distinguir comprador e destinatário, carregar uma dedicatória opcional e liberar acesso individual após pagamento confirmado. A edição de cortesia é um fluxo de concessão separado, com destinatários selecionados pela autora, sem contrapartida. Ambos dependem de entrega validada e aprovação final da campanha.

## Assistente com modelo real

Use `PUBLIC_TOOLKIT_REVIEW=true PUBLIC_TOOLKIT_QWEN=true` no build local para habilitar o Qwen2.5-0.5B-Instruct quantizado. O Worker do navegador recebe somente o texto digitado na caixa do assistente. No primeiro uso, o navegador busca o modelo fixado por revisão no Hugging Face e os recursos do runtime. A inferência roda no dispositivo. O modelo pesa cerca de 520 MB. A qualidade deve ser avaliada antes de oferecer a opção ao público. Execução real em Node com o arquivo local retornou texto em português, mas o caso de Baseline obteve uma pergunta genérica. Safari e iPhone não foram validados. A opção permanece desligada no build de produção. O build experimental inclui um WASM de aproximadamente 26 MiB e não está pronto para hospedagem em plataformas com limite de 25 MiB por arquivo.

## Cortesia da autora e proteção da leitura

A apresentação pública tem apenas as jornadas de leitura própria e presente. A rota `/api/admin/cortesia/` valida Cloudflare Access pelo Worker e exige que a identidade corresponda a `COURTESY_OWNER_EMAIL`. Suba o HTML de `admin-assets/cortesia/index.html` e a arte original nas chaves privadas `admin/cortesia/index.html` e `admin/cortesia/dedicatoria.jpg`. A autora emite cada exemplar, consulta a lista de presentes e pode copiar, compartilhar ou abrir a mensagem como rascunho de e-mail. O envio ocorre no aplicativo escolhido pela autora. A identificação usa a conta autorizada no Cloudflare Access.

O Adobe Acrobat permite senhas de abertura e restrições de cópia, impressão e edição. Senhas de arquivo podem ser repassadas. Readium LCP usa conteúdo criptografado, servidor de licenças e aplicativos leitores compatíveis. Seu ecossistema adiciona integração e custos operacionais. A abordagem proposta para BIO-IA combina arquivo privado, link individual por exemplar, acesso expirável e revogável e marca d'água individual. Esses controles limitam acesso e desincentivam redistribuição. Uma cópia já baixada e capturas de tela continuam possíveis.

- https://helpx.adobe.com/acrobat/using/securing-pdfs-passwords.html
- https://www.edrlab.org/readium-lcp/

## Emissão individual de cortesia

Aplique a migração `0003_courtesy.sql`, configure `COURTESY_OWNER_EMAIL` com a identidade da autora no Cloudflare Access e mantenha seu e-mail na lista administrativa. Configure `SITE_ORIGIN`, `DOWNLOAD_SECRET`, `RATE_SECRET` e `BOOK_KEY`. Carregue o original e os ativos do painel no R2 privado. Proteja `/api/admin/*` pelo Cloudflare Access. O destinatário abre o cartão individual em `/presente/#<token>`. A página consulta o Worker e disponibiliza o PDF personalizado enquanto a cortesia estiver válida. Links diretos já enviados continuam válidos até a expiração ou revogação.

O painel em `/api/admin/cortesia/` emite um exemplar com nome e número de série no rodapé das páginas internas e uma página de dedicatória. O banco aplica unicidade à série e mantém o token como hash. O e-mail fica no registro privado, sem impressão no rodapé. O link vale sete dias. Renovar preserva o PDF e a série e invalida o link anterior. Revogar derruba o acesso. A emissão retorna o link do cartão para compartilhar. A página mostra apenas o nome do destinatário e a validade. Inclua uma dedicatória pessoal ou use a dedicatória padrão. O envio é manual e não existe comprovação de leitura.

O original de homologação deve ser PDF não criptografado, de até 8 MB e 500 páginas. Valide legibilidade do rodapé, páginas rotacionadas, caracteres não latinos e consumo de CPU/memória com o livro definitivo antes de disponibilizar. A implementação usa fonte PDF padrão, com substituição de caracteres não suportados. Defina retenção das cópias no R2 e dos registros no D1 antes do uso com destinatários reais. O fluxo de compras não foi alterado.

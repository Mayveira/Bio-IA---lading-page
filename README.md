# BIO-IA™ · Biologia da IA

Página para divulgação e venda direta do livro digital de Mayla de Oliveira Lemos. A vitrine estática funciona sem credenciais. A compra e o cadastro só aparecem ativos com configuração do serviço.

## Ambiente local

Requer Node.js 22.12 ou superior. Instale as dependências com `npm ci`. Em terminais separados, execute:

```sh
npx wrangler d1 migrations apply DB --local --config worker/wrangler.toml
npm run worker
npm run dev -- --host localhost --port 3000
```

Acesse `http://localhost:3000`. O Vite encaminha `/api` ao Worker em `127.0.0.1:8787`. Para testar uma configuração própria, copie `worker/.dev.vars.example` para `worker/.dev.vars`. Use `PUBLIC_LOCAL_ADMIN=true` para renderizar o campo de token administrativo em builds exclusivamente locais. O Worker aceita esse token somente com `MODE=local`.

```sh
npm run check
npm run build
npm test
npx playwright install chromium
npm run test:browser
```

O teste de integração executa Worker, D1 e R2 locais e simula os fornecedores. Use `CHROMIUM_PATH` se optar por um Chromium compatível já instalado. Para testar os templates estáticos, rode `npm run preview -- --host localhost --port 3000` após o build.

## Documentação

- [Produto](docs/PRODUCT.md) e [prioridades](docs/BACKLOG.md)
- [Arquitetura](docs/ARCHITECTURE.md) e [sistema visual](docs/DESIGN_SYSTEM.md)
- [Pagamentos](docs/PAYMENTS.md), [segurança e privacidade](docs/SECURITY.md)
- [Deploy de homologação](docs/DEPLOYMENT.md), [plano de testes](docs/TEST_PLAN.md) e [custos](docs/COSTS.md)

### BIO-IA™ Discovery

Abra `/discover` para usar as trilhas aprovadas. O resultado local não requer credenciais. Veja [configuração e métricas](docs/DIAGNOSTIC.md), [pontuação](docs/DIAGNOSTIC_SCORING.md), [dados](docs/DATA_MODEL.md) e [privacidade](docs/PRIVACY.md) para habilitar o relatório em homologação.

## Homologação local do Toolkit

Execute `ASTRO_TELEMETRY_DISABLED=1 PUBLIC_TOOLKIT_REVIEW=true npm run build` e depois `npm run preview -- --host 127.0.0.1`. Abra `/prontuario` no endereço informado. Use dados fictícios. A flag de homologação deve ficar desabilitada em produção.

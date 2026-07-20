# ctech-vanity

Cloudflare Worker que serve redirects `go-import` para os módulos Go do ecossistema CTech, permitindo `go get gopkg.aoctech.app/<module>` sem depender de um repositório público único ou de infraestrutura AWS.

Zero custo (Cloudflare Workers free tier), zero infraestrutura própria — só o Worker e o mapa estático de módulos.

## Como funciona

O Worker está ligado à rota `gopkg.aoctech.app/*`. Para cada requisição:

- Se `?go-get=1` (requisição de descoberta do `go` tool), responde com uma página HTML mínima contendo a meta tag `go-import`.
- Caso contrário, responde com um redirect 302 para o repositório GitHub real (útil para quem clica no link manualmente).
- Se o primeiro segmento do path não está no registro de módulos, responde `404`.

O `go` tool resolve o path a partir do primeiro segmento e sobe prefixos sozinho, então subpacotes (`gopkg.aoctech.app/api-commons/cache`) resolvem para o mesmo módulo pai sem necessidade de entradas extras no mapa.

## Registro de módulos

Definido em [`src/modules.ts`](src/modules.ts):

| Módulo | Repositório |
|---|---|
| `api-commons` | `github.com/artur-oliveira/ctech-go-common` |
| `dfe` | `github.com/artur-oliveira/ctech-dfe` |
| `account` | `github.com/artur-oliveira/ctech-account` |
| `wallet` | `github.com/artur-oliveira/ctech-wallet` |

Adicionar um módulo novo é uma entrada nova em `MODULES` — não depende da ordem de deploy do repositório alvo.

## Desenvolvimento

```bash
npm install
npm run dev     # wrangler dev, porta local
npm test        # vitest
```

## Deploy

```bash
npx wrangler login
npm run deploy
```

Requer a zona `aoctech.app` já configurada na conta Cloudflare que executa o deploy.

## Verificação manual

```bash
for m in api-commons dfe account wallet; do
  echo "== $m =="
  curl -s "https://gopkg.aoctech.app/$m?go-get=1" | grep go-import
done
```

## Contexto

Parte do esforço de redução de duplicação de código entre stacks do CTech — ver `_analysis/cross-stack-duplication.md` no monorepo de análise. Plano de implementação original em [`docs/superpowers/plans/2026-07-17-cloudflare-vanity-import.md`](docs/superpowers/plans/2026-07-17-cloudflare-vanity-import.md).

## Licença

[Elastic License 2.0 (ELv2)](LICENSE.md) — mesma licença dos demais repositórios CTech.

## Implementation reference (file:line) — audited

**Despite the repo name, this is NOT a URL shortener.** It is the `go-import` meta redirect worker that
lets CTech Go modules be imported as `gopkg.aoctech.app/<module>` (the real code lives in GitHub repos).

- Route bound: `wrangler.toml:5-7` (`gopkg.aoctech.app/*`, zone `aoctech.app`); `main = src/index.ts:2`.
- `fetch` handler — `src/index.ts:15`. `?go-get=1` → HTML `go-import` meta (`goImportPage` `:5`);
  otherwise `302` to the real GitHub repo `:30`; unknown first segment → `404` `:20`.
- Module map — `src/modules.ts:1` (`MODULES`: `api-commons`, `dfe`, `account`, `wallet`);
  `resolveModule` `:8` keys on the first path segment. Subpackages resolve to the parent automatically.
- Served path → backing repo (verified by `curl` in "Verificação manual"):
  `gopkg.aoctech.app/api-commons` → `github.com/artur-oliveira/ctech-go-common`
  (this is the import path documented in `ctech-go-common`'s README).


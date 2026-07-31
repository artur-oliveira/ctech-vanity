# AGENTS.md — ctech-vanity

**Reuse me, don't fork.** This Cloudflare Worker is the `go-import` vanity redirect for the whole
CTech Go module ecosystem. If a new Go repo needs a `gopkg.aoctech.app/...` import path, add one entry
to `MODULES` here — do not stand up separate redirect infra.

## What it actually is (implementation, not hypothesis)

**Not** a URL shortener. It is a `go-import` meta redirect worker for `gopkg.aoctech.app/*`
(`wrangler.toml:5-7` routes that host). The `go` tool fetches `https://gopkg.aoctech.app/<module>?go-get=1`,
this Worker answers with an HTML page carrying `<meta name="go-import" ...>`, and the tool then clones
the real GitHub repo. This is what lets `gopkg.aoctech.app/api-commons` resolve to
`github.com/artur-oliveira/ctech-go-common` without the backing repo being public-facing.

## Flow (anchored to file:line in `src/`)

- `fetch` handler — `src/index.ts:15`. For `?go-get=1` returns `goImportPage` `:5` (HTML meta);
  otherwise `302` redirects to the real GitHub repo `:30`; unknown first path segment → `404` `:20`.
- Module map — `src/modules.ts:1` (`MODULES`): `api-commons`, `dfe`, `account`, `wallet` → their
  GitHub repos. `resolveModule` `:8` takes the first path segment. Subpackages
  (`gopkg.aoctech.app/api-commons/cache`) resolve to the parent module automatically — no extra entries.

## Deploy

`wrangler.toml` → `src/index.ts`, `compatibility_date = "2026-07-17"`. Requires the `aoctech.app`
Cloudflare zone. `npx wrangler login && npm run deploy`. Zero AWS infra; free-tier Worker.

## License

ELv2 (`LICENSE.md`) — same as the other CTech repos.

## Mandatory Documentation Policy

**Every code change MUST be documented.**

There are NO exceptions.

Any modification affecting behavior, architecture, APIs, integrations, configuration, deployment, security, business rules, or developer workflow MUST include the corresponding documentation update in the same change.

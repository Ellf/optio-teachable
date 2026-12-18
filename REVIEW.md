# Reviewing optio-teachable

A read-only TypeScript client for Teachable's v1 API, published to npm as `optio-teachable`. People
install it, so a careless change breaks code we never see.

## Blocks a merge

- **The public API stays stable.** Everything exported from `src/index.ts` is public: `TeachableClient`,
  the `*API` classes and their method names, parameters and defaults, `getRaw`, and every schema, type
  and helper in `src/v1/schemas.ts` (`export *`). Renaming, removing, reordering parameters, or narrowing
  a type is a breaking change. Flag it and ask for a line in the PR saying it needs a major version bump,
  or a non-breaking way to do it (keep the old name as an alias, add an optional parameter).
- **Schemas stay tolerant.** The Zod schemas are part of the public surface, and Teachable adds fields and
  values without notice. Flag a new `z.enum`, a required field the docs don't promise on every response,
  `.strict()`, or a narrower type (e.g. `string` to `email()`). New values should parse; follow the pattern
  of `KNOWN_LECTURE_ATTACHMENT_KINDS`: an open string plus a list of known values. Making a field looser
  (optional, nullable, wider) is fine and not breaking.
- **IDs in request paths go through `seg()`** from `src/http/path.ts`. Any `${id}` interpolated into a path
  without it is a bug: a caller in plain JavaScript can pass `'1/../webhooks'` and send the API key to a
  different endpoint. Query strings go through `URLSearchParams`, never string concatenation.
- **The API key stays secret.** It is only ever sent in the `apiKey` header to
  `https://developers.teachable.com/v1`. It must never appear in a log line, an error message, a thrown
  object or a URL, and the base URL must not become something a caller can point at another host.
  Response and error bodies are logged only when debug mode is on (`enableDebug`, or `logOutput` on
  `getRaw`). Putting the status and body in the thrown error is existing behaviour and fine.
- **Read-only.** The client only sends GET requests (README, "Read-Only by Design"). Flag any POST, PUT,
  PATCH or DELETE.
- **Tests need no credentials.** Unit tests in `test/` use the fake `fetch` in `test/helpers.ts` and made-up
  data in `test/fixtures.ts`. Flag a test that calls the real API, reads `.env`, or adds real school data
  (names, emails, IDs from a live school) to fixtures. `playground/` is Tom's manual script against his own
  school; it's not run in CI and needs no review beyond not committing a `.env`.
- **A schema fix comes with a test** in `test/schemas.test.ts` (or `endpoints.test.ts`) with a fixture
  showing the response that used to fail. A new endpoint gets a test for its URL and its schema.
- **No releases from a PR.** No `npm publish`, git tags, or `version` changes in `package.json` or
  `package-lock.json` unless the PR is a release PR Tom asked for. Tom publishes.
- **Dependencies.** `zod` is the only runtime dependency; flag a new one. Its major version is part of the
  public surface (users import our schemas), so a Zod major bump is a breaking change.
- `npm run typecheck`, `npm test` and `npm run build` pass (CI runs them on Node 22 and 24).

## Nits (mention, don't block)

- JSDoc on a new or changed export is missing or out of date (it feeds the docs at useoptio.dev).
- README's API Reference or TypeScript Types list not updated for a new method or type.
- Naming, comment wording, small duplication.

## Ignore

- Formatting, quote style and import order. There's no linter; don't invent rules.
- The existing `any` on `fetchTeachable`'s schema parameter and the emoji in debug log lines.
- `dist/` and `package-lock.json` churn from routine installs.
- `playground/test.ts` style and hard-coded test IDs.

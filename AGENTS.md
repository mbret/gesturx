# gesturx

Gesture recognizers for the browser, built on rxjs. The library is in `src/core/`. `src/demo/` is the demo site, which Vercel deploys from `main`.

## Checks

Run these before you push:

- `npm run check`: Biome.
- `npx tsc`: the type check, test files included.
- `npm test`: Vitest with happy-dom.
- `npm run check:readme`: the type check of the examples in `README.md`.
- `npm run build`: the demo build.
- `npm run build:lib`: the published build. It needs Node 24 or later. `.nvmrc` sets Node 26.
- `npm run check:package`: the types of the packed package, after `npm run build:lib`.
- `npm run check:typescript-minimum`: the types of the packed package with the oldest TypeScript that `README.md` supports, after `npm run build:lib`. It reads that version from `README.md` and installs it from the npm registry.

## Documentation

`README.md` is the only documentation.

- If a change alters what users see, update `README.md` in the same PR. That includes an export, an option, a default, an event, an event field and a known limitation.
- When a fix closes an issue in "Known limitations", remove its line.
- Write each `ts` example in `README.md` as a complete file, with its own imports from `gesturx`. `npm run check:readme` compiles each example on its own.
- The doc comments in `src/core` ship in the type declarations. Keep them in line with `README.md`.

## Releases

semantic-release publishes from `main`. The commit type sets the release:

- `fix:`, `perf:` and reverts publish a patch.
- `feat:` publishes a minor version.
- A `BREAKING CHANGE:` footer publishes a major version. The analyzer doesn't read a `!` after the type, as in `feat!:`, so use the footer.
- `docs:`, `test:`, `build:`, `ci:`, `refactor:` and `chore:` publish nothing.

## Breaking changes

Choose the better code and API design over backward compatibility. A breaking change is welcome whenever it makes the library better. Users upgrade by following the release notes.

- Write the migration steps in the `BREAKING CHANGE:` footer. semantic-release copies it, and every line after it, into the GitHub release notes as Markdown. Put code in backticks.

# gesturx

Gesture recognizers for the browser, built on rxjs. The library is in `src/core/`. `src/core/testing/` is the `gesturx/testing` entry point, which the tests of the repo use too. `src/demo/` is the demo site, which Vercel deploys from `main`.

## Checks

Run these before you push:

- `npm run check`: Biome.
- `npx tsc`: the type check, test files included.
- `npm test`: Vitest with happy-dom.
- `npm run test:browser`: Vitest in Chromium, Firefox and WebKit, with real input. Install the browsers first: `npx playwright install --with-deps --only-shell chromium firefox webkit`.
- `npm run check:readme`: the type check of the examples in `README.md`.
- `npm run build`: the demo build.
- `npm run build:lib`: the published build. It needs Node 24 or later. `.nvmrc` sets Node 26.
- `npm run check:package`: the types of the packed package, after `npm run build:lib`.
- `npm run check:docs`: after `npm run build:lib`, each export and each public or protected member has a doc comment, and `README.md` names each export.

## Tests

- Write a test in a `*.test.ts` file. Vitest runs it in happy-dom, with events that the test dispatches.
- Write a test in a `*.browser.test.ts` file when it needs a real browser: its input, its timers or its default actions, such as a scroll. Vitest runs it in the three browsers.
- In a browser test, send the input with the helpers of `src/tests/browser/input.ts`. The mouse works in every browser, and touch works in Chromium only. Run a touch test only where `hasTouch` is true, with `it.runIf(hasTouch)` or `pointerTypes`.

## GitHub Actions

`.github/workflows/actions.lock` records the commit of each action that the workflows use, and GitHub runs that commit. `gh actions-lock` writes the file: never edit it by hand. Install the command with `gh extension install github/gh-actions-lock`.

- After you add a workflow or change a `uses:` line, run `gh actions-lock`. Commit the workflow and the lockfile together. GitHub doesn't start a workflow whose actions differ from its entry in the lockfile, and the pull request shows no check for it. The `ci` job fails for a workflow without an entry.
- In each bulk upgrade of the dev dependencies, upgrade the actions too. Set each `uses:` line to the latest major version of the action, such as `@v7`, then run `gh actions-lock`. It replaces `@v7` with the latest full version, such as `@v7.0.1`. Set the version of `gh-actions-lock` in `ci.yml` to its latest release.
- If `gh actions-lock` reports that the commit of a version changed, find out why first: a moved tag can be an attack. Only then run it with `--relock` or `--accept-moved`.

## Documentation

`README.md` is the only documentation.

- If a change alters what users see, update `README.md` in the same PR. That includes an export, an option, a default, an event, an event field and a known limitation.
- When a fix closes an issue in "Known limitations", remove its line.
- Write each `ts` example in `README.md` as a complete file, with its own imports from `gesturx`. `npm run check:readme` compiles each example on its own.
- The doc comments in `src/core` ship in the type declarations. Keep them in line with `README.md`.
- Give each export, and each public or protected member, a doc comment. Name each export in `README.md`, in inline code. `npm run check:docs` checks both.

## Releases

semantic-release publishes from `main`. It reads the commits with the Conventional Commits preset, so the commit type sets the release:

- `fix:`, `perf:` and reverts publish a patch.
- `feat:` publishes a minor version.
- A `!` after the type, as in `feat!:`, or a `BREAKING CHANGE:` footer publishes a major version.
- `docs:`, `test:`, `build:`, `ci:`, `refactor:` and `chore:` publish nothing.
- Merge a pull request with a merge commit, so that semantic-release reads the type of each commit. A squash merge of several commits gives one commit with the title of the pull request, which has no type, so it publishes nothing.

## Breaking changes

Choose the better code and API design over backward compatibility. A breaking change is welcome whenever it makes the library better. Users upgrade by following the release notes.

- Put a `!` after the type, and write the migration steps in the `BREAKING CHANGE:` footer. semantic-release copies the footer into the GitHub release notes as Markdown. Put code in backticks.
- Start no line of the footer with a word and a colon, such as `Before:`. The copy stops at the first such line, so it also drops the `Co-Authored-By:` trailers. Write the steps as prose or as `- ` list items.

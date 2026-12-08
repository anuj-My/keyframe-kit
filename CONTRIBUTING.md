# Contributing to Keyframe Kit

Thanks for helping! There are three useful ways to contribute, and only the last one needs code.

## 1. Test a tool in After Effects or Premiere

This helps the most right now. Every tool has automated tests against a simulated After Effects, but not every tool has been run in the real app yet.

1. Install Keyframe Kit (see the [README](README.md#install-no-coding-needed)).
2. Open a **test project**, select some layers and try a tool's buttons.
3. Open an **["I tested a tool"](../../issues/new?template=test_report.yml)** issue. "It works" is a useful report too.

Found a problem? Open a **[bug report](../../issues/new?template=bug_report.yml)** with the message from the panel's status bar.

## 2. Suggest a tool

Open a **[tool idea](../../issues/new?template=tool_request.yml)**. Describe the task you want to speed up. If a paid script does it, describe what it does in your own words; Keyframe Kit tools are original implementations, not copies.

## 3. Write code

You need [Node.js](https://nodejs.org) 18 or newer. You don't need After Effects to develop or run the tests.

```bash
npm install
npm run check      # typecheck + all tests + build (run this before every pull request)
npm run watch      # rebuild dist/ on save
npm run install:ae # copy dist/ae-cep into your CEP extensions folder (if you have AE)
```

### How it fits together

```
panel button ──► packages/ui (tool definition in catalog.ts, form.ts renders it)
             ──► adapter.runTool("kfk_grid", { ...settings })        apps/ae-cep/src/aeAdapter.ts
             ──► CSInterface.evalScript('kfk_grid({...})')
             ──► apps/ae-cep/jsx/*.jsx, joined into dist/ae-cep/jsx/host.jsx
             ──► returns a status message, or "ERR:<message>" shown in red
```

### Adding a tool

1. **Script.** Add `function kfk_yourTool(opts)` to a file in `apps/ae-cep/jsx/`, or to a new file. `util.jsx` is always loaded first.
   - Wrap the body in `kfk_wrap(function () { ... })` and the changes in `kfk_undo("Your tool", function () { ... })`, so the action is one undo step and errors reach the panel.
   - Return a short message such as `"Arranged 4 layers."`.
   - **ES3 only.** ExtendScript has no `let`/`const`, arrow functions, `JSON`, `Array.map`/`forEach`/`indexOf`, `String.trim` or `Object.keys`. Use the helpers in `util.jsx` (`kfk_indexOf`, `kfk_sortBy`, `kfk_keys`, `kfk_movePos`…). The tests fail if you slip.
   - Use **match names** (`"ADBE Position"`, `"ADBE Text Document"`), not display names, so the tool works in every language of After Effects.
2. **UI.** Add a definition to `packages/ui/src/tools/catalog.ts` (fields and buttons) and add it to `TOOLS`. The form, saved settings and error display come for free. Tools need `kind: "custom"` only if they need their own UI.
3. **Tests.** Add cases to `apps/ae-cep/test/tools.test.ts`. If your script uses an After Effects API that `aeMock.ts` doesn't have yet, add it there, following [Adobe's scripting docs](https://ae-scripting.docsforadobe.dev/). Keep the mock strict wherever AE is strict. The UI test and the end-to-end test (which clicks every button) pick up new tools automatically.
4. **Changelog.** Add a line under **Unreleased** in `CHANGELOG.md`.

### Tests

| File | What it covers |
|------|----------------|
| `apps/ae-cep/test/tools.test.ts` | Each tool's script against the simulated After Effects |
| `apps/ae-cep/test/es3.test.ts` | Every `.jsx` file is valid ES3 with no ES5+ built-ins |
| `apps/ae-cep/test/panel-e2e.test.ts` | Panel → adapter → script, clicking every button |
| `packages/ui/test/panel.test.ts` | Library, search, forms, saved values, errors |
| `packages/core/test/*` | Cache paths and the delete safety rules |
| `test/release.test.ts` | `dist/` layout, versions, the installers, and the release zip |

GitHub Actions runs `npm run check` on Windows, macOS and Linux for every pull request.

### Code style

- TypeScript strict mode; plain DOM in `packages/ui` (it has to run in both CEP and UXP; UXP has no CSS grid).
- Keep the folder layout: shared code in `packages/`, host-specific code in `apps/<host>/`, tests next to what they test.
- Never delete user files outside the scanned cache folders. `packages/core/src/guard.ts` enforces this and has its own tests.

## Making a release (maintainers)

1. Move the **Unreleased** notes in `CHANGELOG.md` into a new `## [x.y.z] - date` section.
2. Bump `version` in `package.json`, `apps/ae-cep/static/CSXS/manifest.xml` (both places) and `apps/premiere-uxp/static/manifest.json`. The release test fails if they disagree.
3. Commit, merge to `main`, then tag and push:
   ```bash
   git tag vx.y.z
   git push origin vx.y.z
   ```
4. The **Release** workflow runs every check, builds `Keyframe-Kit-vx.y.z.zip` and publishes the GitHub release with the changelog section as notes.

To build the zip locally instead, run `npm run release`. The zip lands in `release/`.

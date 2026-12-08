# Keyframe Kit

**A free, open-source toolkit for Adobe After Effects and Premiere Pro.** One panel, twelve tools, the kind of everyday helpers that usually come as separate paid scripts.

> **Early version.** Every tool is covered by automated tests that run the real scripts against a simulated After Effects (see [Testing](#testing)), but they have not all been tried inside After Effects yet. Try them on a test project first, and please [report anything odd](../../issues).

## The tools

| Tool | What it does | AE | Premiere |
|------|--------------|:--:|:--:|
| **Grid Layout** | Turns selected layers into a split-screen grid (auto or fixed rows/columns, gap, padding, fill or fit). It can also animate the grid in: fade, pop, zoom, rise or slide, one by one, center-out, diagonal, random or all together. | ✓ | |
| **Align & Distribute** | Aligns layers to the comp or to each other, centers them and spaces them evenly. Takes rotation and scale into account. | ✓ | |
| **Anchor Point** | Moves the anchor to any corner, edge or the center without moving the layer. Keyframes are kept. | ✓ | |
| **Animate In / Out** | One-click entrance and exit animations: fade, pop with overshoot, zoom, rise, slide, blur, and type-on for text. Can stagger across layers. | ✓ | |
| **Ease Keyframes** | Easy ease, smooth, strong, snap in/out, linear and hold, or your own in/out influence. | ✓ | |
| **Stagger Layers** | Offsets layers by N frames, or plays them back to back with an overlap. | ✓ | |
| **Expression Presets** | Adds wiggle, bounce (overshoot), loop, ping-pong, continue and spin with no code. Can also remove expressions. | ✓ | |
| **Camera Shake** | Handheld or impact shake for the whole comp (through a control null) or for selected layers, with sliders you can keyframe. | ✓ | |
| **Number Counter** | Animated count-up/down text with prefix, suffix, decimals and 1,000 separators. | ✓ | |
| **Quick Layers** | One-click adjustment and text layers, and bulk remove. | ✓ | ✓ |
| **Batch Rename** | Renames layers with numbering, e.g. `Shot 01`, `Shot 02`. | ✓ | |
| **Layer Utilities** | Null controller, precompose each layer, reverse layer order, set the work area to the selection, add comps to the render queue. | ✓ | |
| **Cache Cleaner** | Measures and safely deletes Media Cache, previews and disk cache. Purges RAM in AE. | ✓ | ✓ |

Every After Effects action is **one undo step** (Ctrl/Cmd + Z), and locked layers are never touched.

---

## Install (no coding needed)

### ⬇️ [Download Keyframe Kit (latest release)](../../releases/latest)

1. On the release page, under **Assets**, download `Keyframe-Kit-vX.Y.Z.zip`. Don't use the "Source code" downloads. They contain only the code, not the ready-to-install plugin.
2. Unzip it and keep all the files together.
3. Follow the steps below. They are also in **`SETUP.txt`** inside the zip.

### After Effects (2021 or newer)

**Windows**
1. Double-click `Install-Windows.bat`. If Windows shows a blue warning, click **More info → Run anyway**.
2. Restart After Effects, then go to **Window → Extensions → Keyframe Kit**.

**Mac**
1. Open **Terminal** (Cmd + Space, type "Terminal", press Enter).
2. Type `bash` and a space, drag `Install-Mac.command` into the Terminal window, then press **Enter**.
3. Quit After Effects (Cmd + Q), reopen it, then go to **Window → Extensions → Keyframe Kit**.

Updating works the same way: run the installer from the new zip. It also removes the older **CacheKit** panel, which Keyframe Kit replaces. To remove Keyframe Kit, run `Uninstall-Windows.bat` or `Uninstall-Mac.command`.

<details>
<summary>What the installer does / manual install</summary>

The installer:
- sets `PlayerDebugMode = 1` for CSXS versions 9–13, which lets After Effects load panels that aren't signed
- copies the `ae-cep` folder into the CEP extensions folder as `com.keyframekit.ae`:
  - Windows: `%APPDATA%\Adobe\CEP\extensions\`
  - Mac: `~/Library/Application Support/Adobe/CEP/extensions/`
- on Mac, removes the "downloaded from the internet" flag

To do the same by hand:
- **Windows:** run `reg add HKCU\Software\Adobe\CSXS.12 /v PlayerDebugMode /t REG_SZ /d 1 /f`, then copy the folder.
- **Mac:** run `defaults write com.adobe.CSXS.12 PlayerDebugMode 1`, using the number that matches your After Effects version, then copy the folder.
</details>

### Premiere Pro (25.6 or newer)

Premiere gets **Cache Cleaner** and **Quick Layers**. The motion tools rely on After Effects scripting, which Premiere doesn't have.

1. Install **UXP Developer Tool** from the Creative Cloud app (under *All apps*).
2. Open it, click **Add Plugin**, and pick `premiere-uxp/manifest.json` from the unzipped folder.
3. With Premiere open, click **Load**. Click **Load** again each time you restart Premiere.
4. In each Premiere project, create these once:
   - **File → New → Adjustment Layer**, renamed to `CacheKit Adjustment`
   - a text graphic in the Project panel named `CacheKit Text`

---

## How to use

Open the panel and pick a tool from the library (you can type in the search box). **← Tools** takes you back. Each tool remembers its settings.

Most tools work on the **layers you select in the timeline** of the active comp, and timed tools start at the **playhead**. If something is missing, the status bar at the bottom says what to do (for example, *"Select at least 2 unlocked layers in the timeline."*).

**Cache Cleaner:** set *"Only files older than N days"* (0 means everything), click **Scan**, tick folders, then click **Delete selected** twice to confirm. It only deletes files *inside* the cache folders it scanned. It refuses drive roots, your home folder, Documents, Desktop and system folders, never follows symlinks, and skips files that are in use.

---

## Development

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm run check      # typecheck + all tests + build
npm run build      # → dist/ (both panels + installers, ready to zip)
npm run watch      # rebuild on save (TypeScript and .jsx)
npm run install:ae # copy dist/ae-cep into your CEP extensions folder
```

To debug the After Effects panel, open `http://localhost:8088` in Chrome while the panel is open.

### Project layout

```
packages/core        Pure TS: cache paths, safety guard, scan/delete, settings, host adapter types
packages/ui          Panel UI (plain DOM, works in CEP + UXP)
  src/index.ts         shell: tool library, search, tool view, status bar
  src/tools/catalog.ts every tool's definition (fields + buttons)
  src/tools/form.ts    renders a tool's fields and buttons
  src/tools/*.ts       tools with custom UI (cache, layers)
apps/ae-cep          After Effects (CEP)
  jsx/*.jsx            ExtendScript, one file per tool group; the build joins them into jsx/host.jsx
  src/                 panel entry, AE adapter (runs kfk_* functions), Node fs adapter
  static/              CEP manifest, index.html
  test/                simulated AE (aeMock.ts), tool tests, ES3 checks, end-to-end panel test
apps/premiere-uxp    Premiere Pro (UXP manifest v5, premierepro adapter)
installers/          Install/Uninstall scripts + SETUP.txt (copied into dist/)
scripts/             build.mjs (esbuild → dist/), jsx.mjs (joins host scripts), install-cep.mjs
test/                release checks: dist layout, versions, and the installers run for real
```

### Adding a tool

1. **Script:** add an `kfk_yourTool(opts)` function to a file in `apps/ae-cep/jsx/` (or a new file). Wrap it in `kfk_wrap` and `kfk_undo`, and return a short message for the status bar. Write ES3 only: `var`, no arrow functions, no `JSON`, `Array.map` or `indexOf`. `util.jsx` has helpers such as `kfk_indexOf`, `kfk_sortBy`, `kfk_keys` and `kfk_movePos`. Use match names (`"ADBE Position"`), not display names, so it works in every language.
2. **UI:** add a definition to `packages/ui/src/tools/catalog.ts` (fields + buttons) and put it in `TOOLS`. The form, saved settings and error display come for free.
3. **Tests:** add cases to `apps/ae-cep/test/tools.test.ts`. If your script uses an AE API the mock doesn't have yet, extend `aeMock.ts` the way the docs describe it. The UI and end-to-end tests pick up new tools automatically.

### Testing

`npm test` runs 150+ tests:

- **Tool scripts** (`apps/ae-cep/test/tools.test.ts`): each tool runs against `aeMock.ts`, a simulated After Effects object model. The mock is strict where AE is strict (keyframed `setValue`, ease dimensions, influence range, locked layers, balanced undo groups). Its built-ins are cut down to ES3, so code that works in Node but not in ExtendScript fails here.
- **ES3 checks** (`es3.test.ts`): every `.jsx` file parses as ECMAScript 3, with no reserved words and no ES5+ built-ins.
- **Panel UI** (`packages/ui/test`): library, search, every tool's buttons, saved values and error display.
- **End to end** (`panel-e2e.test.ts`): the real panel and adapter talk through a fake CEP bridge to the real `host.jsx`. Every button of every tool is clicked.
- **Release** (`test/release.test.ts`): checks the `dist/` layout and that versions match, then runs the Windows and Mac installers and uninstallers against a temporary profile.

The mock is not After Effects, so a manual pass in the real app is still on the list below.

### Making a release

1. Bump `version` in `package.json` and in both manifests. The release test fails if they disagree.
2. Run `npm run check`.
3. Zip the **contents** of `dist/` as `Keyframe-Kit-vX.Y.Z.zip`.
4. On GitHub, go to **Releases → Draft a new release**, create a tag such as `v0.2.0`, attach the zip and publish.

### Status

- [x] 12 tools, 150+ automated tests, both plugins build
- [ ] After Effects: try every tool inside the app (help wanted)
- [ ] Premiere: verify the UXP timeline calls in `apps/premiere-uxp/src/pproAdapter.ts`
- [ ] Premiere: apply the layer duration setting
- [ ] Signed packages (`.zxp` / `.ccx`) for one-click install

Contributions and bug reports are welcome. Please open an issue.

## License

[MIT](LICENSE)

# Keyframe Kit

[![CI](https://github.com/anuj-My/keyframe-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/anuj-My/keyframe-kit/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/anuj-My/keyframe-kit)](../../releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**A free, open-source toolkit for Adobe After Effects and Premiere Pro.** One panel, 13 tools, the kind of everyday helpers that usually come as separate paid scripts.

> **Early version.** Every tool is covered by automated tests that run the real scripts against a simulated After Effects (see [Testing](#testing)), but they have not all been tried inside After Effects yet. Try them on a test project first, and please [tell us how it went](../../issues/new/choose).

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

**1. Download and unzip**
- On the release page, under **Assets**, download `Keyframe-Kit-vX.Y.Z.zip`. Don't use the "Source code" downloads; they contain only the code, not the ready-to-install plugin.
- **Windows:** right-click the zip → **Extract All…** → **Extract**. The installer doesn't work from inside the zip.
- **Mac:** double-click the zip.

**2. Install for After Effects (2021 or newer)**

**Windows**
1. Close After Effects.
2. Double-click `Install-Windows.bat`. If you see *"Windows protected your PC"*, click **More info → Run anyway**.
3. When the window says **Done!**, press any key to close it.
4. Open After Effects and go to **Window → Extensions → Keyframe Kit**.

**Mac**
1. Quit After Effects (Cmd + Q).
2. Open **Terminal** (Cmd + Space, type `Terminal`, press Enter).
3. Type `bash` followed by **one space**. Don't press Enter yet.
4. Drag `Install-Mac.command` from the unzipped folder into the Terminal window, then press **Enter**. Wait until it says **Done!**
5. Open After Effects and go to **Window → Extensions → Keyframe Kit**.

The same steps are in **`SETUP.txt`** inside the zip.

<details>
<summary><b>Can't find it in the menu?</b></summary>

- Quit After Effects completely and reopen it. On Mac use Cmd + Q; closing the window isn't enough.
- On some newer versions the menu is **Window → Extensions (Legacy) → Keyframe Kit**.
- Run the installer again and check that it says **Done!**. If it says *"Could not find the ae-cep folder"*, unzip first (step 1).
- Check that this folder exists:
  - Windows: `%APPDATA%\Adobe\CEP\extensions\com.keyframekit.ae` (paste it into the File Explorer address bar)
  - Mac: `~/Library/Application Support/Adobe/CEP/extensions/com.keyframekit.ae` (Finder → **Go → Go to Folder…**)
- Still stuck? [Open an issue](../../issues/new?template=bug_report.yml) with your After Effects and OS versions.
</details>

**Update:** run the installer from the new zip. It replaces the old version and also removes the older **CacheKit** panel.
**Remove:** Windows: double-click `Uninstall-Windows.bat`. Mac: same Terminal steps as installing, but drag `Uninstall-Mac.command`.

<details>
<summary>What the installer does / manual install</summary>

The installer:
- sets `PlayerDebugMode = 1` for CSXS versions 9–16 (current and upcoming After Effects), which lets After Effects load panels that aren't signed
- copies the `ae-cep` folder into the CEP extensions folder as `com.keyframekit.ae`:
  - Windows: `%APPDATA%\Adobe\CEP\extensions\`
  - Mac: `~/Library/Application Support/Adobe/CEP/extensions/`
- on Mac, removes the "downloaded from the internet" flag

To do the same by hand:
- **Windows:** run `reg add HKCU\Software\Adobe\CSXS.12 /v PlayerDebugMode /t REG_SZ /d 1 /f`, then copy the folder.
- **Mac:** run `defaults write com.adobe.CSXS.12 PlayerDebugMode 1`, using the number that matches your After Effects version, then copy the folder.
</details>

### Premiere Pro (optional, for advanced users)

Premiere gets 2 of the 13 tools: **Cache Cleaner** and **Quick Layers**. The motion tools rely on After Effects scripting, which Premiere doesn't have. Installing needs Adobe's developer tool, and you have to load the plugin again each time Premiere starts. Needs Premiere Pro 25.6 or newer.

1. In the Creative Cloud app, go to **All apps** and install **UXP Developer Tool**.
2. Open it. If it asks to enable **Developer Mode**, click **Enable** (your computer may ask for an admin password).
3. Click **Add Plugin** and pick `premiere-uxp/manifest.json` from the unzipped folder.
4. Open Premiere, then in UXP Developer Tool click **••• → Load** next to Keyframe Kit. Repeat this after every Premiere restart.
5. For Quick Layers, create these once in each Premiere project:
   - **File → New → Adjustment Layer**, renamed to `Keyframe Kit Adjustment`
   - a text graphic in the Project panel, renamed to `Keyframe Kit Text`

   (Projects set up with the old `CacheKit Adjustment` / `CacheKit Text` names keep working.)

---

## How to use

Open the panel and pick a tool from the library (you can type in the search box). **← Tools** takes you back. Each tool remembers its settings.

Most tools work on the **layers you select in the timeline** of the active comp, and timed tools start at the **playhead**. If something is missing, the status bar at the bottom says what to do (for example, *"Select at least 2 unlocked layers in the timeline."*).

**Cache Cleaner:** set *"Only files older than N days"* (0 means everything), click **Scan**, tick folders, then click **Delete selected** twice to confirm. It only deletes files *inside* the cache folders it scanned. It refuses drive roots, your home folder, Documents, Desktop and system folders, never follows symlinks, and skips files that are in use.

---

## Development

You need [Node.js](https://nodejs.org) 18 or newer. You don't need After Effects to develop or run the tests.

```bash
npm install
npm run check      # typecheck + all tests + build
npm run build      # → dist/ (both panels + installers)
npm run watch      # rebuild on save (TypeScript and .jsx)
npm run release    # → release/Keyframe-Kit-vX.Y.Z.zip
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
scripts/             build, release zip, host-script joiner, local AE install
test/                release checks: dist layout, versions, installers, release zip
.github/             CI and release workflows, issue and pull request templates
```

### Testing

`npm test` runs 150+ tests, and GitHub Actions runs them on Windows, macOS and Linux for every pull request. Each tool's script runs against a **simulated After Effects** (`apps/ae-cep/test/aeMock.ts`). The mock is strict where AE is strict and only allows ES3 built-ins. An end-to-end test clicks every button in the panel, and the installers are run against a temporary profile. The mock is not After Effects, so testing in the real app is still on the list below.

**Adding a tool, the test suite, and making a release:** see [CONTRIBUTING.md](CONTRIBUTING.md).

### Status

- [x] 13 tools, 150+ automated tests, CI on Windows, macOS and Linux
- [ ] After Effects: try every tool inside the app ([help wanted](../../issues/new?template=test_report.yml))
- [ ] Premiere: verify the UXP timeline calls in `apps/premiere-uxp/src/pproAdapter.ts`
- [ ] Premiere: apply the layer duration setting
- [ ] Signed packages (`.zxp` / `.ccx`) for one-click install

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)

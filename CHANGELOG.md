# Changelog

All notable changes to Keyframe Kit. Versions follow [Semantic Versioning](https://semver.org).
Each section below becomes the notes of its GitHub release.

## [Unreleased]

## [0.2.1] - 2026-12-08

A clearer setup guide, so installing goes right the first time. The tools are unchanged.

### Setup guide (`SETUP.txt` and README)
- **Unzipping:** step-by-step for Windows (right-click → Extract All) and Mac. Running the installer from inside the zip was the most likely way to get stuck.
- **New "Can't find it in the menu?" section:** fully quitting After Effects, the **Window → Extensions (Legacy)** menu on newer versions, where the installed folder should be, and where to get help.
- **Mac:** clearer Terminal steps, and the uninstall instructions now work (double-clicking the uninstaller is blocked by macOS).
- **Premiere Pro:** marked as optional and for advanced users, with the Developer Mode step that was missing.
- `SETUP.txt` now shows the version number.

### Fixed
- The installers now also allow unsigned panels for CSXS 14–16, so the panel keeps loading in upcoming After Effects versions.
- Premiere template items are now named `Keyframe Kit Adjustment` and `Keyframe Kit Text`. The old `CacheKit …` names keep working.

### Install
Download `Keyframe-Kit-v0.2.1.zip` below (not "Source code"), unzip it, and open `SETUP.txt`.

## [0.2.0] - 2026-12-08

**CacheKit is now Keyframe Kit**: one panel with a library of 13 tools for After Effects and Premiere Pro.

> **Early version.** Each tool is covered by automated tests that run its script against a simulated After Effects, but the tools haven't all been tried inside the real app yet. Please try them on a test project and [report what you find](https://github.com/anuj-My/keyframe-kit/issues/new/choose).

### New After Effects tools
- **Grid Layout**: turns selected layers into a split-screen grid and animates them in (fade, pop, zoom, rise, slide), one by one, center-out, diagonal, random or all together.
- **Animate In / Out**: fade, pop, zoom, rise, slide, blur and type-on presets, with stagger.
- **Ease Keyframes**: easy ease, smooth, strong, snap in/out, linear, hold or custom influence.
- **Stagger Layers**: offsets layers in time, or plays them back to back.
- **Expression Presets**: wiggle, bounce, loop, ping-pong, continue and spin with no code.
- **Camera Shake**: shakes the whole comp or selected layers, with sliders you can keyframe.
- **Number Counter**: count-up/down text with prefix, suffix, decimals and separators.
- **Align & Distribute** and **Anchor Point**.
- **Batch Rename** and **Layer Utilities**: null controller, precompose each, reverse order, work area, render queue.

### Changed
- The panel opens on a searchable tool library. Each tool remembers its settings.
- Every After Effects action is one undo step and skips locked layers.
- Quick Layers now works in non-English versions of After Effects.
- The installers replace the old CacheKit panel. New uninstallers for Windows and Mac.

### Install
Download `Keyframe-Kit-v0.2.0.zip` below (not "Source code"), unzip it, and open `SETUP.txt`.

## 0.1.0

First version as **CacheKit**: Cache Cleaner and Quick Layers for After Effects and Premiere Pro. It was never published as a GitHub release.

[Unreleased]: https://github.com/anuj-My/keyframe-kit/compare/v0.2.1...HEAD
[0.2.1]: https://github.com/anuj-My/keyframe-kit/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/anuj-My/keyframe-kit/releases/tag/v0.2.0

# Changelog

All notable changes to Keyframe Kit. Versions follow [Semantic Versioning](https://semver.org).
Each section below becomes the notes of its GitHub release.

## [Unreleased]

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

[Unreleased]: https://github.com/anuj-My/keyframe-kit/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/anuj-My/keyframe-kit/releases/tag/v0.2.0

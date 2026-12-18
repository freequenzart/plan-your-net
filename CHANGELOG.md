# Changelog

All notable changes are documented here. Versions follow Semantic Versioning.

## Unreleased

## 1.4.0 (18.12.2026)

### Added

- Add an optional cross-platform Tauri/Rust desktop app with native file dialogs and Windows, macOS, and Linux release bundles.

### Changed

- Keep the standalone web app as the primary product and share its frontend with the desktop shell.
- Replace Electron desktop packaging with Tauri. Existing Electron profile data is not migrated automatically; transfer plans using JSON or Plan Your Net SVG.

## 1.3.4 (17.12.2026)

### Added

- Read the application version from package metadata and inject it into the footer at build time.

## 1.3.3 (17.12.2026)

### Security

- Override vulnerable transitive glob dependency with glob 14.0.9, fixing the absolute ignore pattern bypass when root paths contain braces.
- Override vulnerable transitive node-tar versions with tar 8.1.8 or newer, restoring the high-severity dependency audit gate in pull-request CI without disabling security checks.

## 1.3.1 (01.12.2026)

### Security

- Updated dependencies within their supported version ranges, including cross-spawn to 7.1.2 to fix Windows batch-file command injection (GHSA-ghv9-86vm-4v8m).

## 1.3.0 (01.12.2026)

### Added

- Added Ctrl/Cmd-click multiselect for adding and removing individual devices, rooms, and connections.
- Added hash routes for the Edit, Status, and Build tabs, including direct links and browser Back/Forward navigation.
- Added shared property editing for marquee-selected devices, rooms, and connections, starting with color.
- Added distinct turquoise and orange actual/planned status glows around devices, status endpoints on connections, dotted planned cables, and selected-device frames using each device's original color in Status view.

### Changed

- Unified single and multiple selections in the editor state as one selection array, removing the separate primary-selection state.
- Split the app into header/workspace Web Components and focused document editing, command, and file controllers; separated canvas drag calculations and marquee selection from DOM event handling.

### Fixed

- Restored double-clicking connection routes to add a bend point.

## 1.2.0 (30.11.2026)

### Added

- Added a distinct open-door symbol for room creation to distinguish it from Fit.
- Added drag-to-select marquee selection for devices, rooms, and connections, including grouped movement, deletion, and undo.
- Added 6-pixel grid snapping when moving connection labels.

## 1.1.0 (26.11.2026)

### Added

- Initial public-release preparation for Plan Your Net under the MIT license.
- Native Web Component topology editor with rooms, device types, colors, and orthogonal cable routing.
- Separate edit, view, and rollout modes, including component references, purchasing/install checklists, notes, prices, and cable lengths.
- Independent room/device-type grouping and procurement/installation filters.
- Guided onboarding, German/English language packs, light/dark themes, and reduced-motion behavior.
- Local storage, JSON/SVG import/export, and CSV shopping-list export.
- Static web distribution and unsigned Windows x64 portable Electron build using the application favicon.
- Prepared CI, browser tests, draft release workflow, web ZIP generation, and SHA-256 checksums.

### Changed

- Renamed the visible application and artifacts from Netmap to Plan Your Net.
- Kept legacy storage keys, desktop profile directories, custom-element IDs, and SVG metadata identifiers for data compatibility.

### Known limitations

- Windows binaries are not code-signed. macOS/Linux desktop packaging and automatic updates are not configured.
- Storage is local to each origin/profile and is not synchronized between browser and desktop.
- Only application-exported SVGs with compatible metadata can be reimported as editable topology.
- The optional GitHub Pages demo and unsigned Windows releases still require manual review before publication.

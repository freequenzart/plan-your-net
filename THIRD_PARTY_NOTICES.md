# Third-Party Notices

Plan Your Net is licensed under MIT; its dependencies and bundled assets retain their own licenses.

## Included in the web and desktop renderer

| Component      | Purpose      | License / notice                                                                    |
| -------------- | ------------ | ----------------------------------------------------------------------------------- |
| Lucide 0.468.0 | Vector icons | ISC and embedded icon notices; see `licenses/LUCIDE-LICENSE` in built distributions |
| DM Sans        | Local font   | SIL Open Font License 1.1; see `licenses/DM-SANS-LICENSE.txt`                       |
| Manrope        | Local font   | SIL Open Font License 1.1; see `licenses/MANROPE-LICENSE.txt`                       |

Source copies of these notices are in `public/licenses/`. Build output copies them unchanged. The application favicon and interface source are covered by the project license.

## Desktop runtime

Desktop packages use Tauri and its first-party plugins, plus the system WebView supplied by Windows, macOS, or Linux. The system WebView and its components retain their upstream licenses and are not relicensed under this project's MIT license. The Windows installer may download Microsoft's WebView2 bootstrapper at install time; the macOS and Linux packages use their system WebKit runtimes.

## Build and test tooling

TypeScript, esbuild, the Tauri CLI, Rust/Cargo, sharp, Prettier, Playwright, fflate, yaml, and other development dependencies are used for building, testing, or assembling releases, rather than loaded as application logic. Their packages retain their upstream license files. The npm and Cargo lockfiles record resolved tool versions. Review dependency and license changes before publishing updated binaries.

This inventory documents the current distribution design; it is not legal advice or a substitute for reviewing the notices and licenses of a particular release.

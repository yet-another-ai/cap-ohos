# yet-another-ai/cap-harmony

Capacitor v9 fork adding first-class **HarmonyOS NEXT (`harmony`)** platform support, paired with [`@yet-another-ai/cap-vite`](https://github.com/yet-another-ai/cap-vite).

## Packages

- [`cli/`](./cli) — `@yet-another-ai/capacitor-cli`: Drop-in `@capacitor/cli` v9.1.1 replacement adding `cap add harmony`, `cap copy harmony`, `cap update harmony`, `cap sync harmony`, `cap run harmony` (`--list --json`, `--target`, `--url` live-reload via `hvigorw` + `hdc`), `cap build harmony`, `cap open harmony`, and `cap doctor harmony`, including compile-time ArkTS plugin registration codegen (`GeneratedPlugins.ets`).
- [`harmony/`](./harmony) — `@yet-another-ai/capacitor-harmony`: Native HarmonyOS NEXT Stage-model ArkTS HAR runtime (`CapBridge`, `CapWebView` `ArkWeb` component with `https://localhost` virtual `rawfile` interceptor + document-start `window.CapacitorCustomPlatform = { name: "harmony" }` bridge, `BridgeUIAbility`, `CapacitorPlugin`, `PluginCall`, `JSObject`, and built-in `App`, `SystemBars`, `Keyboard`, `CapacitorHttp`, and `WebView` plugins).
- [`harmony-template/`](./harmony-template) — Stage-model HarmonyOS NEXT project template unpacked by `cap add harmony`.

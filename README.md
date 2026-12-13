# yet-another-ai/cap-ohos

Capacitor v9 fork adding first-class **HarmonyOS NEXT (`ohos`)** platform support, paired with [`@yet-another-ai/cap-vite`](https://github.com/yet-another-ai/cap-vite).

## Packages

- [`cli/`](./cli) — `@yet-another-ai/cap-cli`: Drop-in `@capacitor/cli` v9.1.1 replacement adding `cap add ohos`, `cap copy ohos`, `cap update ohos`, `cap sync ohos`, `cap run ohos` (`--list --json`, `--target`, `--url` live-reload via `hvigorw` + `hdc`), `cap build ohos`, `cap open ohos`, and `cap doctor ohos`, including compile-time ArkTS plugin registration codegen (`GeneratedPlugins.ets`).
- [`ohos/`](./ohos) — `@yet-another-ai/cap-ohos`: Native HarmonyOS NEXT Stage-model ArkTS HAR runtime (`CapBridge`, `CapWebView` `ArkWeb` component with `https://localhost` virtual `rawfile` interceptor + document-start `window.CapacitorCustomPlatform = { name: "ohos" }` bridge, `BridgeUIAbility`, `CapacitorPlugin`, `PluginCall`, `JSObject`, and built-in `App`, `SystemBars`, `Keyboard`, `CapacitorHttp`, and `WebView` plugins).
- [`ohos-template/`](./ohos-template) — Stage-model HarmonyOS NEXT project template unpacked by `cap add ohos`.

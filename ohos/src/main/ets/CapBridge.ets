import { common, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { webview } from '@kit.ArkWeb';
import { BridgeHost, CapacitorPlugin } from './CapacitorPlugin';
import {
  CapacitorRuntimeConfig,
  JSObject,
  parseCapacitorConfig,
  parseIncomingBridgeMessage,
  PluginHeader,
  serializeBridgeResult,
  utf8Decode,
} from './JSObject';
import { buildStartupBridgeScript } from './NativeBridgeScript';
import { PluginCall } from './PluginCall';
import { AppPlugin } from './plugins/AppPlugin';
import { CapacitorHttpPlugin } from './plugins/CapacitorHttpPlugin';
import { KeyboardPlugin } from './plugins/KeyboardPlugin';
import { SystemBarsPlugin } from './plugins/SystemBarsPlugin';
import { WebViewPlugin } from './plugins/WebViewPlugin';

export class OhosJsProxy {
  private readonly onMessage: (payload: string) => void;

  constructor(onMessage: (payload: string) => void) {
    this.onMessage = onMessage;
  }

  postMessage(payload: string): void {
    this.onMessage(payload);
  }
}

let nextBridgeCounter: number = 1;
const activeBridges: Map<string, CapBridge> = new Map<string, CapBridge>();

export class CapBridge implements BridgeHost {
  readonly bridgeId: string;
  readonly context: common.UIAbilityContext;
  readonly webviewController: webview.WebviewController = new webview.WebviewController();
  readonly jsProxy: OhosJsProxy;
  readonly config: CapacitorRuntimeConfig;
  readonly appPlugin: AppPlugin = new AppPlugin();
  private mainWindow: window.Window | null = null;
  private windowStage: window.WindowStage | null = null;
  private initialWant: Want | null = null;
  private plugins: Map<string, CapacitorPlugin> = new Map<string, CapacitorPlugin>();
  private webViewAttached: boolean = false;
  private pendingScripts: Array<string> = [];

  constructor(context: common.UIAbilityContext, initialWant?: Want) {
    this.bridgeId = `cap-bridge-${nextBridgeCounter++}`;
    this.context = context;
    this.initialWant = initialWant ?? null;
    this.config = this.loadRuntimeConfig();
    this.jsProxy = new OhosJsProxy((payload: string) => {
      this.handleJsMessage(payload);
    });

    this.appPlugin.setCanGoBackProvider(() => {
      try {
        return this.webViewAttached && this.webviewController.accessBackward();
      } catch {
        return false;
      }
    });

    this.registerPlugin('App', this.appPlugin);
    this.registerPlugin('SystemBars', new SystemBarsPlugin());
    this.registerPlugin('Keyboard', new KeyboardPlugin());
    this.registerPlugin('CapacitorHttp', new CapacitorHttpPlugin());
    this.registerPlugin('WebView', new WebViewPlugin());

    if (initialWant) {
      this.appPlugin.recordInitialWant(initialWant);
    }

    activeBridges.set(this.bridgeId, this);
  }

  static getById(bridgeId: string): CapBridge | null {
    const found = activeBridges.get(bridgeId);
    if (found) {
      return found;
    }
    const iter = activeBridges.values().next();
    return iter.done ? null : iter.value;
  }

  static getAllBridges(): Array<CapBridge> {
    return Array.from(activeBridges.values());
  }

  getContext(): common.UIAbilityContext {
    return this.context;
  }

  getMainWindow(): window.Window | null {
    return this.mainWindow;
  }

  getWindowStage(): window.WindowStage | null {
    return this.windowStage;
  }

  getInitialWant(): Want | null {
    return this.initialWant;
  }

  registerPlugin(pluginId: string, plugin: CapacitorPlugin): void {
    this.plugins.set(pluginId, plugin);
    plugin.attachBridge(pluginId, this);
  }

  getPlugin(pluginId: string): CapacitorPlugin | null {
    return this.plugins.get(pluginId) ?? null;
  }

  getLocalOrigin(): string {
    return `${this.config.scheme}://${this.config.hostname}`;
  }

  getServerUrl(): string {
    if (this.config.serverUrl.length > 0) {
      return this.config.serverUrl.replace(/\/+$/, '');
    }
    return this.getLocalOrigin();
  }

  getInitialUrl(): string {
    const base = this.getServerUrl();
    if (this.config.appStartPath.length > 0) {
      const start = this.config.appStartPath.startsWith('/')
        ? this.config.appStartPath
        : `/${this.config.appStartPath}`;
      return `${base}${start}`;
    }
    return `${base}/`;
  }

  getStartupScript(): string {
    const headers: Array<PluginHeader> = [];
    this.plugins.forEach((plugin: CapacitorPlugin) => {
      headers.push(plugin.buildPluginHeader());
    });
    return buildStartupBridgeScript(this.getServerUrl(), headers, this.config.httpEnabled);
  }

  markWebViewAttached(): void {
    this.webViewAttached = true;
    if (this.config.overrideUserAgent.length > 0) {
      try {
        this.webviewController.setCustomUserAgent(this.config.overrideUserAgent);
      } catch {
        // Ignore before controller attaches.
      }
    } else if (this.config.appendUserAgent.length > 0) {
      try {
        const ua = this.webviewController.getUserAgent();
        this.webviewController.setCustomUserAgent(`${ua} ${this.config.appendUserAgent}`);
      } catch {
        // Ignore before controller attaches.
      }
    }
    if (this.pendingScripts.length > 0) {
      const queued = this.pendingScripts.splice(0, this.pendingScripts.length);
      for (let i = 0; i < queued.length; i++) {
        this.evalJs(queued[i]);
      }
    }
  }

  onWindowStageReady(windowStage: window.WindowStage, mainWindow: window.Window): void {
    this.windowStage = windowStage;
    this.mainWindow = mainWindow;
    this.plugins.forEach((plugin: CapacitorPlugin) => {
      plugin.handleWindowStageReady(windowStage, mainWindow);
    });
  }

  onNewWant(want: Want): void {
    this.plugins.forEach((plugin: CapacitorPlugin) => {
      plugin.handleOnNewWant(want);
    });
    if (want.uri && want.uri.length > 0) {
      activeBridges.forEach((otherBridge: CapBridge) => {
        if (otherBridge !== this) {
          otherBridge.plugins.forEach((plugin: CapacitorPlugin) => {
            plugin.handleOnNewWant(want);
          });
        }
      });
    }
  }

  onForeground(): void {
    this.plugins.forEach((plugin: CapacitorPlugin) => {
      plugin.handleOnForeground();
    });
  }

  onBackground(): void {
    this.plugins.forEach((plugin: CapacitorPlugin) => {
      plugin.handleOnBackground();
    });
  }

  onBackPress(): boolean {
    let handled = false;
    this.plugins.forEach((plugin: CapacitorPlugin) => {
      if (!handled && plugin.handleOnBackPress()) {
        handled = true;
      }
    });
    if (handled) {
      return true;
    }
    try {
      if (this.webViewAttached && this.webviewController.accessBackward()) {
        this.webviewController.backward();
        return true;
      }
    } catch {
      // Ignore if webview is not ready.
    }
    return false;
  }

  onDestroy(): void {
    activeBridges.delete(this.bridgeId);
    this.plugins.forEach((plugin: CapacitorPlugin) => {
      plugin.handleOnDestroy();
    });
    this.plugins.clear();
  }

  sendPluginEvent(callbackId: string, pluginId: string, data: JSObject): void {
    const resultJson = serializeBridgeResult(
      callbackId,
      pluginId,
      'addListener',
      true,
      data,
      null,
      null,
      true,
    );
    this.sendRawBridgeReply(resultJson);
  }

  triggerWindowJSEvent(_eventName: string, script?: string): void {
    if (script && script.length > 0) {
      this.evalJs(script);
    }
  }

  private sendRawBridgeReply(resultJson: string): void {
    this.evalJs(`window.Capacitor&&window.Capacitor.fromNative(${resultJson});`);
  }

  private evalJs(script: string): void {
    if (!this.webViewAttached) {
      this.pendingScripts.push(script);
      return;
    }
    try {
      this.webviewController.runJavaScript(script).catch(() => {});
    } catch {
      // Ignore if controller was disposed.
    }
  }

  private handleJsMessage(raw: string): void {
    const msg = parseIncomingBridgeMessage(raw);
    if (!msg) {
      return;
    }
    if (msg.messageType === 'js.error') {
      return;
    }
    const plugin = this.plugins.get(msg.pluginId);
    const call = new PluginCall(
      msg.callbackId,
      msg.pluginId,
      msg.methodName,
      msg.options,
      (replyJson: string) => this.sendRawBridgeReply(replyJson),
    );
    if (!plugin) {
      call.unimplemented(`"${msg.pluginId}" plugin is not implemented on ohos`);
      return;
    }
    try {
      plugin.dispatchCall(msg.methodName, call);
    } catch (err) {
      const e = err as Error;
      call.reject(e.message ?? 'Unhandled plugin exception');
    }
  }

  interceptLocalAsset(requestUrl: string): WebResourceResponse | null {
    if (this.config.serverUrl.length > 0) {
      return null;
    }
    const localOrigin = this.getLocalOrigin();
    if (!requestUrl.startsWith(`${localOrigin}/`) && requestUrl !== localOrigin) {
      return null;
    }

    let pathPart = requestUrl.slice(localOrigin.length);
    const qIdx = pathPart.indexOf('?');
    if (qIdx >= 0) {
      pathPart = pathPart.slice(0, qIdx);
    }
    const hIdx = pathPart.indexOf('#');
    if (hIdx >= 0) {
      pathPart = pathPart.slice(0, hIdx);
    }
    try {
      pathPart = decodeURIComponent(pathPart);
    } catch {
      // Keep undecoded path.
    }
    if (pathPart.length === 0 || pathPart === '/') {
      pathPart = '/index.html';
    }

    const cleanRel = pathPart.replace(/^\/+/, '');
    const rawCandidate = `public/${cleanRel}`;
    let content = this.tryReadRawFile(rawCandidate);
    let resolvedPath = cleanRel;

    if (!content && !this.hasFileExtension(cleanRel)) {
      content = this.tryReadRawFile('public/index.html');
      resolvedPath = 'index.html';
    }

    const response = new WebResourceResponse();
    response.setResponseEncoding('utf-8');
    if (!content) {
      response.setResponseData('Not Found');
      response.setResponseMimeType('text/plain');
      response.setResponseCode(404);
      response.setReasonMessage('Not Found');
      response.setResponseIsReady(true);
      return response;
    }

    const slice = content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength);
    response.setResponseData(slice);
    response.setResponseMimeType(this.guessMimeType(resolvedPath));
    response.setResponseCode(200);
    response.setReasonMessage('OK');
    response.setResponseHeader([
      { headerKey: 'Access-Control-Allow-Origin', headerValue: '*' },
      { headerKey: 'Cache-Control', headerValue: 'no-cache' },
    ]);
    response.setResponseIsReady(true);
    return response;
  }

  private tryReadRawFile(rawPath: string): Uint8Array | null {
    try {
      return this.context.resourceManager.getRawFileContentSync(rawPath);
    } catch {
      return null;
    }
  }

  private hasFileExtension(pathStr: string): boolean {
    const lastSlash = pathStr.lastIndexOf('/');
    const base = lastSlash >= 0 ? pathStr.slice(lastSlash + 1) : pathStr;
    return base.includes('.');
  }

  private guessMimeType(filePath: string): string {
    const lower = filePath.toLowerCase();
    if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html';
    if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'text/javascript';
    if (lower.endsWith('.css')) return 'text/css';
    if (lower.endsWith('.json')) return 'application/json';
    if (lower.endsWith('.webmanifest')) return 'application/manifest+json';
    if (lower.endsWith('.wasm')) return 'application/wasm';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.ico')) return 'image/x-icon';
    if (lower.endsWith('.woff2')) return 'font/woff2';
    if (lower.endsWith('.woff')) return 'font/woff';
    if (lower.endsWith('.ttf')) return 'font/ttf';
    if (lower.endsWith('.mp3')) return 'audio/mpeg';
    if (lower.endsWith('.mp4')) return 'video/mp4';
    return 'application/octet-stream';
  }

  private loadRuntimeConfig(): CapacitorRuntimeConfig {
    try {
      const bytes = this.context.resourceManager.getRawFileContentSync('capacitor.config.json');
      return parseCapacitorConfig(utf8Decode(bytes));
    } catch {
      return parseCapacitorConfig('{}');
    }
  }
}

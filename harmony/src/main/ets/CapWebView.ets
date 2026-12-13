import { webview } from '@kit.ArkWeb';
import { CapBridge } from './CapBridge';

let debugEnabledInitialized: boolean = false;

@Component
export struct CapWebView {
  @Prop bridgeId: string = '';

  private resolveBridge(): CapBridge | null {
    return CapBridge.getById(this.bridgeId);
  }

  aboutToAppear(): void {
    const bridge = this.resolveBridge();
    if (!debugEnabledInitialized && bridge && bridge.config.loggingBehavior !== 'none') {
      debugEnabledInitialized = true;
      try {
        webview.WebviewController.setWebDebuggingAccess(true);
      } catch {
        // Ignore if unsupported in current process state.
      }
    }
  }

  build() {
    Column() {
      if (this.resolveBridge() !== null) {
        Web({
          src: this.resolveBridge()!.getInitialUrl(),
          controller: this.resolveBridge()!.webviewController,
        })
          .width('100%')
          .height('100%')
          .backgroundColor(this.resolveBridge()!.config.backgroundColor)
          .javaScriptAccess(true)
          .domStorageAccess(true)
          .databaseAccess(true)
          .fileAccess(false)
          .imageAccess(true)
          .onlineImageAccess(true)
          .mediaPlayGestureAccess(false)
          .zoomAccess(this.resolveBridge()!.config.zoomEnabled)
          .mixedMode(MixedMode.All)
          .javaScriptProxy({
            object: this.resolveBridge()!.jsProxy,
            name: 'harmonyBridge',
            methodList: ['postMessage'],
            controller: this.resolveBridge()!.webviewController,
          })
          .runJavaScriptOnDocumentStart([
            {
              script: this.resolveBridge()!.getStartupScript(),
              scriptRules: ['*'],
            },
          ])
          .onControllerAttached(() => {
            this.resolveBridge()?.markWebViewAttached();
          })
          .onInterceptRequest((event) => {
            const bridge = this.resolveBridge();
            if (!bridge || !event || !event.request) {
              return null;
            }
            return bridge.interceptLocalAsset(event.request.getRequestUrl());
          })
          .onPermissionRequest((event) => {
            if (event && event.request) {
              event.request.grant(event.request.getAccessibleResource());
            }
          })
      }
    }
    .width('100%')
    .height('100%')
  }
}

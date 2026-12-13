import { bundleManager, Want } from '@kit.AbilityKit';
import { CapacitorPlugin } from '../CapacitorPlugin';
import { JSObject } from '../JSObject';
import { PluginCall } from '../PluginCall';

export class AppPlugin extends CapacitorPlugin {
  private isActive: boolean = true;
  private launchUrl: string = '';
  private canGoBackProvider: (() => boolean) | null = null;

  setCanGoBackProvider(provider: () => boolean): void {
    this.canGoBackProvider = provider;
  }

  recordInitialWant(want: Want): void {
    if (want.uri && want.uri.length > 0) {
      this.launchUrl = want.uri;
      this.notifyListeners('appUrlOpen', new JSObject().put('url', want.uri), true);
    }
  }

  override handleOnNewWant(want: Want): void {
    if (want.uri && want.uri.length > 0) {
      this.launchUrl = want.uri;
      this.notifyListeners('appUrlOpen', new JSObject().put('url', want.uri), true);
    }
  }

  override handleOnForeground(): void {
    this.isActive = true;
    this.notifyListeners('appStateChange', new JSObject().put('isActive', true));
    this.notifyListeners('resume', new JSObject());
  }

  override handleOnBackground(): void {
    this.isActive = false;
    this.notifyListeners('appStateChange', new JSObject().put('isActive', false));
    this.notifyListeners('pause', new JSObject());
  }

  override handleOnBackPress(): boolean {
    if (!this.hasListeners('backButton')) {
      return false;
    }
    const canGoBack = this.canGoBackProvider ? this.canGoBackProvider() : false;
    this.notifyListeners('backButton', new JSObject().put('canGoBack', canGoBack));
    return true;
  }

  override getPluginMethods(): Array<string> {
    return ['exitApp', 'getInfo', 'getLaunchUrl', 'getState', 'minimizeApp'];
  }

  override invoke(methodName: string, call: PluginCall): void {
    if (methodName === 'getInfo') {
      this.getInfo(call);
      return;
    }
    if (methodName === 'getState') {
      call.resolve(new JSObject().put('isActive', this.isActive));
      return;
    }
    if (methodName === 'getLaunchUrl') {
      const res = new JSObject();
      if (this.launchUrl.length > 0) {
        res.put('url', this.launchUrl);
      }
      call.resolve(res);
      return;
    }
    if (methodName === 'minimizeApp') {
      const host = this.host;
      if (!host) {
        call.unavailable();
        return;
      }
      host.getContext().moveAbilityToBackground().then(() => {
        call.resolve();
      }).catch(() => {
        const win = host.getMainWindow();
        if (win) {
          win.minimize().then(() => call.resolve()).catch((e: Error) => call.reject(e.message));
        } else {
          call.resolve();
        }
      });
      return;
    }
    if (methodName === 'exitApp') {
      const host = this.host;
      if (!host) {
        call.unavailable();
        return;
      }
      host.getContext().terminateSelf().then(() => call.resolve()).catch((e: Error) => call.reject(e.message));
      return;
    }
    call.unimplemented();
  }

  private getInfo(call: PluginCall): void {
    try {
      const flags = bundleManager.BundleFlag.GET_BUNDLE_INFO_WITH_APPLICATION;
      const info = bundleManager.getBundleInfoForSelfSync(flags);
      let appLabel = info.name;
      const host = this.host;
      if (host && info.appInfo && info.appInfo.labelResource) {
        try {
          appLabel = host.getContext().resourceManager.getStringSync(info.appInfo.labelResource.id);
        } catch {
          appLabel = info.name;
        }
      }
      call.resolve(
        new JSObject()
          .put('name', appLabel)
          .put('id', info.name)
          .put('build', String(info.versionCode))
          .put('version', info.versionName),
      );
    } catch (err) {
      const e = err as Error;
      call.reject(e.message ?? 'Failed to read bundle info');
    }
  }
}

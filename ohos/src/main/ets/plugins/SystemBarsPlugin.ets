import { window } from '@kit.ArkUI';
import { deviceInfo } from '@kit.BasicServicesKit';
import { CapacitorPlugin } from '../CapacitorPlugin';
import { PluginCall } from '../PluginCall';

export class SystemBarsPlugin extends CapacitorPlugin {
  private isDesktop2in1(): boolean {
    try {
      return deviceInfo.deviceType === '2in1';
    } catch {
      return false;
    }
  }

  override handleWindowStageReady(_windowStage: window.WindowStage, mainWindow: window.Window): void {
    if (this.isDesktop2in1()) {
      return;
    }
    this.applyWindowLayoutForStatus(mainWindow);
    this.syncSafeAreaInsets(mainWindow);
    mainWindow.on('avoidAreaChange', () => {
      this.syncSafeAreaInsets(mainWindow);
    });
    try {
      mainWindow.on('windowStatusChange', () => {
        this.applyWindowLayoutForStatus(mainWindow);
        this.syncSafeAreaInsets(mainWindow);
      });
    } catch {
      // Ignore on devices without windowStatusChange support.
    }
  }

  private applyWindowLayoutForStatus(mainWindow: window.Window): void {
    let isFreeform = false;
    try {
      const status = mainWindow.getWindowStatus();
      isFreeform =
        status === window.WindowStatusType.FLOATING ||
        status === window.WindowStatusType.MAXIMIZE;
    } catch {
      isFreeform = false;
    }
    mainWindow.setWindowLayoutFullScreen(!isFreeform).catch(() => {});
  }

  syncSafeAreaInsets(mainWindow: window.Window): void {
    const host = this.host;
    if (!host) {
      return;
    }
    try {
      let isFreeform = false;
      try {
        const status = mainWindow.getWindowStatus();
        isFreeform =
          status === window.WindowStatusType.FLOATING ||
          status === window.WindowStatusType.MAXIMIZE;
      } catch {
        isFreeform = false;
      }
      if (isFreeform) {
        const zeroVars =
          `document.documentElement.style.setProperty('--safe-area-inset-top','0px');` +
          `document.documentElement.style.setProperty('--safe-area-inset-bottom','0px');` +
          `document.documentElement.style.setProperty('--safe-area-inset-left','0px');` +
          `document.documentElement.style.setProperty('--safe-area-inset-right','0px');`;
        host.triggerWindowJSEvent('capacitorSafeAreaChanged', zeroVars);
        return;
      }
      const sysArea = mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_SYSTEM);
      const navArea = mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR);
      const cutout = mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_CUTOUT);
      let floatTopPx = 0;
      try {
        const floatNav = mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_FLOAT_NAVIGATION);
        floatTopPx = floatNav.topRect.height;
      } catch {
        floatTopPx = 0;
      }
      const topPx = Math.max(sysArea.topRect.height, cutout.topRect.height, floatTopPx);
      const bottomPx = Math.max(sysArea.bottomRect.height, navArea.bottomRect.height, cutout.bottomRect.height);
      const leftPx = Math.max(sysArea.leftRect.width, cutout.leftRect.width);
      const rightPx = Math.max(sysArea.rightRect.width, cutout.rightRect.width);
      const topVp = px2vp(topPx);
      const bottomVp = px2vp(bottomPx);
      const leftVp = px2vp(leftPx);
      const rightVp = px2vp(rightPx);
      const cssVars =
        `document.documentElement.style.setProperty('--safe-area-inset-top','${topVp}px');` +
        `document.documentElement.style.setProperty('--safe-area-inset-bottom','${bottomVp}px');` +
        `document.documentElement.style.setProperty('--safe-area-inset-left','${leftVp}px');` +
        `document.documentElement.style.setProperty('--safe-area-inset-right','${rightVp}px');`;
      host.triggerWindowJSEvent('capacitorSafeAreaChanged', cssVars);
    } catch {
      // Ignore before window is laid out.
    }
  }

  override getPluginMethods(): Array<string> {
    return ['setStyle', 'show', 'hide', 'setAnimation'];
  }

  override invoke(methodName: string, call: PluginCall): void {
    if (this.isDesktop2in1()) {
      call.resolve();
      return;
    }
    const win = this.host?.getMainWindow() ?? null;
    if (!win) {
      call.resolve();
      return;
    }
    if (methodName === 'setStyle') {
      const style = (call.getString('style', 'DEFAULT') ?? 'DEFAULT').toUpperCase();
      const isDarkSurface = style === 'DARK';
      const props: window.SystemBarProperties = {
        statusBarColor: '#00000000',
        navigationBarColor: '#00000000',
        statusBarContentColor: isDarkSurface ? '#FFFFFF' : '#000000',
        navigationBarContentColor: isDarkSurface ? '#FFFFFF' : '#000000',
        isStatusBarLightIcon: isDarkSurface,
        isNavigationBarLightIcon: isDarkSurface,
      };
      win.setWindowSystemBarProperties(props).then(() => call.resolve()).catch((e: Error) => call.reject(e.message));
      return;
    }
    if (methodName === 'show') {
      win.setWindowSystemBarEnable(['status', 'navigation']).then(() => call.resolve()).catch((e: Error) => call.reject(e.message));
      return;
    }
    if (methodName === 'hide') {
      win.setWindowSystemBarEnable([]).then(() => call.resolve()).catch((e: Error) => call.reject(e.message));
      return;
    }
    if (methodName === 'setAnimation') {
      call.resolve();
      return;
    }
    call.unimplemented();
  }
}

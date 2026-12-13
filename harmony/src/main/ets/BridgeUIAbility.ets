import { AbilityConstant, UIAbility, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { CapBridge } from './CapBridge';

export class BridgeUIAbility extends UIAbility {
  protected bridge: CapBridge | null = null;
  protected pageStorage: LocalStorage = new LocalStorage();

  protected registerPlugins(_bridge: CapBridge): void {}

  protected getMainPagePath(): string {
    return 'pages/Index';
  }

  override onCreate(want: Want, _launchParam: AbilityConstant.LaunchParam): void {
    const created = new CapBridge(this.context, want);
    this.bridge = created;
    this.registerPlugins(created);
    this.pageStorage.setOrCreate('capacitorBridgeId', created.bridgeId);
  }

  override onNewWant(want: Want, _launchParam: AbilityConstant.LaunchParam): void {
    this.bridge?.onNewWant(want);
  }

  override onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.getMainWindow().then((mainWin) => {
      try {
        mainWin.enableLandscapeMultiWindow();
      } catch {
        // Ignore on device types where enableLandscapeMultiWindow is unnecessary.
      }
      this.bridge?.onWindowStageReady(windowStage, mainWin);
    }).catch(() => {});

    windowStage.loadContent(this.getMainPagePath(), this.pageStorage, () => {});
  }

  override onForeground(): void {
    this.bridge?.onForeground();
  }

  override onBackground(): void {
    this.bridge?.onBackground();
  }

  override onBackPressed(): boolean {
    return this.bridge?.onBackPress() ?? false;
  }

  override onDestroy(): void {
    this.bridge?.onDestroy();
    this.bridge = null;
  }
}

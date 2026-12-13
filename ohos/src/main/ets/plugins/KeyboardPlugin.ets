import { window } from '@kit.ArkUI';
import { inputMethod } from '@kit.IMEKit';
import { CapacitorPlugin } from '../CapacitorPlugin';
import { JSObject } from '../JSObject';
import { PluginCall } from '../PluginCall';

export class KeyboardPlugin extends CapacitorPlugin {
  private resizeMode: string = 'none';

  override handleWindowStageReady(_windowStage: window.WindowStage, mainWindow: window.Window): void {
    mainWindow.on('keyboardHeightChange', (heightPx: number) => {
      const heightVp = Math.max(0, Math.round(px2vp(heightPx)));
      if (heightVp > 0) {
        const payload = new JSObject().put('keyboardHeight', heightVp);
        this.notifyListeners('keyboardWillShow', payload);
        this.notifyListeners('keyboardDidShow', payload);
      } else {
        this.notifyListeners('keyboardWillHide', new JSObject());
        this.notifyListeners('keyboardDidHide', new JSObject());
      }
    });
  }

  override getPluginMethods(): Array<string> {
    return [
      'show',
      'hide',
      'setAccessoryBarVisible',
      'setScroll',
      'setStyle',
      'setResizeMode',
      'getResizeMode',
    ];
  }

  override invoke(methodName: string, call: PluginCall): void {
    if (methodName === 'hide') {
      inputMethod.getController().stopInputSession().then(() => call.resolve()).catch(() => call.resolve());
      return;
    }
    if (methodName === 'show' || methodName === 'setAccessoryBarVisible' || methodName === 'setScroll' || methodName === 'setStyle') {
      call.resolve();
      return;
    }
    if (methodName === 'setResizeMode') {
      this.resizeMode = call.getString('mode', 'none') ?? 'none';
      call.resolve();
      return;
    }
    if (methodName === 'getResizeMode') {
      call.resolve(new JSObject().put('mode', this.resizeMode));
      return;
    }
    call.unimplemented();
  }
}

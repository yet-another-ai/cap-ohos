import { CapacitorPlugin } from '../CapacitorPlugin';
import { JSObject } from '../JSObject';
import { PluginCall } from '../PluginCall';

export class WebViewPlugin extends CapacitorPlugin {
  private serverBasePath: string = 'public';

  override getPluginMethods(): Array<string> {
    return ['setServerAssetPath', 'setServerBasePath', 'getServerBasePath', 'persistServerBasePath'];
  }

  override invoke(methodName: string, call: PluginCall): void {
    if (methodName === 'getServerBasePath') {
      call.resolve(new JSObject().put('path', this.serverBasePath));
      return;
    }
    if (methodName === 'setServerAssetPath' || methodName === 'setServerBasePath') {
      const p = call.getString('path');
      if (p) {
        this.serverBasePath = p;
      }
      call.resolve();
      return;
    }
    if (methodName === 'persistServerBasePath') {
      call.resolve();
      return;
    }
    call.unimplemented();
  }
}

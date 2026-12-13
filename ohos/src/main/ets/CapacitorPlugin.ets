import { abilityAccessCtrl, common, Permissions, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { JSObject, PluginHeader, PluginMethodHeader } from './JSObject';
import { PluginCall } from './PluginCall';

export interface BridgeHost {
  getContext(): common.UIAbilityContext;
  getMainWindow(): window.Window | null;
  getWindowStage(): window.WindowStage | null;
  getInitialWant(): Want | null;
  sendPluginEvent(callbackId: string, pluginId: string, data: JSObject): void;
  triggerWindowJSEvent(eventName: string, dataJson?: string): void;
}

export abstract class CapacitorPlugin {
  pluginId: string = '';
  protected host: BridgeHost | null = null;
  private listenersByEvent: Map<string, Array<string>> = new Map<string, Array<string>>();
  private retainedEvents: Map<string, Array<JSObject>> = new Map<string, Array<JSObject>>();
  protected permissionAliases: Map<string, Array<Permissions>> = new Map<string, Array<Permissions>>();

  attachBridge(pluginId: string, host: BridgeHost): void {
    this.pluginId = pluginId;
    this.host = host;
    this.load();
  }

  load(): void {}

  handleWindowStageReady(_windowStage: window.WindowStage, _mainWindow: window.Window): void {}

  handleOnNewWant(_want: Want): void {}

  handleOnForeground(): void {}

  handleOnBackground(): void {}

  handleOnBackPress(): boolean {
    return false;
  }

  handleOnDestroy(): void {
    this.listenersByEvent.clear();
    this.retainedEvents.clear();
  }

  abstract getPluginMethods(): Array<string>;

  abstract invoke(methodName: string, call: PluginCall): void;

  getCallbackMethods(): Array<string> {
    return [];
  }

  buildPluginHeader(): PluginHeader {
    const callbackSet = new Set<string>(this.getCallbackMethods());
    const methods: Array<PluginMethodHeader> = [];
    const custom = this.getPluginMethods();
    for (let i = 0; i < custom.length; i++) {
      const name = custom[i];
      if (callbackSet.has(name)) {
        methods.push({ name: name });
      } else {
        methods.push({ name: name, rtype: 'promise' });
      }
    }
    methods.push({ name: 'addListener' });
    methods.push({ name: 'removeListener' });
    methods.push({ name: 'removeAllListeners', rtype: 'promise' });
    methods.push({ name: 'checkPermissions', rtype: 'promise' });
    methods.push({ name: 'requestPermissions', rtype: 'promise' });
    return {
      name: this.pluginId,
      methods: methods,
    };
  }

  dispatchCall(methodName: string, call: PluginCall): void {
    if (methodName === 'addListener') {
      this.handleAddListener(call);
      return;
    }
    if (methodName === 'removeListener') {
      this.handleRemoveListener(call);
      return;
    }
    if (methodName === 'removeAllListeners') {
      this.listenersByEvent.clear();
      call.resolve();
      return;
    }
    if (methodName === 'checkPermissions') {
      this.checkPermissions(call);
      return;
    }
    if (methodName === 'requestPermissions') {
      this.requestPermissions(call);
      return;
    }
    this.invoke(methodName, call);
  }

  private handleAddListener(call: PluginCall): void {
    const eventName = call.getString('eventName');
    if (!eventName || call.callbackId === '-1') {
      return;
    }
    call.keepAlive(true);
    let list = this.listenersByEvent.get(eventName);
    if (!list) {
      list = [];
      this.listenersByEvent.set(eventName, list);
    }
    if (!list.includes(call.callbackId)) {
      list.push(call.callbackId);
    }
    const retained = this.retainedEvents.get(eventName);
    if (retained && retained.length > 0 && this.host) {
      this.retainedEvents.delete(eventName);
      for (let i = 0; i < retained.length; i++) {
        this.host.sendPluginEvent(call.callbackId, this.pluginId, retained[i]);
      }
    }
  }

  private handleRemoveListener(call: PluginCall): void {
    const eventName = call.getString('eventName');
    const callbackId = call.getString('callbackId');
    if (!eventName || !callbackId) {
      return;
    }
    const list = this.listenersByEvent.get(eventName);
    if (!list) {
      return;
    }
    const filtered = list.filter((id: string) => id !== callbackId);
    if (filtered.length === 0) {
      this.listenersByEvent.delete(eventName);
    } else {
      this.listenersByEvent.set(eventName, filtered);
    }
  }

  hasListeners(eventName: string): boolean {
    const list = this.listenersByEvent.get(eventName);
    return list !== undefined && list.length > 0;
  }

  notifyListeners(eventName: string, data: JSObject, retainUntilConsumed: boolean = false): void {
    const list = this.listenersByEvent.get(eventName);
    if (!list || list.length === 0) {
      if (retainUntilConsumed) {
        let queue = this.retainedEvents.get(eventName);
        if (!queue) {
          queue = [];
          this.retainedEvents.set(eventName, queue);
        }
        queue.push(data);
      }
      return;
    }
    if (!this.host) {
      return;
    }
    for (let i = 0; i < list.length; i++) {
      this.host.sendPluginEvent(list[i], this.pluginId, data);
    }
  }

  protected checkPermissions(call: PluginCall): void {
    const host = this.host;
    if (!host) {
      call.unavailable('Bridge context unavailable');
      return;
    }
    const result = new JSObject();
    const atManager = abilityAccessCtrl.createAtManager();
    const tokenId = host.getContext().applicationInfo.accessTokenId;
    this.permissionAliases.forEach((perms: Array<Permissions>, alias: string) => {
      let granted = true;
      for (let i = 0; i < perms.length; i++) {
        const status = atManager.checkAccessTokenSync(tokenId, perms[i]);
        if (status !== abilityAccessCtrl.GrantStatus.PERMISSION_GRANTED) {
          granted = false;
          break;
        }
      }
      result.put(alias, granted ? 'granted' : 'prompt');
    });
    call.resolve(result);
  }

  protected requestPermissions(call: PluginCall): void {
    const host = this.host;
    if (!host) {
      call.unavailable('Bridge context unavailable');
      return;
    }
    const allPerms: Array<Permissions> = [];
    this.permissionAliases.forEach((perms: Array<Permissions>) => {
      for (let i = 0; i < perms.length; i++) {
        if (!allPerms.includes(perms[i])) {
          allPerms.push(perms[i]);
        }
      }
    });
    if (allPerms.length === 0) {
      call.resolve(new JSObject());
      return;
    }
    const atManager = abilityAccessCtrl.createAtManager();
    atManager.requestPermissionsFromUser(host.getContext(), allPerms).then((reqResult) => {
      const stateByPerm = new Map<string, number>();
      for (let i = 0; i < reqResult.permissions.length; i++) {
        stateByPerm.set(reqResult.permissions[i], reqResult.authResults[i]);
      }
      const out = new JSObject();
      this.permissionAliases.forEach((perms: Array<Permissions>, alias: string) => {
        let granted = true;
        for (let i = 0; i < perms.length; i++) {
          if (stateByPerm.get(perms[i]) !== 0) {
            granted = false;
            break;
          }
        }
        out.put(alias, granted ? 'granted' : 'denied');
      });
      call.resolve(out);
    }).catch((err: Error) => {
      call.reject(err.message ?? 'Permission request failed');
    });
  }
}

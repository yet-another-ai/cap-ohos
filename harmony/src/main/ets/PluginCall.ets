import { JSObject, JSValue, serializeBridgeResult } from './JSObject';

export type BridgeReplySender = (resultJson: string) => void;

export class PluginCall {
  readonly callbackId: string;
  readonly pluginId: string;
  readonly methodName: string;
  readonly options: JSObject;
  private readonly sendReply: BridgeReplySender;
  private saved: boolean = false;
  private settled: boolean = false;

  constructor(
    callbackId: string,
    pluginId: string,
    methodName: string,
    options: JSObject,
    sendReply: BridgeReplySender,
  ) {
    this.callbackId = callbackId;
    this.pluginId = pluginId;
    this.methodName = methodName;
    this.options = options;
    this.sendReply = sendReply;
  }

  keepAlive(save: boolean = true): void {
    this.saved = save;
  }

  isSaved(): boolean {
    return this.saved;
  }

  getString(key: string, defaultValue: string | null = null): string | null {
    return this.options.getString(key, defaultValue);
  }

  getBoolean(key: string, defaultValue: boolean | null = null): boolean | null {
    return this.options.getBoolean(key, defaultValue);
  }

  getNumber(key: string, defaultValue: number | null = null): number | null {
    return this.options.getNumber(key, defaultValue);
  }

  getInt(key: string, defaultValue: number | null = null): number | null {
    return this.options.getInt(key, defaultValue);
  }

  getObject(key: string): JSObject | null {
    return this.options.getObject(key);
  }

  getArray(key: string): Array<JSValue> | null {
    return this.options.getArray(key);
  }

  resolve(data?: JSObject): void {
    if (this.settled && !this.saved) {
      return;
    }
    this.settled = true;
    if (this.callbackId === '-1') {
      return;
    }
    this.sendReply(
      serializeBridgeResult(
        this.callbackId,
        this.pluginId,
        this.methodName,
        true,
        data ?? new JSObject(),
        null,
        null,
        this.saved,
      ),
    );
  }

  reject(message: string, code?: string): void {
    if (this.settled && !this.saved) {
      return;
    }
    this.settled = true;
    if (this.callbackId === '-1') {
      return;
    }
    this.sendReply(
      serializeBridgeResult(
        this.callbackId,
        this.pluginId,
        this.methodName,
        false,
        null,
        message,
        code ?? null,
        this.saved,
      ),
    );
  }

  unimplemented(message?: string): void {
    this.reject(message ?? `${this.pluginId}.${this.methodName} is not implemented on harmony`, 'UNIMPLEMENTED');
  }

  unavailable(message?: string): void {
    this.reject(message ?? `${this.pluginId}.${this.methodName} is unavailable on harmony`, 'UNAVAILABLE');
  }
}

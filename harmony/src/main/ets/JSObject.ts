export type JSValue = string | number | boolean | JSObject | Array<JSValue> | null;

export interface PluginMethodHeader {
  name: string;
  rtype?: string;
}

export interface PluginHeader {
  name: string;
  methods: Array<PluginMethodHeader>;
}

export interface IncomingBridgeMessage {
  callbackId: string;
  pluginId: string;
  methodName: string;
  options: JSObject;
  messageType: string;
}

export interface CapacitorRuntimeConfig {
  appId: string;
  appName: string;
  webDir: string;
  serverUrl: string;
  cleartext: boolean;
  hostname: string;
  scheme: string;
  appStartPath: string;
  backgroundColor: string;
  appendUserAgent: string;
  overrideUserAgent: string;
  loggingBehavior: string;
  zoomEnabled: boolean;
  initialFocus: boolean;
  httpEnabled: boolean;
}

function toJSValue(raw: unknown): JSValue {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
    return raw;
  }
  if (Array.isArray(raw)) {
    const arr: Array<JSValue> = [];
    for (let i = 0; i < raw.length; i++) {
      arr.push(toJSValue(raw[i]));
    }
    return arr;
  }
  if (typeof raw === 'object') {
    const obj = new JSObject();
    const record = raw as Record<string, unknown>;
    const keys = Object.keys(record);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (record[k] !== undefined) {
        obj.put(k, toJSValue(record[k]));
      }
    }
    return obj;
  }
  return String(raw);
}

function fromJSValue(val: JSValue): unknown {
  if (val === null) {
    return null;
  }
  if (val instanceof JSObject) {
    return val.toPlainRecord();
  }
  if (Array.isArray(val)) {
    return val.map((item: JSValue) => fromJSValue(item));
  }
  return val;
}

export class JSObject {
  private entries: Map<string, JSValue> = new Map<string, JSValue>();

  put(key: string, value: JSValue): JSObject {
    this.entries.set(key, value);
    return this;
  }

  has(key: string): boolean {
    return this.entries.has(key);
  }

  keys(): Array<string> {
    return Array.from(this.entries.keys());
  }

  get(key: string): JSValue {
    const v = this.entries.get(key);
    return v === undefined ? null : v;
  }

  getString(key: string, defaultValue: string | null = null): string | null {
    const v = this.entries.get(key);
    return typeof v === 'string' ? v : defaultValue;
  }

  getBoolean(key: string, defaultValue: boolean | null = null): boolean | null {
    const v = this.entries.get(key);
    return typeof v === 'boolean' ? v : defaultValue;
  }

  getNumber(key: string, defaultValue: number | null = null): number | null {
    const v = this.entries.get(key);
    return typeof v === 'number' && !Number.isNaN(v) ? v : defaultValue;
  }

  getInt(key: string, defaultValue: number | null = null): number | null {
    const v = this.getNumber(key, null);
    return v !== null ? Math.trunc(v) : defaultValue;
  }

  getObject(key: string): JSObject | null {
    const v = this.entries.get(key);
    return v instanceof JSObject ? v : null;
  }

  getArray(key: string): Array<JSValue> | null {
    const v = this.entries.get(key);
    return Array.isArray(v) ? v : null;
  }

  toPlainRecord(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    this.entries.forEach((value: JSValue, key: string) => {
      out[key] = fromJSValue(value);
    });
    return out;
  }

  toJSONString(): string {
    return JSON.stringify(this.toPlainRecord());
  }

  static fromJSONString(raw: string): JSObject {
    try {
      const parsed: unknown = JSON.parse(raw);
      const val = toJSValue(parsed);
      return val instanceof JSObject ? val : new JSObject();
    } catch {
      return new JSObject();
    }
  }

  static fromUnknownObject(raw: Object | null | undefined): JSObject {
    if (raw === null || raw === undefined) {
      return new JSObject();
    }
    const val = toJSValue(raw);
    return val instanceof JSObject ? val : new JSObject();
  }
}

export function readWantStringParam(
  params: Record<string, Object> | undefined,
  key: string,
): string | null {
  if (!params) {
    return null;
  }
  const value: unknown = (params as Record<string, unknown>)[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function parseIncomingBridgeMessage(raw: string): IncomingBridgeMessage | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const messageType = typeof parsed.type === 'string' ? parsed.type : 'message';
    const callbackId = typeof parsed.callbackId === 'string' ? parsed.callbackId : '-1';
    const pluginId = typeof parsed.pluginId === 'string' ? parsed.pluginId : '';
    const methodName = typeof parsed.methodName === 'string' ? parsed.methodName : '';
    const optionsVal = toJSValue(parsed.options);
    const options = optionsVal instanceof JSObject ? optionsVal : new JSObject();
    return {
      callbackId,
      pluginId,
      methodName,
      options,
      messageType,
    };
  } catch {
    return null;
  }
}

export function serializeBridgeResult(
  callbackId: string,
  pluginId: string,
  methodName: string,
  success: boolean,
  data: JSObject | null,
  errorMessage: string | null,
  errorCode: string | null,
  save: boolean,
): string {
  const payload: Record<string, unknown> = {
    callbackId,
    pluginId,
    methodName,
    success,
    save,
  };
  if (success) {
    payload.data = data ? data.toPlainRecord() : {};
  } else {
    const errObj: Record<string, unknown> = {
      message: errorMessage ?? 'Plugin error',
    };
    if (errorCode) {
      errObj.code = errorCode;
    }
    payload.error = errObj;
  }
  return JSON.stringify(payload);
}

export function parseCapacitorConfig(raw: string): CapacitorRuntimeConfig {
  let parsed: Record<string, unknown> = {};
  try {
    const p: unknown = JSON.parse(raw);
    if (p && typeof p === 'object') {
      parsed = p as Record<string, unknown>;
    }
  } catch {
    parsed = {};
  }
  const server = (parsed.server && typeof parsed.server === 'object' ? parsed.server : {}) as Record<string, unknown>;
  const harmony = (parsed.harmony && typeof parsed.harmony === 'object' ? parsed.harmony : {}) as Record<string, unknown>;
  const plugins = (parsed.plugins && typeof parsed.plugins === 'object' ? parsed.plugins : {}) as Record<string, unknown>;
  const capHttp = (plugins.CapacitorHttp && typeof plugins.CapacitorHttp === 'object' ? plugins.CapacitorHttp : {}) as Record<string, unknown>;

  const str = (a: unknown, b: unknown, def: string): string => {
    if (typeof a === 'string' && a.length > 0) return a;
    if (typeof b === 'string' && b.length > 0) return b;
    return def;
  };
  const bool = (a: unknown, b: unknown, def: boolean): boolean => {
    if (typeof a === 'boolean') return a;
    if (typeof b === 'boolean') return b;
    return def;
  };

  return {
    appId: str(parsed.appId, undefined, 'com.capacitorjs.app'),
    appName: str(parsed.appName, undefined, 'App'),
    webDir: str(parsed.webDir, undefined, 'dist'),
    serverUrl: str(server.url, undefined, ''),
    cleartext: bool(server.cleartext, undefined, false),
    hostname: str(server.hostname, undefined, 'localhost'),
    scheme: str(harmony.scheme, server.harmonyScheme ?? server.androidScheme, 'https'),
    appStartPath: str(server.appStartPath, undefined, ''),
    backgroundColor: str(harmony.backgroundColor, parsed.backgroundColor, '#00000000'),
    appendUserAgent: str(harmony.appendUserAgent, parsed.appendUserAgent, ''),
    overrideUserAgent: str(harmony.overrideUserAgent, parsed.overrideUserAgent, ''),
    loggingBehavior: str(harmony.loggingBehavior, parsed.loggingBehavior, 'debug'),
    zoomEnabled: bool(harmony.zoomEnabled, parsed.zoomEnabled, false),
    initialFocus: bool(harmony.initialFocus, parsed.initialFocus, true),
    httpEnabled: bool(capHttp.enabled, undefined, false) && capHttp.disabled !== true,
  };
}

export function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  const len = bytes.length;
  while (i < len) {
    const c = bytes[i++];
    if (c < 0x80) {
      out += String.fromCharCode(c);
    } else if ((c & 0xe0) === 0xc0 && i < len) {
      const c2 = bytes[i++] & 0x3f;
      out += String.fromCharCode(((c & 0x1f) << 6) | c2);
    } else if ((c & 0xf0) === 0xe0 && i + 1 < len) {
      const c2 = bytes[i++] & 0x3f;
      const c3 = bytes[i++] & 0x3f;
      out += String.fromCharCode(((c & 0x0f) << 12) | (c2 << 6) | c3);
    } else if ((c & 0xf8) === 0xf0 && i + 2 < len) {
      const c2 = bytes[i++] & 0x3f;
      const c3 = bytes[i++] & 0x3f;
      const c4 = bytes[i++] & 0x3f;
      let cp = ((c & 0x07) << 18) | (c2 << 12) | (c3 << 6) | c4;
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

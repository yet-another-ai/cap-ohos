import { PluginHeader } from './JSObject';

export function buildStartupBridgeScript(
  serverUrl: string,
  headers: Array<PluginHeader>,
  httpEnabled: boolean = false,
): string {
  const headersJson = JSON.stringify(headers);
  const serverUrlJson = JSON.stringify(serverUrl);
  const httpEnabledJson = httpEnabled ? 'true' : 'false';

  return `(function(win) {
  if (win.__capacitorHarmonyInitialized) return;
  win.__capacitorHarmonyInitialized = true;
  win.CapacitorCustomPlatform = { name: 'harmony' };
  win.WEBVIEW_SERVER_URL = ${serverUrlJson};
  var cap = win.Capacitor || {};
  cap.PluginHeaders = ${headersJson};
  cap.Plugins = cap.Plugins || {};
  var callbacks = new Map();
  var callbackIdCount = Math.floor(Math.random() * 134217728);

  class CapacitorException extends Error {
    constructor(message, code, data) {
      super(message);
      this.message = message;
      this.code = code;
      this.data = data;
    }
  }
  cap.Exception = CapacitorException;
  cap.getPlatform = function() { return 'harmony'; };
  cap.isNativePlatform = function() { return true; };
  cap.getServerUrl = function() { return win.WEBVIEW_SERVER_URL || ''; };
  cap.convertFileSrc = function(filePath) {
    if (typeof filePath === 'string') {
      var base = cap.getServerUrl();
      if (filePath.startsWith('/')) return base + '/_capacitor_file_' + filePath;
      if (filePath.startsWith('file://')) return base + filePath.replace('file://', '/_capacitor_file_');
    }
    return filePath;
  };

  function postToNative(data) {
    try {
      if (win.harmonyBridge && typeof win.harmonyBridge.postMessage === 'function') {
        win.harmonyBridge.postMessage(JSON.stringify(data));
      } else {
        win.console && win.console.warn('harmonyBridge is unavailable');
      }
    } catch (e) {
      win.console && win.console.error(e);
    }
  }

  cap.toNative = function(pluginName, methodName, options, storedCallback) {
    try {
      var callbackId = '-1';
      if (methodName === 'removeListener') {
        callbacks.delete(options && options.callbackId);
      } else if (methodName === 'removeAllListeners') {
        callbacks.forEach(function(stored, id) {
          if (stored.pluginName === pluginName && stored.methodName === 'addListener') {
            callbacks.delete(id);
          }
        });
      }
      if (methodName !== 'removeListener' && storedCallback && (typeof storedCallback.callback === 'function' || typeof storedCallback.resolve === 'function')) {
        callbackId = String(++callbackIdCount);
        callbacks.set(callbackId, Object.assign({}, storedCallback, { pluginName: pluginName, methodName: methodName }));
      }
      postToNative({
        callbackId: callbackId,
        pluginId: pluginName,
        methodName: methodName,
        options: options || {}
      });
      return callbackId;
    } catch (e) {
      win.console && win.console.error(e);
    }
    return null;
  };

  cap.fromNative = function(result) {
    try {
      var storedCall = callbacks.get(result.callbackId);
      if (storedCall) {
        var err = null;
        if (result.error) {
          err = new CapacitorException(result.error.message || 'Plugin error', result.error.code, result.error.data);
        }
        if (typeof storedCall.callback === 'function') {
          if (result.success) storedCall.callback(result.data);
          else storedCall.callback(null, err);
        } else if (typeof storedCall.resolve === 'function') {
          if (result.success) storedCall.resolve(result.data);
          else storedCall.reject(err);
          callbacks.delete(result.callbackId);
        }
      }
      if (result.save === false) {
        callbacks.delete(result.callbackId);
      }
    } catch (e) {
      win.console && win.console.error(e);
    }
  };

  cap.nativeCallback = function(pluginName, methodName, options, callback) {
    if (typeof options === 'function') {
      callback = options;
      options = null;
    }
    return cap.toNative(pluginName, methodName, options, { callback: callback });
  };

  cap.nativePromise = function(pluginName, methodName, options) {
    return new Promise(function(resolve, reject) {
      cap.toNative(pluginName, methodName, options, { resolve: resolve, reject: reject });
    });
  };

  cap.addListener = function(pluginName, eventName, callback) {
    var callbackId = cap.nativeCallback(pluginName, 'addListener', { eventName: eventName }, callback);
    return {
      remove: async function() {
        cap.removeListener(pluginName, callbackId, eventName, callback);
      }
    };
  };

  cap.removeListener = function(pluginName, callbackId, eventName, callback) {
    cap.nativeCallback(pluginName, 'removeListener', { callbackId: callbackId, eventName: eventName }, callback);
  };

  cap.createEvent = function(eventName, eventData) {
    var doc = win.document;
    if (!doc) return null;
    var ev = doc.createEvent('Events');
    ev.initEvent(eventName, false, false);
    if (eventData && typeof eventData === 'object') {
      Object.keys(eventData).forEach(function(k) { ev[k] = eventData[k]; });
    }
    return ev;
  };

  cap.triggerEvent = function(eventName, target, eventData) {
    var doc = win.document;
    var ev = cap.createEvent(eventName, eventData || {});
    if (!ev) return false;
    if (target === 'document' && doc && doc.dispatchEvent) return doc.dispatchEvent(ev);
    if (target === 'window' && win.dispatchEvent) return win.dispatchEvent(ev);
    if (doc && doc.querySelector) {
      var el = doc.querySelector(target);
      if (el) return el.dispatchEvent(ev);
    }
    return false;
  };

  win.Capacitor = cap;

  if (${httpEnabledJson} && typeof win.fetch === 'function') {
    var nativeFetch = win.fetch.bind(win);
    var copyHeaders = function(target, source) {
      if (!source) return;
      if (typeof win.Headers !== 'undefined' && source instanceof win.Headers) {
        source.forEach(function(value, key) { target[key] = value; });
      } else if (Array.isArray(source)) {
        source.forEach(function(pair) {
          if (pair && pair.length >= 2) target[String(pair[0])] = String(pair[1]);
        });
      } else if (typeof source === 'object') {
        Object.keys(source).forEach(function(key) {
          if (source[key] !== undefined && source[key] !== null) {
            target[key] = String(source[key]);
          }
        });
      }
    };

    win.fetch = async function(input, init) {
      var reqUrl = '';
      var isReqObj = typeof win.Request !== 'undefined' && input instanceof win.Request;
      if (typeof input === 'string') reqUrl = input;
      else if (typeof win.URL !== 'undefined' && input instanceof win.URL) reqUrl = input.toString();
      else if (isReqObj) reqUrl = input.url;
      else if (input && typeof input.url === 'string') reqUrl = input.url;

      var localBase = cap.getServerUrl();
      var isHttp = reqUrl.indexOf('http://') === 0 || reqUrl.indexOf('https://') === 0;
      var isLocal = localBase && (reqUrl === localBase || reqUrl.indexOf(localBase + '/') === 0);
      if (!isHttp || isLocal) {
        return nativeFetch(input, init);
      }

      var method = ((init && init.method) || (isReqObj && input.method) || 'GET').toUpperCase();
      var reqHeaders = {};
      if (isReqObj) copyHeaders(reqHeaders, input.headers);
      if (init && init.headers) copyHeaders(reqHeaders, init.headers);

      var data = undefined;
      if (method !== 'GET' && method !== 'HEAD') {
        if (init && init.body !== undefined && init.body !== null) {
          if (typeof init.body === 'string') data = init.body;
          else if (typeof win.URLSearchParams !== 'undefined' && init.body instanceof win.URLSearchParams) data = init.body.toString();
          else data = String(init.body);
        } else if (isReqObj) {
          try {
            var txt = await input.clone().text();
            if (txt && txt.length > 0) data = txt;
          } catch (_e) {}
        }
      }

      var res = await cap.nativePromise('CapacitorHttp', 'request', {
        url: reqUrl,
        method: method,
        headers: reqHeaders,
        data: data
      });

      var cleanHeaders = {};
      if (res && res.headers && typeof res.headers === 'object') {
        Object.keys(res.headers).forEach(function(k) {
          var hv = res.headers[k];
          if (Array.isArray(hv)) cleanHeaders[k] = hv.join(', ');
          else if (hv !== undefined && hv !== null) cleanHeaders[k] = String(hv);
        });
      }
      var status = (res && typeof res.status === 'number') ? res.status : 200;
      var noBody = status === 204 || status === 205 || status === 304 || method === 'HEAD';
      var body = noBody ? null : (res && res.data !== undefined && res.data !== null ? String(res.data) : '');
      return new win.Response(body, { status: status, headers: cleanHeaders });
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);`;
}

import { PluginHeader } from './JSObject';

export function buildStartupBridgeScript(
  serverUrl: string,
  headers: Array<PluginHeader>,
): string {
  const headersJson = JSON.stringify(headers);
  const serverUrlJson = JSON.stringify(serverUrl);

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
})(typeof globalThis !== 'undefined' ? globalThis : window);`;
}

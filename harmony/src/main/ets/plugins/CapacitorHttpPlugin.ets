import { http } from '@kit.NetworkKit';
import { CapacitorPlugin } from '../CapacitorPlugin';
import { JSObject } from '../JSObject';
import { PluginCall } from '../PluginCall';

export class CapacitorHttpPlugin extends CapacitorPlugin {
  override getPluginMethods(): Array<string> {
    return ['request', 'get', 'post', 'put', 'patch', 'delete'];
  }

  override invoke(methodName: string, call: PluginCall): void {
    const verb = methodName === 'request'
      ? (call.getString('method', 'GET') ?? 'GET').toUpperCase()
      : methodName.toUpperCase();
    const url = call.getString('url');
    if (!url || url.length === 0) {
      call.reject('Missing URL');
      return;
    }

    const headersObj = call.getObject('headers');
    const headerRecord: Record<string, string> = {};
    if (headersObj) {
      const keys = headersObj.keys();
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const v = headersObj.getString(k);
        if (v !== null) {
          headerRecord[k] = v;
        }
      }
    }

    let extraData: string | undefined = undefined;
    const rawData = call.options.get('data');
    if (typeof rawData === 'string') {
      extraData = rawData;
    } else if (rawData instanceof JSObject) {
      extraData = rawData.toJSONString();
    }

    const client = http.createHttp();
    const reqMethod = this.toHttpMethod(verb);
    client.request(url, {
      method: reqMethod,
      customMethod: verb === 'PATCH' ? 'PATCH' : undefined,
      header: headerRecord,
      extraData: extraData,
      expectDataType: http.HttpDataType.STRING,
    }).then((response) => {
      const respHeaders = JSObject.fromUnknownObject(response.header);
      const bodyStr = typeof response.result === 'string' ? response.result : '';
      const out = new JSObject()
        .put('status', response.responseCode)
        .put('url', url)
        .put('headers', respHeaders)
        .put('data', bodyStr);
      call.resolve(out);
      client.destroy();
    }).catch((err: Error) => {
      client.destroy();
      call.reject(err.message ?? 'HTTP request failed');
    });
  }

  private toHttpMethod(verb: string): http.RequestMethod {
    if (verb === 'POST') return http.RequestMethod.POST;
    if (verb === 'PUT') return http.RequestMethod.PUT;
    if (verb === 'DELETE') return http.RequestMethod.DELETE;
    if (verb === 'HEAD') return http.RequestMethod.HEAD;
    if (verb === 'OPTIONS') return http.RequestMethod.OPTIONS;
    return http.RequestMethod.GET;
  }
}

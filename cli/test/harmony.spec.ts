import { mkdirp, mkdtemp, readFile, remove, writeFile } from 'fs-extra';
import { tmpdir } from 'os';
import { join } from 'path';

import { editProjectSettingsHarmony } from '../src/harmony/common';
import { parseHdcTargetsOutput } from '../src/harmony/run';
import { discoverHarmonyPluginClasses, renderGeneratedPluginsEts } from '../src/harmony/update';
import { PluginType } from '../src/plugin';
import type { Plugin } from '../src/plugin';

describe('HarmonyOS CLI support', () => {
  it('parses hdc list targets output while filtering empty markers', () => {
    expect(parseHdcTargetsOutput('[Empty]\n')).toEqual([]);
    expect(parseHdcTargetsOutput('127.0.0.1:5555\nFMR0224A18001234\n')).toEqual([
      '127.0.0.1:5555',
      'FMR0224A18001234',
    ]);
  });

  it('renders static ArkTS plugin registration code for discovered Harmony plugins', () => {
    const emptyCode = renderGeneratedPluginsEts('@yet-another-ai/capacitor-harmony', []);
    expect(emptyCode).toContain("import { CapBridge } from '@yet-another-ai/capacitor-harmony';");
    expect(emptyCode).toContain('export function registerGeneratedPlugins(bridge: CapBridge): void {');

    const code = renderGeneratedPluginsEts('@yet-another-ai/capacitor-harmony', [
      {
        ohPackageName: '@deskfleet/capacitor-bridge',
        pluginName: 'DeskFleetBridge',
        className: 'DeskFleetBridgePlugin',
        importAlias: 'CapPlugin_1_DeskFleetBridgePlugin',
      },
    ]);
    expect(code).toContain(
      "import { DeskFleetBridgePlugin as CapPlugin_1_DeskFleetBridgePlugin } from '@deskfleet/capacitor-bridge';",
    );
    expect(code).toContain("bridge.registerPlugin('DeskFleetBridge', new CapPlugin_1_DeskFleetBridgePlugin());");
  });

  it('discovers CapacitorPlugin subclasses from .ets source files', async () => {
    const tmp = await mkdtemp(join(tmpdir(), 'cap-harmony-plugin-'));
    try {
      const harmonyDir = join(tmp, 'harmony');
      const etsDir = join(harmonyDir, 'src/main/ets');
      await mkdirp(etsDir);
      await writeFile(
        join(harmonyDir, 'oh-package.json5'),
        JSON.stringify({ name: '@deskfleet/capacitor-bridge', version: '0.1.0' }),
        'utf-8',
      );
      await writeFile(
        join(etsDir, 'DeskFleetBridgePlugin.ets'),
        `
import { CapacitorPlugin, PluginCall } from '@yet-another-ai/capacitor-harmony';
export class DeskFleetBridgePlugin extends CapacitorPlugin {
  static readonly PLUGIN_NAME: string = 'DeskFleetBridge';
  override getPluginMethods(): Array<string> { return ['haptic']; }
  override invoke(methodName: string, call: PluginCall): void { call.resolve(); }
}
`,
        'utf-8',
      );

      const plugin: Plugin = {
        id: '@deskfleet/capacitor-bridge',
        name: 'DeskfleetCapacitorBridge',
        version: '0.1.0',
        rootPath: tmp,
        manifest: { harmony: { src: 'harmony' } },
        harmony: { type: PluginType.Core, path: 'harmony' },
      };

      const classes = await discoverHarmonyPluginClasses([plugin]);
      expect(classes).toEqual([
        {
          ohPackageName: '@deskfleet/capacitor-bridge',
          pluginName: 'DeskFleetBridge',
          className: 'DeskFleetBridgePlugin',
          importAlias: 'CapPlugin_1_DeskFleetBridgePlugin',
        },
      ]);
    } finally {
      await remove(tmp);
    }
  });

  it('rewrites bundleName, display name, and URI scheme in HarmonyOS project files', async () => {
    const tmp = await mkdtemp(join(tmpdir(), 'cap-harmony-project-'));
    try {
      await mkdirp(join(tmp, 'AppScope/resources/base/element'));
      await mkdirp(join(tmp, 'entry/src/main/resources/base/element'));
      await writeFile(join(tmp, 'AppScope/app.json5'), '{"app":{"bundleName":"com.getcapacitor.myapp"}}', 'utf-8');
      await writeFile(
        join(tmp, 'AppScope/resources/base/element/string.json'),
        '{"string":[{"name":"app_name","value":"My Capacitor App"}]}',
        'utf-8',
      );
      await writeFile(
        join(tmp, 'entry/src/main/resources/base/element/string.json'),
        '{"string":[{"name":"EntryAbility_label","value":"My Capacitor App"}]}',
        'utf-8',
      );
      await writeFile(
        join(tmp, 'entry/src/main/module.json5'),
        '{"module":{"abilities":[{"skills":[{"uris":[{"scheme":"com.getcapacitor.myapp"}]}]}]}}',
        'utf-8',
      );

      await editProjectSettingsHarmony({
        app: { appId: 'ai.yetanother.deskfleet', appName: 'DeskFleet' },
        harmony: { platformDirAbs: tmp },
      } as any);

      expect(await readFile(join(tmp, 'AppScope/app.json5'), 'utf-8')).toContain('ai.yetanother.deskfleet');
      expect(await readFile(join(tmp, 'AppScope/resources/base/element/string.json'), 'utf-8')).toContain('DeskFleet');
      expect(await readFile(join(tmp, 'entry/src/main/module.json5'), 'utf-8')).toContain('ai.yetanother.deskfleet');
    } finally {
      await remove(tmp);
    }
  });
});

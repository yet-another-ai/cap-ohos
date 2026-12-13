import { existsSync, pathExists, readFile, readJSON, writeFile } from 'fs-extra';
import { homedir } from 'os';
import { dirname, join, resolve } from 'path';

import c from '../colors';
import type { Config } from '../definitions';
import { PluginType } from '../plugin';
import type { Plugin } from '../plugin';
import { convertToUnixPath } from '../util/fs';
import { resolveNode } from '../util/node';

export const HARMONY_RUNTIME_PACKAGES = ['@yet-another-ai/capacitor-harmony', '@capacitor/harmony'] as const;

export function resolveHarmonyRuntimeDir(rootDir: string): { pkgName: string; dir: string; pkgJsonPath: string } | null {
  for (const pkgName of HARMONY_RUNTIME_PACKAGES) {
    const pkgJsonPath = resolveNode(rootDir, pkgName, 'package.json');
    if (pkgJsonPath) {
      return {
        pkgName,
        dir: dirname(pkgJsonPath),
        pkgJsonPath,
      };
    }
  }
  return null;
}

export async function checkHarmonyPackage(config: Config): Promise<string | null> {
  const runtime = resolveHarmonyRuntimeDir(config.app.rootDir);
  if (!runtime) {
    return (
      `Could not find the ${c.input('harmony')} platform runtime.\n` +
      `Install it first, e.g. ${c.input('pnpm add @yet-another-ai/capacitor-harmony')}`
    );
  }
  return null;
}

export async function getHarmonyPlugins(allPlugins: Plugin[]): Promise<Plugin[]> {
  const resolved = await Promise.all(allPlugins.map((plugin) => resolveHarmonyPlugin(plugin)));
  return resolved.filter((plugin): plugin is Plugin => !!plugin);
}

export async function resolveHarmonyPlugin(plugin: Plugin): Promise<Plugin | null> {
  if (!plugin.manifest?.harmony) {
    return null;
  }
  const pluginFilesPath = plugin.manifest.harmony.src ? plugin.manifest.harmony.src : 'harmony';
  const abs = join(plugin.rootPath, pluginFilesPath);
  if (!(await pathExists(abs))) {
    return null;
  }
  plugin.harmony = {
    type: PluginType.Core,
    path: convertToUnixPath(pluginFilesPath),
  };
  return plugin;
}

export async function readHarmonyOhPackageName(pluginHarmonyDirAbs: string, fallbackId: string): Promise<string> {
  const ohPkgPath = join(pluginHarmonyDirAbs, 'oh-package.json5');
  if (await pathExists(ohPkgPath)) {
    try {
      const raw = await readFile(ohPkgPath, 'utf-8');
      const m = raw.match(/["']?name["']?\s*:\s*["']([^"']+)["']/);
      if (m?.[1]) {
        return m[1];
      }
    } catch {
      // Fallback to npm package id.
    }
  }
  const pkgPath = join(pluginHarmonyDirAbs, 'package.json');
  if (await pathExists(pkgPath)) {
    try {
      const pkg = await readJSON(pkgPath);
      if (typeof pkg?.name === 'string' && pkg.name.length > 0) {
        return pkg.name;
      }
    } catch {
      // Fallback.
    }
  }
  return fallbackId;
}

export async function editProjectSettingsHarmony(config: Config): Promise<void> {
  const appId = config.app.appId;
  const appName = config.app.appName;
  const escapedJsonAppName = JSON.stringify(appName).slice(1, -1);

  const appJson5Path = resolve(config.harmony.platformDirAbs, 'AppScope/app.json5');
  if (await pathExists(appJson5Path)) {
    let content = await readFile(appJson5Path, 'utf-8');
    content = content.replace(/("bundleName"\s*:\s*)"[^"]*"/, `$1"${appId}"`);
    await writeFile(appJson5Path, content, 'utf-8');
  }

  const appStringsPath = resolve(config.harmony.platformDirAbs, 'AppScope/resources/base/element/string.json');
  if (await pathExists(appStringsPath)) {
    let content = await readFile(appStringsPath, 'utf-8');
    content = content.replace(/My Capacitor App/g, escapedJsonAppName);
    await writeFile(appStringsPath, content, 'utf-8');
  }

  const entryStringsPath = resolve(config.harmony.platformDirAbs, 'entry/src/main/resources/base/element/string.json');
  if (await pathExists(entryStringsPath)) {
    let content = await readFile(entryStringsPath, 'utf-8');
    content = content.replace(/My Capacitor App/g, escapedJsonAppName);
    await writeFile(entryStringsPath, content, 'utf-8');
  }

  const moduleJson5Path = resolve(config.harmony.platformDirAbs, 'entry/src/main/module.json5');
  if (await pathExists(moduleJson5Path)) {
    let content = await readFile(moduleJson5Path, 'utf-8');
    content = content.replace(/com\.getcapacitor\.myapp/g, appId);
    await writeFile(moduleJson5Path, content, 'utf-8');
  }
}

export function findHarmonyToolCandidates(tool: 'hvigorw' | 'ohpm' | 'hdc', env: NodeJS.ProcessEnv = process.env): string[] {
  const exe = process.platform === 'win32' ? (tool === 'hdc' ? '.exe' : '.bat') : '';
  const name = `${tool}${exe}`;
  const home = homedir();
  const candidates: string[] = [];

  for (const pathDir of (env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':')) {
    if (pathDir) {
      candidates.push(join(pathDir, name));
    }
  }

  const sdkRoots = [
    env.DEVECO_SDK_HOME,
    env.HOS_SDK_HOME,
    env.OHOS_SDK_HOME,
    join(home, 'ohos-sdk/command-line-tools/sdk'),
    '/Applications/DevEco-Studio.app/Contents/sdk',
  ].filter((v): v is string => Boolean(v));

  const cliRoots = [
    env.HARMONY_CLI_TOOLS_HOME,
    join(home, 'ohos-sdk/command-line-tools'),
    '/Applications/DevEco-Studio.app/Contents/tools',
  ].filter((v): v is string => Boolean(v));

  if (tool === 'hdc') {
    for (const sdkRoot of sdkRoots) {
      candidates.push(join(sdkRoot, 'default/openharmony/toolchains', name));
      candidates.push(join(sdkRoot, 'openharmony/toolchains', name));
    }
  } else {
    for (const cliRoot of cliRoots) {
      candidates.push(join(cliRoot, 'bin', name));
      candidates.push(join(cliRoot, tool, 'bin', name));
    }
  }

  return candidates;
}

export function resolveHarmonyTool(tool: 'hvigorw' | 'ohpm' | 'hdc', env: NodeJS.ProcessEnv = process.env): string | null {
  for (const candidate of findHarmonyToolCandidates(tool, env)) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function buildHarmonyToolEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const home = homedir();
  const defaultSdk = join(home, 'ohos-sdk/command-line-tools/sdk');
  const studioSdk = '/Applications/DevEco-Studio.app/Contents/sdk';
  const sdkHome =
    baseEnv.DEVECO_SDK_HOME ??
    baseEnv.HOS_SDK_HOME ??
    (existsSync(defaultSdk) ? defaultSdk : existsSync(studioSdk) ? studioSdk : undefined);

  const defaultNode = join(home, 'ohos-sdk/command-line-tools/tool/node');
  const nodeHome = baseEnv.DEVECO_NODE_HOME ?? (existsSync(defaultNode) ? defaultNode : undefined);

  const extraPaths: string[] = [];
  if (nodeHome) {
    extraPaths.push(join(nodeHome, process.platform === 'win32' ? '' : 'bin'));
  }
  const cliBin = join(home, 'ohos-sdk/command-line-tools/bin');
  if (existsSync(cliBin)) {
    extraPaths.push(cliBin);
  }
  if (sdkHome) {
    const toolchains = join(sdkHome, 'default/openharmony/toolchains');
    if (existsSync(toolchains)) {
      extraPaths.push(toolchains);
    }
  }

  const sep = process.platform === 'win32' ? ';' : ':';
  const nextPath = extraPaths.length > 0 ? `${extraPaths.join(sep)}${sep}${baseEnv.PATH ?? ''}` : baseEnv.PATH;

  return {
    ...baseEnv,
    ...(sdkHome ? { DEVECO_SDK_HOME: sdkHome, HOS_SDK_HOME: sdkHome } : {}),
    ...(nodeHome ? { DEVECO_NODE_HOME: nodeHome } : {}),
    ...(nextPath ? { PATH: nextPath } : {}),
  };
}

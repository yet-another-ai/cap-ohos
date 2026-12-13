import Debug from 'debug';
import { pathExists, readdir } from 'fs-extra';
import { join } from 'path';

import c from '../colors';
import { promptForPlatformTarget, runTask } from '../common';
import type { PlatformTarget } from '../common';
import type { Config } from '../definitions';
import { fatal } from '../errors';
import type { RunCommandOptions } from '../tasks/run';
import { getCommandOutput, runCommand } from '../util/subprocess';

import { buildHarmonyToolEnv, resolveHarmonyTool } from './common';

const debug = Debug('capacitor:harmony:run');

export function parseHdcTargetsOutput(stdout: string): string[] {
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== '[Empty]' && !line.toLowerCase().startsWith('connect server'));
}

export async function getHarmonyTargets(): Promise<PlatformTarget[]> {
  const hdc = resolveHarmonyTool('hdc');
  if (!hdc) {
    return [];
  }
  const env = buildHarmonyToolEnv(process.env);
  const raw = await getCommandOutput(hdc, ['list', 'targets'], { env });
  if (!raw) {
    return [];
  }
  const ids = parseHdcTargetsOutput(raw);
  const targets: PlatformTarget[] = [];
  for (const id of ids) {
    const modelOut = await getCommandOutput(hdc, ['-t', id, 'shell', 'param', 'get', 'const.product.model'], { env });
    const apiOut = await getCommandOutput(hdc, ['-t', id, 'shell', 'param', 'get', 'const.ohos.apiversion'], { env });
    const model = modelOut?.trim() || id;
    const sdkVersion = apiOut?.trim() || 'HarmonyOS';
    const virtual = id.startsWith('127.0.0.1:') || model.toLowerCase().includes('emulator');
    targets.push({
      id,
      name: model,
      model,
      platform: 'harmony',
      sdkVersion,
      virtual,
    });
  }
  return targets;
}

export async function findBuiltHapPath(platformDirAbs: string, product: string = 'default'): Promise<string | null> {
  const outputDir = join(platformDirAbs, 'entry', 'build', product, 'outputs', 'default');
  if (!(await pathExists(outputDir))) {
    return null;
  }
  const files = await readdir(outputDir);
  const signed = files.find((f) => f.endsWith('-signed.hap'));
  if (signed) {
    return join(outputDir, signed);
  }
  const unsigned = files.find((f) => f.endsWith('.hap'));
  return unsigned ? join(outputDir, unsigned) : null;
}

export async function runHarmony(config: Config, options: RunCommandOptions): Promise<void> {
  const hdc = resolveHarmonyTool('hdc');
  const hvigorw = resolveHarmonyTool('hvigorw');
  if (!hvigorw) {
    fatal(
      `Could not find ${c.strong('hvigorw')}.\n` +
        `Install HarmonyOS Command Line Tools (or set ${c.input('DEVECO_SDK_HOME')} / ${c.input('HARMONY_CLI_TOOLS_HOME')}).`,
    );
  }
  if (!hdc) {
    fatal(
      `Could not find ${c.strong('hdc')}.\n` +
        `Install HarmonyOS SDK toolchains (or set ${c.input('DEVECO_SDK_HOME')}).`,
    );
  }

  const target = await promptForPlatformTarget(
    await getHarmonyTargets(),
    options.target ?? options.targetName,
    options.targetNameSdkVersion,
    options.targetName !== undefined,
  );

  const env = buildHarmonyToolEnv(process.env);
  const product = config.harmony.buildOptions.product || 'default';
  const hvigorArgs = [
    'assembleHap',
    '--mode',
    'module',
    '-p',
    `product=${product}`,
    '-p',
    'buildMode=debug',
    '--no-daemon',
  ];

  debug('Invoking hvigorw with args: %O', hvigorArgs);
  await runTask('Running Hvigor build', async () => {
    await runCommand(hvigorw, hvigorArgs, {
      cwd: config.harmony.platformDirAbs,
      env,
    });
  });

  const hapPath = await findBuiltHapPath(config.harmony.platformDirAbs, product);
  if (!hapPath) {
    fatal(`Could not locate built HAP under ${c.strong(`${config.harmony.platformDir}/entry/build/${product}/outputs/default`)}.`);
  }

  if (options.forwardPorts) {
    const [hostPort, devicePort] = options.forwardPorts.split(':');
    if (hostPort && devicePort) {
      await runTask(`Forwarding port ${options.forwardPorts} via hdc rport`, async () => {
        await runCommand(hdc, ['-t', target.id, 'rport', `tcp:${devicePort}`, `tcp:${hostPort}`], { env });
      });
    }
  }

  await runTask(`Deploying ${c.strong(hapPath)} to ${c.input(target.id)}`, async () => {
    const installOutput = await runCommand(hdc, ['-t', target.id, 'install', '-r', hapPath], { env });
    if (installOutput.includes('error:')) {
      throw new Error(
        `hdc install failed: ${installOutput.trim()}\n` +
          `Note: Physical HarmonyOS NEXT devices require signingConfigs in ${config.harmony.platformDir}/build-profile.json5.`,
      );
    }
    await runCommand(
      hdc,
      ['-t', target.id, 'shell', 'aa', 'start', '-a', 'EntryAbility', '-b', config.app.appId],
      { env },
    );
  });
}

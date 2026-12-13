import c from '../colors';
import { runTask } from '../common';
import type { Config } from '../definitions';
import { fatal } from '../errors';
import { logger } from '../log';
import type { BuildCommandOptions } from '../tasks/build';
import { runCommand } from '../util/subprocess';

import { buildHarmonyToolEnv, resolveHarmonyTool } from './common';
import { findBuiltHapPath } from './run';

export async function buildHarmony(config: Config, buildOptions: BuildCommandOptions): Promise<void> {
  const hvigorw = resolveHarmonyTool('hvigorw');
  if (!hvigorw) {
    fatal(
      `Could not find ${c.strong('hvigorw')}.\n` +
        `Install HarmonyOS Command Line Tools or DevEco Studio first.`,
    );
  }

  const env = buildHarmonyToolEnv(process.env);
  const product = config.harmony.buildOptions.product || 'default';
  const releaseType = config.harmony.buildOptions.releaseType || 'HAP';
  const buildMode =
    config.harmony.buildOptions.buildMode ??
    (buildOptions.configuration?.toLowerCase() === 'debug' ? 'debug' : 'release');

  const task = releaseType === 'APP' ? 'assembleApp' : 'assembleHap';
  const mode = releaseType === 'APP' ? 'project' : 'module';

  await runTask(`Building HarmonyOS ${releaseType} (${buildMode})`, async () => {
    await runCommand(
      hvigorw,
      [task, '--mode', mode, '-p', `product=${product}`, '-p', `buildMode=${buildMode}`, '--no-daemon'],
      {
        cwd: config.harmony.platformDirAbs,
        env,
      },
    );
  });

  if (releaseType === 'HAP') {
    const hapPath = await findBuiltHapPath(config.harmony.platformDirAbs, product);
    if (hapPath) {
      logger.info(`HarmonyOS HAP built at: ${c.strong(hapPath)}`);
    }
  }
}

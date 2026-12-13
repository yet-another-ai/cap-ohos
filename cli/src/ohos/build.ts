import c from '../colors';
import { runTask } from '../common';
import type { Config } from '../definitions';
import { fatal } from '../errors';
import { logger } from '../log';
import type { BuildCommandOptions } from '../tasks/build';
import { runCommand } from '../util/subprocess';

import { buildOhosToolEnv, resolveOhosTool } from './common';
import { findBuiltHapPath } from './run';

export async function buildOhos(config: Config, buildOptions: BuildCommandOptions): Promise<void> {
  const hvigorw = resolveOhosTool('hvigorw');
  if (!hvigorw) {
    fatal(
      `Could not find ${c.strong('hvigorw')}.\n` +
        `Install HarmonyOS Command Line Tools or DevEco Studio first.`,
    );
  }

  const env = buildOhosToolEnv(process.env);
  const product = config.ohos.buildOptions.product || 'default';
  const releaseType = config.ohos.buildOptions.releaseType || 'HAP';
  const buildMode =
    config.ohos.buildOptions.buildMode ??
    (buildOptions.configuration?.toLowerCase() === 'debug' ? 'debug' : 'release');

  const task = releaseType === 'APP' ? 'assembleApp' : 'assembleHap';
  const mode = releaseType === 'APP' ? 'project' : 'module';

  await runTask(`Building HarmonyOS ${releaseType} (${buildMode})`, async () => {
    await runCommand(
      hvigorw,
      [task, '--mode', mode, '-p', `product=${product}`, '-p', `buildMode=${buildMode}`, '--no-daemon'],
      {
        cwd: config.ohos.platformDirAbs,
        env,
      },
    );
  });

  if (releaseType === 'HAP') {
    const hapPath = await findBuiltHapPath(config.ohos.platformDirAbs, product);
    if (hapPath) {
      logger.info(`HarmonyOS HAP built at: ${c.strong(hapPath)}`);
    }
  }
}

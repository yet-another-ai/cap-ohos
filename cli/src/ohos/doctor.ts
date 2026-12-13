import { pathExists } from 'fs-extra';
import { join } from 'path';

import c from '../colors';
import { check } from '../common';
import type { Config } from '../definitions';
import { logSuccess, logger } from '../log';

import { checkOhosPackage, resolveOhosTool } from './common';

export async function doctorOhos(config: Config): Promise<void> {
  await check([
    () => checkOhosPackage(config),
    async () => {
      const appJson = join(config.ohos.platformDirAbs, 'AppScope/app.json5');
      if (!(await pathExists(appJson))) {
        return `AppScope/app.json5 is missing in ${c.strong(config.ohos.platformDir)}`;
      }
      return null;
    },
  ]);

  const hvigorw = resolveOhosTool('hvigorw');
  const ohpm = resolveOhosTool('ohpm');
  const hdc = resolveOhosTool('hdc');

  logger.info(`  hvigorw: ${c.weak(hvigorw ?? 'not found')}`);
  logger.info(`  ohpm: ${c.weak(ohpm ?? 'not found')}`);
  logger.info(`  hdc: ${c.weak(hdc ?? 'not found')}`);

  logSuccess(`${c.strong('OHOS (HarmonyOS)')} looking great! 👌`);
}

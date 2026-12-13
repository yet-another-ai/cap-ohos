import { pathExists } from 'fs-extra';
import { join } from 'path';

import c from '../colors';
import { check } from '../common';
import type { Config } from '../definitions';
import { logSuccess, logger } from '../log';

import { checkHarmonyPackage, resolveHarmonyTool } from './common';

export async function doctorHarmony(config: Config): Promise<void> {
  await check([
    () => checkHarmonyPackage(config),
    async () => {
      const appJson = join(config.harmony.platformDirAbs, 'AppScope/app.json5');
      if (!(await pathExists(appJson))) {
        return `AppScope/app.json5 is missing in ${c.strong(config.harmony.platformDir)}`;
      }
      return null;
    },
  ]);

  const hvigorw = resolveHarmonyTool('hvigorw');
  const ohpm = resolveHarmonyTool('ohpm');
  const hdc = resolveHarmonyTool('hdc');

  logger.info(`  hvigorw: ${c.weak(hvigorw ?? 'not found')}`);
  logger.info(`  ohpm: ${c.weak(ohpm ?? 'not found')}`);
  logger.info(`  hdc: ${c.weak(hdc ?? 'not found')}`);

  logSuccess(`${c.strong('HarmonyOS')} looking great! 👌`);
}

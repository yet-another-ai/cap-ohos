import { pathExists } from 'fs-extra';
import open from 'open';

import c from '../colors';
import type { Config } from '../definitions';
import { logger } from '../log';

export async function openHarmony(config: Config): Promise<void> {
  const studioPath = await config.harmony.studioPath;
  const dir = config.harmony.platformDirAbs;
  logger.info(`Opening HarmonyOS project at: ${c.strong(config.harmony.platformDir)}.`);
  if (studioPath && (await pathExists(studioPath))) {
    await open(dir, { app: { name: studioPath }, wait: false });
  } else {
    await open(dir, { wait: false });
  }
}

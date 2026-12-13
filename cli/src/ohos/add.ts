import c from '../colors';
import { runTask } from '../common';
import type { Config } from '../definitions';
import { extractTemplate } from '../util/template';

export async function addOhos(config: Config): Promise<void> {
  await runTask(`Adding native ohos project in ${c.strong(config.ohos.platformDir)}`, async () => {
    return extractTemplate(config.cli.assets.ohos.platformTemplateArchiveAbs, config.ohos.platformDirAbs);
  });
}

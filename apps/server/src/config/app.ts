import { loadConfig, type LoadOptions, type NoExtension } from '@proginone/server-kit/config';
import type { Config } from '@proginone/server-kit/config/schema';
import type { AppIdentity } from '@proginone/server-kit/identity';
import type { ExtraHost } from '@proginone/server-kit/http/security';

/**
 * The JavaScript app (D-099): production data folder `ProgInOne` (macOS
 * `~/Library/Application Support/ProgInOne`), port 4310 and web dev port 5173. The Go app uses
 * `ProgInOne Go`, 4311 and 5174, so both run side by side.
 */
export const JS_APP: AppIdentity = {
  displayName: 'ProgInOne',
  dataFolderName: 'ProgInOne',
  defaultPort: 4310,
  webDevPort: 5173,
};

/**
 * Runner shells are served from `<shellId>.localhost:<port>` and may reach only `/sandbox/`
 * (D-018). Passed to the shared `security` middleware.
 */
export const RUNNER_SHELL_HOSTS: readonly ExtraHost[] = [
  { pattern: /^[a-z0-9]{1,32}\.localhost$/, pathPrefix: '/sandbox/' },
];

export type { Config };

/** Loads the JavaScript app's configuration (environment > `<dataDir>/config.json` > defaults). */
export function loadJsConfig(options: Omit<LoadOptions<NoExtension>, 'extend'> = {}): Config {
  return loadConfig(JS_APP, options);
}

import type { WebAppIdentity } from '@proginone/web-kit/shell/identity';

/**
 * This app's name for web-kit (D-101): the document title ("… · ProgInOne") and messages. The same
 * value as the server's `JS_APP.displayName` (apps/server/src/config/app.ts).
 */
export const JS_WEB_APP: WebAppIdentity = { displayName: 'ProgInOne' };

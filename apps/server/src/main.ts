import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { TaskRunner } from '@proginone/ai';
import { createProvider } from '@proginone/server-kit/ai/provider';
import { TUTOR_PROFILE } from './ai/tutor-profile.ts';
import { ConfigError } from '@proginone/server-kit/config';
import { JS_APP, loadJsConfig } from './config/app.ts';
import { JS_LANGUAGE } from './config/language.ts';
import { ENV_KEYS } from '@proginone/server-kit/config/schema';
import { UserDb } from '@proginone/learner-store/connection';
import { resolveContentAliases } from '@proginone/learner-store/content-aliases';
import { ensureLearner } from '@proginone/learner-store/learners';
import { appMeta } from '@proginone/learner-store/schema';
import { markInterruptedMessages } from '@proginone/learner-store/tutor';
import { MigrationError, migrateUserDb } from '@proginone/learner-store/migrate';
import { createApp } from '@proginone/server-kit/app';
import { MaintenanceState } from '@proginone/server-kit/http/security';
import { writeDevSession } from '@proginone/server-kit/lifecycle/dev-session';
import { acquireInstanceLock } from '@proginone/server-kit/lifecycle/instance-lock';
import { openBrowser } from '@proginone/server-kit/lifecycle/open-browser';
import { createLogger } from '@proginone/server-kit/logger';
import { BackupScheduler } from '@proginone/server-kit/backup/scheduler';
import { BackupLocationService } from '@proginone/server-kit/backup/location';
import { BackupService } from '@proginone/server-kit/backup';
import { DataResetService } from '@proginone/server-kit/backup/reset';
import { AiService } from '@proginone/server-kit/ai';
import { ModelSelection } from '@proginone/server-kit/ai/model-selection';
import { systemClock } from '@proginone/server-kit/clock';
import { offsetFileClock } from '@proginone/server-kit/test-clock';
import { ContentAccess } from '@proginone/server-kit/content/access';
import { createEngine } from '@proginone/server-kit/practice/engine';
import { createPracticeServices } from '@proginone/server-kit/practice';
import { SettingsService } from '@proginone/server-kit/settings';
import { EvaluatorService } from '@proginone/server-kit/tutor/evaluator';
import { MockExamService } from '@proginone/server-kit/mock-exam';
import { MemoryService } from '@proginone/server-kit/tutor/memory';
import { TutorService } from '@proginone/server-kit/tutor/tutor';
import { jsExtensions } from './http/extensions.ts';
import { ProjectService } from './services/practice/project-service.ts';
import { APP_VERSION } from './version.ts';

// Startup order: docs/design/system-architecture.md#앱-시작-절차.

let config;
try {
  config = loadJsConfig({ repoRoot: new URL('../../..', import.meta.url).pathname });
} catch (e) {
  if (e instanceof ConfigError) {
    process.stderr.write(`${e.message}\n${e.issues.map((i) => `  - ${i}`).join('\n')}\n`);
    process.exit(1);
  }
  throw e;
}

const log = createLogger(config);
mkdirSync(config.dataDir, { recursive: true });

const url = `http://127.0.0.1:${config.port}`;
const lock = acquireInstanceLock(config.dataDir, { url });
const open = (target: string) => {
  openBrowser(target, (err) => {
    log.warn({ err }, `브라우저를 열지 못했습니다. ${target} 을(를) 직접 여세요.`);
  });
};
if (!lock.acquired) {
  log.info({ url: lock.running.url, pid: lock.running.pid }, 'ProgInOne이 이미 실행 중입니다.');
  if (config.openBrowser) open(lock.running.url);
  process.exit(0);
}
const { release } = lock;

const maintenance = new MaintenanceState();
let tutorRef: TutorService | null = null;
const userDb = new UserDb(join(config.dataDir, 'user.db')).open();
const backups = new BackupService({
  userDb,
  backupDir: config.backupDir,
  appVersion: APP_VERSION,
  log,
  maintenance,
  // A restored backup may predate content renames: resolve aliases after migrating it.
  migrate: async (backup) => {
    await migrateUserDb(userDb, { backup });
    await applyContentAliases(backup);
  },
  // Restore and reset stop running tutor turns first (data-model.md#복원-절차).
  interrupt: () => tutorRef?.cancelAll(),
});

try {
  const applied = await migrateUserDb(userDb, {
    backup: () => backups.create('pre-migration').then((b) => b.path),
  });
  if (applied.length > 0) log.info({ applied }, 'user.db migrated');
} catch (e) {
  log.error(
    { err: e, backup: e instanceof MigrationError ? e.backupPath : null },
    (e as Error).message,
  );
  if (userDb.isOpen) userDb.close();
  release();
  process.exit(1);
}

ensureLearner(userDb);

let content: ContentAccess;
try {
  content = ContentAccess.open(config.contentDbPath, JS_LANGUAGE);
} catch (e) {
  log.error({ err: e, path: config.contentDbPath }, (e as Error).message);
  userDb.close();
  release();
  process.exit(1);
}
if (content.available) {
  const packVersion = content.repo.packVersion;
  userDb.orm
    .insert(appMeta)
    .values({ key: 'last_content_pack_version', value: packVersion })
    .onConflictDoUpdate({ target: appMeta.key, set: { value: packVersion } })
    .run();
  log.info({ packVersion }, 'content.db loaded');
  await applyContentAliases(() => backups.create('pre-migration').then((b) => b.path));
} else {
  log.warn(
    { path: config.contentDbPath },
    '학습 콘텐츠(content.db)가 없습니다. `pnpm content:build`를 실행하세요.',
  );
}
/**
 * Moves user.db records from renamed/merged/split content slugs to the current ones (FR-CUR-06,
 * D-057). A failure is logged and leaves the records as they were (they show as archived).
 */
async function applyContentAliases(backup: () => Promise<string>): Promise<void> {
  if (!content.available) return;
  try {
    const result = await resolveContentAliases(() => userDb.sqlite, content.repo.aliases(), backup);
    if (result) log.info(result, 'content aliases applied to user.db');
  } catch (e) {
    log.error({ err: e }, 'content alias resolution failed; records keep their old slugs');
  }
}

// Replies left `streaming` by an abnormal exit (docs/design/system-architecture.md#앱-시작-절차).
const interrupted = markInterruptedMessages(userDb.orm);
if (interrupted > 0) log.info({ interrupted }, 'tutor messages marked interrupted');

const scheduler = new BackupScheduler({
  userDb,
  backups,
  log,
  boundary: () => {
    const { timezone, dayStartHour } = ensureLearner(userDb);
    return { timezone, dayStartHour };
  },
});
scheduler.start();

const engine = await createEngine();
// E2E only (e2e/playwright.config.ts): learning services read a shifted clock so tests can reach
// "tomorrow". Never set in normal runs.
const testClockFile = process.env['PROGINONE_TEST_CLOCK_FILE'];
const learningClock = testClockFile ? offsetFileClock(testClockFile) : systemClock;
if (testClockFile) log.warn({ testClockFile }, '테스트용 시계를 사용합니다 (E2E 전용).');
// Codex starts lazily on the first AI request (docs/design/ai-system.md#프로세스-수명주기).
const provider = createProvider(config, log, APP_VERSION);
const settings = new SettingsService({ userDb, log });
// `settings.ai.model` against the provider's model list (FR-SET-01, D-060).
const models = new ModelSelection({ provider, log, saved: () => settings.get()['ai.model'] });
const ai = new AiService({ provider, log, userDb, models });
// One runner, so every AI task shares the turn limit (interactive before background).
const runner = new TaskRunner({
  provider,
  profile: TUTOR_PROFILE,
  now: systemClock,
  resolveModel: () => models.resolve(),
});
const evaluator = new EvaluatorService({ userDb, content, runner, ai, now: systemClock, log });
const memory = new MemoryService({
  userDb,
  content,
  runner,
  ai,
  now: systemClock,
  log,
  interactiveBusy: () => (tutorRef?.activeCount ?? 0) > 0,
  proposals: evaluator,
});
const tutor = new TutorService({ userDb, content, runner, ai, now: systemClock, log, memory });
tutorRef = tutor;
// Rolling summaries of idle tutor threads (docs/design/ai-system.md#sessionsummarize).
memory.start();
const token = randomBytes(32).toString('base64url');
const webDistDir = fileURLToPath(new URL('../../web/dist', import.meta.url));
const practiceDeps = {
  userDb,
  content,
  engine,
  now: learningClock,
  hintPolicy: () => settings.get()['hints.policy'],
};
const practice = createPracticeServices(practiceDeps);
// AI-generated mock exams (D-104): availability gate, generation, verification handshake, exam.
const mockExam = new MockExamService({
  userDb,
  content,
  ai,
  runner,
  log,
  now: learningClock,
  maxStartUsedPercent: config.practice.mockExam.maxStartUsedPercent,
});
const app = createApp({
  identity: JS_APP,
  config,
  log,
  token,
  backups,
  backupLocation: new BackupLocationService({
    backups,
    dataDir: config.dataDir,
    defaultDir: join(config.dataDir, 'backups'),
    fixedByEnv: Boolean(process.env[ENV_KEYS.backupDir]),
    appName: JS_APP.displayName,
    log,
  }),
  dataReset: new DataResetService({ userDb, backups, log }),
  settings,
  content,
  practice,
  ai: { ai, tutor, memory, evaluator },
  mockExam,
  maintenance,
  version: APP_VERSION,
  extensions: jsExtensions(new ProjectService(practiceDeps), { content, userDb }),
  ...(config.mode === 'production' ? { webDistDir } : {}),
});
if (config.mode === 'production' && !existsSync(join(webDistDir, 'index.html'))) {
  log.warn('웹 앱 빌드가 없습니다. `pnpm build`를 먼저 실행하세요.');
}
const removeDevSession =
  config.mode === 'development'
    ? writeDevSession(config.dataDir, { token, port: config.port })
    : () => undefined;

const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: config.port }, () => {
  log.info({ url, dataDir: config.dataDir, mode: config.mode }, 'ProgInOne 서버가 시작되었습니다.');
  if (config.openBrowser) open(url);
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    log.error(
      { port: config.port },
      `포트 ${config.port}을(를) 이미 다른 프로그램이 쓰고 있습니다. PROGINONE_PORT로 다른 포트를 지정하세요.`,
    );
  } else {
    log.error({ err }, '서버를 시작하지 못했습니다.');
  }
  removeDevSession();
  release();
  process.exit(1);
});

let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info({ signal }, '종료합니다.');
  scheduler.stop();
  memory.stop();
  // Stop running AI turns and the Codex child process (turn/interrupt → stdin close → signals).
  tutor.cancelAll();
  const providerClosed = provider.dispose().catch((err: unknown) => {
    log.warn({ err }, 'AI provider did not close cleanly');
  });
  server.close(() => {
    void providerClosed.finally(() => {
      userDb.close();
      content.close();
      removeDevSession();
      release();
      process.exit(0);
    });
  });
  setTimeout(() => {
    removeDevSession();
    release();
    process.exit(0);
  }, 5000).unref();
}
process.on('SIGINT', () => {
  shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});

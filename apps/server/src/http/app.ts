import { Hono } from 'hono';
import { requestId } from 'hono/request-id';
import type { Config } from '@proginone/server-kit/config/schema';
import { devOrigins } from '@proginone/server-kit/identity';
import { JS_APP, RUNNER_SHELL_HOSTS } from '../config/app.ts';
import type { Logger } from '@proginone/server-kit/logger';
import type { BackupLocationService } from '@proginone/server-kit/backup/location';
import type { BackupService } from '@proginone/server-kit/backup';
import type { DataResetService } from '@proginone/server-kit/backup/reset';
import type { ContentAccess } from '../services/curriculum/content-access.ts';
import type { AiService } from '@proginone/server-kit/ai';
import type { PracticeServices } from '../services/practice/index.ts';
import type { SettingsService } from '@proginone/server-kit/settings';
import type { EvaluatorService } from '../services/tutor/evaluator-service.ts';
import type { MemoryService } from '../services/tutor/memory-service.ts';
import type { TutorService } from '../services/tutor/tutor-service.ts';
import type { AppEnv } from '@proginone/server-kit/http/errors';
import { AppError, errorResponse, handleError } from '@proginone/server-kit/http/errors';
import { aiRoutes } from '@proginone/server-kit/ai/routes';
import { backupRoutes, dataRoutes } from '@proginone/server-kit/backup/routes';
import { clientErrorRoutes } from '@proginone/server-kit/http/client-errors';
import { curriculumRoutes } from './routes/curriculum.ts';
import { draftRoutes } from './routes/drafts.ts';
import { exerciseRoutes } from './routes/exercises.ts';
import { learningRoutes } from './routes/learning.ts';
import { projectRoutes } from './routes/project.ts';
import { attemptRoutes, practiceSetRoutes } from './routes/practice.ts';
import { settingsRoutes } from '@proginone/server-kit/settings/routes';
import { aiHintRoutes, attemptAiRoutes, tutorRoutes } from './routes/tutor.ts';
import { runnerRoutes } from './runner.ts';
import { maintenance, MaintenanceState, security } from '@proginone/server-kit/http/security';
import { webRoutes } from '@proginone/server-kit/http/web';

export interface AppDeps {
  config: Pick<Config, 'port' | 'mode'>;
  log: Logger;
  token: string;
  backups: BackupService;
  /** Backup folder change (설정 > 데이터). Omitted in tests that do not exercise it. */
  backupLocation?: BackupLocationService;
  /** Learning data reset (설정 > 데이터). Omitted in tests that do not exercise it. */
  dataReset?: DataResetService;
  settings: SettingsService;
  content: ContentAccess;
  practice: PracticeServices;
  /** AI status/login and the tutor. Omitted in tests that do not exercise AI. */
  ai?: {
    ai: AiService;
    tutor: TutorService;
    memory?: MemoryService;
    evaluator?: EvaluatorService;
    keepAliveMs?: number;
  };
  /** Built web app to serve (production). Omitted in development, where Vite serves it. */
  webDistDir?: string;
  maintenance?: MaintenanceState;
  version?: string;
}

export type { AppEnv } from '@proginone/server-kit/http/errors';

/** Vite dev server origins allowed to call the API in development (it proxies /api). */
const DEV_ORIGINS = devOrigins(JS_APP);

export function createApp({
  config,
  log,
  token,
  backups,
  backupLocation,
  dataReset,
  settings,
  content,
  practice,
  ai,
  webDistDir,
  maintenance: state = new MaintenanceState(),
  version = '0.0.0',
}: AppDeps) {
  const app = new Hono<AppEnv>();

  app.use(requestId());
  app.use(async (c, next) => {
    const start = performance.now();
    await next();
    log.debug(
      {
        requestId: c.var.requestId,
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        ms: Math.round(performance.now() - start),
      },
      'request',
    );
  });
  app.use(
    security({
      port: config.port,
      token,
      extraOrigins: config.mode === 'production' ? [] : DEV_ORIGINS,
      extraHosts: RUNNER_SHELL_HOSTS,
    }),
  );
  app.use(maintenance(state));

  const api = new Hono<AppEnv>()
    .get('/health', (c) => c.json({ status: 'ok' as const, version }))
    .route('/backups', backupRoutes(backups, backupLocation))
    .route('/settings', settingsRoutes(settings))
    .route('/client-errors', clientErrorRoutes(log))
    .route('/', curriculumRoutes(content))
    .route('/exercises', exerciseRoutes(practice.exercises, practice.attempts))
    .route(
      '/practice-sets',
      practiceSetRoutes(practice.sets, practice.attempts, practice.setReview),
    )
    .route('/attempts', attemptRoutes(practice.attempts))
    .route('/', projectRoutes(practice.projects))
    .route('/', draftRoutes(practice.drafts))
    .route('/', learningRoutes(practice));
  if (dataReset) api.route('/data', dataRoutes(dataReset));
  if (ai) {
    const opts = ai.keepAliveMs ? { keepAliveMs: ai.keepAliveMs } : {};
    api
      .route('/ai', aiRoutes(ai.ai, opts))
      .route(
        '/tutor',
        tutorRoutes(ai.tutor, { ...opts, ...(ai.memory ? { memory: ai.memory } : {}) }),
      )
      .route('/exercises', aiHintRoutes(ai.tutor));
    if (ai.evaluator) api.route('/attempts', attemptAiRoutes(ai.evaluator));
  }
  const routes = app.route('/api/v1', api);
  app.route('/sandbox', runnerRoutes());
  if (webDistDir) app.route('/', webRoutes({ distDir: webDistDir, token, port: config.port }));

  app.notFound((c) =>
    errorResponse(c, new AppError('NOT_FOUND', 404, `찾을 수 없습니다: ${c.req.path}`)),
  );
  app.onError((err, c) => handleError(err, c, log));

  return routes;
}

/** Hono RPC type for the web client. */
export type AppType = ReturnType<typeof createApp>;

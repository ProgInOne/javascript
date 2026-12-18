import { MockProvider, TaskRunner } from '@proginone/ai';
import { defaultEngineConfig, type EngineConfig } from '@proginone/learning-engine';
import { createApp } from '@proginone/server-kit/app';
import { TOKEN_HEADER } from '@proginone/server-kit/http/security';
import { ContentAccess } from '@proginone/server-kit/content/access';
import { createEngine } from '@proginone/server-kit/practice/engine';
import { createPracticeServices } from '@proginone/server-kit/practice';
import { TUTOR_PROFILE } from '../ai/tutor-profile.ts';
import { AiService } from '@proginone/server-kit/ai';
import { ModelSelection } from '@proginone/server-kit/ai/model-selection';
import { SettingsService } from '@proginone/server-kit/settings';
import { EvaluatorService } from '@proginone/server-kit/tutor/evaluator';
import { MockExamService } from '@proginone/server-kit/mock-exam';
import { MemoryService } from '@proginone/server-kit/tutor/memory';
import { TutorService } from '@proginone/server-kit/tutor/tutor';
import { JS_APP } from '../config/app.ts';
import { JS_LANGUAGE } from '../config/language.ts';
import { jsExtensions } from '../http/extensions.ts';
import { ProjectService } from '../services/practice/project-service.ts';
import { addTemplateFixture, writeContentDb } from './content-fixture.ts';
import { setupDb, silentLog } from './helpers.ts';

/** 2026-11-14 10:00 Asia/Seoul. */
export const T0 = Date.UTC(2026, 10, 14, 1, 0, 0);
export const MINUTE = 60_000;

let engine: ReturnType<typeof createEngine> | undefined;

/**
 * The real app over a migrated temp user.db and the fixture content.db, with a controllable
 * clock (`clock.now`) and a learner in Asia/Seoul. AI routes use a `MockProvider` (`ai.provider`).
 * `templates: true` adds the parametric template unit (`addTemplateFixture`; pool in `pool`).
 */
export async function practiceApp(
  options: { templates?: boolean; engineConfig?: (config: EngineConfig) => EngineConfig } = {},
) {
  const ctx = await setupDb();
  const contentPath = writeContentDb();
  const pool = options.templates ? addTemplateFixture(contentPath) : [];
  const content = ContentAccess.open(contentPath, JS_LANGUAGE);
  const clock = { now: T0 };
  const now = () => clock.now;
  const settings = new SettingsService({ userDb: ctx.userDb, log: silentLog });
  const practiceDeps = {
    userDb: ctx.userDb,
    content,
    engine: await (options.engineConfig
      ? createEngine(options.engineConfig(defaultEngineConfig))
      : (engine ??= createEngine())),
    now,
    hintPolicy: () => settings.get()['hints.policy'],
  };
  const practice = createPracticeServices(practiceDeps);
  const provider = new MockProvider({ deltaDelayMs: 0 });
  const models = new ModelSelection({
    provider,
    log: silentLog,
    saved: () => settings.get()['ai.model'],
    now,
  });
  const aiService = new AiService({ provider, log: silentLog, userDb: ctx.userDb, models });
  const runner = new TaskRunner({
    provider,
    profile: TUTOR_PROFILE,
    now,
    sleep: () => Promise.resolve(),
    resolveModel: () => models.resolve(),
  });
  const evaluator = new EvaluatorService({
    userDb: ctx.userDb,
    content,
    runner,
    ai: aiService,
    now,
    log: silentLog,
  });
  const memory = new MemoryService({
    userDb: ctx.userDb,
    content,
    runner,
    ai: aiService,
    now,
    log: silentLog,
    proposals: evaluator,
  });
  const tutor = new TutorService({
    userDb: ctx.userDb,
    content,
    runner,
    ai: aiService,
    now,
    log: silentLog,
    memory,
  });
  const mockExam = new MockExamService({
    userDb: ctx.userDb,
    content,
    ai: aiService,
    runner,
    log: silentLog,
    now,
  });
  const app = createApp({
    identity: JS_APP,
    config: { port: 4310, mode: 'production' },
    log: silentLog,
    token: 't',
    backups: ctx.backups,
    settings,
    content,
    practice,
    ai: { ai: aiService, tutor, memory, evaluator, keepAliveMs: 50 },
    mockExam,
    maintenance: ctx.maintenance,
    extensions: jsExtensions(new ProjectService(practiceDeps), {
      content,
      userDb: ctx.userDb,
    }),
  });
  ctx.userDb.sqlite
    .prepare(
      "INSERT INTO learners (id, timezone, day_start_hour, created_at) VALUES ('01JD3Z8Q6V2K9M4T7R1X5W0BNC', 'Asia/Seoul', 4, ?)",
    )
    .run(T0);
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(`http://127.0.0.1:4310/api/v1${path}`, {
      method,
      headers: {
        host: '127.0.0.1:4310',
        [TOKEN_HEADER]: 't',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined
        ? {}
        : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
    const text = await res.text();
    const sse = (res.headers.get('content-type') ?? '').startsWith('text/event-stream');
    return {
      status: res.status,
      text,
      json: text && !sse ? (JSON.parse(text) as unknown) : null,
    };
  };
  /** Raw response for streaming endpoints. */
  const open = (method: string, path: string, body?: unknown) =>
    app.request(`http://127.0.0.1:4310/api/v1${path}`, {
      method,
      headers: {
        host: '127.0.0.1:4310',
        [TOKEN_HEADER]: 't',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return {
    ...ctx,
    content,
    pool,
    clock,
    call,
    open,
    practice,
    ai: { provider, service: aiService, tutor, memory, evaluator, runner },
  };
}

/** Row count of a user.db table. */
export function count(
  ctx: { userDb: { sqlite: { prepare(sql: string): { get(): unknown } } } },
  table: string,
) {
  return (ctx.userDb.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
}

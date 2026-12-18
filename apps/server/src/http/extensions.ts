import type { UserDb } from '@proginone/learner-store/connection';
import type { AppExtensions } from '@proginone/server-kit/app';
import type { ContentAccess } from '@proginone/server-kit/content/access';
import { RUNNER_SHELL_HOSTS } from '../config/app.ts';
import type { ProjectService } from '../services/practice/project-service.ts';
import { generatedRunPlanRoutes } from './routes/generated-run-plan.ts';
import { projectRoutes } from './routes/project.ts';
import { runnerRoutes } from './runner.ts';

/**
 * This app's additions to the common app (D-100): the project routes (D-048) and the generated
 * candidate verification run plan (D-104) under `/api/v1`, the runner shell page at `/sandbox`,
 * and the runner shell hosts (`<id>.localhost`, `/sandbox/` only).
 */
export function jsExtensions(
  projects: ProjectService,
  generated?: { content: ContentAccess; userDb: UserDb },
): AppExtensions {
  return {
    apiRoutes: (api) => {
      api.route('/', projectRoutes(projects));
      if (generated)
        api.route(
          '/generated-exercises',
          generatedRunPlanRoutes(generated.content, generated.userDb),
        );
    },
    rootRoutes: (app) => {
      app.route('/sandbox', runnerRoutes());
    },
    extraHosts: RUNNER_SHELL_HOSTS,
  };
}

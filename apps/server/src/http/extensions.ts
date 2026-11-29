import type { AppExtensions } from '@proginone/server-kit/app';
import { RUNNER_SHELL_HOSTS } from '../config/app.ts';
import type { ProjectService } from '../services/practice/project-service.ts';
import { projectRoutes } from './routes/project.ts';
import { runnerRoutes } from './runner.ts';

/**
 * This app's additions to the common app (D-100): the project routes (D-048) under `/api/v1`,
 * the runner shell page at `/sandbox`, and the runner shell hosts (`<id>.localhost`, `/sandbox/`
 * only).
 */
export function jsExtensions(projects: ProjectService): AppExtensions {
  return {
    apiRoutes: (api) => {
      api.route('/', projectRoutes(projects));
    },
    rootRoutes: (app) => {
      app.route('/sandbox', runnerRoutes());
    },
    extraHosts: RUNNER_SHELL_HOSTS,
  };
}

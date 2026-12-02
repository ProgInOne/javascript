import { createFileRoute } from '@tanstack/react-router';
import { LearningSettings } from '@proginone/web-kit/screens/settings/learning';

export const Route = createFileRoute('/settings/learning')({
  component: LearningSettings,
});

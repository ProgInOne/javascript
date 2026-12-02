import { createFileRoute } from '@tanstack/react-router';
import { GoalSettings } from '@proginone/web-kit/screens/settings/goals';

export const Route = createFileRoute('/settings/goals')({
  component: GoalSettings,
});

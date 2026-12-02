import { createFileRoute } from '@tanstack/react-router';
import { AppearanceSettings } from '@proginone/web-kit/screens/settings/appearance';

export const Route = createFileRoute('/settings/appearance')({
  component: AppearanceSettings,
});

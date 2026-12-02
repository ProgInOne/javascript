import { createFileRoute } from '@tanstack/react-router';
import { SettingsLayout } from '@proginone/web-kit/screens/settings/layout';

export const Route = createFileRoute('/settings')({
  component: SettingsLayout,
});

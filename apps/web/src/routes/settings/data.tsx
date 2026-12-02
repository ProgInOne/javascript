import { createFileRoute } from '@tanstack/react-router';
import { DataSettings } from '@proginone/web-kit/screens/settings/data';

export const Route = createFileRoute('/settings/data')({
  component: DataSettings,
});

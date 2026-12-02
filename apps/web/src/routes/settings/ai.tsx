import { createFileRoute } from '@tanstack/react-router';
import { AiSettings } from '@proginone/web-kit/ai/AiSettings';

export const Route = createFileRoute('/settings/ai')({
  component: AiSettings,
});

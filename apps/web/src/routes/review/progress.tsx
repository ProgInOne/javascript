import { createFileRoute } from '@tanstack/react-router';
import { ReviewProgressScreen } from '@proginone/web-kit/screens/review/progress';

export const Route = createFileRoute('/review/progress')({
  component: ReviewProgressScreen,
});

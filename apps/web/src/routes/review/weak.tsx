import { createFileRoute } from '@tanstack/react-router';
import { ReviewWeakScreen } from '@proginone/web-kit/screens/review/weak';

export const Route = createFileRoute('/review/weak')({
  component: ReviewWeakScreen,
});

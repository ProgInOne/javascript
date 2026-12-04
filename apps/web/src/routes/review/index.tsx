import { createFileRoute } from '@tanstack/react-router';
import { ReviewTodayScreen } from '@proginone/web-kit/screens/review/today';

export const Route = createFileRoute('/review/')({
  component: ReviewTodayScreen,
});

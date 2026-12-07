import { createFileRoute } from '@tanstack/react-router';
import { ReviewSessionScreen } from '@proginone/web-kit/screens/review/session';
import { validateSessionSearch } from '@proginone/web-kit/screens/route-options';

export const Route = createFileRoute('/review/session/$setId')({
  validateSearch: validateSessionSearch,
  component: function ReviewSessionPage() {
    return <ReviewSessionScreen setId={Route.useParams().setId} search={Route.useSearch()} />;
  },
});

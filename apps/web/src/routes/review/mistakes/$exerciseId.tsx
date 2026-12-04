import { createFileRoute } from '@tanstack/react-router';
import { MistakeScreen } from '@proginone/web-kit/screens/review/mistake';

export const Route = createFileRoute('/review/mistakes/$exerciseId')({
  component: function MistakePage() {
    return <MistakeScreen exerciseId={Route.useParams().exerciseId} />;
  },
});

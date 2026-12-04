import { createFileRoute } from '@tanstack/react-router';
import { ConceptScreen } from '@proginone/web-kit/screens/concept';

export const Route = createFileRoute('/concepts/$conceptId')({
  component: function ConceptPage() {
    return <ConceptScreen conceptId={Route.useParams().conceptId} />;
  },
});

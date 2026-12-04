import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { validateMistakeSearch } from '@proginone/web-kit/screens/route-options';
import { MistakesScreen } from '@proginone/web-kit/screens/review/mistakes';

export const Route = createFileRoute('/review/mistakes/')({
  validateSearch: validateMistakeSearch,
  component: function MistakesPage() {
    const navigate = useNavigate();
    return (
      <MistakesScreen
        search={Route.useSearch()}
        onSearchChange={(next) =>
          void navigate({ to: '/review/mistakes', search: next, replace: true })
        }
      />
    );
  },
});

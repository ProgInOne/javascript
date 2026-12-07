import { createFileRoute } from '@tanstack/react-router';
import { LessonScreen } from '@proginone/web-kit/screens/learn';
import { validateLearnSearch } from '@proginone/web-kit/screens/route-options';

export const Route = createFileRoute('/learn/$lessonId')({
  validateSearch: validateLearnSearch,
  component: function LearnPage() {
    return <LessonScreen lessonId={Route.useParams().lessonId} search={Route.useSearch()} />;
  },
});

import { createFileRoute } from '@tanstack/react-router';
import { CourseListScreen } from '@proginone/web-kit/screens/courses/list';

export const Route = createFileRoute('/courses/')({
  component: CourseListScreen,
});

import { createFileRoute } from '@tanstack/react-router';
import { CourseScreen } from '@proginone/web-kit/screens/courses/course';

export const Route = createFileRoute('/courses/$courseId')({
  component: function CoursePage() {
    return <CourseScreen courseId={Route.useParams().courseId} />;
  },
});

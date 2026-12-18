import { createFileRoute } from '@tanstack/react-router';
import { MockExamScreen } from '../../features/mock-exam/MockExamScreen.tsx';

function MockExamRoute() {
  const { examId } = Route.useParams();
  return <MockExamScreen examId={examId} />;
}

export const Route = createFileRoute('/mock-exams/$examId')({
  component: MockExamRoute,
});

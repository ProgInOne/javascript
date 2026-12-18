import { createFileRoute } from '@tanstack/react-router';
import { MockExamsScreen } from '../../features/mock-exam/MockExamsScreen.tsx';

export const Route = createFileRoute('/mock-exams/')({
  component: MockExamsScreen,
});

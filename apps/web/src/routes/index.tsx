import { createFileRoute } from '@tanstack/react-router';
import { dashboardBeforeLoad } from '@proginone/web-kit/screens/route-options';
import { DashboardScreen } from '@proginone/web-kit/screens/dashboard';

// Route options come from `screens/route-options`, never from a screen module: the options stay
// in the first load and only the screen is lazy-loaded.
export const Route = createFileRoute('/')({
  beforeLoad: dashboardBeforeLoad,
  component: DashboardScreen,
});

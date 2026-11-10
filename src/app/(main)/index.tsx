import { Redirect } from 'expo-router';

import { DashboardScreen } from '@/features/dashboard/DashboardScreen';
import { useAuth } from '@/features/auth/AuthContext';

export default function DashboardRoute() {
  const { isAuthenticated, isRestoringSession } = useAuth();

  if (isRestoringSession) {
    return null;
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  return <DashboardScreen />;
}

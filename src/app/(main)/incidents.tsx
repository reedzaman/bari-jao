import { Redirect } from 'expo-router';

import { useAuth } from '@/features/auth/AuthContext';
import { IncidentsScreen } from '@/features/incidents/IncidentsScreen';

export default function IncidentsRoute() {
  const { isAuthenticated, isRestoringSession } = useAuth();

  if (isRestoringSession) {
    return null;
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  return <IncidentsScreen />;
}

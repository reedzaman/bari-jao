import { Redirect } from 'expo-router';

import { useAuth } from '@/features/auth/AuthContext';
import { EndpointsScreen } from '@/features/endpoints/EndpointsScreen';

export default function EndpointsRoute() {
  const { isAuthenticated, isRestoringSession } = useAuth();

  if (isRestoringSession) {
    return null;
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  return <EndpointsScreen />;
}

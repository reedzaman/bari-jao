import { Redirect } from 'expo-router';

import { useAuth } from '@/features/auth/AuthContext';
import { NebulaScreen } from '@/features/nebula/NebulaScreen';

export default function NebulaRoute() {
  const { isAuthenticated, isRestoringSession } = useAuth();

  if (isRestoringSession) {
    return null;
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  return <NebulaScreen />;
}

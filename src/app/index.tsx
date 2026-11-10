import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { palette } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';

export default function IndexRoute() {
  const { isAuthenticated, isRestoringSession } = useAuth();

  if (isRestoringSession) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={palette.brand} />
      </View>
    );
  }

  return <Redirect href={isAuthenticated ? '/(main)' : '/(auth)/login'} />;
}

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    backgroundColor: palette.appBg,
    flex: 1,
    justifyContent: 'center',
  },
});

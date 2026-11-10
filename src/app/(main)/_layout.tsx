import { Tabs, usePathname, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIconImage } from '@/components/ui/AppImage';
import { FloatingNebulaButton } from '@/components/ui/FloatingNebulaButton';
import { AppTopBar } from '@/components/ui/AppTopBar';
import { vnocImages } from '@/constants/assets';
import { Radius, Spacing, palette } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';

export default function MainLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const { logout } = useAuth();
  const [isLoggingOut, setLoggingOut] = useState(false);
  const isNebulaRoute = pathname.includes('/nebula');

  async function handleLogout() {
    setLoggingOut(true);
    await logout();
    setLoggingOut(false);
    router.replace('/(auth)/login');
  }

  return (
    <SafeAreaView style={styles.container} edges={isNebulaRoute ? [] : ['top']}>
      {isNebulaRoute ? null : (
        <AppTopBar
          isLoggingOut={isLoggingOut}
          onLogoPress={() => router.replace('/(main)')}
          onLogout={() => void handleLogout()}
        />
      )}
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: '#3478f6',
          tabBarInactiveTintColor: '#a8b2c1',
          tabBarLabelStyle: styles.label,
          tabBarStyle: [styles.tabBar, isNebulaRoute && styles.hiddenTabBar],
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Dashboard',
            tabBarIcon: () => <TabIcon source={vnocImages.dashboard} label="Dashboard" />,
            tabBarItemStyle: styles.leftTabItem,
          }}
        />
        <Tabs.Screen
          name="incidents"
          options={{
            title: 'Incidents',
            tabBarIcon: () => <TabIcon source={vnocImages.incidents} label="Incidents" />,
            tabBarItemStyle: styles.leftTabItemWithGap,
          }}
        />
        <Tabs.Screen
          name="endpoints"
          options={{
            title: 'Endpoints',
            tabBarIcon: () => <TabIcon source={vnocImages.endpoints} label="Endpoints" />,
            tabBarItemStyle: styles.rightTabItemWithGap,
          }}
        />
        <Tabs.Screen
          name="alerts"
          options={{
            title: 'Alerts',
            tabBarIcon: () => <TabIcon source={vnocImages.alerts} label="Alerts" />,
            tabBarItemStyle: styles.rightTabItem,
          }}
        />
        <Tabs.Screen name="nebula" options={{ href: null }} />
      </Tabs>
      {isNebulaRoute ? null : <FloatingNebulaButton />}
    </SafeAreaView>
  );
}

function TabIcon({ label, source }: { label: string; source: number }) {
  return (
    <View style={styles.tabIconWrap}>
      <AppIconImage accessibilityLabel={label} size={18} source={source} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: palette.appBg,
    flex: 1,
  },
  tabBar: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: Radius.lg,
    borderTopWidth: 1,
    bottom: Spacing.three,
    height: 68,
    marginHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
    paddingTop: Spacing.two,
    position: 'absolute',
  },
  hiddenTabBar: {
    display: 'none',
  },
  leftTabItem: {
    marginRight: 0,
  },
  leftTabItemWithGap: {
    marginRight: 38,
  },
  rightTabItemWithGap: {
    marginLeft: 38,
  },
  rightTabItem: {
    marginLeft: 0,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
  },
  tabIconWrap: {
    alignItems: 'center',
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
});

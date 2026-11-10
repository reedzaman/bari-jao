import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppLogoImage } from '@/components/ui/AppImage';
import { vnocImages } from '@/constants/assets';
import { Radius, Spacing, palette, statusColors } from '@/constants/theme';

type AppTopBarProps = {
  isLoggingOut?: boolean;
  onLogoPress?: () => void;
  onLogout?: () => void;
};

export function AppTopBar({ isLoggingOut = false, onLogoPress, onLogout }: AppTopBarProps) {
  return (
    <View style={styles.container}>
      <Pressable accessibilityRole="button" onPress={onLogoPress} style={styles.logoButton}>
        <AppLogoImage accessibilityLabel="vNOC" source={vnocImages.logo} style={styles.logo} />
      </Pressable>
      <View style={styles.actions}>
        <View style={styles.systemBadge}>
          <View style={styles.systemDot} />
          <Text style={styles.systemText}>System OK</Text>
        </View>
        <View style={styles.avatar}>
          <View style={styles.avatarHead} />
          <View style={styles.avatarBody} />
        </View>
        {onLogout ? (
          <Pressable
            accessibilityRole="button"
            disabled={isLoggingOut}
            onPress={onLogout}
            style={[styles.logoutButton, isLoggingOut && styles.logoutButtonDisabled]}>
            <Text style={styles.logoutText}>{isLoggingOut ? '...' : 'Logout'}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: palette.appBg,
    borderBottomColor: palette.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
  },
  logo: {
    width: 96,
  },
  logoButton: {
    borderRadius: Radius.sm,
  },
  actions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  systemBadge: {
    alignItems: 'center',
    backgroundColor: statusColors.ok.background,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  systemDot: {
    backgroundColor: statusColors.ok.color,
    borderRadius: Radius.pill,
    height: 6,
    width: 6,
  },
  systemText: {
    color: statusColors.ok.color,
    fontSize: 11,
    fontWeight: '800',
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: '#eef1f5',
    borderRadius: Radius.pill,
    height: 32,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 32,
  },
  avatarHead: {
    backgroundColor: '#9aa3b1',
    borderRadius: Radius.pill,
    height: 9,
    marginBottom: 2,
    width: 9,
  },
  avatarBody: {
    backgroundColor: '#9aa3b1',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    height: 10,
    width: 18,
  },
  logoutButton: {
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderColor: '#f2c9cd',
    borderRadius: Radius.pill,
    borderWidth: 1,
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
  },
  logoutButtonDisabled: {
    opacity: 0.6,
  },
  logoutText: {
    color: '#b34a55',
    fontSize: 11,
    fontWeight: '800',
  },
});

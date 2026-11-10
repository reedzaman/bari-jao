import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppLogoImage, AppIconImage } from '@/components/ui/AppImage';
import { vnocImages } from '@/constants/assets';
import { Radius, Shadow, Spacing, palette } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';

export default function LoginScreen() {
  const { isAuthenticated, isRestoringSession, login, saveServerUrl, serverBaseUrl, serverHostLabel } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [serverUrlInput, setServerUrlInput] = useState(serverBaseUrl);
  const [isServerOptionsOpen, setServerOptionsOpen] = useState(false);
  const [error, setError] = useState('');
  const [isSavingServerUrl, setSavingServerUrl] = useState(false);
  const [isSubmitting, setSubmitting] = useState(false);

  useEffect(() => {
    setServerUrlInput(serverBaseUrl);
  }, [serverBaseUrl]);

  if (!isRestoringSession && isAuthenticated) {
    return <Redirect href="/(main)" />;
  }

  async function handleApplyServerUrl() {
    if (isSavingServerUrl || isSubmitting) {
      return;
    }

    setSavingServerUrl(true);
    setError('');

    try {
      await saveServerUrl(serverUrlInput || serverBaseUrl);
      setServerOptionsOpen(false);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Enter a valid vNOC server URL.');
    } finally {
      setSavingServerUrl(false);
    }
  }

  async function handleSubmit() {
    if (isSubmitting) {
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      await saveServerUrl(serverUrlInput || serverBaseUrl);
      await login(username, password);
      router.replace('/(main)');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.formBlock}>
          <AppLogoImage accessibilityLabel="vNOC" source={vnocImages.logo} style={styles.logo} />
          <Text style={styles.caption}>Virtual Network Operation Center</Text>

          <View style={styles.fields}>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isSubmitting}
              keyboardType="default"
              onChangeText={setUsername}
              placeholder="vNOC username"
              placeholderTextColor="#9da8ba"
              style={styles.input}
              textContentType="username"
              value={username}
            />
            <TextInput
              editable={!isSubmitting}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor="#9da8ba"
              secureTextEntry
              style={styles.input}
              textContentType="password"
              value={password}
            />
          </View>

          <View style={styles.serverBlock}>
            <Pressable
              accessibilityRole="button"
              disabled={isSubmitting}
              onPress={() => setServerOptionsOpen((isOpen) => !isOpen)}
              style={styles.serverToggle}>
              <View style={styles.serverStatusDot} />
              <Text style={styles.serverToggleText}>{`You're logging into ${serverHostLabel}`}</Text>
              <Text style={styles.serverChevron}>{isServerOptionsOpen ? 'Close' : 'Edit'}</Text>
            </Pressable>

            {isServerOptionsOpen ? (
              <View style={styles.serverPanel}>
                <TextInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isSubmitting && !isSavingServerUrl}
                  keyboardType="url"
                  onChangeText={setServerUrlInput}
                  placeholder="demo.vnoc.us"
                  placeholderTextColor="#9da8ba"
                  style={styles.serverInput}
                  textContentType="URL"
                  value={serverUrlInput}
                />
                <Text style={styles.serverHelp}>Protocol is optional. HTTPS is used by default.</Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={isSavingServerUrl || isSubmitting}
                  onPress={handleApplyServerUrl}
                  style={[styles.serverApplyButton, (isSavingServerUrl || isSubmitting) && styles.serverApplyButtonDisabled]}>
                  <Text style={styles.serverApplyText}>{isSavingServerUrl ? 'Saving' : 'Apply server'}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            accessibilityRole="button"
            disabled={isSubmitting}
            onPress={handleSubmit}
            style={[styles.button, isSubmitting && styles.buttonDisabled]}>
            {isSubmitting ? <LoginLoader /> : <Text style={styles.buttonText}>Sign in</Text>}
          </Pressable>
        </View>

        <View style={styles.nebulaHint}>
          <View style={styles.nebulaMark}>
            <AppIconImage
              accessibilityLabel="Nebula"
              size={36}
              source={vnocImages.nebulaFullBody}
              style={styles.nebulaImage}
            />
          </View>
          <Text style={styles.nebulaText}>Nebula is standing by to help once you are in.</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

function LoginLoader() {
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        duration: 860,
        toValue: 1,
        useNativeDriver: true,
      }),
    );
    loop.start();

    return () => loop.stop();
  }, [spin]);

  return (
    <View style={styles.loaderRow}>
      <Animated.View
        style={[
          styles.loaderRing,
          {
            transform: [
              {
                rotate: spin.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', '360deg'],
                }),
              },
            ],
          },
        ]}
      />
      <Text style={styles.buttonText}>Signing in</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: palette.appBg,
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.six,
  },
  formBlock: {
    gap: Spacing.four,
  },
  logo: {
    height: 42,
    width: 156,
  },
  caption: {
    color: palette.textMuted,
    fontSize: 14,
    fontWeight: '600',
    marginTop: -Spacing.three,
  },
  fields: {
    gap: Spacing.three,
    marginTop: Spacing.three,
  },
  input: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: Radius.sm,
    borderWidth: 1,
    color: palette.ink,
    fontSize: 15,
    fontWeight: '600',
    minHeight: 54,
    paddingHorizontal: Spacing.four,
  },
  serverBlock: {
    gap: Spacing.two,
  },
  serverToggle: {
    alignItems: 'center',
    backgroundColor: '#f7fbff',
    borderColor: palette.border,
    borderRadius: Radius.sm,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing.two,
    minHeight: 46,
    paddingHorizontal: Spacing.three,
  },
  serverStatusDot: {
    backgroundColor: palette.success,
    borderRadius: Radius.pill,
    height: 8,
    width: 8,
  },
  serverToggleText: {
    color: palette.textMuted,
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
  },
  serverChevron: {
    color: palette.brand,
    fontSize: 12,
    fontWeight: '900',
  },
  serverPanel: {
    backgroundColor: '#ffffff',
    borderColor: palette.border,
    borderRadius: Radius.sm,
    borderWidth: 1,
    gap: Spacing.two,
    padding: Spacing.three,
  },
  serverInput: {
    backgroundColor: '#f7fbff',
    borderColor: palette.border,
    borderRadius: Radius.sm,
    borderWidth: 1,
    color: palette.ink,
    fontSize: 14,
    fontWeight: '700',
    minHeight: 48,
    paddingHorizontal: Spacing.three,
  },
  serverHelp: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 16,
  },
  serverApplyButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: palette.brandLight,
    borderRadius: Radius.sm,
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  serverApplyButtonDisabled: {
    opacity: 0.7,
  },
  serverApplyText: {
    color: palette.brand,
    fontSize: 12,
    fontWeight: '900',
  },
  error: {
    color: palette.danger,
    fontSize: 13,
    fontWeight: '700',
  },
  button: {
    alignItems: 'center',
    backgroundColor: palette.brand,
    borderRadius: Radius.sm,
    minHeight: 54,
    justifyContent: 'center',
    ...Shadow.card,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  loaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
  },
  loaderRing: {
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: Radius.pill,
    borderRightColor: '#ffffff',
    borderTopColor: '#ffffff',
    borderWidth: 2,
    height: 18,
    width: 18,
  },
  nebulaHint: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: Spacing.three,
    marginTop: Spacing.eight,
    maxWidth: 260,
  },
  nebulaMark: {
    alignItems: 'center',
    backgroundColor: palette.brand,
    borderRadius: Radius.pill,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  nebulaImage: {
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  nebulaText: {
    color: palette.textMuted,
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
});

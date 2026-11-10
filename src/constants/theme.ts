import '@/global.css';

import { Platform } from 'react-native';

export const palette = {
  brand: '#1f3b82',
  brandPressed: '#172d66',
  brandLight: '#edf4ff',
  ink: '#18243b',
  textMuted: '#8a95a8',
  border: '#e7ebf2',
  surface: '#ffffff',
  appBg: '#f4f7fb',
  success: '#24b36b',
  successBg: '#e8f8f0',
  danger: '#eb4b43',
  dangerBg: '#fdebec',
  warning: '#ff9f2e',
  warningBg: '#fff2df',
  info: '#4d93ef',
  infoBg: '#eaf3ff',
  teal: '#26b6a5',
} as const;

export const Colors = {
  light: {
    text: palette.ink,
    background: palette.appBg,
    backgroundElement: palette.surface,
    backgroundSelected: palette.brandLight,
    textSecondary: palette.textMuted,
    border: palette.border,
    primary: palette.brand,
    success: palette.success,
    danger: palette.danger,
    warning: palette.warning,
    info: palette.info,
  },
  dark: {
    text: '#f7f9ff',
    background: '#101625',
    backgroundElement: '#172033',
    backgroundSelected: '#223257',
    textSecondary: '#a7b0c2',
    border: '#2c3850',
    primary: '#7ea8ff',
    success: '#45d78c',
    danger: '#ff7771',
    warning: '#ffbd68',
    info: '#7db5ff',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 20,
  six: 24,
  seven: 32,
  eight: 40,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 18,
  pill: 999,
} as const;

export const Shadow = {
  card: {
    boxShadow: '0px 8px 14px rgba(35, 49, 79, 0.08)',
    elevation: 3,
  },
  floating: {
    boxShadow: '0px 10px 18px rgba(31, 59, 130, 0.32)',
    elevation: 8,
  },
} as const;

export const severityColors = {
  critical: { color: palette.danger, background: palette.dangerBg },
  major: { color: palette.warning, background: palette.warningBg },
  moderate: { color: palette.info, background: palette.infoBg },
  low: { color: palette.teal, background: '#e7f8f6' },
  information: { color: '#7aa7df', background: '#eef6ff' },
} as const;

export const statusColors = {
  healthy: { color: palette.success, background: palette.successBg },
  issued: { color: palette.danger, background: palette.dangerBg },
  resolved: { color: palette.success, background: palette.successBg },
  unresolved: { color: palette.danger, background: palette.dangerBg },
  ok: { color: palette.success, background: palette.successBg },
  failed: { color: palette.danger, background: palette.dangerBg },
  pending: { color: palette.warning, background: palette.warningBg },
  sent: { color: palette.success, background: palette.successBg },
} as const;

export const BottomTabInset = Platform.select({ ios: 92, android: 92, default: 88 }) ?? 88;
export const MaxContentWidth = 800;

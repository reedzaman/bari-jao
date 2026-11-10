import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '@/components/ui/AppHeader';
import { AppIconImage } from '@/components/ui/AppImage';
import { AppScreen } from '@/components/ui/AppScreen';
import { Card } from '@/components/ui/Card';
import { FilterChip } from '@/components/ui/FilterChip';
import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { TabScene } from '@/components/ui/TabScene';
import { vnocImages } from '@/constants/assets';
import { Radius, Spacing, palette, statusColors } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { getVnocAlertSections, loadVnocAlerts } from '@/features/alerts/services/alertsApi';
import type { VnocAlert, VnocAlertCategory, VnocAlertFilter, VnocAlertStatus } from '@/features/alerts/types';
import { usePollingResource } from '@/hooks/use-polling-resource';
import { formatRelativeTime, titleCase } from '@/utils/format';

const ALERTS_REFRESH_INTERVAL_MS = 60 * 1000;
const EMPTY_ALERTS: VnocAlert[] = [];
const filters: VnocAlertFilter[] = ['all', 'failed', 'sent', 'pending', 'recent'];
const categoryColors: Record<VnocAlertCategory, string> = {
  command: palette.warning,
  message: palette.info,
  network: '#6b7cff',
  system: palette.success,
};
const categoryIcons: Record<VnocAlertCategory, number> = {
  command: vnocImages.aiActions,
  message: vnocImages.alerts,
  network: vnocImages.alerts,
  system: vnocImages.dashboard,
};

export function AlertsScreen() {
  const { getAuthToken } = useAuth();
  const [activeFilter, setActiveFilter] = useState<VnocAlertFilter>('all');

  const loadAlerts = useCallback(async () => {
    const token = getAuthToken();

    if (!token) {
      throw new Error('Missing vNOC session. Please sign in again.');
    }

    return loadVnocAlerts(token);
  }, [getAuthToken]);

  const {
    data: alerts,
    error,
    isInitialLoading: isLoading,
    isRefreshing,
    refresh: refreshAlerts,
  } = usePollingResource({
    enabled: true,
    initialData: EMPTY_ALERTS,
    intervalMs: ALERTS_REFRESH_INTERVAL_MS,
    load: loadAlerts,
  });

  const alertSections = useMemo(() => getVnocAlertSections(alerts, activeFilter), [activeFilter, alerts]);
  const failedCount = alerts.filter((alert) => alert.status === 'failed').length;
  const pendingCount = alerts.filter((alert) => alert.status === 'pending').length;
  const subtitle =
    alerts.length === 0
      ? 'No delivery alerts loaded'
      : `${alerts.length} recent alerts - ${failedCount} failed - ${pendingCount} pending`;

  return (
    <TabScene>
      <AppScreen
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void refreshAlerts()}
            tintColor={palette.brand}
            colors={[palette.brand]}
          />
        }>
        <AppHeader title="Alerts" subtitle={subtitle} />

        <ScrollView
          contentContainerStyle={styles.filters}
          horizontal
          showsHorizontalScrollIndicator={false}>
          {filters.map((filter) => (
            <FilterChip
              dotColor={getFilterDot(filter)}
              key={filter}
              label={filter === 'all' ? 'All' : titleCase(filter)}
              onPress={() => setActiveFilter(filter)}
              selected={activeFilter === filter}
            />
          ))}
        </ScrollView>

        {isLoading ? <AlertsState message="Loading vNOC alerts..." tone="loading" /> : null}
        {!isLoading && error && alerts.length === 0 ? (
          <AlertsState message={error} onRetry={() => void refreshAlerts()} tone="error" />
        ) : null}
        {!isLoading && error && alerts.length > 0 ? (
          <AlertsState message={`Refresh failed: ${error}`} onRetry={() => void refreshAlerts()} tone="error" />
        ) : null}
        {!isLoading && !error && alerts.length === 0 ? (
          <AlertsState message="No alerts were returned for the recent activity window." tone="empty" />
        ) : null}
        {!isLoading && !error && alerts.length > 0 && alertSections.today.length === 0 && alertSections.earlier.length === 0 ? (
          <AlertsState message="No alerts match this filter." tone="empty" />
        ) : null}

        {!isLoading && alerts.length > 0 ? (
          <>
            <AlertSection alerts={alertSections.today} title="Today" />
            <AlertSection alerts={alertSections.earlier} title="Earlier" />
          </>
        ) : null}
      </AppScreen>
    </TabScene>
  );
}

function AlertSection({ alerts, title }: { alerts: VnocAlert[]; title: string }) {
  if (alerts.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.list}>
        {alerts.map((alert) => (
          <Card key={alert.id} style={styles.card}>
            <View style={styles.row}>
              <View
                style={[
                  styles.category,
                  { backgroundColor: `${categoryColors[alert.category]}16` },
                ]}>
                <AppIconImage
                  accessibilityLabel={titleCase(alert.category)}
                  size={24}
                  source={categoryIcons[alert.category]}
                />
              </View>
              <View style={styles.body}>
                <View style={styles.titleRow}>
                  <Text style={styles.title}>{alert.title}</Text>
                  {alert.status === 'failed' ? <View style={styles.unreadDot} /> : null}
                </View>
                <Text style={styles.description}>{alert.description}</Text>
                {alert.endpointName ? (
                  <Text style={styles.endpoint}>Affected: {alert.endpointName}</Text>
                ) : null}
                {alert.mediaType || alert.recipient ? (
                  <Text style={styles.delivery}>
                    {[alert.mediaType, alert.recipient].filter(Boolean).join(' - ')}
                  </Text>
                ) : null}
                {alert.error ? <Text style={styles.alertError}>{alert.error}</Text> : null}
                <View style={styles.meta}>
                  <SeverityBadge severity={alert.severity} />
                  <StatusBadge status={alert.status} />
                  <Text style={styles.time}>{formatRelativeTime(alert.createdAt)}</Text>
                </View>
              </View>
            </View>
          </Card>
        ))}
      </View>
    </View>
  );
}

function AlertsState({
  message,
  onRetry,
  tone,
}: {
  message: string;
  onRetry?: () => void;
  tone: 'empty' | 'error' | 'loading';
}) {
  return (
    <Card style={[styles.stateCard, tone === 'error' && styles.stateCardError]}>
      {tone === 'loading' ? <ActivityIndicator color={palette.brand} /> : null}
      <Text style={[styles.stateText, tone === 'error' && styles.stateTextError]}>{message}</Text>
      {onRetry ? (
        <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retryButton}>
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

function getFilterDot(filter: VnocAlertFilter) {
  if (filter === 'recent') {
    return palette.info;
  }

  if (filter === 'all') {
    return undefined;
  }

  return statusColors[filter as VnocAlertStatus].color;
}

const styles = StyleSheet.create({
  filters: {
    gap: Spacing.three,
    paddingRight: Spacing.four,
  },
  section: {
    gap: Spacing.three,
  },
  sectionTitle: {
    color: palette.textMuted,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0,
    textTransform: 'uppercase',
  },
  list: {
    gap: Spacing.three,
  },
  card: {
    padding: Spacing.three,
  },
  row: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: Spacing.three,
  },
  category: {
    alignItems: 'center',
    borderRadius: Radius.md,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  body: {
    flex: 1,
    gap: Spacing.two,
    minWidth: 0,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
  },
  title: {
    color: palette.ink,
    flex: 1,
    fontSize: 14,
    fontWeight: '900',
  },
  description: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 19,
  },
  endpoint: {
    color: palette.ink,
    fontSize: 11,
    fontWeight: '800',
  },
  delivery: {
    color: '#667286',
    fontSize: 11,
    fontWeight: '700',
  },
  alertError: {
    color: palette.danger,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 17,
  },
  meta: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  time: {
    color: '#b0b9c8',
    fontSize: 12,
    fontWeight: '800',
  },
  unreadDot: {
    backgroundColor: palette.danger,
    borderRadius: Radius.pill,
    height: 10,
    width: 10,
  },
  stateCard: {
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.five,
  },
  stateCardError: {
    backgroundColor: '#fffafa',
    borderColor: '#f5d1d4',
  },
  stateText: {
    color: palette.textMuted,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
    textAlign: 'center',
  },
  stateTextError: {
    color: palette.danger,
  },
  retryButton: {
    backgroundColor: palette.brandLight,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
  },
  retryText: {
    color: palette.brand,
    fontSize: 12,
    fontWeight: '900',
  },
});

import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '@/components/ui/AppHeader';
import { AppIconImage } from '@/components/ui/AppImage';
import { AppScreen } from '@/components/ui/AppScreen';
import { Card } from '@/components/ui/Card';
import { FilterChip } from '@/components/ui/FilterChip';
import { SearchField } from '@/components/ui/SearchField';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { TabScene } from '@/components/ui/TabScene';
import { vnocImages } from '@/constants/assets';
import { Radius, Spacing, palette, statusColors } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { getFilteredVnocEndpoints, loadVnocEndpoints } from '@/features/endpoints/services/endpointsApi';
import type { VnocEndpoint, VnocEndpointFilter } from '@/features/endpoints/types';
import { usePollingResource } from '@/hooks/use-polling-resource';
import type { PlatformType } from '@/types/monitoring';
import { titleCase } from '@/utils/format';

const ENDPOINTS_REFRESH_INTERVAL_MS = 2 * 60 * 1000;
const EMPTY_ENDPOINTS: VnocEndpoint[] = [];
const filters: VnocEndpointFilter[] = ['all', 'issued', 'healthy', 'windows', 'linux', 'mac'];
const platformColors: Record<PlatformType, string> = {
  mac: '#ff9f2e',
  windows: '#eb4b43',
  linux: '#4d93ef',
  other: '#8a95a8',
};

export function EndpointsScreen() {
  const { getAuthToken } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<VnocEndpointFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadEndpoints = useCallback(async () => {
    const token = getAuthToken();

    if (!token) {
      throw new Error('Missing vNOC session. Please sign in again.');
    }

    return loadVnocEndpoints(token);
  }, [getAuthToken]);

  const {
    data: endpoints,
    error,
    isInitialLoading: isLoading,
    isRefreshing,
    refresh: refreshEndpoints,
  } = usePollingResource({
    enabled: true,
    initialData: EMPTY_ENDPOINTS,
    intervalMs: ENDPOINTS_REFRESH_INTERVAL_MS,
    load: loadEndpoints,
  });

  const filteredEndpoints = useMemo(
    () => getFilteredVnocEndpoints(endpoints, activeFilter, searchTerm),
    [activeFilter, endpoints, searchTerm],
  );
  const totalCount = endpoints.length;
  const issuedCount = endpoints.filter((endpoint) => endpoint.status === 'issued').length;

  return (
    <TabScene>
      <AppScreen
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void refreshEndpoints()}
            tintColor={palette.brand}
            colors={[palette.brand]}
          />
        }>
        <AppHeader title="Endpoints" subtitle={`${totalCount} total - ${issuedCount} issued`} />
        <SearchField
          onChangeText={setSearchTerm}
          placeholder="Search endpoints..."
          value={searchTerm}
        />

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

        {isLoading ? <EndpointState message="Loading vNOC endpoints..." tone="loading" /> : null}
        {!isLoading && error && endpoints.length === 0 ? (
          <EndpointState message={error} onRetry={() => void refreshEndpoints()} tone="error" />
        ) : null}
        {!isLoading && error && endpoints.length > 0 ? (
          <EndpointState message={`Refresh failed: ${error}`} onRetry={() => void refreshEndpoints()} tone="error" />
        ) : null}
        {!isLoading && !error && endpoints.length === 0 ? (
          <EndpointState message="No monitored endpoints were returned." tone="empty" />
        ) : null}
        {!isLoading && !error && endpoints.length > 0 && filteredEndpoints.length === 0 ? (
          <EndpointState message="No endpoints match this filter or search." tone="empty" />
        ) : null}

        {!isLoading && endpoints.length > 0 ? (
          <View style={styles.list}>
            {filteredEndpoints.map((endpoint) => {
          const isExpanded = expandedId === endpoint.id;

          return (
            <Card key={endpoint.id} style={styles.card}>
              <View
                accessibilityRole="button"
                onTouchEnd={() => setExpandedId(isExpanded ? null : endpoint.id)}
                style={styles.row}>
                <View
                  style={[
                    styles.deviceIcon,
                    { backgroundColor: `${platformColors[endpoint.platform]}18` },
                  ]}>
                  <AppIconImage
                    accessibilityLabel={`${titleCase(endpoint.platform)} endpoint`}
                    size={24}
                    source={vnocImages.endpoints}
                  />
                </View>
                <View style={styles.body}>
                  <Text style={styles.title}>{endpoint.name}</Text>
                  <Text style={styles.meta}>
                    {endpoint.operatingSystem} - {endpoint.ipAddress} - {endpoint.interfaceType}
                  </Text>
                </View>
                <StatusBadge status={endpoint.status} />
              </View>

              {isExpanded ? (
                <View style={styles.detailGrid}>
                  <Detail label="Owner" value={endpoint.owner} />
                  <Detail label="Location" value={endpoint.location} />
                  <Detail label="Technical name" value={endpoint.technicalName} />
                  <Detail label="DNS" value={endpoint.dns ?? 'Unavailable'} />
                  <Detail label="Groups" value={formatList(endpoint.groups)} />
                  <Detail label="Templates" value={formatList(endpoint.templates)} />
                  <Detail label="Tags" value={formatList(endpoint.tags)} />
                  <Detail label="Maintenance" value={endpoint.maintenanceActive ? 'Active' : 'Inactive'} />
                  {endpoint.interfaceError ? <Detail label="Interface error" value={endpoint.interfaceError} /> : null}
                </View>
              ) : null}
            </Card>
          );
            })}
          </View>
        ) : null}
      </AppScreen>
    </TabScene>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailItem}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function EndpointState({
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

function getFilterDot(filter: VnocEndpointFilter) {
  if (filter === 'issued' || filter === 'healthy') {
    return statusColors[filter].color;
  }

  if (filter === 'mac' || filter === 'windows' || filter === 'linux' || filter === 'other') {
    return platformColors[filter];
  }

  return undefined;
}

function formatList(items: string[]) {
  return items.length > 0 ? items.slice(0, 4).join(', ') : 'Unavailable';
}

const styles = StyleSheet.create({
  filters: {
    gap: Spacing.three,
    paddingRight: Spacing.four,
  },
  list: {
    gap: Spacing.three,
  },
  card: {
    padding: Spacing.three,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.three,
  },
  deviceIcon: {
    alignItems: 'center',
    borderRadius: 12,
    height: 46,
    justifyContent: 'center',
    width: 46,
  },
  body: {
    flex: 1,
    gap: Spacing.one,
    minWidth: 0,
  },
  title: {
    color: palette.ink,
    fontSize: 14,
    fontWeight: '900',
  },
  meta: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  detailGrid: {
    borderTopColor: palette.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
    marginTop: Spacing.three,
    paddingTop: Spacing.three,
  },
  detailItem: {
    backgroundColor: '#f7fbff',
    borderRadius: 10,
    flexBasis: '47%',
    flexGrow: 1,
    padding: Spacing.three,
  },
  detailLabel: {
    color: palette.textMuted,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  detailValue: {
    color: palette.ink,
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 18,
    marginTop: Spacing.one,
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

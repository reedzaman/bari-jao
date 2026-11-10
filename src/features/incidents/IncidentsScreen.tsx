import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '@/components/ui/AppHeader';
import { AppScreen } from '@/components/ui/AppScreen';
import { Card } from '@/components/ui/Card';
import { FilterChip } from '@/components/ui/FilterChip';
import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { TabScene } from '@/components/ui/TabScene';
import { Radius, Spacing, palette, severityColors } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { loadVnocProblemPage } from '@/features/incidents/services/problemsApi';
import type { VnocProblemFilter, VnocProblemPage } from '@/features/incidents/types';
import { usePollingResource } from '@/hooks/use-polling-resource';
import type { IncidentFilter, Severity } from '@/types/monitoring';
import { formatRelativeTime, titleCase } from '@/utils/format';

const INCIDENTS_REFRESH_INTERVAL_MS = 30 * 1000;
const EMPTY_PROBLEM_PAGE: VnocProblemPage = {
  hasMore: false,
  items: [],
  nextCursor: null,
};
const severityFilters: IncidentFilter[] = ['all', 'critical', 'major', 'moderate', 'low'];

export function IncidentsScreen() {
  const { getAuthToken } = useAuth();
  const [activeFilter, setActiveFilter] = useState<VnocProblemFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isLoadingMore, setLoadingMore] = useState(false);

  const loadFirstPage = useCallback(async () => {
    const token = getAuthToken();

    if (!token) {
      throw new Error('Missing vNOC session. Please sign in again.');
    }

    return loadVnocProblemPage({ filter: activeFilter, token });
  }, [activeFilter, getAuthToken]);

  const {
    data: incidentPage,
    error,
    isInitialLoading: isLoadingInitial,
    isRefreshing,
    refresh: refreshIncidents,
    setData: setIncidentPage,
    setError,
  } = usePollingResource({
    enabled: true,
    initialData: EMPTY_PROBLEM_PAGE,
    intervalMs: INCIDENTS_REFRESH_INTERVAL_MS,
    load: loadFirstPage,
  });

  const incidents = incidentPage.items;
  const hasMore = incidentPage.hasMore;
  const nextCursor = incidentPage.nextCursor;

  const loadMore = useCallback(async () => {
    const token = getAuthToken();

    if (!token || !nextCursor || isLoadingMore) {
      return;
    }

    setError('');
    setLoadingMore(true);

    try {
      const page = await loadVnocProblemPage({ cursor: nextCursor, filter: activeFilter, token });
      setIncidentPage((currentPage) => ({
        hasMore: page.hasMore,
        items: [...currentPage.items, ...page.items],
        nextCursor: page.nextCursor,
      }));
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Could not load more vNOC incidents.');
    } finally {
      setLoadingMore(false);
    }
  }, [activeFilter, getAuthToken, isLoadingMore, nextCursor, setError, setIncidentPage]);

  return (
    <TabScene>
      <AppScreen
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void refreshIncidents()}
            tintColor={palette.brand}
            colors={[palette.brand]}
          />
        }>
        <AppHeader title="Incidents" subtitle={`${incidents.length} loaded - unresolved incidents`} />

        <ScrollView
          contentContainerStyle={styles.filters}
          horizontal
          showsHorizontalScrollIndicator={false}>
          {severityFilters.map((filter) => (
            <FilterChip
              dotColor={filter === 'all' ? undefined : severityColors[filter as Severity].color}
              key={filter}
              label={filter === 'all' ? 'All' : titleCase(filter)}
              onPress={() => {
                setExpandedId(null);
                setActiveFilter(filter);
              }}
              selected={activeFilter === filter}
            />
          ))}
        </ScrollView>

        {isLoadingInitial ? <IncidentState message="Loading vNOC incidents..." tone="loading" /> : null}
        {!isLoadingInitial && error && incidents.length === 0 ? (
          <IncidentState message={error} onRetry={() => void refreshIncidents()} tone="error" />
        ) : null}
        {!isLoadingInitial && !error && incidents.length === 0 ? (
          <IncidentState message="No unresolved incidents were returned for this filter." tone="empty" />
        ) : null}

        {!isLoadingInitial && incidents.length > 0 ? (
          <View style={styles.list}>
            {error ? <IncidentState message={error} onRetry={() => void refreshIncidents()} tone="error" /> : null}
            {incidents.map((incident) => {
          const isExpanded = expandedId === incident.id;

          return (
            <Card key={incident.id} style={styles.card}>
              <View
                accessibilityRole="button"
                onTouchEnd={() => setExpandedId(isExpanded ? null : incident.id)}
                style={styles.row}>
                <View style={styles.severityMarker}>
                  <View
                    style={[
                      styles.severityDot,
                      { backgroundColor: severityColors[incident.severity].color },
                    ]}
                  />
                </View>
                <View style={styles.body}>
                  <Text style={styles.title}>{incident.endpointName}</Text>
                  <Text style={styles.incidentTitle}>{incident.title}</Text>
                  <View style={styles.meta}>
                    <SeverityBadge severity={incident.severity} />
                    <Text style={styles.time}>{formatRelativeTime(incident.occurredAt)}</Text>
                    {incident.acknowledged ? <Text style={styles.inlineFlag}>ACK</Text> : null}
                    {incident.suppressed ? <Text style={styles.inlineFlag}>SUPPRESSED</Text> : null}
                  </View>
                </View>
                <StatusBadge status={incident.status} />
              </View>

              {isExpanded ? (
                <View style={styles.detailPanel}>
                  <Text style={styles.detailLabel}>Event ID</Text>
                  <Text style={styles.detailText}>{incident.id}</Text>
                  <Text style={styles.detailLabel}>Object ID</Text>
                  <Text style={styles.detailText}>{incident.objectId}</Text>
                  {incident.hostId ? (
                    <>
                      <Text style={styles.detailLabel}>Host ID</Text>
                      <Text style={styles.detailText}>{incident.hostId}</Text>
                    </>
                  ) : null}
                  {incident.endpointIp ? (
                    <>
                      <Text style={styles.detailLabel}>Host address</Text>
                      <Text style={styles.detailText}>{incident.endpointIp}</Text>
                    </>
                  ) : null}
                  <Text style={styles.detailLabel}>Details</Text>
                  <Text style={styles.detailText}>{incident.description}</Text>
                  {incident.opdata ? (
                    <>
                      <Text style={styles.detailLabel}>Operational data</Text>
                      <Text style={styles.detailText}>{incident.opdata}</Text>
                    </>
                  ) : null}
                  <Text style={styles.detailLabel}>Incident state</Text>
                  <Text style={styles.detailText}>
                    {incident.acknowledged ? 'Acknowledged' : 'Not acknowledged'} -{' '}
                    {incident.suppressed ? 'Suppressed' : 'Visible'}
                  </Text>
                  {incident.latestUpdate ? (
                    <>
                      <Text style={styles.detailLabel}>Latest update</Text>
                      <Text style={styles.detailText}>{incident.latestUpdate}</Text>
                    </>
                  ) : null}
                  {incident.tags.length > 0 ? (
                    <>
                      <Text style={styles.detailLabel}>Tags</Text>
                      <Text style={styles.detailText}>{incident.tags.slice(0, 6).join(', ')}</Text>
                    </>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
            })}
            {hasMore ? (
              <Pressable
                accessibilityRole="button"
                disabled={isLoadingMore}
                onPress={() => void loadMore()}
                style={[styles.loadMoreButton, isLoadingMore && styles.loadMoreButtonDisabled]}>
                {isLoadingMore ? <ActivityIndicator color={palette.brand} /> : null}
                <Text style={styles.loadMoreText}>{isLoadingMore ? 'Loading more' : 'Load more'}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </AppScreen>
    </TabScene>
  );
}

function IncidentState({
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
  severityMarker: {
    alignItems: 'center',
    width: 20,
  },
  severityDot: {
    borderRadius: 999,
    height: 12,
    width: 12,
  },
  body: {
    flex: 1,
    gap: Spacing.one,
    minWidth: 0,
  },
  title: {
    color: palette.ink,
    fontSize: 15,
    fontWeight: '900',
  },
  incidentTitle: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  meta: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  inlineFlag: {
    color: palette.textMuted,
    fontSize: 10,
    fontWeight: '900',
  },
  time: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  detailPanel: {
    borderTopColor: palette.border,
    borderTopWidth: 1,
    gap: Spacing.one,
    marginTop: Spacing.three,
    paddingTop: Spacing.three,
  },
  detailLabel: {
    color: palette.textMuted,
    fontSize: 10,
    fontWeight: '900',
    marginTop: Spacing.two,
    textTransform: 'uppercase',
  },
  detailText: {
    color: palette.ink,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 19,
  },
  loadMoreButton: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: palette.brandLight,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    gap: Spacing.two,
    minHeight: 40,
    paddingHorizontal: Spacing.four,
  },
  loadMoreButtonDisabled: {
    opacity: 0.7,
  },
  loadMoreText: {
    color: palette.brand,
    fontSize: 13,
    fontWeight: '900',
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

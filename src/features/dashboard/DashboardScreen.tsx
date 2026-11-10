import { useCallback, useMemo } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '@/components/ui/AppHeader';
import { AppScreen } from '@/components/ui/AppScreen';
import { Card } from '@/components/ui/Card';
import { MetricCard } from '@/components/ui/MetricCard';
import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { TabScene } from '@/components/ui/TabScene';
import { vnocImages } from '@/constants/assets';
import { Spacing, palette, severityColors } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { loadVnocDashboard } from '@/features/dashboard/services/dashboardApi';
import type {
  VnocDashboardEndpointTypes,
  VnocDashboardPriorityIncident,
  VnocDashboardRecentAlert,
  VnocDashboardResponse,
  VnocDashboardSelfServerCheck,
  VnocDashboardSeverityOverview,
  VnocDashboardSummary,
  VnocDashboardWidgetError,
} from '@/features/dashboard/types';
import { usePollingResource } from '@/hooks/use-polling-resource';
import type { IncidentStatus, PlatformType, Severity } from '@/types/monitoring';
import { formatRelativeTime, titleCase } from '@/utils/format';

const DASHBOARD_REFRESH_INTERVAL_MS = 30 * 1000;
const severities: Severity[] = ['critical', 'major', 'moderate', 'low', 'information'];
const platforms: PlatformType[] = ['mac', 'linux', 'windows', 'other'];

export function DashboardScreen() {
  const { session } = useAuth();

  const loadDashboard = useCallback(async () => {
    if (!session?.token) {
      throw new Error('Missing vNOC session.');
    }

    return loadVnocDashboard(session.token);
  }, [session?.token]);

  const {
    data: dashboard,
    error,
    isInitialLoading: isLoading,
    isRefreshing,
    refresh: refreshDashboard,
  } = usePollingResource<VnocDashboardResponse | null>({
    enabled: true,
    initialData: null,
    intervalMs: DASHBOARD_REFRESH_INTERVAL_MS,
    load: loadDashboard,
  });

  const viewModel = useMemo(() => mapDashboard(dashboard), [dashboard]);

  return (
    <TabScene>
      <AppScreen
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void refreshDashboard()}
            tintColor={palette.brand}
            colors={[palette.brand]}
          />
        }>
        <AppHeader title="Global View" subtitle={getDashboardSubtitle(dashboard)} />

        {isLoading ? <DashboardState message="Loading vNOC dashboard..." tone="loading" /> : null}

        {!isLoading && error && !dashboard ? (
          <DashboardState actionLabel="Retry" message={error} onAction={() => void refreshDashboard()} tone="error" />
        ) : null}

        {!isLoading && error && dashboard ? (
          <DashboardState
            actionLabel="Retry"
            message={`Refresh failed: ${error}`}
            onAction={() => void refreshDashboard()}
            tone="error"
          />
        ) : null}

        {!isLoading && !error && !dashboard ? (
          <DashboardState message="No dashboard data was returned." tone="empty" />
        ) : null}

        {!isLoading && dashboard ? (
          <>
            {viewModel.summary.error ? (
              <WidgetErrorCard message={viewModel.summary.error} title="Summary" />
            ) : (
              <View style={styles.metricGrid}>
                <View style={styles.metricCell}>
                  <MetricCard
                    icon={vnocImages.endpoints}
                    label="Total Endpoints"
                    tone="blue"
                    value={viewModel.summary.data.totalEndpoints}
                  />
                </View>
                <View style={styles.metricCell}>
                  <MetricCard
                    icon={vnocImages.incidents}
                    label="Issued Endpoints"
                    tone="red"
                    value={viewModel.summary.data.issuedEndpoints}
                  />
                </View>
                <View style={styles.metricCell}>
                  <MetricCard
                    icon={vnocImages.dashboard}
                    label="Total Incidents"
                    tone="amber"
                    value={viewModel.summary.data.totalIncidents}
                  />
                </View>
                <View style={styles.metricCell}>
                  <MetricCard
                    icon={vnocImages.aiActions}
                    label="AI Action Taken"
                    tone="green"
                    value={viewModel.summary.data.aiActionsTaken}
                  />
                </View>
              </View>
            )}

            {viewModel.priorityIncident.error ? (
              <WidgetErrorCard message={viewModel.priorityIncident.error} title="Priority Incident" />
            ) : viewModel.priorityIncident.data ? (
              <Card style={styles.priorityCard}>
                <Text style={styles.priorityEyebrow}>Priority</Text>
                <Text style={styles.priorityTitle}>{viewModel.priorityIncident.data.endpointName}</Text>
                <Text style={styles.priorityText}>{viewModel.priorityIncident.data.description}</Text>
                <View style={styles.priorityMeta}>
                  <SeverityBadge severity={viewModel.priorityIncident.data.severity} />
                  <StatusBadge status={viewModel.priorityIncident.data.status} />
                  {viewModel.priorityIncident.data.age ? (
                    <Text style={styles.priorityAge}>{viewModel.priorityIncident.data.age}</Text>
                  ) : null}
                </View>
              </Card>
            ) : (
              <Card style={styles.priorityCard}>
                <Text style={styles.priorityEyebrow}>Priority</Text>
                <Text style={styles.emptyText}>No priority incident was returned.</Text>
              </Card>
            )}

            <Card>
              <Text style={styles.sectionTitle}>Severity Overview</Text>
              {viewModel.severityOverview.error ? (
                <WidgetInlineError message={viewModel.severityOverview.error} />
              ) : (
                <View style={styles.severityRow}>
                  {severities.map((severity) => (
                    <View key={severity} style={styles.severityItem}>
                      <Text style={[styles.severityCount, { color: severityColors[severity].color }]}>
                        {viewModel.severityOverview.data[severity]}
                      </Text>
                      <Text style={styles.severityLabel}>{titleCase(severity)}</Text>
                    </View>
                  ))}
                </View>
              )}
            </Card>

            <Card>
              <Text style={styles.sectionTitle}>Endpoint Types</Text>
              {viewModel.endpointTypes.error ? (
                <WidgetInlineError message={viewModel.endpointTypes.error} />
              ) : (
                <View style={styles.endpointTypes}>
                  <View style={styles.donut}>
                    <Text style={styles.donutLabel}>Total</Text>
                    <Text style={styles.donutValue}>{viewModel.endpointTypes.data.total}</Text>
                  </View>
                  <View style={styles.typeList}>
                    {platforms.map((platform) => (
                      <View key={platform} style={styles.typeRow}>
                        <Text style={styles.typeName}>{titleCase(platform)}</Text>
                        <Text style={styles.typeValue}>{viewModel.endpointTypes.data[platform]}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </Card>

            <Card>
              <Text style={styles.sectionTitle}>Self Server Check Overview</Text>
              {viewModel.selfServerCheck.error ? (
                <WidgetInlineError message={viewModel.selfServerCheck.error} />
              ) : viewModel.selfServerCheck.data.length > 0 ? (
                <View style={styles.healthGrid}>
                  {viewModel.selfServerCheck.data.map((check) => (
                    <View key={check.id} style={styles.healthItem}>
                      <View
                        style={[
                          styles.healthDot,
                          check.status === 'ok' ? styles.healthDotOk : styles.healthDotWarning,
                        ]}
                      />
                      <Text style={styles.healthName}>{check.name}</Text>
                      <Text style={styles.healthDetail}>{check.detail}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.emptyText}>No self server checks were returned.</Text>
              )}
            </Card>

            <Card>
              <Text style={styles.sectionTitle}>Recent Alerts</Text>
              {viewModel.recentAlerts.error ? (
                <WidgetInlineError message={viewModel.recentAlerts.error} />
              ) : viewModel.recentAlerts.data.length > 0 ? (
                <View style={styles.alertList}>
                  {viewModel.recentAlerts.data.map((alert) => (
                    <View key={alert.id} style={styles.alertRow}>
                      <View style={styles.alertText}>
                        <Text style={styles.alertTitle}>{alert.title}</Text>
                        <Text style={styles.alertDescription}>{alert.description}</Text>
                        {alert.endpointName ? <Text style={styles.alertEndpoint}>{alert.endpointName}</Text> : null}
                      </View>
                      <View style={styles.alertMeta}>
                        <SeverityBadge severity={alert.severity} />
                        <Text style={styles.alertTime}>{formatRelativeTime(alert.createdAt)}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.emptyText}>No recent alerts were returned.</Text>
              )}
            </Card>
          </>
        ) : null}
      </AppScreen>
    </TabScene>
  );
}

function DashboardState({
  actionLabel,
  message,
  onAction,
  tone,
}: {
  actionLabel?: string;
  message: string;
  onAction?: () => void;
  tone: 'empty' | 'error' | 'loading';
}) {
  return (
    <Card style={tone === 'error' ? styles.stateCardError : undefined}>
      <Text style={styles.stateTitle}>
        {tone === 'loading' ? 'Loading' : tone === 'error' ? 'Dashboard not available' : 'No dashboard data'}
      </Text>
      <Text style={styles.stateText}>{message}</Text>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.retryButton}>
          <Text style={styles.retryButtonText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

function WidgetErrorCard({ message, title }: { message: string; title: string }) {
  return (
    <Card style={styles.widgetErrorCard}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <WidgetInlineError message={message} />
    </Card>
  );
}

function WidgetInlineError({ message }: { message: string }) {
  return <Text style={styles.widgetErrorText}>{message}</Text>;
}

function mapDashboard(dashboard: VnocDashboardResponse | null) {
  const widgets = dashboard?.widgets ?? {};

  return {
    endpointTypes: mapWidget(widgets.endpoint_types, mapEndpointTypes, emptyEndpointTypes()),
    priorityIncident: mapNullableWidget(widgets.priority_incident, mapPriorityIncident),
    recentAlerts: mapWidget(widgets.recent_alerts, mapRecentAlerts, []),
    selfServerCheck: mapWidget(widgets.self_server_check, mapSelfServerChecks, []),
    severityOverview: mapWidget(widgets.severity_overview, mapSeverityOverview, emptySeverityCounts()),
    summary: mapWidget(widgets.summary, mapSummary, emptySummary()),
  };
}

function mapWidget<TSource, TResult>(
  value: TSource | VnocDashboardWidgetError | undefined,
  mapper: (value: TSource) => TResult,
  fallback: TResult,
) {
  const error = getWidgetError(value);

  if (error) {
    return { data: fallback, error };
  }

  if (value === undefined || value === null) {
    return { data: fallback, error: null };
  }

  return { data: mapper(value as TSource), error: null };
}

function mapNullableWidget<TSource, TResult>(
  value: TSource | VnocDashboardWidgetError | null | undefined,
  mapper: (value: TSource) => TResult | null,
) {
  const error = getWidgetError(value);

  if (error) {
    return { data: null, error };
  }

  if (value === undefined || value === null) {
    return { data: null, error: null };
  }

  return { data: mapper(value as TSource), error: null };
}

function mapSummary(summary: VnocDashboardSummary) {
  return {
    aiActionsTaken: toNumber(summary.ai_actions_taken),
    issuedEndpoints: toNumber(summary.issued_endpoints),
    totalEndpoints: toNumber(summary.total_endpoints),
    totalIncidents: toNumber(summary.total_incidents),
  };
}

function mapPriorityIncident(incident: VnocDashboardPriorityIncident) {
  const title = normalizeWhitespace(incident.name);
  const endpointName = normalizeWhitespace(incident.endpoint_name) || 'Unknown endpoint';

  if (!title && !endpointName) {
    return null;
  }

  return {
    age: normalizeWhitespace(incident.age),
    description: title || 'No incident details returned.',
    endpointName,
    severity: getSeverity(incident.severity),
    status: getIncidentStatus(incident.status),
  };
}

function mapSeverityOverview(overview: VnocDashboardSeverityOverview) {
  return severities.reduce(
    (counts, severity) => ({ ...counts, [severity]: toNumber(overview[severity]) }),
    emptySeverityCounts(),
  );
}

function mapEndpointTypes(endpointTypes: VnocDashboardEndpointTypes) {
  return {
    linux: toNumber(endpointTypes.linux),
    mac: toNumber(endpointTypes.mac),
    other: toNumber(endpointTypes.other),
    total: toNumber(endpointTypes.total),
    windows: toNumber(endpointTypes.windows),
  };
}

function mapSelfServerChecks(checks: VnocDashboardSelfServerCheck[]) {
  if (!Array.isArray(checks)) {
    return [];
  }

  return checks.map((check, index) => ({
    detail: normalizeWhitespace(check.detail) || 'No detail returned.',
    id: `${normalizeWhitespace(check.name) || 'check'}-${index}`,
    name: normalizeWhitespace(check.name) || `Check ${index + 1}`,
    status: normalizeWhitespace(check.status).toLowerCase(),
  }));
}

function mapRecentAlerts(alerts: VnocDashboardRecentAlert[]) {
  if (!Array.isArray(alerts)) {
    return [];
  }

  return alerts.map((alert, index) => ({
    createdAt: getAlertCreatedAt(alert),
    description: normalizeWhitespace(alert.description) || normalizeWhitespace(alert.message) || 'No alert details returned.',
    endpointName: normalizeWhitespace(alert.endpoint_name),
    id: alert.id ?? alert.alertid ?? alert.eventid ?? `alert-${index}`,
    severity: getSeverity(alert.severity),
    title: normalizeWhitespace(alert.title) || normalizeWhitespace(alert.subject) || 'vNOC alert',
  }));
}

function emptySummary() {
  return {
    aiActionsTaken: 0,
    issuedEndpoints: 0,
    totalEndpoints: 0,
    totalIncidents: 0,
  };
}

function emptySeverityCounts() {
  return {
    critical: 0,
    information: 0,
    low: 0,
    major: 0,
    moderate: 0,
  };
}

function emptyEndpointTypes() {
  return {
    linux: 0,
    mac: 0,
    other: 0,
    total: 0,
    windows: 0,
  };
}

function getDashboardSubtitle(dashboard: VnocDashboardResponse | null) {
  if (!dashboard?.generated_at) {
    return 'All dashboards';
  }

  return `All dashboards - ${new Date(dashboard.generated_at * 1000).toLocaleDateString()}`;
}

function getWidgetError(value: unknown) {
  if (!value || typeof value !== 'object' || !('error' in value)) {
    return null;
  }

  const error = (value as VnocDashboardWidgetError).error;

  if (typeof error === 'string') {
    return error || 'This dashboard widget could not be loaded.';
  }

  return error.message || 'This dashboard widget could not be loaded.';
}

function getSeverity(severity?: number | string): Severity {
  const normalized = String(severity ?? '').toLowerCase();

  if (normalized === '5' || normalized === '4' || normalized === 'critical' || normalized === 'disaster') {
    return 'critical';
  }

  if (normalized === '3' || normalized === 'major' || normalized === 'high') {
    return 'major';
  }

  if (normalized === '2' || normalized === 'moderate' || normalized === 'warning' || normalized === 'average') {
    return 'moderate';
  }

  if (normalized === '1' || normalized === 'low') {
    return 'low';
  }

  return 'information';
}

function getIncidentStatus(status?: string): IncidentStatus {
  return status?.toLowerCase() === 'resolved' ? 'resolved' : 'unresolved';
}

function getAlertCreatedAt(alert: VnocDashboardRecentAlert) {
  if (alert.clock_ts) {
    return new Date(alert.clock_ts * 1000).toISOString();
  }

  if (alert.clock && /^\d+$/.test(alert.clock)) {
    return new Date(Number(alert.clock) * 1000).toISOString();
  }

  if (alert.created_at) {
    const parsedDate = new Date(alert.created_at);

    if (!Number.isNaN(parsedDate.getTime())) {
      return parsedDate.toISOString();
    }
  }

  return new Date().toISOString();
}

function toNumber(value: unknown) {
  const numberValue = Number(value ?? 0);
  return Number.isFinite(numberValue) ? numberValue : 0;
}

function normalizeWhitespace(value?: string) {
  return value?.replace(/\s+/g, ' ').trim() ?? '';
}

const styles = StyleSheet.create({
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  metricCell: {
    flexBasis: '48.5%',
    flexGrow: 1,
    minWidth: 136,
  },
  sectionTitle: {
    color: palette.ink,
    fontSize: 14,
    fontWeight: '900',
    marginBottom: Spacing.two,
  },
  stateCardError: {
    borderColor: '#f6d6d8',
  },
  stateTitle: {
    color: palette.ink,
    fontSize: 14,
    fontWeight: '900',
  },
  stateText: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: Spacing.one,
  },
  retryButton: {
    alignSelf: 'flex-start',
    backgroundColor: palette.brand,
    borderRadius: 8,
    marginTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  retryButtonText: {
    color: palette.surface,
    fontSize: 12,
    fontWeight: '900',
  },
  widgetErrorCard: {
    borderColor: '#f6d6d8',
    backgroundColor: '#fffafb',
  },
  widgetErrorText: {
    color: palette.danger,
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 18,
  },
  emptyText: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: Spacing.two,
  },
  priorityCard: {
    borderColor: '#f6d6d8',
    backgroundColor: '#fffafb',
  },
  priorityEyebrow: {
    color: palette.danger,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  priorityTitle: {
    color: palette.ink,
    fontSize: 17,
    fontWeight: '900',
    marginTop: Spacing.one,
  },
  priorityText: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 19,
    marginTop: Spacing.two,
  },
  priorityMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  priorityAge: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '800',
  },
  severityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  severityItem: {
    alignItems: 'center',
    flex: 1,
    gap: Spacing.one,
  },
  severityCount: {
    fontSize: 16,
    fontWeight: '900',
  },
  severityLabel: {
    color: palette.textMuted,
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'center',
  },
  endpointTypes: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.five,
  },
  donut: {
    alignItems: 'center',
    borderColor: palette.teal,
    borderRadius: 54,
    borderRightColor: palette.info,
    borderTopColor: palette.danger,
    borderWidth: 10,
    height: 92,
    justifyContent: 'center',
    width: 92,
  },
  donutLabel: {
    color: palette.textMuted,
    fontSize: 10,
    fontWeight: '800',
  },
  donutValue: {
    color: palette.ink,
    fontSize: 20,
    fontWeight: '900',
  },
  typeList: {
    flex: 1,
    gap: Spacing.two,
  },
  typeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  typeName: {
    color: palette.ink,
    fontSize: 12,
    fontWeight: '800',
  },
  typeValue: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  healthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  healthItem: {
    backgroundColor: '#f7fbff',
    borderRadius: 10,
    flexBasis: '47%',
    flexGrow: 1,
    gap: Spacing.one,
    padding: Spacing.two,
  },
  healthDot: {
    borderRadius: 999,
    height: 8,
    width: 8,
  },
  healthDotOk: {
    backgroundColor: palette.success,
  },
  healthDotWarning: {
    backgroundColor: palette.warning,
  },
  healthName: {
    color: palette.ink,
    fontSize: 12,
    fontWeight: '900',
  },
  healthDetail: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  alertList: {
    gap: Spacing.three,
  },
  alertRow: {
    alignItems: 'flex-start',
    borderTopColor: palette.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: Spacing.three,
    paddingTop: Spacing.three,
  },
  alertText: {
    flex: 1,
  },
  alertTitle: {
    color: palette.ink,
    fontSize: 12,
    fontWeight: '900',
  },
  alertDescription: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '600',
    marginTop: Spacing.one,
  },
  alertEndpoint: {
    color: palette.ink,
    fontSize: 11,
    fontWeight: '800',
    marginTop: Spacing.one,
  },
  alertMeta: {
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  alertTime: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '800',
  },
});

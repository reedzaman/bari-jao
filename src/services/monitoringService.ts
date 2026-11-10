import { alerts, chatSessions, endpoints, healthChecks, incidents } from '@/data/mock/monitoring';
import type {
  AlertFilter,
  ChatMessage,
  DashboardSummary,
  EndpointFilter,
  IncidentFilter,
  PlatformType,
  Severity,
} from '@/types/monitoring';

const severityOrder: Severity[] = ['critical', 'major', 'moderate', 'low', 'information'];
const platformOrder: PlatformType[] = ['mac', 'linux', 'windows', 'other'];

export function getDashboardSummary(): DashboardSummary {
  const issuedEndpoints = endpoints.filter((endpoint) => endpoint.status === 'issued').length;

  return {
    totalEndpoints: 30,
    issuedEndpoints,
    totalIncidents: 421,
    aiActionsTaken: 3,
    severityCounts: severityOrder.reduce(
      (counts, severity) => ({ ...counts, [severity]: countIncidentsBySeverity(severity) }),
      {} as Record<Severity, number>,
    ),
    endpointTypeCounts: platformOrder.reduce(
      (counts, platform) => ({ ...counts, [platform]: countEndpointsByPlatform(platform) }),
      {} as Record<PlatformType, number>,
    ),
    healthChecks,
    recentAlerts: alerts.slice(0, 3),
  };
}

export function getIncidents(filter: IncidentFilter = 'all') {
  if (filter === 'all') {
    return incidents;
  }

  return incidents.filter((incident) => incident.severity === filter);
}

export function getIncidentCounts() {
  return {
    total: incidents.length,
    unresolved: incidents.filter((incident) => incident.status === 'unresolved').length,
    bySeverity: severityOrder.reduce(
      (counts, severity) => ({ ...counts, [severity]: countIncidentsBySeverity(severity) }),
      {} as Record<Severity, number>,
    ),
  };
}

export function getEndpoints(filter: EndpointFilter = 'all', searchTerm = '') {
  const normalizedSearch = searchTerm.trim().toLowerCase();

  return endpoints.filter((endpoint) => {
    const matchesFilter =
      filter === 'all' || endpoint.status === filter || endpoint.platform === filter;
    const matchesSearch =
      normalizedSearch.length === 0 ||
      endpoint.name.toLowerCase().includes(normalizedSearch) ||
      endpoint.ipAddress.includes(normalizedSearch);

    return matchesFilter && matchesSearch;
  });
}

export function getAlerts() {
  return alerts;
}

export function getFilteredAlerts(filter: AlertFilter = 'all') {
  if (filter === 'all') {
    return alerts;
  }

  return alerts.filter((alert) => alert.severity === filter || alert.status === filter);
}

export function getAlertSections(filter: AlertFilter = 'all') {
  const filteredAlerts = getFilteredAlerts(filter);

  return {
    today: filteredAlerts.filter((alert) => alert.createdAt >= '2026-06-08T06:00:00.000Z'),
    earlier: filteredAlerts.filter((alert) => alert.createdAt < '2026-06-08T06:00:00.000Z'),
  };
}

export function getNebulaSessions() {
  return chatSessions;
}

export function getInitialNebulaMessages(): ChatMessage[] {
  return chatSessions[0]?.messages ?? [];
}

export function getNebulaReply(prompt: string): string {
  const normalizedPrompt = prompt.toLowerCase();

  if (normalizedPrompt.includes('unresolved') || normalizedPrompt.includes('incident')) {
    return 'There are 2 unresolved incidents. Cloud Third Mac is Moderate with high CPU, and Farhana-PC_Windows is Low with memory pressure. I would triage Cloud Third Mac first.';
  }

  if (normalizedPrompt.includes('endpoint') || normalizedPrompt.includes('device')) {
    return 'I am monitoring 30 endpoints. 3 visible endpoints are healthy and 4 visible endpoints are issued in this Alpha dataset.';
  }

  if (normalizedPrompt.includes('server') || normalizedPrompt.includes('health')) {
    return 'Self-server checks are healthy: SSL, Database, Elasticsearch and Nebula are all reporting OK.';
  }

  return 'I can help review incidents, endpoint health, recent alerts, or self-server checks. Ask about a device or severity level to narrow the view.';
}

function countIncidentsBySeverity(severity: Severity) {
  return incidents.filter((incident) => incident.severity === severity).length;
}

function countEndpointsByPlatform(platform: PlatformType) {
  return endpoints.filter((endpoint) => endpoint.platform === platform).length;
}

export type Severity = 'critical' | 'major' | 'moderate' | 'low' | 'information';

export type IncidentStatus = 'resolved' | 'unresolved';

export type EndpointStatus = 'healthy' | 'issued';

export type PlatformType = 'mac' | 'windows' | 'linux' | 'other';

export type AlertCategory = 'incident' | 'ai' | 'endpoint' | 'system' | 'network';

export type AlertStatus = 'new' | 'acknowledged' | 'resolved';

export type Endpoint = {
  id: string;
  name: string;
  platform: PlatformType;
  operatingSystem: string;
  ipAddress: string;
  status: EndpointStatus;
  lastSeenAt: string;
  owner: string;
  location: string;
  cpuUsage: number;
  memoryUsage: number;
};

export type Incident = {
  id: string;
  endpointId: string;
  endpointName: string;
  title: string;
  description: string;
  severity: Severity;
  status: IncidentStatus;
  occurredAt: string;
  resolution: string;
};

export type Alert = {
  id: string;
  title: string;
  description: string;
  category: AlertCategory;
  severity: Severity;
  status: AlertStatus;
  endpointName?: string;
  createdAt: string;
  unread: boolean;
};

export type HealthCheck = {
  id: string;
  name: string;
  status: 'ok' | 'warning';
  detail: string;
};

export type DashboardSummary = {
  totalEndpoints: number;
  issuedEndpoints: number;
  totalIncidents: number;
  aiActionsTaken: number;
  severityCounts: Record<Severity, number>;
  endpointTypeCounts: Record<PlatformType, number>;
  healthChecks: HealthCheck[];
  recentAlerts: Alert[];
};

export type IncidentFilter = 'all' | Severity;

export type EndpointFilter = 'all' | EndpointStatus | PlatformType;

export type AlertFilter = 'all' | Severity | AlertStatus;

export type ChatMessage = {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  createdAt: string;
};

export type ChatSession = {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
};

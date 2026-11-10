import type { PlatformType, Severity } from '@/types/monitoring';

export type VnocDashboardWidgetName =
  | 'summary'
  | 'priority_incident'
  | 'severity_overview'
  | 'endpoint_types'
  | 'self_server_check'
  | 'recent_alerts';

export type VnocDashboardWidgetError = {
  error:
    | {
        code?: number | string;
        data?: unknown;
        message?: string;
      }
    | string;
};

export type VnocDashboardSummary = {
  total_endpoints?: number;
  issued_endpoints?: number;
  issued_endpoint_ids?: string[];
  total_incidents?: number;
  ai_actions_taken?: number;
};

export type VnocDashboardPriorityIncident = {
  eventid?: string;
  objectid?: string;
  endpoint_id?: string;
  endpoint_name?: string;
  name?: string;
  severity?: number | string;
  status?: string;
  clock?: string;
  clock_ts?: number;
  age?: string;
};

export type VnocDashboardSeverityOverview = Partial<Record<Severity, number>>;

export type VnocDashboardEndpointTypes = Partial<Record<PlatformType | 'total', number>>;

export type VnocDashboardSelfServerCheck = {
  name?: string;
  status?: string;
  detail?: string;
};

export type VnocDashboardRecentAlert = {
  id?: string;
  alertid?: string;
  eventid?: string;
  title?: string;
  subject?: string;
  description?: string;
  message?: string;
  endpoint_name?: string;
  severity?: number | string;
  clock?: string;
  clock_ts?: number;
  created_at?: string;
};

export type VnocDashboardWidgets = {
  summary?: VnocDashboardSummary | VnocDashboardWidgetError;
  priority_incident?: VnocDashboardPriorityIncident | VnocDashboardWidgetError | null;
  severity_overview?: VnocDashboardSeverityOverview | VnocDashboardWidgetError;
  endpoint_types?: VnocDashboardEndpointTypes | VnocDashboardWidgetError;
  self_server_check?: VnocDashboardSelfServerCheck[] | VnocDashboardWidgetError;
  recent_alerts?: VnocDashboardRecentAlert[] | VnocDashboardWidgetError;
};

export type VnocDashboardResponse = {
  dashboard: 'global_view' | string;
  generated_at?: number;
  filters?: {
    groupids?: string[] | null;
    hostids?: string[] | null;
    period?: string | null;
  };
  widgets?: VnocDashboardWidgets;
};

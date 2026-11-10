import { vnocApiRequest } from '@/features/auth/services/vnocAuthApi';
import type { VnocDashboardResponse, VnocDashboardWidgetName } from '@/features/dashboard/types';

const GLOBAL_VIEW_WIDGETS: VnocDashboardWidgetName[] = [
  'summary',
  'priority_incident',
  'severity_overview',
  'endpoint_types',
  'self_server_check',
  'recent_alerts',
];

export async function loadVnocDashboard(token: string): Promise<VnocDashboardResponse> {
  if (!token) {
    throw new Error('Missing vNOC session.');
  }

  return vnocApiRequest<VnocDashboardResponse>(
    'vnoc.dashboard',
    [
      {
        type: 'global_view',
        widgets: GLOBAL_VIEW_WIDGETS,
      },
    ],
    token,
  );
}

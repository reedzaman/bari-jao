import type {
  VnocAlert,
  VnocAlertCategory,
  VnocAlertSection,
  VnocAlertStatus,
} from '@/features/alerts/types';
import { vnocApiRequest } from '@/features/auth/services/vnocAuthApi';
import type { Severity } from '@/types/monitoring';

type VnocAlertHost = {
  hostid: string;
  name?: string;
  host?: string;
};

type VnocAlertMediaType = {
  mediatypeid: string;
  name?: string;
  description?: string;
};

type VnocAlertUser = {
  userid: string;
  username?: string;
  name?: string;
  surname?: string;
};

type VnocAlertResponse = {
  alertid: string;
  actionid?: string;
  eventid?: string;
  userid?: string;
  clock: string;
  mediatypeid?: string;
  sendto?: string;
  subject?: string;
  message?: string;
  status?: string;
  retries?: string;
  error?: string;
  esc_step?: string;
  alerttype?: string;
  p_eventid?: string;
  acknowledgeid?: string;
  hosts?: VnocAlertHost[];
  mediatypes?: VnocAlertMediaType[];
  users?: VnocAlertUser[];
};

const RECENT_WINDOW_SECONDS = 365 * 24 * 60 * 60;
const MAX_ALERTS = 50;

export async function loadVnocAlerts(token: string) {
  if (!token) {
    throw new Error('Missing vNOC session.');
  }

  const nowInSeconds = Math.floor(Date.now() / 1000);
  const alerts = await vnocApiRequest<VnocAlertResponse[]>(
    'alert.get',
    {
      limit: MAX_ALERTS,
      output: [
        'alertid',
        'actionid',
        'eventid',
        'userid',
        'clock',
        'mediatypeid',
        'sendto',
        'subject',
        'message',
        'status',
        'retries',
        'error',
        'esc_step',
        'alerttype',
        'p_eventid',
        'acknowledgeid',
      ],
      selectHosts: ['hostid', 'name', 'host'],
      selectMediatypes: ['mediatypeid', 'name', 'description'],
      selectUsers: ['userid', 'username', 'name', 'surname'],
      sortfield: 'clock',
      sortorder: 'DESC',
      time_from: nowInSeconds - RECENT_WINDOW_SECONDS,
    },
    token,
  );

  return alerts.map(mapVnocAlert);
}

export function getFilteredVnocAlerts(alerts: VnocAlert[], filter: string) {
  if (filter === 'all') {
    return alerts;
  }

  if (filter === 'recent') {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    return alerts.filter((alert) => new Date(alert.createdAt).getTime() >= cutoff);
  }

  return alerts.filter((alert) => alert.status === filter);
}

export function getVnocAlertSections(alerts: VnocAlert[], filter: string): VnocAlertSection {
  const filteredAlerts = getFilteredVnocAlerts(alerts, filter);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayTimestamp = startOfToday.getTime();

  return {
    today: filteredAlerts.filter((alert) => new Date(alert.createdAt).getTime() >= todayTimestamp),
    earlier: filteredAlerts.filter((alert) => new Date(alert.createdAt).getTime() < todayTimestamp),
  };
}

function mapVnocAlert(alert: VnocAlertResponse): VnocAlert {
  const title = normalizeWhitespace(alert.subject) || 'vNOC alert';
  const message = normalizeWhitespace(alert.message);
  const error = normalizeWhitespace(alert.error);

  return {
    category: getAlertCategory(alert),
    createdAt: new Date(Number(alert.clock) * 1000).toISOString(),
    description: message || error || 'No additional alert details were returned.',
    endpointName: getEndpointName(alert.hosts),
    error: error || undefined,
    id: alert.alertid,
    mediaType: getMediaType(alert.mediatypes),
    recipient: normalizeWhitespace(alert.sendto) || getRecipient(alert.users),
    retries: Number(alert.retries ?? 0),
    severity: getAlertSeverity(`${alert.subject ?? ''}\n${alert.message ?? ''}`),
    status: getAlertStatus(alert.status),
    title,
  };
}

function getAlertStatus(status?: string): VnocAlertStatus {
  if (status === '1') {
    return 'sent';
  }

  if (status === '2') {
    return 'failed';
  }

  return 'pending';
}

function getAlertCategory(alert: VnocAlertResponse): VnocAlertCategory {
  if (alert.alerttype === '1') {
    return 'command';
  }

  if (alert.hosts?.some((host) => /router|switch|firewall|network/i.test(`${host.name ?? ''} ${host.host ?? ''}`))) {
    return 'network';
  }

  if (!alert.mediatypeid || alert.mediatypeid === '0') {
    return 'system';
  }

  return 'message';
}

function getAlertSeverity(source: string): Severity {
  const normalized = source.toLowerCase();

  if (normalized.includes('disaster') || normalized.includes('critical') || normalized.includes('high')) {
    return 'critical';
  }

  if (normalized.includes('average')) {
    return 'major';
  }

  if (normalized.includes('warning')) {
    return 'moderate';
  }

  if (normalized.includes('information')) {
    return 'information';
  }

  return 'low';
}

function getEndpointName(hosts?: VnocAlertHost[]) {
  const host = hosts?.[0];
  return normalizeWhitespace(host?.name) || normalizeWhitespace(host?.host) || undefined;
}

function getMediaType(mediatypes?: VnocAlertMediaType[]) {
  const mediaType = mediatypes?.[0];
  return normalizeWhitespace(mediaType?.name) || normalizeWhitespace(mediaType?.description) || undefined;
}

function getRecipient(users?: VnocAlertUser[]) {
  const user = users?.[0];

  if (!user) {
    return undefined;
  }

  const fullName = [user.name, user.surname].filter(Boolean).join(' ').trim();
  return fullName || user.username || undefined;
}

function normalizeWhitespace(value?: string) {
  return value?.replace(/\s+/g, ' ').trim() ?? '';
}

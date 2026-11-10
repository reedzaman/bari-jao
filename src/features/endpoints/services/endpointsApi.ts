import { vnocApiRequest } from '@/features/auth/services/vnocAuthApi';
import type { VnocEndpoint, VnocEndpointFilter, VnocHostReference } from '@/features/endpoints/types';
import type { EndpointStatus, PlatformType } from '@/types/monitoring';

type VnocHostInterface = {
  interfaceid: string;
  ip?: string;
  dns?: string;
  type?: string;
  main?: string;
  available?: string;
  error?: string;
};

type VnocHostInventory = {
  os?: string;
  location?: string;
  contact?: string;
  type?: string;
  hardware?: string;
  vendor?: string;
};

type VnocHostGroup = {
  groupid: string;
  name?: string;
};

type VnocHostTemplate = {
  templateid: string;
  name?: string;
};

type VnocHostTag = {
  tag?: string;
  value?: string;
};

type VnocHostTrigger = {
  triggerid?: string;
};

type VnocHostResponse = {
  hostid: string;
  host?: string;
  name?: string;
  status?: string;
  available?: string;
  active_available?: string;
  maintenance_status?: string;
  interfaces?: VnocHostInterface[];
  inventory?: VnocHostInventory;
  hostgroups?: VnocHostGroup[];
  parentTemplates?: VnocHostTemplate[];
  tags?: VnocHostTag[];
  triggers?: VnocHostTrigger[];
};

const MAX_ENDPOINTS = 100;

export async function loadVnocEndpoints(token: string) {
  if (!token) {
    throw new Error('Missing vNOC session.');
  }

  const hosts = await vnocApiRequest<VnocHostResponse[]>(
    'host.get',
    {
      limit: MAX_ENDPOINTS,
      monitored_hosts: true,
      output: ['hostid', 'host', 'name', 'status', 'available', 'active_available', 'maintenance_status'],
      selectHostGroups: ['groupid', 'name'],
      selectInterfaces: ['interfaceid', 'ip', 'dns', 'type', 'main', 'available', 'error'],
      selectInventory: ['os', 'location', 'contact', 'type', 'hardware', 'vendor'],
      selectParentTemplates: ['templateid', 'name'],
      selectTags: ['tag', 'value'],
      sortfield: 'name',
      sortorder: 'ASC',
    },
    token,
  );

  return hosts.map(mapVnocEndpoint);
}

export async function loadVnocHostReferencesByTriggerIds(token: string, triggerIds: string[]) {
  const uniqueTriggerIds = [...new Set(triggerIds.filter(Boolean))];

  if (uniqueTriggerIds.length === 0) {
    return new Map<string, VnocHostReference>();
  }

  const hosts = await vnocApiRequest<VnocHostResponse[]>(
    'host.get',
    {
      output: ['hostid', 'host', 'name'],
      selectInterfaces: ['interfaceid', 'ip', 'dns', 'main'],
      selectTriggers: ['triggerid'],
      triggerids: uniqueTriggerIds,
    },
    token,
  );

  const requestedIds = new Set(uniqueTriggerIds);
  const referencesByTriggerId = new Map<string, VnocHostReference>();

  hosts.forEach((host) => {
    const reference = mapVnocHostReference(host);
    const matchedTriggerIds = host.triggers?.map((trigger) => trigger.triggerid).filter(Boolean) ?? [];

    matchedTriggerIds.forEach((triggerId) => {
      if (triggerId && requestedIds.has(triggerId)) {
        referencesByTriggerId.set(triggerId, reference);
      }
    });
  });

  return referencesByTriggerId;
}

export function getFilteredVnocEndpoints(
  endpoints: VnocEndpoint[],
  filter: VnocEndpointFilter,
  searchTerm: string,
) {
  const normalizedSearch = searchTerm.trim().toLowerCase();

  return endpoints.filter((endpoint) => {
    const matchesFilter =
      filter === 'all' || endpoint.status === filter || endpoint.platform === filter;
    const matchesSearch =
      !normalizedSearch ||
      endpoint.name.toLowerCase().includes(normalizedSearch) ||
      endpoint.technicalName.toLowerCase().includes(normalizedSearch) ||
      endpoint.ipAddress.toLowerCase().includes(normalizedSearch) ||
      endpoint.operatingSystem.toLowerCase().includes(normalizedSearch) ||
      endpoint.groups.some((group) => group.toLowerCase().includes(normalizedSearch));

    return matchesFilter && matchesSearch;
  });
}

function mapVnocEndpoint(host: VnocHostResponse): VnocEndpoint {
  const primaryInterface = getPrimaryInterface(host.interfaces);
  const sourceText = [
    host.inventory?.os,
    host.inventory?.type,
    host.inventory?.hardware,
    host.inventory?.vendor,
    host.tags?.map((tag) => `${tag.tag ?? ''}:${tag.value ?? ''}`).join(' '),
    host.parentTemplates?.map((template) => template.name).join(' '),
    host.hostgroups?.map((group) => group.name).join(' '),
  ]
    .filter(Boolean)
    .join(' ');

  return {
    dns: normalizeWhitespace(primaryInterface?.dns) || undefined,
    groups: compactNames(host.hostgroups),
    id: host.hostid,
    interfaceError: normalizeWhitespace(primaryInterface?.error) || undefined,
    interfaceType: getInterfaceType(primaryInterface?.type),
    ipAddress: normalizeWhitespace(primaryInterface?.ip) || normalizeWhitespace(primaryInterface?.dns) || 'Unavailable',
    location: normalizeWhitespace(host.inventory?.location) || 'Unassigned',
    maintenanceActive: host.maintenance_status === '1',
    name: normalizeWhitespace(host.name) || normalizeWhitespace(host.host) || `Host ${host.hostid}`,
    operatingSystem: normalizeWhitespace(host.inventory?.os) || inferOperatingSystem(sourceText),
    owner: normalizeWhitespace(host.inventory?.contact) || 'Unassigned',
    platform: inferPlatform(sourceText),
    status: getEndpointStatus(host, primaryInterface),
    tags: compactTags(host.tags),
    technicalName: normalizeWhitespace(host.host) || `host-${host.hostid}`,
    templates: compactNames(host.parentTemplates),
  };
}

function mapVnocHostReference(host: VnocHostResponse): VnocHostReference {
  const primaryInterface = getPrimaryInterface(host.interfaces);

  return {
    dns: normalizeWhitespace(primaryInterface?.dns) || undefined,
    hostId: host.hostid,
    ipAddress: normalizeWhitespace(primaryInterface?.ip) || normalizeWhitespace(primaryInterface?.dns) || 'Unavailable',
    name: normalizeWhitespace(host.name) || normalizeWhitespace(host.host) || `Host ${host.hostid}`,
    technicalName: normalizeWhitespace(host.host) || `host-${host.hostid}`,
  };
}

function getEndpointStatus(host: VnocHostResponse, primaryInterface?: VnocHostInterface): EndpointStatus {
  if (host.status === '1' || host.maintenance_status === '1') {
    return 'issued';
  }

  if (primaryInterface?.error || primaryInterface?.available === '2' || host.available === '2' || host.active_available === '2') {
    return 'issued';
  }

  return 'healthy';
}

function getPrimaryInterface(interfaces?: VnocHostInterface[]) {
  return interfaces?.find((item) => item.main === '1') ?? interfaces?.[0];
}

function inferPlatform(source: string): PlatformType {
  const normalized = source.toLowerCase();

  if (normalized.includes('windows')) {
    return 'windows';
  }

  if (normalized.includes('macos') || normalized.includes('mac os') || normalized.includes('darwin')) {
    return 'mac';
  }

  if (
    normalized.includes('linux') ||
    normalized.includes('ubuntu') ||
    normalized.includes('debian') ||
    normalized.includes('rhel') ||
    normalized.includes('centos')
  ) {
    return 'linux';
  }

  return 'other';
}

function inferOperatingSystem(source: string) {
  const platform = inferPlatform(source);

  if (platform === 'windows') {
    return 'Windows';
  }

  if (platform === 'mac') {
    return 'macOS';
  }

  if (platform === 'linux') {
    return 'Linux';
  }

  return 'Unknown OS';
}

function getInterfaceType(type?: string) {
  if (type === '1') {
    return 'Agent';
  }

  if (type === '2') {
    return 'SNMP';
  }

  if (type === '3') {
    return 'IPMI';
  }

  if (type === '4') {
    return 'JMX';
  }

  return 'Unknown';
}

function compactNames(items?: { name?: string }[]) {
  return items?.map((item) => normalizeWhitespace(item.name)).filter(Boolean) ?? [];
}

function compactTags(tags?: VnocHostTag[]) {
  return tags
    ?.map((tag) => [normalizeWhitespace(tag.tag), normalizeWhitespace(tag.value)].filter(Boolean).join(': '))
    .filter(Boolean) ?? [];
}

function normalizeWhitespace(value?: string) {
  return value?.replace(/\s+/g, ' ').trim() ?? '';
}

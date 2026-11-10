import { vnocApiRequest } from '@/features/auth/services/vnocAuthApi';
import { loadVnocHostReferencesByTriggerIds } from '@/features/endpoints/services/endpointsApi';
import type { VnocHostReference } from '@/features/endpoints/types';
import type { VnocProblem, VnocProblemFilter, VnocProblemPage } from '@/features/incidents/types';
import type { Severity } from '@/types/monitoring';

type VnocProblemAcknowledge = {
  acknowledgeid?: string;
  userid?: string;
  eventid?: string;
  clock?: string;
  message?: string;
  action?: string;
};

type VnocProblemTag = {
  tag?: string;
  value?: string;
};

type VnocProblemSuppression = {
  maintenanceid?: string;
  userid?: string;
  suppress_until?: string;
};

type VnocProblemResponse = {
  eventid: string;
  objectid?: string;
  clock: string;
  r_eventid?: string;
  r_clock?: string;
  name?: string;
  acknowledged?: string;
  severity?: string;
  opdata?: string;
  suppressed?: string;
  cause_eventid?: string;
  acknowledges?: VnocProblemAcknowledge[];
  tags?: VnocProblemTag[];
  suppression_data?: VnocProblemSuppression[];
};

const PAGE_SIZE = 25;

export async function loadVnocProblemPage({
  cursor,
  filter,
  token,
}: {
  cursor?: string | null;
  filter: VnocProblemFilter;
  token: string;
}): Promise<VnocProblemPage> {
  if (!token) {
    throw new Error('Missing vNOC session.');
  }

  const params: Record<string, unknown> = {
    limit: PAGE_SIZE,
    output: [
      'eventid',
      'objectid',
      'clock',
      'r_eventid',
      'r_clock',
      'name',
      'acknowledged',
      'severity',
      'opdata',
      'suppressed',
      'cause_eventid',
    ],
    recent: false,
    selectAcknowledges: ['userid', 'clock', 'message', 'action'],
    selectSuppressionData: 'extend',
    selectTags: 'extend',
    sortfield: ['eventid'],
    sortorder: 'DESC',
  };

  if (cursor) {
    params.eventid_till = cursor;
  }

  const severities = getServerSeverities(filter);
  if (severities.length > 0) {
    params.severities = severities;
  }

  const problems = await vnocApiRequest<VnocProblemResponse[]>('problem.get', params, token);
  const hostReferences = await loadHostReferencesForProblems(token, problems);
  const items = problems.map((problem) => mapVnocProblem(problem, hostReferences));
  const lastEventId = items.at(-1)?.id ?? null;

  return {
    hasMore: problems.length === PAGE_SIZE,
    items,
    nextCursor: lastEventId ? decrementDecimalString(lastEventId) : null,
  };
}

async function loadHostReferencesForProblems(token: string, problems: VnocProblemResponse[]) {
  const triggerIds = problems.map((problem) => problem.objectid).filter(Boolean) as string[];

  try {
    return await loadVnocHostReferencesByTriggerIds(token, triggerIds);
  } catch {
    return new Map<string, VnocHostReference>();
  }
}

function mapVnocProblem(
  problem: VnocProblemResponse,
  hostReferences: Map<string, VnocHostReference>,
): VnocProblem {
  const latestUpdate = problem.acknowledges?.find((acknowledge) => normalizeWhitespace(acknowledge.message));
  const tags = compactTags(problem.tags);
  const hostReference = problem.objectid ? hostReferences.get(problem.objectid) : undefined;
  const suppressed = problem.suppressed === '1' || Boolean(problem.suppression_data?.length);
  const recoveredAt = problem.r_clock && problem.r_clock !== '0'
    ? new Date(Number(problem.r_clock) * 1000).toISOString()
    : undefined;

  return {
    acknowledged: problem.acknowledged === '1',
    description: normalizeWhitespace(problem.opdata) || normalizeWhitespace(problem.name) || 'No incident details returned.',
    endpointIp: hostReference?.ipAddress,
    endpointName: hostReference?.name ?? getEndpointName(tags, problem.eventid),
    hostId: hostReference?.hostId,
    id: problem.eventid,
    latestUpdate: normalizeWhitespace(latestUpdate?.message) || undefined,
    objectId: problem.objectid ?? 'Unavailable',
    occurredAt: new Date(Number(problem.clock) * 1000).toISOString(),
    opdata: normalizeWhitespace(problem.opdata) || undefined,
    recoveredAt,
    severity: getProblemSeverity(problem.severity),
    status: recoveredAt ? 'resolved' : 'unresolved',
    suppressed,
    tags,
    title: normalizeWhitespace(problem.name) || `Incident ${problem.eventid}`,
  };
}

function getServerSeverities(filter: VnocProblemFilter) {
  if (filter === 'critical') {
    return [4, 5];
  }

  if (filter === 'major') {
    return [3];
  }

  if (filter === 'moderate') {
    return [2];
  }

  if (filter === 'low') {
    return [1];
  }

  if (filter === 'information') {
    return [0];
  }

  return [];
}

function getProblemSeverity(severity?: string): Severity {
  if (severity === '5' || severity === '4') {
    return 'critical';
  }

  if (severity === '3') {
    return 'major';
  }

  if (severity === '2') {
    return 'moderate';
  }

  if (severity === '1') {
    return 'low';
  }

  return 'information';
}

function getEndpointName(tags: string[], eventId: string) {
  const hostTag = tags.find((tag) => /^host(name)?\s*:/i.test(tag) || /^host\s*-/i.test(tag));
  return hostTag ? hostTag.replace(/^[^:]+:\s*/, '') : `Incident event #${eventId}`;
}

function compactTags(tags?: VnocProblemTag[]) {
  return tags
    ?.map((tag) => [normalizeWhitespace(tag.tag), normalizeWhitespace(tag.value)].filter(Boolean).join(': '))
    .filter(Boolean) ?? [];
}

function normalizeWhitespace(value?: string) {
  return value?.replace(/\s+/g, ' ').trim() ?? '';
}

function decrementDecimalString(value: string) {
  const digits = value.trim();

  if (!/^\d+$/.test(digits) || digits === '0') {
    return null;
  }

  const result = digits.split('');
  for (let index = result.length - 1; index >= 0; index -= 1) {
    if (result[index] !== '0') {
      result[index] = String(Number(result[index]) - 1);
      break;
    }

    result[index] = '9';
  }

  return result.join('').replace(/^0+/, '') || '0';
}

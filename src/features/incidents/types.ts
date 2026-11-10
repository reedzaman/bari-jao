import type { IncidentFilter, IncidentStatus, Severity } from '@/types/monitoring';

export type VnocProblemFilter = IncidentFilter;

export type VnocProblem = {
  id: string;
  objectId: string;
  title: string;
  endpointName: string;
  endpointIp?: string;
  hostId?: string;
  description: string;
  severity: Severity;
  status: IncidentStatus;
  occurredAt: string;
  recoveredAt?: string;
  acknowledged: boolean;
  suppressed: boolean;
  opdata?: string;
  tags: string[];
  latestUpdate?: string;
};

export type VnocProblemPage = {
  hasMore: boolean;
  items: VnocProblem[];
  nextCursor: string | null;
};

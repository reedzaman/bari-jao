import type { EndpointFilter, EndpointStatus, PlatformType } from '@/types/monitoring';

export type VnocEndpointFilter = EndpointFilter;

export type VnocEndpoint = {
  id: string;
  name: string;
  technicalName: string;
  platform: PlatformType;
  operatingSystem: string;
  ipAddress: string;
  dns?: string;
  status: EndpointStatus;
  owner: string;
  location: string;
  groups: string[];
  templates: string[];
  tags: string[];
  interfaceType: string;
  interfaceError?: string;
  maintenanceActive: boolean;
};

export type VnocHostReference = {
  dns?: string;
  hostId: string;
  ipAddress: string;
  name: string;
  technicalName: string;
};

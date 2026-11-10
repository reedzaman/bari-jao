import type { Severity } from '@/types/monitoring';

export type VnocAlertStatus = 'pending' | 'sent' | 'failed';

export type VnocAlertFilter = 'all' | VnocAlertStatus | 'recent';

export type VnocAlertCategory = 'message' | 'command' | 'system' | 'network';

export type VnocAlert = {
  id: string;
  title: string;
  description: string;
  category: VnocAlertCategory;
  severity: Severity;
  status: VnocAlertStatus;
  endpointName?: string;
  mediaType?: string;
  recipient?: string;
  error?: string;
  createdAt: string;
  retries: number;
};

export type VnocAlertSection = {
  earlier: VnocAlert[];
  today: VnocAlert[];
};

import { apiClient, unwrap } from './client';

export interface RequestSummary {
  id: string;
  number: string;
  title: string;
  priority: string;
  currentStateCode: string;
  createdAt: string;
  scheduledAt: string | null;
  deadlineAt: string | null;
  slaResolveDue: string | null;
  addressText?: string | null;
  type: { id: string; code: string; name: string; color: string | null };
  brigade: { id: string; name: string } | null;
  geoZone: { id: string; name: string } | null;
  assignees?: Array<{ user: { id: string; fullName: string } }>;
}

export interface RequestDetail extends RequestSummary {
  description: string | null;
  addressText: string | null;
  workflowId: string;
  reporterId: string | null;
  assigneeId: string | null;
  brigadeId: string | null;
  clientName: string | null;
  clientPhone: string | null;
  clientObject: string | null;
  customData: Record<string, unknown>;
  assignees?: Array<{ user: { id: string; fullName: string; email: string }; assignedAt: string }>;
  comments: Array<{
    id: string;
    body: string;
    isInternal: boolean;
    createdAt: string;
    author: { id: string; fullName: string };
  }>;
  attachments: Array<{ id: string; fileName: string; kind: string; createdAt: string }>;
  history: Array<{
    id: string;
    fromState: string | null;
    toState: string;
    eventCode: string | null;
    occurredAt: string;
    actor: { id: string; fullName: string } | null;
    reason: string | null;
  }>;
  children: Array<{ id: string; number: string; title: string; currentStateCode: string }>;
}

export const requestsApi = {
  list: (params: Record<string, string | number | undefined>) =>
    unwrap<{ total: number; items: RequestSummary[] }>(apiClient.get('/v1/requests', { params })),
  get: (id: string) => unwrap<RequestDetail>(apiClient.get(`/v1/requests/${id}`)),
  availableTransitions: (id: string) =>
    unwrap<Array<{ eventCode: string; toState: { code: string; name: string; color: string | null } }>>(
      apiClient.get(`/v1/requests/${id}/transitions`),
    ),
  create: (payload: {
    title: string;
    description?: string;
    typeId: string;
    priority?: string;
    addressText?: string;
    location?: { lng: number; lat: number };
    brigadeId?: string;
    assigneeIds?: string[];
    clientName?: string;
    clientPhone?: string;
    clientObject?: string;
    customData?: Record<string, unknown>;
    scheduledAt?: string;
    deadlineAt?: string;
  }) => unwrap<RequestDetail>(apiClient.post('/v1/requests', payload)),
  calendar: (params: { from: string; to: string; brigadeId?: string }) =>
    unwrap<{ total: number; items: RequestSummary[] }>(apiClient.get('/v1/requests/calendar', { params })),
  schedule: (
    id: string,
    payload: { scheduledAt?: string | null; deadlineAt?: string | null; reason?: string },
  ) => unwrap<RequestDetail>(apiClient.patch(`/v1/requests/${id}/schedule`, payload)),
  transition: (id: string, event: string, reason?: string) =>
    unwrap<RequestDetail>(apiClient.patch(`/v1/requests/${id}/transition`, { event, reason })),
  assign: (id: string, brigadeId: string, assigneeIds: string[] = [], reason?: string) =>
    unwrap<RequestDetail>(apiClient.patch(`/v1/requests/${id}/assign`, { brigadeId, assigneeIds, reason })),
  comment: (id: string, body: string, isInternal = false) =>
    unwrap<unknown>(apiClient.post(`/v1/requests/${id}/comments`, { body, isInternal })),
};

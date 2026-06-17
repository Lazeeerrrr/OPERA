import { apiClient, unwrap } from './client';

export interface IndustryTerminology {
  request: { singular: string; plural: string };
  manager: string;
  field: string;
  brigade: { singular: string; plural: string };
  newRequestAction: string;
}

export interface IndustryRoleSummary {
  code: string;
  name: string;
  description: string;
}

export interface IndustryRequestTypeSummary {
  code: string;
  name: string;
  color: string;
}

export interface IndustryWorkflowStateSummary {
  code: string;
  name: string;
  color: string;
}

export interface IndustryCustomField {
  code: string;
  label: string;
  fieldType: 'text' | 'number' | 'select' | 'boolean' | 'date';
  isRequired: boolean;
  options?: string[];
  helpText?: string;
}

export interface IndustryTemplate {
  code: string;
  name: string;
  icon: string;
  description: string;
  longDescription: string;
  accentColor: string;
  secondaryColor: string;
  terminology: IndustryTerminology;
  suggestedRoles: IndustryRoleSummary[];
  requestTypes: IndustryRequestTypeSummary[];
  workflowStates: IndustryWorkflowStateSummary[];
  customFields: IndustryCustomField[];
}

export interface TenantConfiguration {
  tenantId: string;
  tenantName: string;
  industryCode: string | null;
  onboardingCompleted: boolean;
  accentColor: string;
  secondaryColor: string;
  terminology: IndustryTerminology;
  customFields: IndustryCustomField[];
  suggestedRoles: IndustryRoleSummary[];
  appliedAt: string | null;
}

export const industryApi = {
  list: () => unwrap<IndustryTemplate[]>(apiClient.get('/v1/tenants/industries')),
  myConfiguration: () => unwrap<TenantConfiguration>(apiClient.get('/v1/tenants/me/configuration')),
  apply: (code: string) =>
    unwrap<TenantConfiguration>(apiClient.patch('/v1/tenants/me/industry', { code })),
  completeOnboarding: () =>
    unwrap<TenantConfiguration>(apiClient.post('/v1/tenants/me/onboarding/complete', {})),
};

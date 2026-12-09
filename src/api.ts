import type {
  AppSettings,
  ColumnMapping,
  SurveyResponse,
  TicketRecord,
} from '@shared/types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getSettings: () => request<AppSettings>('/api/settings'),
  updateSettings: (settings: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  getTickets: () =>
    request<{ tickets: TicketRecord[]; lastSyncedAt: string | null }>('/api/tickets'),

  getPendingSurveyTickets: (refresh = false) =>
    request<{
      pendingTickets: TicketRecord[];
      totalReadyCount: number;
      completedCount: number;
      lastSyncedAt: string | null;
      defaultMetadata: AppSettings['defaultMetadata'];
    }>(`/api/survey/pending-tickets${refresh ? '?refresh=1' : ''}`),

  getSurveyTicket: (id: string) =>
    request<{
      ticket: TicketRecord;
      alreadySubmitted: boolean;
      existingResponseId: string | null;
      defaultMetadata: AppSettings['defaultMetadata'];
    }>(`/api/survey/ticket/${encodeURIComponent(id)}`),

  previewSheet: (payload: { url?: string; sheetName?: string; csvText?: string }) =>
    request<{
      headers: string[];
      rowCount: number;
      previewRows: Record<string, string>[];
      suggestedMapping: ColumnMapping;
    }>('/api/tickets/preview-sheet', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  syncSheet: (payload: { url?: string; sheetName?: string; columnMapping?: ColumnMapping }) =>
    request<{
      importedCount: number;
      headers: string[];
      tickets: TicketRecord[];
      settings: AppSettings;
    }>('/api/tickets/sync-sheet', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  importCsv: (payload: { csvText: string; columnMapping?: ColumnMapping }) =>
    request<{
      importedCount: number;
      headers: string[];
      tickets: TicketRecord[];
      settings: AppSettings;
    }>('/api/tickets/import-csv', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loadSampleTickets: () =>
    request<{ tickets: TicketRecord[]; added: number }>('/api/tickets/sample', {
      method: 'POST',
    }),

  createTicket: (ticket: Partial<TicketRecord>) =>
    request<TicketRecord>('/api/tickets', {
      method: 'POST',
      body: JSON.stringify(ticket),
    }),

  updateTicket: (id: string, patch: Partial<TicketRecord>) =>
    request<TicketRecord>(`/api/tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteTicket: (id: string) =>
    request<{ ok: boolean }>(`/api/tickets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getResponses: () => request<{ responses: SurveyResponse[] }>('/api/responses'),

  submitResponse: (payload: Omit<SurveyResponse, 'id' | 'submittedAt'>) =>
    request<SurveyResponse>('/api/responses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteResponse: (id: string) =>
    request<{ ok: boolean }>(`/api/responses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getPdfExportUrl: (id: string) => `/api/responses/${encodeURIComponent(id)}/export/pdf`,
  getDocxExportUrl: (id: string) => `/api/responses/${encodeURIComponent(id)}/export/docx`,
  getCsvExportUrl: () => '/api/responses/export/csv',
};

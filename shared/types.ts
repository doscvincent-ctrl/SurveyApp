export interface DocumentMetadata {
  documentId: string;
  version: string;
  projectSystem: string;
  linkedTicketId: string;
  preparedBy: string;
  approvedBy: string;
}

export interface TicketSummary {
  clientOrganization: string;
  clientRepresentative: string;
  issueSummary: string;
  ticketReference: string;
  dateResolved: string;
  handledBy: string;
}

export interface TicketRecord extends TicketSummary {
  id: string;
  projectSystem: string;
  linkedTicketId: string;
  ticketStatus: string;
  dateRaised: string;
  daysPending: string;
  createdBy: string;
  testCase?: string;
  expectedResult?: string;
  actualResult?: string;
  commentsSample?: string;
  source: 'google_sheet' | 'csv' | 'manual' | 'sample';
  importedAt: string;
  rawRow?: Record<string, string>;
}

export type EvaluationKey =
  | 'initialResponseSpeed'
  | 'communicationClarity'
  | 'resolutionAccuracy'
  | 'resolutionTurnaround'
  | 'overallSatisfaction';

export interface EvaluationCriterionMeta {
  key: EvaluationKey;
  number: number;
  title: string;
  description: string;
}

export const EVALUATION_CRITERIA: EvaluationCriterionMeta[] = [
  {
    key: 'initialResponseSpeed',
    number: 1,
    title: '1. Initial Response Speed',
    description: 'How quickly did our team acknowledge your concern?',
  },
  {
    key: 'communicationClarity',
    number: 2,
    title: '2. Communication & Clarity',
    description: 'Were you kept informed with clear updates during investigation?',
  },
  {
    key: 'resolutionAccuracy',
    number: 3,
    title: '3. Resolution Accuracy & Quality',
    description: 'Did the fix completely resolve the issue without new problems?',
  },
  {
    key: 'resolutionTurnaround',
    number: 4,
    title: '4. Resolution Turnaround Time',
    description: 'Was the issue resolved within an acceptable timeframe?',
  },
  {
    key: 'overallSatisfaction',
    number: 5,
    title: '5. Overall Satisfaction',
    description: 'How satisfied are you with the overall support experience?',
  },
];

export interface EvaluationRating {
  rating: 1 | 2 | 3 | 4 | 5 | null;
  comments: string;
}

export interface SurveyResponse {
  id: string;
  ticketId: string;
  metadata: DocumentMetadata;
  summary: TicketSummary;
  evaluations: Record<EvaluationKey, EvaluationRating>;
  openFeedback: {
    isResolvedConfirmed: 'yes' | 'no' | null;
    comments: string;
    clientName: string;
    signatureDate: string;
  };
  submittedAt: string;
}

export interface ColumnMapping {
  linkedTicketId: string;
  ticketReference: string;
  projectSystem: string;
  clientOrganization: string;
  clientRepresentative: string;
  dateResolved: string;
  issueSummary: string;
  handledBy: string;
  ticketStatus: string;
  dateRaised: string;
  daysPending: string;
  createdBy: string;
}

export interface AppSettings {
  defaultMetadata: {
    documentId: string;
    version: string;
    preparedBy: string;
    approvedBy: string;
    defaultProjectSystem: string;
    defaultClientOrganization: string;
  };
  googleSheetUrl: string;
  sheetName: string;
  readyForSurveyStatuses: string[];
  columnMapping: ColumnMapping;
  lastSyncedAt?: string;
}

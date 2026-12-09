import fs from 'node:fs/promises';
import path from 'node:path';
import type { AppSettings, SurveyResponse, TicketRecord } from '../shared/types.js';

export interface DatabaseSchema {
  settings: AppSettings;
  tickets: TicketRecord[];
  responses: SurveyResponse[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

export const DEFAULT_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/10PHoSWmLdoAc-1Gxa3m381s208BOumPtoH_AkLfW3fA/edit?gid=148014646#gid=148014646';

const DEFAULT_DB: DatabaseSchema = {
  settings: {
    defaultMetadata: {
      documentId: 'QMS-CS-006',
      version: 'v1.0',
      preparedBy: 'QA / Support Lead',
      approvedBy: 'Director / QA Lead',
      defaultProjectSystem: '',
      defaultClientOrganization: 'MRCPH',
    },
    googleSheetUrl: DEFAULT_SHEET_URL,
    sheetName: '',
    readyForSurveyStatuses: ['Deployed', 'Resolved', 'Closed', 'Done'],
    columnMapping: {
      linkedTicketId: 'Ticket ID',
      ticketReference: 'Ticket ID',
      projectSystem: 'Portal',
      clientOrganization: 'Properties',
      clientRepresentative: 'Reported By',
      dateResolved: 'Date Deployed',
      issueSummary: 'Issues/Concern',
      handledBy: 'Assigned Dev',
      ticketStatus: 'Status',
      dateRaised: 'Date Reported',
      daysPending: 'Age',
      createdBy: 'Reported By',
    },
  },
  tickets: [],
  responses: [],
};

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

export async function readDb(): Promise<DatabaseSchema> {
  await ensureDataDir();
  try {
    const raw = await fs.readFile(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      settings: {
        ...DEFAULT_DB.settings,
        ...(parsed.settings ?? {}),
        defaultMetadata: {
          ...DEFAULT_DB.settings.defaultMetadata,
          ...(parsed.settings?.defaultMetadata ?? {}),
        },
        readyForSurveyStatuses: Array.isArray(parsed.settings?.readyForSurveyStatuses)
          ? parsed.settings.readyForSurveyStatuses
          : DEFAULT_DB.settings.readyForSurveyStatuses,
        columnMapping: {
          ...DEFAULT_DB.settings.columnMapping,
          ...(parsed.settings?.columnMapping ?? {}),
        },
      },
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
      responses: Array.isArray(parsed.responses) ? parsed.responses : [],
    };
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      await writeDb(DEFAULT_DB);
      return structuredClone(DEFAULT_DB);
    }
    throw err;
  }
}

export async function writeDb(db: DatabaseSchema): Promise<void> {
  await ensureDataDir();
  const tmpPath = `${DB_PATH}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  await fs.rename(tmpPath, DB_PATH);
}

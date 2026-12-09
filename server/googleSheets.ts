import { parse } from 'csv-parse/sync';
import type { ColumnMapping, TicketRecord } from '../shared/types.js';

export interface ParsedSheetResult {
  headers: string[];
  rows: Record<string, string>[];
}

/**
 * Builds a CSV export URL from a Google Sheets URL or Spreadsheet ID.
 */
export function buildGoogleSheetCsvUrl(inputUrl: string, sheetName?: string): string {
  const trimmed = inputUrl.trim();
  if (!trimmed) {
    throw new Error('Google Sheet URL or ID is required.');
  }

  // Direct published CSV URL
  if (trimmed.includes('output=csv') || trimmed.includes('format=csv') || trimmed.includes('tqx=out:csv')) {
    return trimmed;
  }

  // Published /d/e/{pubId}/pubhtml -> /d/e/{pubId}/pub?output=csv
  const pubMatch = trimmed.match(/\/spreadsheets\/d\/e\/([a-zA-Z0-9_-]+)/);
  if (pubMatch) {
    const gidMatch = trimmed.match(/[?#&]gid=(\d+)/);
    const gidParam = gidMatch ? `&gid=${gidMatch[1]}&single=true` : '';
    return `https://docs.google.com/spreadsheets/d/e/${pubMatch[1]}/pub?output=csv${gidParam}`;
  }

  // Standard /spreadsheets/d/{id}/... or raw ID
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  const spreadsheetId = idMatch ? idMatch[1] : /^[a-zA-Z0-9_-]{20,}$/.test(trimmed) ? trimmed : null;

  if (!spreadsheetId) {
    throw new Error('Could not recognize a valid Google Sheet URL or Spreadsheet ID.');
  }

  const gidMatch = trimmed.match(/[?#&]gid=(\d+)/);
  if (sheetName?.trim()) {
    return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName.trim())}`;
  }
  if (gidMatch) {
    return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gidMatch[1]}`;
  }
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv`;
}

export function parseCsvText(csvText: string): ParsedSheetResult {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const records = parse(cleanText, {
    columns: (header: string[]) => header.map((h) => h.trim()),
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  }) as Record<string, string>[];

  const headers = records.length > 0 ? Object.keys(records[0]) : extractHeadersOnly(cleanText);
  return { headers, rows: records };
}

function extractHeadersOnly(csvText: string): string[] {
  const parsed = parse(csvText, {
    to_line: 1,
    trim: true,
  }) as string[][];
  return parsed[0]?.map((h) => h.trim()).filter(Boolean) ?? [];
}

export async function fetchGoogleSheetCsv(sheetUrl: string, sheetName?: string): Promise<ParsedSheetResult> {
  const csvUrl = buildGoogleSheetCsvUrl(sheetUrl, sheetName);
  const res = await fetch(csvUrl, {
    headers: {
      Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8',
    },
    redirect: 'follow',
  });

  if (!res.ok) {
    throw new Error(
      `Google Sheets returned HTTP ${res.status}. Ensure the sheet is shared as "Anyone with the link can view" or published to the web as CSV.`
    );
  }

  const body = await res.text();
  if (body.trimStart().startsWith('<!DOCTYPE html') || body.trimStart().startsWith('<html')) {
    throw new Error(
      'The Google Sheet appears to be private (Google returned a sign-in page). Share it as "Anyone with the link can view", publish it to the web, or export and upload its CSV file.'
    );
  }

  return parseCsvText(body);
}

/**
 * Heuristically guesses column mappings from Google Form / Sheet headers.
 */
export function autoDetectMapping(headers: string[], current?: ColumnMapping): ColumnMapping {
  const findMatch = (patterns: RegExp[], fallback: string): string => {
    if (fallback && headers.includes(fallback)) return fallback;
    for (const pattern of patterns) {
      const hit = headers.find((h) => pattern.test(h));
      if (hit) return hit;
    }
    return headers.includes(fallback) ? fallback : '';
  };

  return {
    linkedTicketId: findMatch(
      [/^task\s*id$/i, /linked\s*ticket/i, /^ticket\s*id$/i, /ticket\s*number/i, /ticket/i],
      current?.linkedTicketId ?? ''
    ),
    ticketReference: findMatch(
      [/ticket\s*ref/i, /^task\s*id$/i, /^ref/i, /^tkt/i, /^ticket\s*id$/i, /ticket/i],
      current?.ticketReference ?? ''
    ),
    projectSystem: findMatch(
      [/project/i, /system/i, /^portal$/i, /application/i, /product/i, /module/i],
      current?.projectSystem ?? ''
    ),
    clientOrganization: findMatch(
      [/organization/i, /company/i, /client\s*org/i, /^properties$/i, /account/i, /client\s*name/i, /^client$/i],
      current?.clientOrganization ?? ''
    ),
    clientRepresentative: findMatch(
      [/representative/i, /contact/i, /requester/i, /reported\s*by/i, /submitted\s*by/i, /client\s*rep/i, /email/i],
      current?.clientRepresentative ?? ''
    ),
    dateResolved: findMatch(
      [/date\s*resolved/i, /resolved\s*date/i, /date\s*deployed/i, /closed\s*date/i, /completion/i],
      current?.dateResolved ?? ''
    ),
    issueSummary: findMatch(
      [/^task$/i, /issues?\s*\/\s*concern/i, /summary/i, /request/i, /description/i, /problem/i, /subject/i, /title/i, /issue/i],
      current?.issueSummary ?? ''
    ),
    handledBy: findMatch(
      [/handled\s*by/i, /assigned\s*dev/i, /dev\s*assigned/i, /assigned/i, /support/i, /engineer/i, /team/i, /agent/i, /owner/i],
      current?.handledBy ?? ''
    ),
    ticketStatus: findMatch(
      [/^status$/i, /ticket\s*status/i, /state/i],
      current?.ticketStatus ?? ''
    ),
    dateRaised: findMatch(
      [/date\s*raised/i, /date\s*reported/i, /created\s*date/i, /timestamp/i, /^date$/i],
      current?.dateRaised ?? ''
    ),
    daysPending: findMatch(
      [/days\s*pending/i, /^age$/i, /aging/i],
      current?.daysPending ?? ''
    ),
    createdBy: findMatch(
      [/created\s*by/i, /reported\s*by/i, /author/i],
      current?.createdBy ?? ''
    ),
  };
}

function normalizeDateString(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, m, d, y] = slashMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return trimmed;
}

export function mapRowsToTickets(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
  source: TicketRecord['source'],
  defaults?: {
    projectSystem?: string;
    clientOrganization?: string;
  }
): TicketRecord[] {
  const now = new Date().toISOString();

  return rows
    .map((row, idx): TicketRecord | null => {
      const getVal = (col: string): string => (col && row[col] !== undefined ? String(row[col]).trim() : '');
      const rawLinked = getVal(mapping.linkedTicketId);
      const rawRef = getVal(mapping.ticketReference);
      const fallbackId = `TICKET-${String(idx + 1).padStart(4, '0')}`;

      const linkedTicketId = rawLinked || rawRef || fallbackId;
      const ticketReference = rawRef || rawLinked || fallbackId;

      const projectSystem = getVal(mapping.projectSystem) || defaults?.projectSystem || '';
      const clientOrganization =
        getVal(mapping.clientOrganization) || defaults?.clientOrganization || '';
      const clientRepresentative = getVal(mapping.clientRepresentative);
      const dateResolved = normalizeDateString(getVal(mapping.dateResolved));
      const issueSummary = getVal(mapping.issueSummary);
      const handledBy = getVal(mapping.handledBy);
      const ticketStatus = getVal(mapping.ticketStatus);
      const dateRaised = normalizeDateString(getVal(mapping.dateRaised));
      const daysPending = getVal(mapping.daysPending);
      const createdBy = getVal(mapping.createdBy);

      // Skip completely empty rows
      const hasContent = [
        rawLinked,
        rawRef,
        getVal(mapping.projectSystem),
        getVal(mapping.clientOrganization),
        clientRepresentative,
        issueSummary,
        handledBy,
        ticketStatus,
      ].some(Boolean);
      if (!hasContent) return null;

      const safeId = linkedTicketId.replace(/[^a-zA-Z0-9_-]/g, '-');

      return {
        id: safeId || fallbackId,
        linkedTicketId,
        ticketReference,
        projectSystem,
        clientOrganization,
        clientRepresentative,
        dateResolved,
        issueSummary,
        handledBy,
        ticketStatus,
        dateRaised,
        daysPending,
        createdBy,
        testCase: row['Test Case']?.trim() || undefined,
        expectedResult: row['Expected Result']?.trim() || undefined,
        actualResult:
          row['Actual Result']?.trim() ||
          row['QA Remarks']?.trim() ||
          row['Dev Remarks']?.trim() ||
          undefined,
        commentsSample: row['Comments/Sample']?.trim() || row['Notes']?.trim() || undefined,
        source,
        importedAt: now,
        rawRow: row,
      };
    })
    .filter((item): item is TicketRecord => item !== null);
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Request, type Response } from 'express';
import {
  EVALUATION_CRITERIA,
  type AppSettings,
  type ColumnMapping,
  type SurveyResponse,
  type TicketRecord,
} from '../shared/types.js';
import { generateSurveyDocxBuffer } from './docxExporter.js';
import {
  autoDetectMapping,
  fetchGoogleSheetCsv,
  mapRowsToTickets,
  parseCsvText,
} from './googleSheets.js';
import { generateSurveyPdfBuffer } from './pdfExporter.js';
import { readDb, writeDb, type DatabaseSchema } from './store.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'survey-response';
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/settings', async (_req: Request, res: Response) => {
  const db = await readDb();
  res.json(db.settings);
});

app.put('/api/settings', async (req: Request, res: Response) => {
  const db = await readDb();
  const body = req.body as Partial<AppSettings>;
  db.settings = {
    ...db.settings,
    ...body,
    defaultMetadata: {
      ...db.settings.defaultMetadata,
      ...(body.defaultMetadata ?? {}),
    },
    columnMapping: {
      ...db.settings.columnMapping,
      ...(body.columnMapping ?? {}),
    },
  };
  await writeDb(db);
  res.json(db.settings);
});

async function syncFromConfiguredSheet(
  db: DatabaseSchema,
  options?: { url?: string; sheetName?: string; columnMapping?: ColumnMapping }
): Promise<{ importedCount: number; headers: string[] }> {
  const targetUrl = (options?.url ?? db.settings.googleSheetUrl).trim();
  const targetSheet = (options?.sheetName ?? db.settings.sheetName).trim();
  const parsed = await fetchGoogleSheetCsv(targetUrl, targetSheet);
  const activeMapping =
    options?.columnMapping ?? autoDetectMapping(parsed.headers, db.settings.columnMapping);

  const existingById = new Map(db.tickets.map((t) => [t.id, t]));
  const imported = mapRowsToTickets(parsed.rows, activeMapping, 'google_sheet', {
    projectSystem: db.settings.defaultMetadata.defaultProjectSystem,
    clientOrganization: db.settings.defaultMetadata.defaultClientOrganization,
  }).map((ticket) => {
    const prev = existingById.get(ticket.id);
    if (!prev) return ticket;
    return {
      ...ticket,
      projectSystem: ticket.projectSystem || prev.projectSystem,
      clientOrganization: ticket.clientOrganization || prev.clientOrganization,
      clientRepresentative: ticket.clientRepresentative || prev.clientRepresentative,
      dateResolved: ticket.dateResolved || prev.dateResolved,
    };
  });

  const importedIds = new Set(imported.map((t) => t.id));
  const preserved = db.tickets.filter((t) => t.source !== 'google_sheet' && !importedIds.has(t.id));
  db.tickets = [...imported, ...preserved];

  db.settings.googleSheetUrl = targetUrl;
  db.settings.sheetName = targetSheet;
  db.settings.columnMapping = activeMapping;
  db.settings.lastSyncedAt = new Date().toISOString();
  await writeDb(db);

  return { importedCount: imported.length, headers: parsed.headers };
}

function isTicketReadyForSurvey(ticket: TicketRecord, readyStatuses: string[]): boolean {
  const status = (ticket.ticketStatus || '').trim().toLowerCase();
  if (!status) return false;
  const readySet = new Set(readyStatuses.map((s) => s.trim().toLowerCase()).filter(Boolean));
  return readySet.has(status);
}

app.get('/api/survey/pending-tickets', async (req: Request, res: Response) => {
  const db = await readDb();
  const forceRefresh = req.query.refresh === '1';
  const lastSyncMs = db.settings.lastSyncedAt ? Date.parse(db.settings.lastSyncedAt) : 0;
  const isStale = !lastSyncMs || Date.now() - lastSyncMs > 2 * 60 * 1000;

  if (db.settings.googleSheetUrl && (db.tickets.length === 0 || forceRefresh || isStale)) {
    try {
      await syncFromConfiguredSheet(db);
    } catch {
      // Fall back to cached tickets if Google Sheets is temporarily unreachable
    }
  }

  const completedIds = new Set<string>();
  for (const r of db.responses) {
    if (r.ticketId) completedIds.add(r.ticketId);
    if (r.metadata.linkedTicketId) completedIds.add(r.metadata.linkedTicketId);
    if (r.summary.ticketReference) completedIds.add(r.summary.ticketReference);
  }

  const readyTickets = db.tickets.filter((t) =>
    isTicketReadyForSurvey(t, db.settings.readyForSurveyStatuses)
  );
  const pendingTickets = readyTickets.filter(
    (t) => !completedIds.has(t.id) && !completedIds.has(t.linkedTicketId)
  );

  res.json({
    pendingTickets,
    totalReadyCount: readyTickets.length,
    completedCount: readyTickets.length - pendingTickets.length,
    lastSyncedAt: db.settings.lastSyncedAt ?? null,
    defaultMetadata: db.settings.defaultMetadata,
  });
});

app.get('/api/survey/ticket/:id', async (req: Request, res: Response) => {
  const db = await readDb();
  if (db.tickets.length === 0 && db.settings.googleSheetUrl) {
    try {
      await syncFromConfiguredSheet(db);
    } catch {
      // Ignore offline error
    }
  }
  const ticketId = req.params.id;
  const ticket = db.tickets.find((t) => t.id === ticketId || t.linkedTicketId === ticketId);
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  if (!isTicketReadyForSurvey(ticket, db.settings.readyForSurveyStatuses)) {
    res.status(409).json({ error: 'This ticket is not deployed yet. A survey is not available.' });
    return;
  }
  const existingResponse = db.responses.find(
    (r) =>
      r.ticketId === ticket.id ||
      r.metadata.linkedTicketId === ticket.linkedTicketId ||
      r.summary.ticketReference === ticket.ticketReference
  );
  res.json({
    ticket,
    alreadySubmitted: Boolean(existingResponse),
    existingResponseId: existingResponse?.id ?? null,
    defaultMetadata: db.settings.defaultMetadata,
  });
});

app.get('/api/tickets', async (_req: Request, res: Response) => {
  const db = await readDb();
  if (db.tickets.length === 0 && db.settings.googleSheetUrl) {
    try {
      await syncFromConfiguredSheet(db);
    } catch {
      // Ignore auto-sync failure (e.g., offline) and return stored tickets
    }
  }
  res.json({ tickets: db.tickets, lastSyncedAt: db.settings.lastSyncedAt ?? null });
});

app.post('/api/tickets/preview-sheet', async (req: Request, res: Response) => {
  try {
    const { url, sheetName, csvText } = req.body as {
      url?: string;
      sheetName?: string;
      csvText?: string;
    };
    const db = await readDb();
    const parsed = csvText?.trim()
      ? parseCsvText(csvText)
      : await fetchGoogleSheetCsv(url ?? db.settings.googleSheetUrl, sheetName ?? db.settings.sheetName);

    const suggestedMapping = autoDetectMapping(parsed.headers, db.settings.columnMapping);
    res.json({
      headers: parsed.headers,
      rowCount: parsed.rows.length,
      previewRows: parsed.rows.slice(0, 5),
      suggestedMapping,
    });
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/tickets/sync-sheet', async (req: Request, res: Response) => {
  try {
    const { url, sheetName, columnMapping } = req.body as {
      url?: string;
      sheetName?: string;
      columnMapping?: ColumnMapping;
    };
    const db = await readDb();
    const targetUrl = (url ?? db.settings.googleSheetUrl).trim();
    const targetSheet = (sheetName ?? db.settings.sheetName).trim();

    if (!targetUrl) {
      res.status(400).json({ error: 'Please provide a Google Sheet URL or ID.' });
      return;
    }

    const { importedCount, headers } = await syncFromConfiguredSheet(db, {
      url: targetUrl,
      sheetName: targetSheet,
      columnMapping,
    });

    res.json({
      importedCount,
      headers,
      tickets: db.tickets,
      settings: db.settings,
    });
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/tickets/import-csv', async (req: Request, res: Response) => {
  try {
    const { csvText, columnMapping } = req.body as {
      csvText?: string;
      columnMapping?: ColumnMapping;
    };
    if (!csvText?.trim()) {
      res.status(400).json({ error: 'CSV content is empty.' });
      return;
    }
    const db = await readDb();
    const parsed = parseCsvText(csvText);
    const activeMapping = columnMapping ?? autoDetectMapping(parsed.headers, db.settings.columnMapping);
    const imported = mapRowsToTickets(parsed.rows, activeMapping, 'csv', {
      projectSystem: db.settings.defaultMetadata.defaultProjectSystem,
      clientOrganization: db.settings.defaultMetadata.defaultClientOrganization,
    });

    const importedIds = new Set(imported.map((t) => t.id));
    const preserved = db.tickets.filter((t) => !importedIds.has(t.id));
    db.tickets = [...imported, ...preserved];
    db.settings.columnMapping = activeMapping;
    db.settings.lastSyncedAt = new Date().toISOString();
    await writeDb(db);

    res.json({
      importedCount: imported.length,
      headers: parsed.headers,
      tickets: db.tickets,
      settings: db.settings,
    });
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/tickets/sample', async (_req: Request, res: Response) => {
  const db = await readDb();
  const now = new Date().toISOString();
  const sampleTickets: TicketRecord[] = [
    {
      id: 'TICKET-1042',
      linkedTicketId: 'TICKET-1042',
      ticketReference: 'TKT-1042',
      projectSystem: 'PRJ-04 / Enterprise Billing Portal',
      clientOrganization: 'Northstar Logistics Inc.',
      clientRepresentative: 'Elena Vance, IT Operations Manager',
      dateResolved: '2026-12-05',
      issueSummary: 'Invoice PDF export timed out for multi-branch monthly billing batches.',
      handledBy: 'Platform Support & Backend Team',
      ticketStatus: 'Deployed',
      dateRaised: '2026-12-01',
      daysPending: 'Done',
      createdBy: 'SE Vince',
      source: 'sample',
      importedAt: now,
    },
    {
      id: 'TICKET-1043',
      linkedTicketId: 'TICKET-1043',
      ticketReference: 'TKT-1043',
      projectSystem: 'PRJ-09 / Inventory Sync Gateway',
      clientOrganization: 'Meridian Retail Group',
      clientRepresentative: 'Marcus Chen, Warehouse Systems Lead',
      dateResolved: '2026-12-06',
      issueSummary: 'Webhook retry queue stalled after TLS certificate rotation on warehouse API.',
      handledBy: 'DevOps & Integration Squad',
      ticketStatus: 'Deployed',
      dateRaised: '2026-12-02',
      daysPending: 'Done',
      createdBy: 'SE Cris',
      source: 'sample',
      importedAt: now,
    },
    {
      id: 'TICKET-1044',
      linkedTicketId: 'TICKET-1044',
      ticketReference: 'TKT-1044',
      projectSystem: 'PRJ-02 / Client SSO & RBAC Module',
      clientOrganization: 'Apex Healthcare Partners',
      clientRepresentative: 'Dr. Priya Nair, Compliance Director',
      dateResolved: '2026-12-07',
      issueSummary: 'Role permission cache delayed propagation of newly assigned auditor roles.',
      handledBy: 'Security & Auth Engineering',
      ticketStatus: 'For Deployment',
      dateRaised: '2026-12-04',
      daysPending: '3',
      createdBy: 'SE Vince',
      source: 'sample',
      importedAt: now,
    },
  ];

  const existingIds = new Set(db.tickets.map((t) => t.id));
  const newSamples = sampleTickets.filter((s) => !existingIds.has(s.id));
  db.tickets = [...newSamples, ...db.tickets];
  await writeDb(db);
  res.json({ tickets: db.tickets, added: newSamples.length });
});

app.post('/api/tickets', async (req: Request, res: Response) => {
  const db = await readDb();
  const body = req.body as Partial<TicketRecord>;
  const rawId = (body.linkedTicketId || body.ticketReference || `TICKET-${Date.now()}`).trim();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '-');

  const ticket: TicketRecord = {
    id,
    linkedTicketId: body.linkedTicketId?.trim() || rawId,
    ticketReference: body.ticketReference?.trim() || rawId,
    projectSystem: body.projectSystem?.trim() || '',
    clientOrganization: body.clientOrganization?.trim() || '',
    clientRepresentative: body.clientRepresentative?.trim() || '',
    dateResolved: body.dateResolved?.trim() || new Date().toISOString().slice(0, 10),
    issueSummary: body.issueSummary?.trim() || '',
    handledBy: body.handledBy?.trim() || '',
    ticketStatus: body.ticketStatus?.trim() || 'Deployed',
    dateRaised: body.dateRaised?.trim() || new Date().toISOString().slice(0, 10),
    daysPending: body.daysPending?.trim() || 'Done',
    createdBy: body.createdBy?.trim() || '',
    source: 'manual',
    importedAt: new Date().toISOString(),
  };

  db.tickets = [ticket, ...db.tickets.filter((t) => t.id !== ticket.id)];
  await writeDb(db);
  res.status(201).json(ticket);
});

app.patch('/api/tickets/:id', async (req: Request, res: Response) => {
  const db = await readDb();
  const idx = db.tickets.findIndex((t) => t.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  const patch = req.body as Partial<TicketRecord>;
  db.tickets[idx] = {
    ...db.tickets[idx],
    ...patch,
    id: db.tickets[idx].id,
  };
  await writeDb(db);
  res.json(db.tickets[idx]);
});

app.delete('/api/tickets/:id', async (req: Request, res: Response) => {
  const db = await readDb();
  const id = req.params.id;
  db.tickets = db.tickets.filter((t) => t.id !== id);
  await writeDb(db);
  res.json({ ok: true });
});

app.get('/api/responses', async (_req: Request, res: Response) => {
  const db = await readDb();
  res.json({ responses: db.responses });
});

app.get('/api/responses/:id', async (req: Request, res: Response) => {
  const db = await readDb();
  const found = db.responses.find((r) => r.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Survey response not found.' });
    return;
  }
  res.json(found);
});

app.post('/api/responses', async (req: Request, res: Response) => {
  const body = req.body as Omit<SurveyResponse, 'id' | 'submittedAt'>;

  const db = await readDb();
  const ticketId = body.ticketId || body.metadata?.linkedTicketId || body.summary?.ticketReference || '';
  if (!ticketId) {
    res.status(400).json({ error: 'A deployed ticket must be selected before submitting the survey.' });
    return;
  }
  const ticket = db.tickets.find(
    (t) => t.id === ticketId || t.linkedTicketId === ticketId || t.ticketReference === ticketId
  );
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  if (!isTicketReadyForSurvey(ticket, db.settings.readyForSurveyStatuses)) {
    res.status(409).json({ error: 'This ticket is not deployed yet. A survey is not available.' });
    return;
  }

  if (!body.summary?.clientOrganization?.trim()) {
    res.status(400).json({ error: 'Client Organization is required.' });
    return;
  }
  for (const c of EVALUATION_CRITERIA) {
    const rating = body.evaluations?.[c.key]?.rating;
    if (!rating || rating < 1 || rating > 5) {
      res.status(400).json({ error: `Please select a rating (1-5) for "${c.title}".` });
      return;
    }
  }
  if (body.openFeedback?.isResolvedConfirmed !== 'yes' && body.openFeedback?.isResolvedConfirmed !== 'no') {
    res.status(400).json({ error: 'Please confirm whether the issue is fully resolved.' });
    return;
  }
  if (!body.openFeedback?.clientName?.trim()) {
    res.status(400).json({ error: 'Client Name is required for sign-off.' });
    return;
  }

  const responseRecord: SurveyResponse = {
    id: crypto.randomUUID(),
    ticketId: body.ticketId || body.metadata?.linkedTicketId || body.summary?.ticketReference || '',
    metadata: {
      documentId: body.metadata?.documentId?.trim() || db.settings.defaultMetadata.documentId,
      version: body.metadata?.version?.trim() || db.settings.defaultMetadata.version,
      projectSystem: body.metadata?.projectSystem?.trim() || '',
      linkedTicketId: body.metadata?.linkedTicketId?.trim() || '',
      preparedBy: body.metadata?.preparedBy?.trim() || db.settings.defaultMetadata.preparedBy,
      approvedBy: body.metadata?.approvedBy?.trim() || db.settings.defaultMetadata.approvedBy,
    },
    summary: {
      clientOrganization: body.summary.clientOrganization.trim(),
      clientRepresentative: body.summary.clientRepresentative?.trim() || '',
      issueSummary: body.summary.issueSummary?.trim() || '',
      ticketReference: body.summary.ticketReference?.trim() || '',
      dateResolved: body.summary.dateResolved?.trim() || '',
      handledBy: body.summary.handledBy?.trim() || '',
    },
    evaluations: body.evaluations,
    openFeedback: {
      isResolvedConfirmed: body.openFeedback.isResolvedConfirmed,
      comments: body.openFeedback.comments?.trim() || '',
      clientName: body.openFeedback.clientName.trim(),
      signatureDate: body.openFeedback.signatureDate?.trim() || new Date().toISOString().slice(0, 10),
    },
    submittedAt: new Date().toISOString(),
  };

  db.responses = [responseRecord, ...db.responses];
  await writeDb(db);
  res.status(201).json(responseRecord);
});

app.delete('/api/responses/:id', async (req: Request, res: Response) => {
  const db = await readDb();
  db.responses = db.responses.filter((r) => r.id !== req.params.id);
  await writeDb(db);
  res.json({ ok: true });
});

app.get('/api/responses/:id/export/pdf', async (req: Request, res: Response) => {
  const db = await readDb();
  const survey = db.responses.find((r) => r.id === req.params.id);
  if (!survey) {
    res.status(404).json({ error: 'Survey response not found.' });
    return;
  }

  const buffer = await generateSurveyPdfBuffer(survey);
  const ticketPart = survey.metadata.linkedTicketId || survey.summary.ticketReference || survey.id.slice(0, 8);
  const fileName = sanitizeFilename(`${survey.metadata.documentId}-${ticketPart}.pdf`);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.send(buffer);
});

app.get('/api/responses/:id/export/docx', async (req: Request, res: Response) => {
  const db = await readDb();
  const survey = db.responses.find((r) => r.id === req.params.id);
  if (!survey) {
    res.status(404).json({ error: 'Survey response not found.' });
    return;
  }

  const buffer = await generateSurveyDocxBuffer(survey);
  const ticketPart = survey.metadata.linkedTicketId || survey.summary.ticketReference || survey.id.slice(0, 8);
  const fileName = sanitizeFilename(`${survey.metadata.documentId}-${ticketPart}.docx`);

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.send(buffer);
});

app.get('/api/responses/export/csv', async (_req: Request, res: Response) => {
  const db = await readDb();
  const escapeCsv = (val: string | number | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'Response ID',
    'Submitted At',
    'Document ID',
    'Version',
    'Project / System',
    'Linked Ticket ID',
    'Ticket Reference',
    'Client Organization',
    'Client Representative',
    'Date Resolved',
    'Handled By',
    'Issue Summary',
    '1. Initial Response Speed',
    '1. Comments',
    '2. Communication & Clarity',
    '2. Comments',
    '3. Resolution Accuracy & Quality',
    '3. Comments',
    '4. Resolution Turnaround Time',
    '4. Comments',
    '5. Overall Satisfaction',
    '5. Comments',
    'Confirmed Fully Resolved',
    'Open Feedback',
    'Client Name',
    'Signature Date',
  ];

  const rows = db.responses.map((r) => [
    r.id,
    r.submittedAt,
    r.metadata.documentId,
    r.metadata.version,
    r.metadata.projectSystem,
    r.metadata.linkedTicketId,
    r.summary.ticketReference,
    r.summary.clientOrganization,
    r.summary.clientRepresentative,
    r.summary.dateResolved,
    r.summary.handledBy,
    r.summary.issueSummary,
    r.evaluations.initialResponseSpeed?.rating ?? '',
    r.evaluations.initialResponseSpeed?.comments ?? '',
    r.evaluations.communicationClarity?.rating ?? '',
    r.evaluations.communicationClarity?.comments ?? '',
    r.evaluations.resolutionAccuracy?.rating ?? '',
    r.evaluations.resolutionAccuracy?.comments ?? '',
    r.evaluations.resolutionTurnaround?.rating ?? '',
    r.evaluations.resolutionTurnaround?.comments ?? '',
    r.evaluations.overallSatisfaction?.rating ?? '',
    r.evaluations.overallSatisfaction?.comments ?? '',
    r.openFeedback.isResolvedConfirmed === 'yes' ? 'Yes, close the ticket' : 'No, follow-up still required',
    r.openFeedback.comments,
    r.openFeedback.clientName,
    r.openFeedback.signatureDate,
  ]);

  const csvContent = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="QMS-CS-006-Survey-Responses.csv"');
  res.send(csvContent);
});

// Serve the built frontend in the local single-server production setup.
const distDir = path.resolve(process.cwd(), 'dist');
if (process.env.VERCEL !== '1' && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req: Request, res: Response) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

export default app;

if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`QMS Survey API server running at http://localhost:${PORT}`);
  });
}

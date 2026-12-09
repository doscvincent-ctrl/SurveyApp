import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ColumnMapping, SurveyResponse, TicketRecord } from '@shared/types';
import { api } from '../api';
import { Pagination } from '../components/Pagination';

const MAPPING_FIELDS: { key: keyof ColumnMapping; label: string; hint: string }[] = [
  { key: 'linkedTicketId', label: 'Linked Ticket ID', hint: 'e.g. TaskId' },
  { key: 'ticketReference', label: 'Ticket Reference', hint: 'e.g. TaskId / TKT' },
  { key: 'issueSummary', label: 'Issue / Request Summary', hint: 'e.g. Task' },
  { key: 'handledBy', label: 'Handled By', hint: 'e.g. Dev Assigned' },
  { key: 'ticketStatus', label: 'Ticket Status', hint: 'e.g. Status' },
  { key: 'dateRaised', label: 'Date Raised', hint: 'e.g. Date Raised' },
  { key: 'daysPending', label: 'Days Pending', hint: 'e.g. Days Pending' },
  { key: 'createdBy', label: 'Created By', hint: 'e.g. Created By' },
  { key: 'projectSystem', label: 'Project / System', hint: 'Optional column' },
  { key: 'clientOrganization', label: 'Client Organization', hint: 'Optional column' },
  { key: 'clientRepresentative', label: 'Client Representative', hint: 'Optional column' },
  { key: 'dateResolved', label: 'Date Resolved', hint: 'Optional column' },
];

type SurveyTab = 'pending_survey' | 'not_deployed' | 'completed' | 'all';

function sheetStatusBadgeClass(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === 'deployed' || s === 'resolved' || s === 'closed' || s === 'done') {
    return 'bg-emerald-100 text-emerald-800';
  }
  if (s === 'for deployment') {
    return 'bg-sky-100 text-sky-800';
  }
  if (s === 'pending') {
    return 'bg-amber-100 text-amber-800';
  }
  if (s === 'rejected') {
    return 'bg-rose-100 text-rose-800';
  }
  return 'bg-slate-100 text-slate-700';
}

export function TicketsPage() {
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [responses, setResponses] = useState<SurveyResponse[]>([]);
  const [readyStatuses, setReadyStatuses] = useState<string[]>(['Deployed', 'Resolved', 'Closed', 'Done']);
  const [sheetUrl, setSheetUrl] = useState('');
  const [sheetName, setSheetName] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [previewRows, setPreviewRows] = useState<Record<string, string>[]>([]);
  const [csvDraft, setCsvDraft] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<SurveyTab>('pending_survey');
  const [sheetStatusFilter, setSheetStatusFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);
  const [editingTicket, setEditingTicket] = useState<TicketRecord | null>(null);

  const [manualTicket, setManualTicket] = useState({
    linkedTicketId: '',
    ticketReference: '',
    projectSystem: '',
    clientOrganization: '',
    clientRepresentative: '',
    dateResolved: new Date().toISOString().slice(0, 10),
    issueSummary: '',
    handledBy: '',
    ticketStatus: 'Deployed',
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [settingsData, ticketsData, responsesData] = await Promise.all([
        api.getSettings(),
        api.getTickets(),
        api.getResponses(),
      ]);
      setSheetUrl(settingsData.googleSheetUrl || '');
      setSheetName(settingsData.sheetName || '');
      setReadyStatuses(settingsData.readyForSurveyStatuses ?? ['Deployed', 'Resolved', 'Closed', 'Done']);
      setMapping(settingsData.columnMapping);
      setTickets(ticketsData.tickets);
      setLastSyncedAt(ticketsData.lastSyncedAt);
      setResponses(responsesData.responses);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const responseByTicketId = useMemo(() => {
    const map = new Map<string, SurveyResponse>();
    for (const r of responses) {
      const key = r.ticketId || r.metadata.linkedTicketId || r.summary.ticketReference;
      if (key && !map.has(key)) {
        map.set(key, r);
      }
    }
    return map;
  }, [responses]);

  const readyStatusSet = useMemo(
    () => new Set(readyStatuses.map((s) => s.trim().toLowerCase()).filter(Boolean)),
    [readyStatuses]
  );

  const isReadyForSurvey = (t: TicketRecord): boolean => {
    const status = (t.ticketStatus || '').trim().toLowerCase();
    // Manual/sample tickets without a status are treated as ready; sheet tickets check readyStatusSet
    if (!status) return t.source === 'manual';
    return readyStatusSet.has(status);
  };

  const counts = useMemo(() => {
    let pendingSurvey = 0;
    let notDeployed = 0;
    let completed = 0;
    for (const t of tickets) {
      const hasResponse = responseByTicketId.has(t.id) || responseByTicketId.has(t.linkedTicketId);
      if (hasResponse) {
        completed += 1;
      } else if (isReadyForSurvey(t)) {
        pendingSurvey += 1;
      } else {
        notDeployed += 1;
      }
    }
    return {
      pendingSurvey,
      notDeployed,
      completed,
      all: tickets.length,
    };
  }, [tickets, responseByTicketId, readyStatusSet]);

  const uniqueSheetStatuses = useMemo(() => {
    const set = new Set<string>();
    for (const t of tickets) {
      if (t.ticketStatus) set.add(t.ticketStatus);
    }
    return Array.from(set).sort();
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      const hasResponse = responseByTicketId.has(t.id) || responseByTicketId.has(t.linkedTicketId);
      const ready = isReadyForSurvey(t);

      if (activeTab === 'pending_survey' && (hasResponse || !ready)) return false;
      if (activeTab === 'not_deployed' && (hasResponse || ready)) return false;
      if (activeTab === 'completed' && !hasResponse) return false;

      if (sheetStatusFilter !== 'all' && t.ticketStatus !== sheetStatusFilter) return false;

      if (!q) return true;
      return [
        t.linkedTicketId,
        t.ticketReference,
        t.clientOrganization,
        t.clientRepresentative,
        t.projectSystem,
        t.issueSummary,
        t.handledBy,
        t.createdBy,
        t.ticketStatus,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, search, activeTab, sheetStatusFilter, responseByTicketId, readyStatusSet]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, activeTab, sheetStatusFilter]);

  const paginatedTickets = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTickets.slice(start, start + pageSize);
  }, [filteredTickets, currentPage, pageSize]);

  const handlePreviewSheet = async () => {
    setError(null);
    setNotice(null);
    setSyncing(true);
    try {
      const res = await api.previewSheet({ url: sheetUrl, sheetName });
      setCsvDraft(null);
      setHeaders(res.headers);
      setPreviewRows(res.previewRows);
      setMapping(res.suggestedMapping);
      setNotice(
        `Detected ${res.rowCount} row(s) and ${res.headers.length} columns. Review mappings below and click "Import Mapped Tickets".`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const handleSyncSheet = async () => {
    setError(null);
    setNotice(null);
    setSyncing(true);
    try {
      if (csvDraft) {
        const res = await api.importCsv({
          csvText: csvDraft,
          columnMapping: mapping ?? undefined,
        });
        setTickets(res.tickets);
        setCsvDraft(null);
        setHeaders([]);
        setPreviewRows([]);
        setNotice(`Imported ${res.importedCount} ticket(s) from CSV.`);
      } else {
        const res = await api.syncSheet({
          url: sheetUrl,
          sheetName,
          columnMapping: mapping ?? undefined,
        });
        setTickets(res.tickets);
        setLastSyncedAt(res.settings.lastSyncedAt ?? new Date().toISOString());
        setHeaders([]);
        setPreviewRows([]);
        setNotice(`Synced ${res.importedCount} ticket(s) from Google Sheets.`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const handleCsvFileUpload = async (file: File) => {
    setError(null);
    setNotice(null);
    const text = await file.text();
    setSyncing(true);
    try {
      const res = await api.previewSheet({ csvText: text });
      setCsvDraft(text);
      setHeaders(res.headers);
      setPreviewRows(res.previewRows);
      setMapping(res.suggestedMapping);
      setNotice(`Loaded CSV "${file.name}" (${res.rowCount} rows). Review mapping and click "Import Mapped Tickets".`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const handleAddManualTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await api.createTicket(manualTicket);
      setTickets((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
      setShowManualForm(false);
      setManualTicket({
        linkedTicketId: '',
        ticketReference: '',
        projectSystem: '',
        clientOrganization: '',
        clientRepresentative: '',
        dateResolved: new Date().toISOString().slice(0, 10),
        issueSummary: '',
        handledBy: '',
        ticketStatus: 'Deployed',
      });
      setNotice(`Added ticket ${created.linkedTicketId}.`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSaveTicketEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTicket) return;
    try {
      const updated = await api.updateTicket(editingTicket.id, {
        projectSystem: editingTicket.projectSystem,
        clientOrganization: editingTicket.clientOrganization,
        clientRepresentative: editingTicket.clientRepresentative,
        dateResolved: editingTicket.dateResolved,
        handledBy: editingTicket.handledBy,
      });
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setEditingTicket(null);
      setNotice(`Updated ticket details for ${updated.linkedTicketId}.`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCopySurveyLink = async (ticketId: string) => {
    const url = `${window.location.origin}/survey/${encodeURIComponent(ticketId)}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(ticketId);
    setTimeout(() => setCopiedId((curr) => (curr === ticketId ? null : curr)), 2000);
  };

  const handleCopyPortalLink = async () => {
    const url = `${window.location.origin}/survey`;
    await navigator.clipboard.writeText(url);
    setCopiedId('__PORTAL__');
    setTimeout(() => setCopiedId((curr) => (curr === '__PORTAL__' ? null : curr)), 2000);
  };

  const handleDeleteTicket = async (id: string) => {
    await api.deleteTicket(id);
    setTickets((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Google Sheet Integration Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-emerald-50 p-2.5 text-emerald-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#1B365D]">
                Google Sheets Ticket Tracker
              </h1>
              <p className="text-sm text-slate-600">
                Connected to your Google Sheet. Tickets marked <strong>{readyStatuses.join(', ')}</strong> without a survey response appear in <strong>Pending for Survey</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyPortalLink}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              title="Copy the client-only survey portal link showing all pending tickets"
            >
              {copiedId === '__PORTAL__' ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied Client Link!
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  Copy Client Survey Link (/survey)
                </>
              )}
            </button>
            <Link
              to="/survey"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B365D] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B365D] hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Client View
            </Link>
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Sheet Mapping Info
            </button>
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Ticket
            </button>
          </div>
        </div>

        {showGuide && (
          <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-700 space-y-2">
            <div className="font-bold text-[#1B365D]">
              Google Sheet Column Mapping (QMS-CS-006 Alignment)
            </div>
            <p>
              Synced fields from your tracker: <code>Ticket ID</code>, <code>Properties</code> (Client Organization), <code>Portal</code> (Project / System), <code>Reported By</code> (Client Representative), <code>Issues/Concern</code>, <code>Assigned Dev</code> (Handled By), <code>Date Reported</code>, <code>Date Deployed</code> (Date Resolved), <code>Age</code>, and <code>Status</code>.
            </p>
            <p className="text-slate-600">
              Use <strong>Preview &amp; Map</strong> anytime if your column headers change. Survey completion status is tracked automatically inside the app.
            </p>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Google Sheet URL or Spreadsheet ID
            </label>
            <input
              type="url"
              value={sheetUrl}
              onChange={(e) => setSheetUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1B365D] focus:outline-hidden"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tab Name (Optional)
            </label>
            <input
              type="text"
              value={sheetName}
              onChange={(e) => setSheetName(e.target.value)}
              placeholder="Uses URL gid"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1B365D] focus:outline-hidden"
            />
          </div>
          <div className="md:col-span-4 flex flex-wrap items-end gap-2">
            <button
              type="button"
              disabled={syncing || !sheetUrl.trim()}
              onClick={handlePreviewSheet}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B365D] bg-white px-3.5 py-2 text-sm font-semibold text-[#1B365D] hover:bg-slate-50 disabled:opacity-50"
            >
              Preview &amp; Map
            </button>
            <button
              type="button"
              disabled={syncing || (!sheetUrl.trim() && !csvDraft)}
              onClick={handleSyncSheet}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#142947] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              {headers.length > 0 ? 'Import Mapped Tickets' : 'Sync Now'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleCsvFileUpload(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={syncing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" />
              CSV
            </button>
          </div>
        </div>

        {lastSyncedAt && (
          <div className="mt-2 text-xs text-slate-500">
            Last synced: {new Date(lastSyncedAt).toLocaleString()}
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        {/* Column Mapping Drawer */}
        {headers.length > 0 && mapping && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-[#1B365D]">
                Map Google Sheet Columns to QMS-CS-006 Fields
              </h2>
              <span className="text-xs text-slate-500">
                {headers.length} columns detected
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {MAPPING_FIELDS.map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {field.label}
                  </label>
                  <select
                    value={mapping[field.key] || ''}
                    onChange={(e) =>
                      setMapping((prev) =>
                        prev ? { ...prev, [field.key]: e.target.value } : prev
                      )
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#1B365D] focus:outline-hidden"
                  >
                    <option value="">-- Not Mapped ({field.hint}) --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {previewRows.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-semibold text-slate-600 mb-1.5">
                  Preview (first {previewRows.length} rows):
                </div>
                <div className="overflow-x-auto rounded border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        {headers.slice(0, 8).map((h) => (
                          <th key={h} className="px-2.5 py-1.5 font-semibold border-b border-slate-200">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((row, i) => (
                        <tr key={i} className="border-b border-slate-100 last:border-0">
                          {headers.slice(0, 8).map((h) => (
                            <td key={h} className="px-2.5 py-1.5 max-w-[180px] truncate">
                              {row[h]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Manual Ticket Form */}
        {showManualForm && (
          <form
            onSubmit={handleAddManualTicket}
            className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3"
          >
            <div className="text-sm font-bold text-[#1B365D]">Add Ticket Manually</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                placeholder="TaskId / Ticket ID (e.g. MCPL075)"
                value={manualTicket.linkedTicketId}
                onChange={(e) =>
                  setManualTicket((p) => ({ ...p, linkedTicketId: e.target.value }))
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
              <input
                placeholder="Project / System (e.g. HRIS)"
                value={manualTicket.projectSystem}
                onChange={(e) =>
                  setManualTicket((p) => ({ ...p, projectSystem: e.target.value }))
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
              <input
                required
                placeholder="Client Organization"
                value={manualTicket.clientOrganization}
                onChange={(e) =>
                  setManualTicket((p) => ({ ...p, clientOrganization: e.target.value }))
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
              <input
                placeholder="Client Representative"
                value={manualTicket.clientRepresentative}
                onChange={(e) =>
                  setManualTicket((p) => ({ ...p, clientRepresentative: e.target.value }))
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
              <input
                type="date"
                value={manualTicket.dateResolved}
                onChange={(e) =>
                  setManualTicket((p) => ({ ...p, dateResolved: e.target.value }))
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
              <input
                placeholder="Dev Assigned / Handled By"
                value={manualTicket.handledBy}
                onChange={(e) =>
                  setManualTicket((p) => ({ ...p, handledBy: e.target.value }))
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
              <input
                placeholder="Sheet Status (e.g. Deployed)"
                value={manualTicket.ticketStatus}
                onChange={(e) =>
                  setManualTicket((p) => ({ ...p, ticketStatus: e.target.value }))
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
              <input
                placeholder="Task / Issue Summary"
                value={manualTicket.issueSummary}
                onChange={(e) =>
                  setManualTicket((p) => ({ ...p, issueSummary: e.target.value }))
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowManualForm(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1B365D] px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                Save Ticket
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Queue Tabs + Tickets Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        {/* Queue Summary Tabs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-5">
          <button
            type="button"
            onClick={() => setActiveTab('pending_survey')}
            className={`rounded-xl border p-3.5 text-left transition-all ${
              activeTab === 'pending_survey'
                ? 'border-[#1B365D] bg-[#1B365D]/5 ring-1 ring-[#1B365D]'
                : 'border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-amber-700">
              <span>Pending for Survey</span>
              <Clock className="h-4 w-4" />
            </div>
            <div className="mt-1 text-2xl font-bold text-[#1B365D]">{counts.pendingSurvey}</div>
            <div className="text-[11px] text-slate-500">Deployed, awaiting feedback</div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className={`rounded-xl border p-3.5 text-left transition-all ${
              activeTab === 'completed'
                ? 'border-[#1B365D] bg-[#1B365D]/5 ring-1 ring-[#1B365D]'
                : 'border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="text-xs font-semibold text-emerald-700">Survey Completed</div>
            <div className="mt-1 text-2xl font-bold text-[#1B365D]">{counts.completed}</div>
            <div className="text-[11px] text-slate-500">Ready for PDF / DOCX export</div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('not_deployed')}
            className={`rounded-xl border p-3.5 text-left transition-all ${
              activeTab === 'not_deployed'
                ? 'border-[#1B365D] bg-[#1B365D]/5 ring-1 ring-[#1B365D]'
                : 'border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="text-xs font-semibold text-sky-700">In Progress / Open</div>
            <div className="mt-1 text-2xl font-bold text-[#1B365D]">{counts.notDeployed}</div>
            <div className="text-[11px] text-slate-500">For Deployment / Pending / Open</div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`rounded-xl border p-3.5 text-left transition-all ${
              activeTab === 'all'
                ? 'border-[#1B365D] bg-[#1B365D]/5 ring-1 ring-[#1B365D]'
                : 'border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="text-xs font-semibold text-slate-600">All Sheet Tickets</div>
            <div className="mt-1 text-2xl font-bold text-[#1B365D]">{counts.all}</div>
            <div className="text-[11px] text-slate-500">Total synced rows</div>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#1B365D]">
              {activeTab === 'pending_survey' && `Tickets Pending for Survey (${filteredTickets.length})`}
              {activeTab === 'completed' && `Survey Completed Tickets (${filteredTickets.length})`}
              {activeTab === 'not_deployed' && `In Progress / Not Yet Deployed (${filteredTickets.length})`}
              {activeTab === 'all' && `All Tickets (${filteredTickets.length})`}
            </h2>
            <p className="text-xs text-slate-500">
              Click <strong>Fill Survey</strong> to complete QMS-CS-006 or <strong>Link</strong> to copy a direct pre-filled URL for the client.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search TaskId, task, dev, client..."
                className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-sm focus:border-[#1B365D] focus:outline-hidden"
              />
            </div>
            <select
              value={sheetStatusFilter}
              onChange={(e) => setSheetStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="all">All Sheet Statuses</option>
              {uniqueSheetStatuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading tickets from Google Sheet...</div>
        ) : filteredTickets.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 py-12 text-center">
            <p className="text-sm font-medium text-slate-600">
              No tickets match this view.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try switching tabs above or clicking <strong>Sync Now</strong> to refresh from Google Sheets.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-3 py-2.5">Task ID</th>
                  <th className="px-3 py-2.5">Task / Issue Summary</th>
                  <th className="px-3 py-2.5">Client &amp; Project</th>
                  <th className="px-3 py-2.5">Dev / Raised</th>
                  <th className="px-3 py-2.5">Sheet Status</th>
                  <th className="px-3 py-2.5">Survey</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedTickets.map((t) => {
                  const matchedResponse =
                    responseByTicketId.get(t.id) ?? responseByTicketId.get(t.linkedTicketId);
                  const ready = isReadyForSurvey(t);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-3 align-top whitespace-nowrap">
                        <div className="font-bold text-[#1B365D]">{t.linkedTicketId}</div>
                        {t.daysPending && (
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {t.daysPending === 'Done' ? 'Done' : `Age: ${t.daysPending}d`}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top max-w-sm">
                        <div className="text-xs font-medium text-slate-800 line-clamp-3">
                          {t.issueSummary || '-'}
                        </div>
                        {t.actualResult && t.actualResult !== 'None' && (
                          <div className="mt-1 text-[11px] text-slate-500 line-clamp-2">
                            Result: {t.actualResult}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="text-xs font-semibold text-slate-800">
                          {t.clientOrganization || <span className="italic text-slate-400">Not set</span>}
                        </div>
                        {t.clientRepresentative && (
                          <div className="text-[11px] text-slate-500">{t.clientRepresentative}</div>
                        )}
                        <div className="mt-0.5 text-[11px] font-medium text-slate-600">
                          {t.projectSystem || '-'}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top text-xs whitespace-nowrap">
                        <div className="font-medium text-slate-700">{t.handledBy || '-'}</div>
                        {t.createdBy && (
                          <div className="text-[11px] text-slate-500">By: {t.createdBy}</div>
                        )}
                        <div className="text-[11px] text-slate-500">
                          Raised: {t.dateRaised || '-'}
                        </div>
                        {t.dateResolved && (
                          <div className="text-[11px] text-emerald-700">
                            Deployed: {t.dateResolved}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${sheetStatusBadgeClass(
                            t.ticketStatus || ''
                          )}`}
                        >
                          {t.ticketStatus || 'Unset'}
                        </span>
                      </td>
                      <td className="px-3 py-3 align-top whitespace-nowrap">
                        {matchedResponse ? (
                          <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            Completed
                          </span>
                        ) : ready ? (
                          <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            Pending Survey
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                            Not Deployed
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Link
                            to={`/survey/${encodeURIComponent(t.id)}`}
                            className="inline-flex items-center gap-1 rounded-md bg-[#1B365D] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#142947]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Fill Survey
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleCopySurveyLink(t.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            title="Copy direct survey link"
                          >
                            {copiedId === t.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <ClipboardCopy className="h-3 w-3" />
                                Link
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTicket(t)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            title="Edit client/project details for this ticket"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          {matchedResponse && (
                            <>
                              <a
                                href={api.getPdfExportUrl(matchedResponse.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-[#1B365D] hover:bg-slate-50"
                                title="Export PDF"
                              >
                                <Download className="h-3 w-3" />
                                PDF
                              </a>
                              <a
                                href={api.getDocxExportUrl(matchedResponse.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-[#1B365D] hover:bg-slate-50"
                                title="Export Word (.docx)"
                              >
                                <FileText className="h-3 w-3" />
                                DOCX
                              </a>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteTicket(t.id)}
                            className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Remove ticket"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filteredTickets.length > 0 && (
          <Pagination
            totalItems={filteredTickets.length}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
          />
        )}
      </section>

      {/* Edit Ticket Client/Project Modal */}
      {editingTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveTicketEdit}
            className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-[#1B365D]">
                Edit QMS Details — {editingTicket.linkedTicketId}
              </h3>
              <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                {editingTicket.issueSummary}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Project / System
                </label>
                <input
                  type="text"
                  value={editingTicket.projectSystem}
                  onChange={(e) =>
                    setEditingTicket((p) => (p ? { ...p, projectSystem: e.target.value } : p))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Client Organization
                </label>
                <input
                  type="text"
                  value={editingTicket.clientOrganization}
                  onChange={(e) =>
                    setEditingTicket((p) => (p ? { ...p, clientOrganization: e.target.value } : p))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Client Representative
                </label>
                <input
                  type="text"
                  value={editingTicket.clientRepresentative}
                  onChange={(e) =>
                    setEditingTicket((p) =>
                      p ? { ...p, clientRepresentative: e.target.value } : p
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Date Resolved
                </label>
                <input
                  type="date"
                  value={editingTicket.dateResolved}
                  onChange={(e) =>
                    setEditingTicket((p) => (p ? { ...p, dateResolved: e.target.value } : p))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Handled By (Dev Assigned)
                </label>
                <input
                  type="text"
                  value={editingTicket.handledBy}
                  onChange={(e) =>
                    setEditingTicket((p) => (p ? { ...p, handledBy: e.target.value } : p))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTicket(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1B365D] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

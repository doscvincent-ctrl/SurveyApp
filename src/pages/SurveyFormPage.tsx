import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileText,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  EVALUATION_CRITERIA,
  type AppSettings,
  type DocumentMetadata,
  type EvaluationKey,
  type EvaluationRating,
  type SurveyResponse,
  type TicketRecord,
  type TicketSummary,
} from '@shared/types';
import { api } from '../api';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { Pagination } from '../components/Pagination';

const EMPTY_EVALUATIONS = (): Record<EvaluationKey, EvaluationRating> => ({
  initialResponseSpeed: { rating: null, comments: '' },
  communicationClarity: { rating: null, comments: '' },
  resolutionAccuracy: { rating: null, comments: '' },
  resolutionTurnaround: { rating: null, comments: '' },
  overallSatisfaction: { rating: null, comments: '' },
});

const formatProjectSystem = (clientOrganization: string): string =>
  clientOrganization.trim() ? `${clientOrganization.trim()} - HRIS` : 'HRIS';

export function SurveyFormPage() {
  const { ticketId } = useParams<{ ticketId?: string }>();
  const navigate = useNavigate();

  // Client pending ticket list state (shown when no ticketId is selected)
  const [pendingTickets, setPendingTickets] = useState<TicketRecord[]>([]);
  const [totalReadyCount, setTotalReadyCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listRefreshing, setListRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [manualMode, setManualMode] = useState(false);

  // Active ticket / form state
  const [defaultMeta, setDefaultMeta] = useState<AppSettings['defaultMetadata'] | null>(null);
  const [activeTicket, setActiveTicket] = useState<TicketRecord | null>(null);
  const [existingResponseId, setExistingResponseId] = useState<string | null>(null);
  const [ticketLoading, setTicketLoading] = useState(false);

  const [metadata, setMetadata] = useState<DocumentMetadata>({
    documentId: 'QMS-CS-006',
    version: 'v1.0',
    projectSystem: '',
    linkedTicketId: '',
    preparedBy: '',
    approvedBy: '',
  });

  const [summary, setSummary] = useState<TicketSummary>({
    clientOrganization: '',
    clientRepresentative: '',
    issueSummary: '',
    ticketReference: '',
    dateResolved: new Date().toISOString().slice(0, 10),
    handledBy: '',
  });

  const [evaluations, setEvaluations] = useState<Record<EvaluationKey, EvaluationRating>>(
    EMPTY_EVALUATIONS
  );

  const [isResolvedConfirmed, setIsResolvedConfirmed] = useState<'yes' | 'no' | null>(null);
  const [openComments, setOpenComments] = useState('');
  const [clientName, setClientName] = useState('');
  const [signatureDate, setSignatureDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<SurveyResponse | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const applyTicketToForm = (
    ticket: TicketRecord | null,
    metaDefaults: AppSettings['defaultMetadata'] | null
  ) => {
    const clientOrganization =
      ticket?.clientOrganization || metaDefaults?.defaultClientOrganization || '';

    setMetadata({
      documentId: metaDefaults?.documentId || 'QMS-CS-006',
      version: metaDefaults?.version || 'v1.0',
      preparedBy: metaDefaults?.preparedBy || '',
      approvedBy: metaDefaults?.approvedBy || '',
      projectSystem: formatProjectSystem(clientOrganization),
      linkedTicketId: ticket?.linkedTicketId || '',
    });
    setSummary({
      clientOrganization,
      clientRepresentative: ticket?.clientRepresentative || '',
      issueSummary: ticket?.issueSummary || '',
      ticketReference: ticket?.ticketReference || '',
      dateResolved: ticket?.dateResolved || new Date().toISOString().slice(0, 10),
      handledBy: ticket?.handledBy || '',
    });
    setEvaluations(EMPTY_EVALUATIONS());
    setIsResolvedConfirmed(null);
    setOpenComments('');
    setClientName('');
    setSignatureDate(new Date().toISOString().slice(0, 10));
    setSubmittedRecord(null);
    setError(null);
  };

  const loadPendingList = async (refresh = false) => {
    if (refresh) {
      setListRefreshing(true);
    } else {
      setListLoading(true);
    }
    setError(null);
    try {
      const res = await api.getPendingSurveyTickets(refresh);
      setPendingTickets(res.pendingTickets);
      setTotalReadyCount(res.totalReadyCount);
      setCompletedCount(res.completedCount);
      setDefaultMeta(res.defaultMetadata);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setListLoading(false);
      setListRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;

    if (!ticketId) {
      setActiveTicket(null);
      setExistingResponseId(null);
      void loadPendingList(false);
      return () => {
        active = false;
      };
    }

    setManualMode(false);
    setTicketLoading(true);
    setError(null);
    api
      .getSurveyTicket(ticketId)
      .then((res) => {
        if (!active) return;
        setDefaultMeta(res.defaultMetadata);
        setActiveTicket(res.ticket);
        setExistingResponseId(res.alreadySubmitted ? res.existingResponseId : null);
        applyTicketToForm(res.ticket, res.defaultMetadata);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setTicketLoading(false);
      });

    return () => {
      active = false;
    };
  }, [ticketId]);

  const filteredPending = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pendingTickets;
    return pendingTickets.filter((t) =>
      [
        t.linkedTicketId,
        t.issueSummary,
        t.handledBy,
        t.projectSystem,
        t.clientOrganization,
        t.dateRaised,
        t.createdBy,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [pendingTickets, search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  const paginatedPending = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredPending.slice(start, start + pageSize);
  }, [filteredPending, currentPage, pageSize]);

  const handleOpenManualForm = () => {
    setManualMode(true);
    setActiveTicket(null);
    setExistingResponseId(null);
    applyTicketToForm(null, defaultMeta);
  };

  const handleBackToPendingList = () => {
    setManualMode(false);
    setSubmittedRecord(null);
    setError(null);
    if (ticketId) {
      navigate('/survey');
    } else {
      void loadPendingList(false);
    }
  };

  const handleRatingChange = (key: EvaluationKey, rating: 1 | 2 | 3 | 4 | 5) => {
    setEvaluations((prev) => ({
      ...prev,
      [key]: { ...prev[key], rating },
    }));
  };

  const handleCommentChange = (key: EvaluationKey, comments: string) => {
    setEvaluations((prev) => ({
      ...prev,
      [key]: { ...prev[key], comments },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const saved = await api.submitResponse({
        ticketId: activeTicket?.id || metadata.linkedTicketId || summary.ticketReference,
        metadata,
        summary,
        evaluations,
        openFeedback: {
          isResolvedConfirmed,
          comments: openComments,
          clientName,
          signatureDate,
        },
      });
      setSubmittedRecord(saved);
      setPendingTickets((prev) =>
        prev.filter((t) => t.id !== activeTicket?.id && t.linkedTicketId !== metadata.linkedTicketId)
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedRecord(null);
    setEvaluations(EMPTY_EVALUATIONS());
    setIsResolvedConfirmed(null);
    setOpenComments('');
    setClientName('');
    setSignatureDate(new Date().toISOString().slice(0, 10));
    setError(null);
  };

  // 1. CLIENT LANDING VIEW: Pending Tickets List for Review / Survey
  if (!ticketId && !manualMode) {
    return (
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Intro + Stats Card */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-[#1B365D]">
                Tickets Pending for Your Review &amp; Survey
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Please select a resolved ticket below to review the resolution details and complete our 2-minute ISO 9001 satisfaction survey.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                {pendingTickets.length} Pending
              </div>
              {totalReadyCount > 0 && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  {completedCount} Reviewed
                </div>
              )}
              <button
                type="button"
                onClick={() => void loadPendingList(true)}
                disabled={listRefreshing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${listRefreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by ticket ID (e.g. MCPL001), issue description, or team member..."
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-[#1B365D] focus:outline-hidden"
              />
            </div>
            <button
              type="button"
              onClick={handleOpenManualForm}
              className="text-xs font-semibold text-[#1B365D] hover:underline"
            >
              Submit feedback without selecting a ticket &rarr;
            </button>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Clickable Pending Tickets List */}
        {listLoading ? (
          <div className="rounded-xl border border-slate-200 bg-white py-14 text-center text-sm text-slate-500">
            Loading pending tickets for review...
          </div>
        ) : filteredPending.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-xs">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <h2 className="mt-3 text-base font-bold text-[#1B365D]">
              {pendingTickets.length === 0
                ? 'All Deployed Tickets Have Been Surveyed!'
                : 'No Matching Pending Tickets'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {pendingTickets.length === 0
                ? 'Thank you for completing your reviews. There are currently no tickets awaiting feedback.'
                : 'Try clearing your search filter or refreshing the ticket list.'}
            </p>
            <button
              type="button"
              onClick={handleOpenManualForm}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142947]"
            >
              Open Blank Survey Form
            </button>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {paginatedPending.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => navigate(`/survey/${encodeURIComponent(t.id)}`)}
                className="group w-full rounded-xl border border-slate-200 bg-white p-4 sm:p-5 text-left shadow-xs transition-all hover:border-[#1B365D] hover:shadow-md focus:outline-hidden focus:ring-2 focus:ring-[#1B365D]/30"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#1B365D] px-2.5 py-0.5 text-xs font-bold text-white">
                        {t.linkedTicketId}
                      </span>
                      {t.ticketStatus && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          {t.ticketStatus}
                        </span>
                      )}
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        Pending Survey
                      </span>
                      {t.projectSystem && (
                        <span className="text-xs font-medium text-slate-500">
                          {t.projectSystem}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 group-hover:text-[#1B365D]">
                      {t.issueSummary || 'Support Ticket Resolution'}
                    </h3>

                    {t.actualResult && t.actualResult !== 'None' && (
                      <p className="text-xs text-slate-600 line-clamp-2">
                        <span className="font-semibold text-slate-700">Resolution Note:</span>{' '}
                        {t.actualResult}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-500">
                      {t.handledBy && (
                        <span>
                          <strong>Handled By:</strong> {t.handledBy}
                        </span>
                      )}
                      {t.dateRaised && (
                        <span>
                          <strong>Date Raised:</strong> {t.dateRaised}
                        </span>
                      )}
                      {t.clientOrganization && (
                        <span>
                          <strong>Client:</strong> {t.clientOrganization}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-4 py-2.5 text-xs font-bold text-white transition-transform group-hover:translate-x-0.5 group-hover:bg-[#142947]">
                      Start Survey
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </button>
            ))}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-5 pb-4 shadow-xs">
              <Pagination
                totalItems={filteredPending.length}
                currentPage={currentPage}
                pageSize={pageSize}
                pageSizeOptions={[10, 20, 50, 100]}
                onPageChange={(page) => {
                  setCurrentPage(page);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setCurrentPage(1);
                }}
              />
            </div>
          </>
        )}
      </div>
    );
  }

  // 2. ACTIVE SURVEY FORM VIEW (after clicking a ticket, or manual blank form)
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Top Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBackToPendingList}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Pending Tickets
          </button>
          {activeTicket && (
            <div className="text-xs sm:text-sm font-bold text-[#1B365D]">
              Reviewing Ticket: {activeTicket.linkedTicketId}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Ratings
        </button>
      </div>

      {ticketLoading && (
        <div className="rounded-xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
          Loading ticket details...
        </div>
      )}

      {existingResponseId && !submittedRecord && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong>Already Surveyed:</strong> A response has already been submitted for{' '}
            <strong>{activeTicket?.linkedTicketId}</strong>. You can export it below or return to other pending tickets.
          </div>
          <div className="flex items-center gap-2">
            <a
              href={api.getPdfExportUrl(existingResponseId)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              PDF
            </a>
            <a
              href={api.getDocxExportUrl(existingResponseId)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1B365D] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B365D]"
            >
              <FileText className="h-3.5 w-3.5" />
              Word (.docx)
            </a>
          </div>
        </div>
      )}

      {/* Submission Confirmation Banner */}
      {submittedRecord && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-emerald-900">
                  Thank You! Survey Response Recorded.
                </h2>
                <p className="text-sm text-emerald-800">
                  Saved for <strong>{submittedRecord.summary.clientOrganization}</strong> (
                  {submittedRecord.metadata.linkedTicketId || submittedRecord.summary.ticketReference || 'Survey'}).
                  You may download a copy of your signed survey or continue reviewing pending tickets.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Eye className="h-4 w-4" />
                Preview
              </button>
              <a
                href={api.getPdfExportUrl(submittedRecord.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#142947]"
              >
                <Download className="h-4 w-4" />
                Download PDF
              </a>
              <a
                href={api.getDocxExportUrl(submittedRecord.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B365D] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B365D] hover:bg-slate-50"
              >
                <FileText className="h-4 w-4" />
                Download Word (.docx)
              </a>
              <button
                type="button"
                onClick={handleBackToPendingList}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Next Pending Ticket
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Template-faithful Form Document */}
      {!ticketLoading && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 sm:p-9 shadow-sm"
        >
          {/* Header Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-[#1B365D] px-5 py-4 text-white">
            <div className="text-base sm:text-lg font-bold tracking-wide leading-snug max-w-lg">
              CLIENT ISSUE RESOLUTION REVIEW &amp; SATISFACTION SURVEY
            </div>
            <div className="text-right text-xs text-slate-200 leading-relaxed">
              <div>ISO 9001 / 27001 QMS</div>
              <div>ISO 9001 Customer Feedback</div>
            </div>
          </div>

          {/* Metadata Grid */}
          <div className="mt-4 overflow-hidden border border-slate-300 text-xs sm:text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-4 bg-[#F4F6F9]">
              <div className="border-b sm:border-r border-slate-300 px-3 py-2 font-bold">Document ID:</div>
              <div className="border-b sm:border-r border-slate-300 px-2 py-1.5">
                <input
                  type="text"
                  value={metadata.documentId}
                  onChange={(e) => setMetadata((m) => ({ ...m, documentId: e.target.value }))}
                  className="w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 hover:border-slate-300 focus:border-[#1B365D] focus:bg-white focus:outline-hidden"
                />
              </div>
              <div className="border-b sm:border-r border-slate-300 px-3 py-2 font-bold">Version:</div>
              <div className="border-b border-slate-300 px-2 py-1.5">
                <input
                  type="text"
                  value={metadata.version}
                  onChange={(e) => setMetadata((m) => ({ ...m, version: e.target.value }))}
                  className="w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 hover:border-slate-300 focus:border-[#1B365D] focus:bg-white focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 bg-white">
              <div className="border-b sm:border-r border-slate-300 px-3 py-2 font-bold">Project / System:</div>
              <div className="border-b sm:border-r border-slate-300 px-2 py-1.5">
                <input
                  type="text"
                  placeholder="[Project Code & Name]"
                  value={metadata.projectSystem}
                  onChange={(e) => setMetadata((m) => ({ ...m, projectSystem: e.target.value }))}
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-sm focus:border-[#1B365D] focus:outline-hidden"
                />
              </div>
              <div className="border-b sm:border-r border-slate-300 px-3 py-2 font-bold">Linked Ticket ID:</div>
              <div className="border-b border-slate-300 px-2 py-1.5">
                <input
                  type="text"
                  placeholder="[TICKET-XXXX]"
                  value={metadata.linkedTicketId}
                  onChange={(e) => setMetadata((m) => ({ ...m, linkedTicketId: e.target.value }))}
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-sm focus:border-[#1B365D] focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 bg-[#F4F6F9]">
              <div className="border-b sm:border-b-0 sm:border-r border-slate-300 px-3 py-2 font-bold">Prepared By:</div>
              <div className="border-b sm:border-b-0 sm:border-r border-slate-300 px-2 py-1.5">
                <input
                  type="text"
                  placeholder="[Author Name / Role]"
                  value={metadata.preparedBy}
                  onChange={(e) => setMetadata((m) => ({ ...m, preparedBy: e.target.value }))}
                  className="w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 hover:border-slate-300 focus:border-[#1B365D] focus:bg-white focus:outline-hidden"
                />
              </div>
              <div className="border-b sm:border-b-0 sm:border-r border-slate-300 px-3 py-2 font-bold">Approved By:</div>
              <div className="px-2 py-1.5">
                <input
                  type="text"
                  placeholder="[Director / QA Lead]"
                  value={metadata.approvedBy}
                  onChange={(e) => setMetadata((m) => ({ ...m, approvedBy: e.target.value }))}
                  className="w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 hover:border-slate-300 focus:border-[#1B365D] focus:bg-white focus:outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* Intro Text */}
          <p className="mt-5 text-sm leading-relaxed text-slate-700">
            Thank you for partnering with us. In line with our ISO 9001 Quality Management commitment, please take 2 minutes to evaluate how our team handled and resolved your recent support request.
          </p>

          {/* Section 1: Ticket & Resolution Summary */}
          <h2 className="mt-6 border-b-2 border-[#1B365D] pb-1 text-base font-bold text-[#1B365D]">
            1. Ticket &amp; Resolution Summary
          </h2>
          <div className="mt-2.5 overflow-hidden border border-slate-300 text-sm">
            <div className="hidden sm:grid sm:grid-cols-12 bg-[#475A6B] text-white font-semibold text-xs">
              <div className="col-span-3 border-r border-slate-300/40 px-3 py-2">Field</div>
              <div className="col-span-3 border-r border-slate-300/40 px-3 py-2">Details</div>
              <div className="col-span-2 border-r border-slate-300/40 px-3 py-2">Field</div>
              <div className="col-span-4 px-3 py-2">Details</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 bg-white border-b border-slate-300">
              <div className="sm:col-span-3 sm:border-r border-slate-300 px-3 py-2 font-medium text-slate-700">
                Client Organization: <span className="text-red-500">*</span>
              </div>
              <div className="sm:col-span-3 sm:border-r border-slate-300 px-2 py-1.5">
                <input
                  required
                  type="text"
                  placeholder="[Client Company Name]"
                  value={summary.clientOrganization}
                  onChange={(e) => {
                    const clientOrganization = e.target.value;
                    setSummary((s) => ({ ...s, clientOrganization }));
                    setMetadata((m) => ({
                      ...m,
                      projectSystem: formatProjectSystem(clientOrganization),
                    }));
                  }}
                  className="w-full rounded border border-slate-200 px-2 py-1 text-sm focus:border-[#1B365D] focus:outline-hidden"
                />
              </div>
              <div className="sm:col-span-2 sm:border-r border-slate-300 px-3 py-2 font-medium text-slate-700">
                Ticket Reference:
              </div>
              <div className="sm:col-span-4 px-2 py-1.5">
                <input
                  type="text"
                  placeholder="[TKT-XXXX]"
                  value={summary.ticketReference}
                  onChange={(e) => setSummary((s) => ({ ...s, ticketReference: e.target.value }))}
                  className="w-full rounded border border-slate-200 px-2 py-1 text-sm focus:border-[#1B365D] focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 bg-[#F4F6F9] border-b border-slate-300">
              <div className="sm:col-span-3 sm:border-r border-slate-300 px-3 py-2 font-medium text-slate-700">
                Client Representative:
              </div>
              <div className="sm:col-span-3 sm:border-r border-slate-300 px-2 py-1.5">
                <input
                  type="text"
                  placeholder="[Contact Person & Title]"
                  value={summary.clientRepresentative}
                  onChange={(e) => setSummary((s) => ({ ...s, clientRepresentative: e.target.value }))}
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-sm focus:border-[#1B365D] focus:outline-hidden"
                />
              </div>
              <div className="sm:col-span-2 sm:border-r border-slate-300 px-3 py-2 font-medium text-slate-700">
                Date Resolved:
              </div>
              <div className="sm:col-span-4 px-2 py-1.5">
                <input
                  type="date"
                  value={summary.dateResolved}
                  onChange={(e) => setSummary((s) => ({ ...s, dateResolved: e.target.value }))}
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-sm focus:border-[#1B365D] focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 bg-white">
              <div className="sm:col-span-3 sm:border-r border-slate-300 px-3 py-2 font-medium text-slate-700">
                Issue / Request Summary:
              </div>
              <div className="sm:col-span-3 sm:border-r border-slate-300 px-2 py-1.5">
                <textarea
                  rows={2}
                  placeholder="[Brief description of the issue raised and resolved]"
                  value={summary.issueSummary}
                  onChange={(e) => setSummary((s) => ({ ...s, issueSummary: e.target.value }))}
                  className="w-full rounded border border-slate-200 px-2 py-1 text-sm focus:border-[#1B365D] focus:outline-hidden"
                />
              </div>
              <div className="sm:col-span-2 sm:border-r border-slate-300 px-3 py-2 font-medium text-slate-700">
                Handled By:
              </div>
              <div className="sm:col-span-4 px-2 py-1.5">
                <input
                  type="text"
                  placeholder="[Support / Dev Team]"
                  value={summary.handledBy}
                  onChange={(e) => setSummary((s) => ({ ...s, handledBy: e.target.value }))}
                  className="w-full rounded border border-slate-200 px-2 py-1 text-sm focus:border-[#1B365D] focus:outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Service & Resolution Evaluation */}
          <h2 className="mt-7 border-b-2 border-[#1B365D] pb-1 text-base font-bold text-[#1B365D]">
            2. Service &amp; Resolution Evaluation (1 = Poor, 5 = Excellent)
          </h2>
          <div className="mt-2.5 overflow-hidden border border-slate-300 text-sm">
            <div className="hidden md:grid md:grid-cols-12 bg-[#475A6B] text-white font-semibold text-xs">
              <div className="col-span-5 border-r border-slate-300/40 px-3 py-2">Evaluation Criteria</div>
              <div className="col-span-3 border-r border-slate-300/40 px-3 py-2">Rating (Check One)</div>
              <div className="col-span-4 px-3 py-2">Comments (Optional)</div>
            </div>

            {EVALUATION_CRITERIA.map((criterion, idx) => {
              const entry = evaluations[criterion.key];
              return (
                <div
                  key={criterion.key}
                  className={`grid grid-cols-1 md:grid-cols-12 border-t border-slate-300 first:border-t-0 ${
                    idx % 2 === 1 ? 'bg-[#F4F6F9]' : 'bg-white'
                  }`}
                >
                  <div className="md:col-span-5 md:border-r border-slate-300 px-3 py-3">
                    <div className="font-bold text-slate-900">{criterion.title}</div>
                    <div className="mt-0.5 text-xs text-slate-600">{criterion.description}</div>
                  </div>

                  <div className="md:col-span-3 md:border-r border-slate-300 px-3 py-3 flex items-start">
                    <div className="flex flex-wrap items-center gap-2">
                      {([1, 2, 3, 4, 5] as const).map((n) => {
                        const active = entry.rating === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() => handleRatingChange(criterion.key, n)}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-xs'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-[#1B365D]'
                            }`}
                            aria-pressed={active}
                          >
                            <span
                              className={`inline-flex h-3.5 w-3.5 items-center justify-center border text-[10px] ${
                                active ? 'border-white bg-white text-[#1B365D]' : 'border-slate-400'
                              }`}
                            >
                              {active ? '✓' : ''}
                            </span>
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="md:col-span-4 px-2.5 py-2">
                    <textarea
                      rows={2}
                      placeholder="Optional comments..."
                      value={entry.comments}
                      onChange={(e) => handleCommentChange(criterion.key, e.target.value)}
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#1B365D] focus:outline-hidden"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Section 3: Open Feedback & Client Sign-Off */}
          <h2 className="mt-7 border-b-2 border-[#1B365D] pb-1 text-base font-bold text-[#1B365D]">
            3. Open Feedback &amp; Client Sign-Off
          </h2>
          <div className="mt-2.5 overflow-hidden border border-slate-300 text-sm">
            <div className="hidden sm:grid sm:grid-cols-12 bg-[#475A6B] text-white font-semibold text-xs">
              <div className="col-span-5 border-r border-slate-300/40 px-3 py-2">Question</div>
              <div className="col-span-7 px-3 py-2">Client Response</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 bg-white border-b border-slate-300">
              <div className="sm:col-span-5 sm:border-r border-slate-300 px-3 py-3 font-bold text-slate-900">
                Is the issue confirmed fully resolved on your end? <span className="text-red-500">*</span>
              </div>
              <div className="sm:col-span-7 px-3 py-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsResolvedConfirmed('yes')}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isResolvedConfirmed === 'yes'
                      ? 'border-[#1B365D] bg-[#1B365D] text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-[#1B365D]'
                  }`}
                >
                  <span
                    className={`inline-flex h-3.5 w-3.5 items-center justify-center border text-[10px] ${
                      isResolvedConfirmed === 'yes'
                        ? 'border-white bg-white text-[#1B365D]'
                        : 'border-slate-400'
                    }`}
                  >
                    {isResolvedConfirmed === 'yes' ? '✓' : ''}
                  </span>
                  Yes, close the ticket
                </button>
                <button
                  type="button"
                  onClick={() => setIsResolvedConfirmed('no')}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isResolvedConfirmed === 'no'
                      ? 'border-[#1B365D] bg-[#1B365D] text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-[#1B365D]'
                  }`}
                >
                  <span
                    className={`inline-flex h-3.5 w-3.5 items-center justify-center border text-[10px] ${
                      isResolvedConfirmed === 'no'
                        ? 'border-white bg-white text-[#1B365D]'
                        : 'border-slate-400'
                    }`}
                  >
                    {isResolvedConfirmed === 'no' ? '✓' : ''}
                  </span>
                  No, follow-up still required
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 bg-[#F4F6F9] border-b border-slate-300">
              <div className="sm:col-span-5 sm:border-r border-slate-300 px-3 py-3 font-bold text-slate-900">
                What did we do well, or how can we improve?
              </div>
              <div className="sm:col-span-7 px-3 py-2.5">
                <textarea
                  rows={3}
                  placeholder="Share any highlights, feedback, or suggestions..."
                  value={openComments}
                  onChange={(e) => setOpenComments(e.target.value)}
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-2 text-sm focus:border-[#1B365D] focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 bg-white">
              <div className="sm:col-span-5 sm:border-r border-slate-300 px-3 py-3 font-bold text-slate-900">
                Client Signature &amp; Date: <span className="text-red-500">*</span>
              </div>
              <div className="sm:col-span-7 px-3 py-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Name (Typed Sign-Off)
                    </label>
                    <input
                      required
                      type="text"
                      placeholder="Full Name"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm focus:border-[#1B365D] focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Date
                    </label>
                    <input
                      required
                      type="date"
                      value={signatureDate}
                      onChange={(e) => setSignatureDate(e.target.value)}
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm focus:border-[#1B365D] focus:outline-hidden"
                    />
                  </div>
                </div>
                <div className="text-xs text-slate-500">
                  Exported Signature Preview:{' '}
                  <span className="italic font-medium text-[#1B365D]">
                    {clientName.trim() ? `/s/ ${clientName.trim()}` : '(enter name above)'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Submit Footer */}
          <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#1B365D] px-6 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[#142947] disabled:opacity-60"
            >
              {submitting ? 'Submitting Survey...' : 'Submit Survey Response'}
            </button>
          </div>
        </form>
      )}

      <DocumentPreviewModal
        response={previewOpen ? submittedRecord : null}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}

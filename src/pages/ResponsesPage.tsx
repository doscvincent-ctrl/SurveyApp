import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EVALUATION_CRITERIA, type SurveyResponse } from '@shared/types';
import { api } from '../api';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { Pagination } from '../components/Pagination';

function getAverageRating(r: SurveyResponse): string {
  const vals = EVALUATION_CRITERIA.map((c) => r.evaluations[c.key]?.rating).filter(
    (v): v is 1 | 2 | 3 | 4 | 5 => typeof v === 'number'
  );
  if (vals.length === 0) return '-';
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return avg.toFixed(1);
}

export function ResponsesPage() {
  const [responses, setResponses] = useState<SurveyResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [previewTarget, setPreviewTarget] = useState<SurveyResponse | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getResponses()
      .then((res) => {
        if (active) setResponses(res.responses);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return responses;
    return responses.filter((r) =>
      [
        r.metadata.linkedTicketId,
        r.summary.ticketReference,
        r.summary.clientOrganization,
        r.summary.clientRepresentative,
        r.openFeedback.clientName,
        r.metadata.projectSystem,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [responses, search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const handleDelete = async (id: string) => {
    await api.deleteResponse(id);
    setResponses((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h1 className="text-lg font-bold text-[#1B365D]">
            Submitted Survey Responses ({filtered.length})
          </h1>
          <p className="text-sm text-slate-600">
            Preview or export any response in the exact QMS-CS-006 PDF or Word (.docx) template format.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search responses..."
              className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-sm focus:border-[#1B365D] focus:outline-hidden"
            />
          </div>
          {responses.length > 0 && (
            <a
              href={api.getCsvExportUrl()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Export Summary CSV
            </a>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading responses...</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 py-12 text-center">
            <p className="text-sm font-medium text-slate-600">
              No survey responses submitted yet.
            </p>
            <Link
              to="/survey"
              className="mt-3 inline-flex items-center rounded-lg bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142947]"
            >
              Open Survey Form
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-3 py-2.5">Ticket / Doc</th>
                  <th className="px-3 py-2.5">Client</th>
                  <th className="px-3 py-2.5">Avg Rating</th>
                  <th className="px-3 py-2.5">Resolution</th>
                  <th className="px-3 py-2.5">Signed By</th>
                  <th className="px-3 py-2.5 text-right">Export File</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-3 align-top">
                      <div className="font-bold text-[#1B365D]">
                        {r.metadata.linkedTicketId || r.summary.ticketReference || 'Manual'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {r.metadata.documentId} {r.metadata.version}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="font-semibold text-slate-800">
                        {r.summary.clientOrganization}
                      </div>
                      <div className="text-xs text-slate-500">
                        {r.metadata.projectSystem || '-'}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-[#1B365D]">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {getAverageRating(r)} / 5
                      </span>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Overall: {r.evaluations.overallSatisfaction?.rating ?? '-'}/5
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      {r.openFeedback.isResolvedConfirmed === 'yes' ? (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          Close Ticket
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                          Follow-up Required
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top text-xs">
                      <div className="font-semibold text-slate-700">
                        {r.openFeedback.clientName}
                      </div>
                      <div className="text-slate-500">{r.openFeedback.signatureDate}</div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewTarget(r)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </button>
                        <a
                          href={api.getPdfExportUrl(r.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#1B365D] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#142947]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </a>
                        <a
                          href={api.getDocxExportUrl(r.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#1B365D] bg-white px-2.5 py-1 text-xs font-semibold text-[#1B365D] hover:bg-slate-50"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Word (.docx)
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDelete(r.id)}
                          className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete response"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filtered.length > 0 && (
          <Pagination
            totalItems={filtered.length}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
          />
        )}
      </div>

      <DocumentPreviewModal
        response={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
    </div>
  );
}

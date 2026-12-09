import { Download, FileText, X } from 'lucide-react';
import { EVALUATION_CRITERIA, type SurveyResponse } from '@shared/types';
import { api } from '../api';

interface DocumentPreviewModalProps {
  response: SurveyResponse | null;
  onClose: () => void;
}

export function DocumentPreviewModal({ response, onClose }: DocumentPreviewModalProps) {
  if (!response) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        {/* Modal Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div>
            <h2 className="text-sm font-bold text-[#1B365D]">
              Formatted Document Preview — {response.metadata.documentId} ({response.metadata.linkedTicketId || response.summary.ticketReference || 'Survey'})
            </h2>
            <p className="text-xs text-slate-500">
              Submitted {new Date(response.submittedAt).toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={api.getPdfExportUrl(response.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142947]"
            >
              <Download className="h-3.5 w-3.5" />
              Export PDF
            </a>
            <a
              href={api.getDocxExportUrl(response.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <FileText className="h-3.5 w-3.5 text-[#1B365D]" />
              Export Word (.docx)
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-700"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Document Body */}
        <div className="overflow-y-auto bg-slate-200/70 p-6">
          <div className="mx-auto max-w-[760px] bg-white p-8 shadow-md text-[13px] text-slate-800">
            {/* Header Banner */}
            <div className="flex items-center justify-between bg-[#1B365D] px-5 py-4 text-white">
              <div className="font-bold text-base tracking-wide leading-snug max-w-[68%]">
                CLIENT ISSUE RESOLUTION REVIEW &amp; SATISFACTION SURVEY
              </div>
              <div className="text-right text-[11px] text-slate-200 leading-relaxed">
                <div>ISO 9001 / 27001 QMS</div>
                <div>ISO 9001 Customer Feedback</div>
              </div>
            </div>

            {/* Metadata Grid */}
            <table className="mt-4 w-full border-collapse border border-slate-300 text-xs">
              <tbody>
                <tr className="bg-[#F4F6F9]">
                  <td className="w-[20%] border border-slate-300 px-2.5 py-1.5 font-bold">Document ID:</td>
                  <td className="w-[30%] border border-slate-300 px-2.5 py-1.5">{response.metadata.documentId}</td>
                  <td className="w-[20%] border border-slate-300 px-2.5 py-1.5 font-bold">Version:</td>
                  <td className="w-[30%] border border-slate-300 px-2.5 py-1.5">{response.metadata.version}</td>
                </tr>
                <tr className="bg-white">
                  <td className="border border-slate-300 px-2.5 py-1.5 font-bold">Project / System:</td>
                  <td className="border border-slate-300 px-2.5 py-1.5">{response.metadata.projectSystem || '-'}</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-bold">Linked Ticket ID:</td>
                  <td className="border border-slate-300 px-2.5 py-1.5">{response.metadata.linkedTicketId || '-'}</td>
                </tr>
                <tr className="bg-[#F4F6F9]">
                  <td className="border border-slate-300 px-2.5 py-1.5 font-bold">Prepared By:</td>
                  <td className="border border-slate-300 px-2.5 py-1.5">{response.metadata.preparedBy || '-'}</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-bold">Approved By:</td>
                  <td className="border border-slate-300 px-2.5 py-1.5">{response.metadata.approvedBy || '-'}</td>
                </tr>
              </tbody>
            </table>

            {/* Intro */}
            <p className="mt-4 text-xs leading-relaxed text-slate-700">
              Thank you for partnering with us. In line with our ISO 9001 Quality Management commitment, please take 2 minutes to evaluate how our team handled and resolved your recent support request.
            </p>

            {/* Section 1 */}
            <h3 className="mt-5 border-b border-[#1B365D] pb-1 text-sm font-bold text-[#1B365D]">
              1. Ticket &amp; Resolution Summary
            </h3>
            <table className="mt-2 w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-[#475A6B] text-white text-left">
                  <th className="w-[22%] border border-slate-300 px-2.5 py-1.5 font-semibold">Field</th>
                  <th className="w-[28%] border border-slate-300 px-2.5 py-1.5 font-semibold">Details</th>
                  <th className="w-[20%] border border-slate-300 px-2.5 py-1.5 font-semibold">Field</th>
                  <th className="w-[30%] border border-slate-300 px-2.5 py-1.5 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-white">
                  <td className="border border-slate-300 px-2.5 py-2">Client Organization:</td>
                  <td className="border border-slate-300 px-2.5 py-2">{response.summary.clientOrganization || '-'}</td>
                  <td className="border border-slate-300 px-2.5 py-2">Ticket Reference:</td>
                  <td className="border border-slate-300 px-2.5 py-2">{response.summary.ticketReference || '-'}</td>
                </tr>
                <tr className="bg-[#F4F6F9]">
                  <td className="border border-slate-300 px-2.5 py-2">Client Representative:</td>
                  <td className="border border-slate-300 px-2.5 py-2">{response.summary.clientRepresentative || '-'}</td>
                  <td className="border border-slate-300 px-2.5 py-2">Date Resolved:</td>
                  <td className="border border-slate-300 px-2.5 py-2">{response.summary.dateResolved || '-'}</td>
                </tr>
                <tr className="bg-white">
                  <td className="border border-slate-300 px-2.5 py-2">Issue / Request Summary:</td>
                  <td className="border border-slate-300 px-2.5 py-2">{response.summary.issueSummary || '-'}</td>
                  <td className="border border-slate-300 px-2.5 py-2">Handled By:</td>
                  <td className="border border-slate-300 px-2.5 py-2">{response.summary.handledBy || '-'}</td>
                </tr>
              </tbody>
            </table>

            {/* Section 2 */}
            <h3 className="mt-5 border-b border-[#1B365D] pb-1 text-sm font-bold text-[#1B365D]">
              2. Service &amp; Resolution Evaluation (1 = Poor, 5 = Excellent)
            </h3>
            <table className="mt-2 w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-[#475A6B] text-white text-left">
                  <th className="w-[36%] border border-slate-300 px-2.5 py-1.5 font-semibold">Evaluation Criteria</th>
                  <th className="w-[29%] border border-slate-300 px-2.5 py-1.5 font-semibold">Rating (Check One)</th>
                  <th className="w-[35%] border border-slate-300 px-2.5 py-1.5 font-semibold">Comments (Optional)</th>
                </tr>
              </thead>
              <tbody>
                {EVALUATION_CRITERIA.map((criterion, idx) => {
                  const ev = response.evaluations[criterion.key];
                  return (
                    <tr key={criterion.key} className={idx % 2 === 1 ? 'bg-[#F4F6F9]' : 'bg-white'}>
                      <td className="border border-slate-300 px-2.5 py-2 align-top">
                        <div className="font-bold text-slate-900">{criterion.title}</div>
                        <div className="mt-0.5 text-[11px] text-slate-600">{criterion.description}</div>
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 align-top">
                        <div className="flex items-center gap-2.5">
                          {[1, 2, 3, 4, 5].map((n) => {
                            const checked = ev?.rating === n;
                            return (
                              <span
                                key={n}
                                className={`inline-flex items-center gap-1 ${
                                  checked ? 'font-bold text-[#1B365D]' : 'text-slate-600'
                                }`}
                              >
                                <span
                                  className={`inline-flex h-3.5 w-3.5 items-center justify-center border text-[10px] leading-none ${
                                    checked
                                      ? 'border-[#1B365D] bg-[#1B365D] text-white'
                                      : 'border-slate-400 bg-white'
                                  }`}
                                >
                                  {checked ? '✓' : ''}
                                </span>
                                {n}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 align-top whitespace-pre-wrap">
                        {ev?.comments || ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Section 3 */}
            <h3 className="mt-5 border-b border-[#1B365D] pb-1 text-sm font-bold text-[#1B365D]">
              3. Open Feedback &amp; Client Sign-Off
            </h3>
            <table className="mt-2 w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-[#475A6B] text-white text-left">
                  <th className="w-[43%] border border-slate-300 px-2.5 py-1.5 font-semibold">Question</th>
                  <th className="w-[57%] border border-slate-300 px-2.5 py-1.5 font-semibold">Client Response</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-white">
                  <td className="border border-slate-300 px-2.5 py-2 font-bold">
                    Is the issue confirmed fully resolved on your end?
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`inline-flex h-3.5 w-3.5 items-center justify-center border text-[10px] ${
                            response.openFeedback.isResolvedConfirmed === 'yes'
                              ? 'border-[#1B365D] bg-[#1B365D] text-white'
                              : 'border-slate-400 bg-white'
                          }`}
                        >
                          {response.openFeedback.isResolvedConfirmed === 'yes' ? '✓' : ''}
                        </span>
                        Yes, close the ticket
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`inline-flex h-3.5 w-3.5 items-center justify-center border text-[10px] ${
                            response.openFeedback.isResolvedConfirmed === 'no'
                              ? 'border-[#1B365D] bg-[#1B365D] text-white'
                              : 'border-slate-400 bg-white'
                          }`}
                        >
                          {response.openFeedback.isResolvedConfirmed === 'no' ? '✓' : ''}
                        </span>
                        No, follow-up still required
                      </span>
                    </div>
                  </td>
                </tr>
                <tr className="bg-[#F4F6F9]">
                  <td className="border border-slate-300 px-2.5 py-3 font-bold align-top">
                    What did we do well, or how can we improve?
                  </td>
                  <td className="border border-slate-300 px-2.5 py-3 align-top min-h-14 whitespace-pre-wrap">
                    {response.openFeedback.comments || ''}
                  </td>
                </tr>
                <tr className="bg-white">
                  <td className="border border-slate-300 px-2.5 py-2.5 font-bold align-top">
                    Client Signature &amp; Date:
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2.5">
                    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
                      <div>
                        <span className="text-slate-600">Name: </span>
                        <span className="border-b border-slate-400 px-1 font-semibold text-[#1B365D]">
                          {response.openFeedback.clientName}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-600">Signature: </span>
                        <span className="border-b border-slate-400 px-1 italic text-[#1B365D]">
                          /s/ {response.openFeedback.clientName}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-600">Date: </span>
                        <span className="border-b border-slate-400 px-1 text-[#1B365D]">
                          {response.openFeedback.signatureDate}
                        </span>
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

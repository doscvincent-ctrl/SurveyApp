import PDFDocument from 'pdfkit';
import { EVALUATION_CRITERIA, type SurveyResponse } from '../shared/types.js';

const COLORS = {
  navy: '#1B365D',
  slateHeader: '#475A6B',
  altRow: '#F4F6F9',
  white: '#FFFFFF',
  border: '#CBD5E1',
  text: '#1E293B',
  muted: '#475569',
  checkFill: '#1B365D',
};

const PAGE = {
  margin: 45,
  width: 612,
  height: 792,
  contentWidth: 522, // 612 - 90
};

function drawCheckbox(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  checked: boolean,
  size = 9
): void {
  doc.save();
  doc.lineWidth(0.9);
  if (checked) {
    doc.rect(x, y, size, size).fillAndStroke(COLORS.navy, COLORS.navy);
    // Crisp checkmark inside
    doc
      .strokeColor(COLORS.white)
      .lineWidth(1.3)
      .moveTo(x + 2, y + size * 0.52)
      .lineTo(x + size * 0.42, y + size * 0.76)
      .lineTo(x + size - 1.8, y + 2.2)
      .stroke();
  } else {
    doc.rect(x, y, size, size).fillAndStroke(COLORS.white, COLORS.muted);
  }
  doc.restore();
}

function measureTextHeight(
  doc: PDFKit.PDFDocument,
  text: string,
  width: number,
  font: string,
  size: number
): number {
  if (!text) return 0;
  doc.font(font).fontSize(size);
  return doc.heightOfString(text, { width });
}

function drawSectionHeading(doc: PDFKit.PDFDocument, y: number, title: string): number {
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLORS.navy).text(title, PAGE.margin, y);
  const lineY = y + 15;
  doc
    .save()
    .strokeColor(COLORS.navy)
    .lineWidth(1)
    .moveTo(PAGE.margin, lineY)
    .lineTo(PAGE.margin + PAGE.contentWidth, lineY)
    .stroke()
    .restore();
  return lineY + 6;
}

function drawTableRowCells(
  doc: PDFKit.PDFDocument,
  y: number,
  height: number,
  colWidths: number[],
  bgColor: string
): void {
  let cx = PAGE.margin;
  doc.save();
  doc.lineWidth(0.75);
  for (const w of colWidths) {
    doc.rect(cx, y, w, height).fillAndStroke(bgColor, COLORS.border);
    cx += w;
  }
  doc.restore();
}

function ensureSpace(doc: PDFKit.PDFDocument, currentY: number, neededHeight: number): number {
  if (currentY + neededHeight > PAGE.height - PAGE.margin) {
    doc.addPage();
    return PAGE.margin;
  }
  return currentY;
}

export function generateSurveyPdfBuffer(survey: SurveyResponse): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margin: PAGE.margin,
      info: {
        Title: `${survey.metadata.documentId} - ${survey.metadata.linkedTicketId || survey.summary.ticketReference}`,
        Author: survey.metadata.preparedBy || 'QMS Survey App',
        Subject: 'Client Issue Resolution Review & Satisfaction Survey',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let y = PAGE.margin;

    // 1. Header Banner
    const bannerH = 52;
    doc.save();
    doc.rect(PAGE.margin, y, PAGE.contentWidth, bannerH).fill(COLORS.navy);
    doc.restore();

    doc
      .font('Helvetica-Bold')
      .fontSize(12.5)
      .fillColor(COLORS.white)
      .text('CLIENT ISSUE RESOLUTION REVIEW & SATISFACTION\nSURVEY', PAGE.margin + 12, y + 11, {
        width: 340,
        lineGap: 2,
      });

    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#E2E8F0')
      .text('ISO 9001 / 27001 QMS\nISO 9001 Customer Feedback', PAGE.margin + 362, y + 13, {
        width: 148,
        align: 'right',
        lineGap: 2,
      });

    y += bannerH + 14;

    // 2. Metadata Grid
    const metaWidths = [105, 156, 105, 156];
    const metaRows: [string, string, string, string][] = [
      ['Document ID:', survey.metadata.documentId || 'QMS-CS-006', 'Version:', survey.metadata.version || 'v1.0'],
      [
        'Project / System:',
        survey.metadata.projectSystem || '-',
        'Linked Ticket ID:',
        survey.metadata.linkedTicketId || '-',
      ],
      [
        'Prepared By:',
        survey.metadata.preparedBy || '-',
        'Approved By:',
        survey.metadata.approvedBy || '-',
      ],
    ];

    metaRows.forEach((row, idx) => {
      const padX = 7;
      const padY = 6;
      const h1 = measureTextHeight(doc, row[1], metaWidths[1] - padX * 2, 'Helvetica', 8.5);
      const h3 = measureTextHeight(doc, row[3], metaWidths[3] - padX * 2, 'Helvetica', 8.5);
      const rowH = Math.max(22, Math.max(h1, h3) + padY * 2);
      const bg = idx % 2 === 0 ? COLORS.altRow : COLORS.white;
      drawTableRowCells(doc, y, rowH, metaWidths, bg);

      let cx = PAGE.margin;
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.text).text(row[0], cx + padX, y + padY, {
        width: metaWidths[0] - padX * 2,
      });
      cx += metaWidths[0];

      doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text(row[1], cx + padX, y + padY, {
        width: metaWidths[1] - padX * 2,
      });
      cx += metaWidths[1];

      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.text).text(row[2], cx + padX, y + padY, {
        width: metaWidths[2] - padX * 2,
      });
      cx += metaWidths[2];

      doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text(row[3], cx + padX, y + padY, {
        width: metaWidths[3] - padX * 2,
      });

      y += rowH;
    });

    y += 12;

    // 3. Intro text
    const intro =
      'Thank you for partnering with us. In line with our ISO 9001 Quality Management commitment, please take 2 minutes to evaluate how our team handled and resolved your recent support request.';
    doc.font('Helvetica').fontSize(9).fillColor(COLORS.text).text(intro, PAGE.margin, y, {
      width: PAGE.contentWidth,
      lineGap: 2,
    });
    y += measureTextHeight(doc, intro, PAGE.contentWidth, 'Helvetica', 9) + 14;

    // 4. Section 1: Ticket & Resolution Summary
    y = drawSectionHeading(doc, y, '1. Ticket & Resolution Summary');
    const sec1Widths = [122, 139, 108, 153];
    const sec1HeaderH = 22;
    drawTableRowCells(doc, y, sec1HeaderH, sec1Widths, COLORS.slateHeader);
    {
      let cx = PAGE.margin;
      const headers = ['Field', 'Details', 'Field', 'Details'];
      headers.forEach((h, i) => {
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.white).text(h, cx + 7, y + 6, {
          width: sec1Widths[i] - 14,
        });
        cx += sec1Widths[i];
      });
    }
    y += sec1HeaderH;

    const sec1Rows: [string, string, string, string][] = [
      [
        'Client Organization:',
        survey.summary.clientOrganization || '-',
        'Ticket Reference:',
        survey.summary.ticketReference || '-',
      ],
      [
        'Client Representative:',
        survey.summary.clientRepresentative || '-',
        'Date Resolved:',
        survey.summary.dateResolved || '-',
      ],
      [
        'Issue / Request Summary:',
        survey.summary.issueSummary || '-',
        'Handled By:',
        survey.summary.handledBy || '-',
      ],
    ];

    sec1Rows.forEach((row, idx) => {
      const padX = 7;
      const padY = 6;
      const h0 = measureTextHeight(doc, row[0], sec1Widths[0] - padX * 2, 'Helvetica', 8.5);
      const h1 = measureTextHeight(doc, row[1], sec1Widths[1] - padX * 2, 'Helvetica', 8.5);
      const h3 = measureTextHeight(doc, row[3], sec1Widths[3] - padX * 2, 'Helvetica', 8.5);
      const rowH = Math.max(24, Math.max(h0, h1, h3) + padY * 2);
      const bg = idx % 2 === 1 ? COLORS.altRow : COLORS.white;
      drawTableRowCells(doc, y, rowH, sec1Widths, bg);

      let cx = PAGE.margin;
      doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text(row[0], cx + padX, y + padY, {
        width: sec1Widths[0] - padX * 2,
      });
      cx += sec1Widths[0];

      doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text(row[1], cx + padX, y + padY, {
        width: sec1Widths[1] - padX * 2,
      });
      cx += sec1Widths[1];

      doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text(row[2], cx + padX, y + padY, {
        width: sec1Widths[2] - padX * 2,
      });
      cx += sec1Widths[2];

      doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text(row[3], cx + padX, y + padY, {
        width: sec1Widths[3] - padX * 2,
      });

      y += rowH;
    });

    y += 14;

    // 5. Section 2: Service & Resolution Evaluation
    const sec2Widths = [184, 152, 186];
    const drawSec2Header = (startY: number): number => {
      const headerH = 22;
      drawTableRowCells(doc, startY, headerH, sec2Widths, COLORS.slateHeader);
      let cx = PAGE.margin;
      ['Evaluation Criteria', 'Rating (Check One)', 'Comments (Optional)'].forEach((h, i) => {
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.white).text(h, cx + 7, startY + 6, {
          width: sec2Widths[i] - 14,
        });
        cx += sec2Widths[i];
      });
      return startY + headerH;
    };

    y = ensureSpace(doc, y, 90);
    y = drawSectionHeading(doc, y, '2. Service & Resolution Evaluation (1 = Poor, 5 = Excellent)');
    y = drawSec2Header(y);

    EVALUATION_CRITERIA.forEach((criterion, idx) => {
      const entry = survey.evaluations[criterion.key];
      const padX = 7;
      const padY = 6;
      const titleH = measureTextHeight(doc, criterion.title, sec2Widths[0] - padX * 2, 'Helvetica-Bold', 8.5);
      const descH = measureTextHeight(doc, criterion.description, sec2Widths[0] - padX * 2, 'Helvetica', 8);
      const commentsText = entry?.comments?.trim() || '';
      const commentH = measureTextHeight(doc, commentsText, sec2Widths[2] - padX * 2, 'Helvetica', 8.5);
      const rowH = Math.max(40, Math.max(titleH + descH + 3, commentH) + padY * 2);

      const prevY = y;
      y = ensureSpace(doc, y, rowH);
      if (y !== prevY) {
        y = drawSec2Header(y);
      }

      const bg = idx % 2 === 1 ? COLORS.altRow : COLORS.white;
      drawTableRowCells(doc, y, rowH, sec2Widths, bg);

      // Col 1: Criteria
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(COLORS.text)
        .text(criterion.title, PAGE.margin + padX, y + padY, {
          width: sec2Widths[0] - padX * 2,
        });
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COLORS.muted)
        .text(criterion.description, PAGE.margin + padX, y + padY + titleH + 2, {
          width: sec2Widths[0] - padX * 2,
        });

      // Col 2: Checkboxes 1..5
      const ratingXStart = PAGE.margin + sec2Widths[0] + 10;
      const ratingY = y + padY + 2;
      for (let r = 1; r <= 5; r += 1) {
        const bx = ratingXStart + (r - 1) * 27;
        const isChecked = entry?.rating === r;
        drawCheckbox(doc, bx, ratingY, isChecked, 9);
        doc
          .font(isChecked ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(8.5)
          .fillColor(isChecked ? COLORS.navy : COLORS.text)
          .text(String(r), bx + 12, ratingY + 0.5);
      }

      // Col 3: Comments
      if (commentsText) {
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor(COLORS.text)
          .text(commentsText, PAGE.margin + sec2Widths[0] + sec2Widths[1] + padX, y + padY, {
            width: sec2Widths[2] - padX * 2,
          });
      }

      y += rowH;
    });

    y += 14;

    // 6. Section 3: Open Feedback & Client Sign-Off
    const sec3Widths = [225, 297];
    y = ensureSpace(doc, y, 165);
    y = drawSectionHeading(doc, y, '3. Open Feedback & Client Sign-Off');

    // Header
    const sec3HeaderH = 22;
    drawTableRowCells(doc, y, sec3HeaderH, sec3Widths, COLORS.slateHeader);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.white).text('Question', PAGE.margin + 7, y + 6);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(COLORS.white)
      .text('Client Response', PAGE.margin + sec3Widths[0] + 7, y + 6);
    y += sec3HeaderH;

    // Row 1: Confirmation
    const r1H = 26;
    y = ensureSpace(doc, y, r1H);
    drawTableRowCells(doc, y, r1H, sec3Widths, COLORS.white);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(COLORS.text)
      .text('Is the issue confirmed fully resolved on your end?', PAGE.margin + 7, y + 7, {
        width: sec3Widths[0] - 14,
      });

    const respX = PAGE.margin + sec3Widths[0] + 9;
    const yesChecked = survey.openFeedback.isResolvedConfirmed === 'yes';
    const noChecked = survey.openFeedback.isResolvedConfirmed === 'no';
    drawCheckbox(doc, respX, y + 8, yesChecked, 9);
    doc
      .font(yesChecked ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(8.5)
      .fillColor(COLORS.text)
      .text('Yes, close the ticket', respX + 13, y + 8.5);

    drawCheckbox(doc, respX + 122, y + 8, noChecked, 9);
    doc
      .font(noChecked ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(8.5)
      .fillColor(COLORS.text)
      .text('No, follow-up still required', respX + 135, y + 8.5);

    y += r1H;

    // Row 2: Open Feedback
    const openComments = survey.openFeedback.comments?.trim() || '';
    const feedbackH = Math.max(
      54,
      measureTextHeight(doc, openComments, sec3Widths[1] - 14, 'Helvetica', 8.5) + 14
    );
    y = ensureSpace(doc, y, feedbackH);
    drawTableRowCells(doc, y, feedbackH, sec3Widths, COLORS.altRow);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(COLORS.text)
      .text('What did we do well, or how can we improve?', PAGE.margin + 7, y + 8, {
        width: sec3Widths[0] - 14,
      });
    if (openComments) {
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(COLORS.text)
        .text(openComments, PAGE.margin + sec3Widths[0] + 7, y + 8, {
          width: sec3Widths[1] - 14,
        });
    }
    y += feedbackH;

    // Row 3: Client Signature & Date
    const r3H = 44;
    y = ensureSpace(doc, y, r3H);
    drawTableRowCells(doc, y, r3H, sec3Widths, COLORS.white);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(COLORS.text)
      .text('Client Signature & Date:', PAGE.margin + 7, y + 10, {
        width: sec3Widths[0] - 14,
      });

    const sigX = PAGE.margin + sec3Widths[0] + 8;
    const clientName = survey.openFeedback.clientName?.trim() || '';
    const sigDate = survey.openFeedback.signatureDate?.trim() || '';

    // Line 1: Name & Signature
    doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text('Name:', sigX, y + 9);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(COLORS.navy)
      .text(clientName || '', sigX + 32, y + 8, { width: 105 });
    doc
      .save()
      .strokeColor('#64748B')
      .lineWidth(0.6)
      .moveTo(sigX + 30, y + 19)
      .lineTo(sigX + 138, y + 19)
      .stroke()
      .restore();

    doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text('Signature:', sigX + 145, y + 9);
    doc
      .font('Helvetica-Oblique')
      .fontSize(8.5)
      .fillColor(COLORS.navy)
      .text(clientName ? `/s/ ${clientName}` : '', sigX + 190, y + 8, { width: 92 });
    doc
      .save()
      .strokeColor('#64748B')
      .lineWidth(0.6)
      .moveTo(sigX + 188, y + 19)
      .lineTo(sigX + 282, y + 19)
      .stroke()
      .restore();

    // Line 2: Date
    doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text('Date:', sigX, y + 26);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(COLORS.navy)
      .text(sigDate || '', sigX + 28, y + 25, { width: 100 });
    doc
      .save()
      .strokeColor('#64748B')
      .lineWidth(0.6)
      .moveTo(sigX + 26, y + 36)
      .lineTo(sigX + 138, y + 36)
      .stroke()
      .restore();

    doc.end();
  });
}

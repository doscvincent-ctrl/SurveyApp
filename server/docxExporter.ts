import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { EVALUATION_CRITERIA, type SurveyResponse } from '../shared/types.js';

const NAVY = '1B365D';
const SLATE = '475A6B';
const ALT_ROW = 'F4F6F9';
const WHITE = 'FFFFFF';
const BORDER_COLOR = 'CBD5E1';
const TEXT_COLOR = '1E293B';
const MUTED_COLOR = '475569';

const CONTENT_WIDTH = 10440; // 7.25 inches in twips

const CELL_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
  left: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
  right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
};

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: NAVY },
  bottom: { style: BorderStyle.NONE, size: 0, color: NAVY },
  left: { style: BorderStyle.NONE, size: 0, color: NAVY },
  right: { style: BorderStyle.NONE, size: 0, color: NAVY },
};

const CELL_MARGINS = {
  top: 100,
  bottom: 100,
  left: 130,
  right: 130,
};

function makeTextCell(
  text: string,
  width: number,
  options: {
    bold?: boolean;
    fill?: string;
    color?: string;
    size?: number;
  } = {}
): TableCell {
  const lines = (text || '-').split(/\r?\n/);
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    shading: options.fill ? { type: ShadingType.CLEAR, fill: options.fill, color: 'auto' } : undefined,
    borders: CELL_BORDERS,
    margins: CELL_MARGINS,
    verticalAlign: VerticalAlign.TOP,
    children: lines.map(
      (line) =>
        new Paragraph({
          spacing: { before: 0, after: 40 },
          children: [
            new TextRun({
              text: line,
              bold: options.bold ?? false,
              color: options.color ?? TEXT_COLOR,
              size: options.size ?? 18, // 9pt
              font: 'Calibri',
            }),
          ],
        })
    ),
  });
}

function makeSectionHeading(title: string): Paragraph {
  return new Paragraph({
    spacing: { before: 220, after: 100 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 8, color: NAVY, space: 4 },
    },
    children: [
      new TextRun({
        text: title,
        bold: true,
        color: NAVY,
        size: 22, // 11pt
        font: 'Calibri',
      }),
    ],
  });
}

function makeHeaderCell(label: string, width: number): TableCell {
  return makeTextCell(label, width, {
    bold: true,
    fill: SLATE,
    color: WHITE,
    size: 18,
  });
}

function makeCheckboxRuns(checked: boolean, label: string, trailingSpaces = '   '): TextRun[] {
  return [
    new TextRun({
      text: checked ? '☑ ' : '☐ ',
      bold: checked,
      color: checked ? NAVY : MUTED_COLOR,
      size: 19,
      font: 'Segoe UI Symbol',
    }),
    new TextRun({
      text: `${label}${trailingSpaces}`,
      bold: checked,
      color: checked ? NAVY : TEXT_COLOR,
      size: 18,
      font: 'Calibri',
    }),
  ];
}

export async function generateSurveyDocxBuffer(survey: SurveyResponse): Promise<Buffer> {
  // 1. Header Banner
  const bannerTable = new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 7340, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, fill: NAVY, color: 'auto' },
            borders: NO_BORDERS,
            margins: { top: 180, bottom: 180, left: 220, right: 140 },
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: 'CLIENT ISSUE RESOLUTION REVIEW & SATISFACTION SURVEY',
                    bold: true,
                    color: WHITE,
                    size: 24, // 12pt
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 3100, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, fill: NAVY, color: 'auto' },
            borders: NO_BORDERS,
            margins: { top: 180, bottom: 180, left: 100, right: 220 },
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { before: 0, after: 30 },
                children: [
                  new TextRun({
                    text: 'ISO 9001 / 27001 QMS',
                    color: 'E2E8F0',
                    size: 17,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: 'ISO 9001 Customer Feedback',
                    color: 'E2E8F0',
                    size: 17,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // 2. Metadata Grid
  const metaWidths = [2100, 3120, 2100, 3120];
  const metaRowsData: [string, string, string, string][] = [
    ['Document ID:', survey.metadata.documentId || 'QMS-CS-006', 'Version:', survey.metadata.version || 'v1.0'],
    ['Project / System:', survey.metadata.projectSystem || '-', 'Linked Ticket ID:', survey.metadata.linkedTicketId || '-'],
    ['Prepared By:', survey.metadata.preparedBy || '-', 'Approved By:', survey.metadata.approvedBy || '-'],
  ];

  const metaTable = new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: metaRowsData.map(
      (r, idx) =>
        new TableRow({
          cantSplit: true,
          children: [
            makeTextCell(r[0], metaWidths[0], { bold: true, fill: idx % 2 === 0 ? ALT_ROW : WHITE }),
            makeTextCell(r[1], metaWidths[1], { fill: idx % 2 === 0 ? ALT_ROW : WHITE }),
            makeTextCell(r[2], metaWidths[2], { bold: true, fill: idx % 2 === 0 ? ALT_ROW : WHITE }),
            makeTextCell(r[3], metaWidths[3], { fill: idx % 2 === 0 ? ALT_ROW : WHITE }),
          ],
        })
    ),
  });

  // 3. Intro Paragraph
  const introParagraph = new Paragraph({
    spacing: { before: 180, after: 120 },
    children: [
      new TextRun({
        text: 'Thank you for partnering with us. In line with our ISO 9001 Quality Management commitment, please take 2 minutes to evaluate how our team handled and resolved your recent support request.',
        color: TEXT_COLOR,
        size: 19,
        font: 'Calibri',
      }),
    ],
  });

  // 4. Section 1: Ticket & Resolution Summary
  const sec1Widths = [2400, 2820, 2100, 3120];
  const sec1RowsData: [string, string, string, string][] = [
    ['Client Organization:', survey.summary.clientOrganization || '-', 'Ticket Reference:', survey.summary.ticketReference || '-'],
    ['Client Representative:', survey.summary.clientRepresentative || '-', 'Date Resolved:', survey.summary.dateResolved || '-'],
    ['Issue / Request Summary:', survey.summary.issueSummary || '-', 'Handled By:', survey.summary.handledBy || '-'],
  ];

  const sec1Table = new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeHeaderCell('Field', sec1Widths[0]),
          makeHeaderCell('Details', sec1Widths[1]),
          makeHeaderCell('Field', sec1Widths[2]),
          makeHeaderCell('Details', sec1Widths[3]),
        ],
      }),
      ...sec1RowsData.map(
        (r, idx) =>
          new TableRow({
            cantSplit: true,
            children: [
              makeTextCell(r[0], sec1Widths[0], { fill: idx % 2 === 1 ? ALT_ROW : WHITE }),
              makeTextCell(r[1], sec1Widths[1], { fill: idx % 2 === 1 ? ALT_ROW : WHITE }),
              makeTextCell(r[2], sec1Widths[2], { fill: idx % 2 === 1 ? ALT_ROW : WHITE }),
              makeTextCell(r[3], sec1Widths[3], { fill: idx % 2 === 1 ? ALT_ROW : WHITE }),
            ],
          })
      ),
    ],
  });

  // 5. Section 2: Service & Resolution Evaluation
  const sec2Widths = [3680, 3040, 3720];
  const sec2Table = new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeHeaderCell('Evaluation Criteria', sec2Widths[0]),
          makeHeaderCell('Rating (Check One)', sec2Widths[1]),
          makeHeaderCell('Comments (Optional)', sec2Widths[2]),
        ],
      }),
      ...EVALUATION_CRITERIA.map((criterion, idx) => {
        const entry = survey.evaluations[criterion.key];
        const fill = idx % 2 === 1 ? ALT_ROW : WHITE;
        const ratingRuns: TextRun[] = [];
        for (let r = 1; r <= 5; r += 1) {
          ratingRuns.push(...makeCheckboxRuns(entry?.rating === r, String(r), r < 5 ? '  ' : ''));
        }

        return new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: sec2Widths[0], type: WidthType.DXA },
              shading: { type: ShadingType.CLEAR, fill, color: 'auto' },
              borders: CELL_BORDERS,
              margins: CELL_MARGINS,
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 30 },
                  children: [
                    new TextRun({
                      text: criterion.title,
                      bold: true,
                      color: TEXT_COLOR,
                      size: 18,
                      font: 'Calibri',
                    }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: criterion.description,
                      color: MUTED_COLOR,
                      size: 17,
                      font: 'Calibri',
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: sec2Widths[1], type: WidthType.DXA },
              shading: { type: ShadingType.CLEAR, fill, color: 'auto' },
              borders: CELL_BORDERS,
              margins: CELL_MARGINS,
              children: [
                new Paragraph({
                  spacing: { before: 20, after: 0 },
                  children: ratingRuns,
                }),
              ],
            }),
            makeTextCell(entry?.comments?.trim() || ' ', sec2Widths[2], { fill }),
          ],
        });
      }),
    ],
  });

  // 6. Section 3: Open Feedback & Client Sign-Off
  const sec3Widths = [4500, 5940];
  const yesChecked = survey.openFeedback.isResolvedConfirmed === 'yes';
  const noChecked = survey.openFeedback.isResolvedConfirmed === 'no';
  const clientName = survey.openFeedback.clientName?.trim() || '';
  const sigDate = survey.openFeedback.signatureDate?.trim() || '';

  const sec3Table = new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeHeaderCell('Question', sec3Widths[0]),
          makeHeaderCell('Client Response', sec3Widths[1]),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeTextCell('Is the issue confirmed fully resolved on your end?', sec3Widths[0], {
            bold: true,
            fill: WHITE,
          }),
          new TableCell({
            width: { size: sec3Widths[1], type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, fill: WHITE, color: 'auto' },
            borders: CELL_BORDERS,
            margins: CELL_MARGINS,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  ...makeCheckboxRuns(yesChecked, 'Yes, close the ticket', '    '),
                  ...makeCheckboxRuns(noChecked, 'No, follow-up still required', ''),
                ],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeTextCell('What did we do well, or how can we improve?', sec3Widths[0], {
            bold: true,
            fill: ALT_ROW,
          }),
          new TableCell({
            width: { size: sec3Widths[1], type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, fill: ALT_ROW, color: 'auto' },
            borders: CELL_BORDERS,
            margins: { top: 120, bottom: 260, left: 130, right: 130 },
            children: (survey.openFeedback.comments?.trim() || ' ')
              .split(/\r?\n/)
              .map(
                (line) =>
                  new Paragraph({
                    spacing: { before: 0, after: 40 },
                    children: [
                      new TextRun({
                        text: line,
                        color: TEXT_COLOR,
                        size: 18,
                        font: 'Calibri',
                      }),
                    ],
                  })
              ),
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeTextCell('Client Signature & Date:', sec3Widths[0], {
            bold: true,
            fill: WHITE,
          }),
          new TableCell({
            width: { size: sec3Widths[1], type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, fill: WHITE, color: 'auto' },
            borders: CELL_BORDERS,
            margins: CELL_MARGINS,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 60 },
                children: [
                  new TextRun({ text: 'Name: ', color: TEXT_COLOR, size: 18, font: 'Calibri' }),
                  new TextRun({
                    text: clientName || '_______________________',
                    bold: Boolean(clientName),
                    underline: clientName ? {} : undefined,
                    color: clientName ? NAVY : MUTED_COLOR,
                    size: 18,
                    font: 'Calibri',
                  }),
                  new TextRun({ text: '    Signature: ', color: TEXT_COLOR, size: 18, font: 'Calibri' }),
                  new TextRun({
                    text: clientName ? `/s/ ${clientName}` : '_______________________',
                    italics: Boolean(clientName),
                    underline: clientName ? {} : undefined,
                    color: clientName ? NAVY : MUTED_COLOR,
                    size: 18,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({ text: 'Date: ', color: TEXT_COLOR, size: 18, font: 'Calibri' }),
                  new TextRun({
                    text: sigDate || '______________',
                    underline: sigDate ? {} : undefined,
                    color: sigDate ? NAVY : MUTED_COLOR,
                    size: 18,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 12240, // 8.5 in
              height: 15840, // 11 in
            },
            margin: {
              top: 900,
              bottom: 900,
              left: 900,
              right: 900,
            },
          },
        },
        children: [
          bannerTable,
          new Paragraph({ spacing: { before: 120, after: 0 }, children: [] }),
          metaTable,
          introParagraph,
          makeSectionHeading('1. Ticket & Resolution Summary'),
          sec1Table,
          makeSectionHeading('2. Service & Resolution Evaluation (1 = Poor, 5 = Excellent)'),
          sec2Table,
          makeSectionHeading('3. Open Feedback & Client Sign-Off'),
          sec3Table,
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}

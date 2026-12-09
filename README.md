# QMS-CS-006 Survey Portal

Web application built around the **QMS-CS-006: Client Issue Resolution Review & Satisfaction Survey** template (ISO 9001 / 27001 QMS), with Google Forms / Google Sheets ticket syncing and 1-click formatted **PDF** and **Word (.docx)** exports for every survey response.

## Quick Start

```powershell
npm.cmd install
npm.cmd run dev
```

- **Frontend UI:** http://localhost:5173
- **Backend API:** http://localhost:3001

For production mode (single server serving built UI + API):

```powershell
npm.cmd run build
$env:NODE_ENV="production"; npm.cmd start
```

## Features

1. **Google Forms / Google Sheets Ticket Import**
   - Connect the Google Sheet linked to your Google Form (shared as *"Anyone with the link can view"* or *"Published to web"*).
   - Preview columns, auto-detect & customize column mappings to QMS-CS-006 fields, or upload a CSV export.
   - Generate and copy direct pre-filled survey links (`/survey/<ticketId>`) for each ticket.
2. **Template-Faithful Survey Form**
   - Pre-fills Document Metadata and **Section 1 (Ticket & Resolution Summary)** from the selected ticket.
   - Interactive 1–5 rating checkboxes and optional comments in **Section 2 (Service & Resolution Evaluation)**.
   - Resolution confirmation, open feedback, and typed Name & Date sign-off in **Section 3**.
3. **Formatted Exports (PDF & Word `.docx`)**
   - Every submitted response can be previewed in-app and exported as a **PDF** or **Word (`.docx`)** matching the exact QMS-CS-006 layout, plus batch **CSV** summary export.

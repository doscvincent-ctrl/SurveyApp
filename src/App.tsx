import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { ResponsesPage } from './pages/ResponsesPage';
import { SettingsPage } from './pages/SettingsPage';
import { SurveyFormPage } from './pages/SurveyFormPage';
import { TicketsPage } from './pages/TicketsPage';

function AppShell() {
  const location = useLocation();
  const isClientSurveyRoute = location.pathname === '/survey' || location.pathname.startsWith('/survey/');

  return (
    <div className="min-h-screen bg-slate-100">
      {isClientSurveyRoute ? (
        <header className="no-print border-b border-slate-200 bg-[#1B365D] text-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 font-bold text-xs tracking-wider text-white">
                QMS
              </div>
              <div>
                <div className="text-sm font-bold tracking-wide">
                  Client Issue Resolution Review &amp; Satisfaction Survey
                </div>
                <div className="text-xs text-slate-200">
                  ISO 9001 / 27001 QMS &bull; Document ID: QMS-CS-006
                </div>
              </div>
            </div>
            <span className="hidden sm:inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-100">
              Client Feedback Portal
            </span>
          </div>
        </header>
      ) : (
        <Navbar />
      )}

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Routes>
          <Route path="/" element={<TicketsPage />} />
          <Route path="/survey" element={<SurveyFormPage />} />
          <Route path="/survey/:ticketId" element={<SurveyFormPage />} />
          <Route path="/responses" element={<ResponsesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}

export default App;

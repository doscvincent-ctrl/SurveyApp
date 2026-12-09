import { ClipboardList, FileCheck2, Settings, Ticket } from 'lucide-react';
import { NavLink } from 'react-router-dom';

export function Navbar() {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#1B365D] text-white shadow-sm'
        : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
    }`;

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1B365D] text-white font-bold text-xs tracking-wider">
            QMS
          </div>
          <div>
            <div className="text-sm font-bold text-[#1B365D] leading-tight">
              QMS-CS-006 Survey Portal
            </div>
            <div className="text-xs text-slate-500">
              ISO 9001 / 27001 Client Issue Resolution &amp; Satisfaction
            </div>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1.5">
          <NavLink to="/" end className={linkClass}>
            <Ticket className="h-4 w-4" />
            Tickets
          </NavLink>
          <NavLink to="/survey" className={linkClass}>
            <ClipboardList className="h-4 w-4" />
            Survey Form
          </NavLink>
          <NavLink to="/responses" className={linkClass}>
            <FileCheck2 className="h-4 w-4" />
            Responses &amp; Exports
          </NavLink>
          <NavLink to="/settings" className={linkClass}>
            <Settings className="h-4 w-4" />
            Settings
          </NavLink>
        </nav>
      </div>
    </header>
  );
}

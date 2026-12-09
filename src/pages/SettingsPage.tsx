import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import type { AppSettings, ColumnMapping } from '@shared/types';
import { api } from '../api';

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSettings()
      .then(setSettings)
      .catch((err) => setError((err as Error).message));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedNotice(null);
    setError(null);
    try {
      const updated = await api.updateSettings(settings);
      setSettings(updated);
      setSavedNotice('Settings saved.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return <div className="py-10 text-center text-sm text-slate-500">Loading settings...</div>;
  }

  const updateMappingField = (key: keyof ColumnMapping, value: string) => {
    setSettings((prev) =>
      prev
        ? {
          ...prev,
          columnMapping: { ...prev.columnMapping, [key]: value },
        }
        : prev
    );
  };

  return (
    <form onSubmit={handleSave} className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div>
          <h1 className="text-lg font-bold text-[#1B365D]">Template Default Metadata</h1>
          <p className="text-sm text-slate-600">
            Configure the ISO 9001 header metadata applied to new surveys and exported documents.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Document ID
            </label>
            <input
              type="text"
              value={settings.defaultMetadata.documentId}
              onChange={(e) =>
                setSettings((s) =>
                  s
                    ? {
                      ...s,
                      defaultMetadata: { ...s.defaultMetadata, documentId: e.target.value },
                    }
                    : s
                )
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Version
            </label>
            <input
              type="text"
              value={settings.defaultMetadata.version}
              onChange={(e) =>
                setSettings((s) =>
                  s
                    ? {
                      ...s,
                      defaultMetadata: { ...s.defaultMetadata, version: e.target.value },
                    }
                    : s
                )
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Prepared By
            </label>
            <input
              type="text"
              value={settings.defaultMetadata.preparedBy}
              onChange={(e) =>
                setSettings((s) =>
                  s
                    ? {
                      ...s,
                      defaultMetadata: { ...s.defaultMetadata, preparedBy: e.target.value },
                    }
                    : s
                )
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Approved By
            </label>
            <input
              type="text"
              value={settings.defaultMetadata.approvedBy}
              onChange={(e) =>
                setSettings((s) =>
                  s
                    ? {
                      ...s,
                      defaultMetadata: { ...s.defaultMetadata, approvedBy: e.target.value },
                    }
                    : s
                )
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Project / System (when omitted in Sheet)
            </label>
            <input
              type="text"
              value={settings.defaultMetadata.defaultProjectSystem}
              onChange={(e) =>
                setSettings((s) =>
                  s
                    ? {
                      ...s,
                      defaultMetadata: {
                        ...s.defaultMetadata,
                        defaultProjectSystem: e.target.value,
                      },
                    }
                    : s
                )
              }
              placeholder="e.g. HRIS"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Client Organization (when omitted in Sheet)
            </label>
            <input
              type="text"
              value={settings.defaultMetadata.defaultClientOrganization}
              onChange={(e) =>
                setSettings((s) =>
                  s
                    ? {
                      ...s,
                      defaultMetadata: {
                        ...s.defaultMetadata,
                        defaultClientOrganization: e.target.value,
                      },
                    }
                    : s
                )
              }
              placeholder="Optional default client name"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Sheet Statuses Ready for Survey (comma-separated)
            </label>
            <input
              type="text"
              value={(settings.readyForSurveyStatuses ?? []).join(', ')}
              onChange={(e) =>
                setSettings((s) =>
                  s
                    ? {
                      ...s,
                      readyForSurveyStatuses: e.target.value
                        .split(',')
                        .map((v) => v.trim())
                        .filter(Boolean),
                    }
                    : s
                )
              }
              placeholder="Deployed, Resolved, Closed, Done"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#1B365D]">Default Google Sheet Column Names</h2>
          <p className="text-sm text-slate-600">
            Default column header names expected when syncing from your Google Form responses sheet.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(
            [
              ['linkedTicketId', 'Linked Ticket ID Column'],
              ['ticketReference', 'Ticket Reference Column'],
              ['issueSummary', 'Issue / Request Summary Column'],
              ['handledBy', 'Handled By Column'],
              ['ticketStatus', 'Ticket Status Column'],
              ['dateRaised', 'Date Raised Column'],
              ['daysPending', 'Days Pending Column'],
              ['createdBy', 'Created By Column'],
              ['clientOrganization', 'Client Organization Column'],
              ['clientRepresentative', 'Client Representative Column'],
              ['dateResolved', 'Date Resolved Column'],
            ] as [keyof ColumnMapping, string][]
          ).map(([key, label]) => (
            <div key={key}>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{label}</label>
              <input
                type="text"
                value={settings.columnMapping[key]}
                onChange={(e) => updateMappingField(key, e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          ))}
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {savedNotice}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1B365D] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#142947] disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}

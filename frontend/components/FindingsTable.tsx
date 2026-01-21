"use client";
import { FormEvent, useEffect, useState } from 'react';
import { RiskBadge, StatusBadge } from './ui/Badge';
import Button from './ui/Button';
import Skeleton from './ui/Skeleton';
import {
  Eye,
  FileSpreadsheet,
  FileText,
  PencilLine,
  X,
  Bell,
  Loader2,
  Mail,
} from 'lucide-react';
import { formatDirectorateLabel } from '../lib/directorate';

const formatDate = (value?: string | null) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const formatDateTime = (value?: string | null) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

type BucketAction = 'Immediate' | 'Planned' | 'Monitored' | 'Unknown';

const getBucketAction = (remainingDays: number | null): { label: BucketAction; variant: 'red' | 'amber' | 'emerald' | 'slate'; showMail: boolean } => {
  if (typeof remainingDays !== 'number') {
    return { label: 'Unknown', variant: 'slate', showMail: false };
  }
  if (remainingDays < 30) {
    return { label: 'Immediate', variant: 'red', showMail: true };
  }
  if (remainingDays <= 60) {
    return { label: 'Planned', variant: 'amber', showMail: false };
  }
  return { label: 'Monitored', variant: 'emerald', showMail: false };
};

type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';
type FindingStatus = 'Open' | 'Closed';

interface FindingItem {
  finding_code: string;
  directorate: string;
  issue_title: string;
  risk_level: RiskLevel;
  status: FindingStatus;
  finding_date: string;
  deadline_date?: string | null;
  remaining_days?: number | null;
  aging_days?: number | null;
  description?: string | null;
  pic_name?: string | null;
  pic_details?: Array<{ name?: string; status?: string; deadline_date?: string | null }> | null;
  origin?: string | null;
  recommendation_category?: string | null;
  issue_category?: string | null;
  assignment_period?: string | null;
  assignment_name?: string | null;
  company?: string | null;
  function?: string | null;
}

interface AuditLogEntry {
  id: number;
  finding_code: string;
  action: string;
  details: Record<string, { old: unknown; new: unknown }> | null;
  performed_by: string;
  created_at: string;
}

interface ActivityNotification {
  id: number;
  title: string;
  message: string;
  level: 'info' | 'success' | 'warning' | 'error';
  is_read: boolean;
  created_at: string;
}

type ActionMode = 'view' | 'edit';

export default function FindingsTable({
  apiBase,
  search: searchProp = "",
  directorate: directorateProp = "",
  status: statusProp = "",
  riskLevel: riskLevelProp = "",
  origin: originProp = "",
  company: companyProp = "",
  assignmentName: assignmentNameProp = "",
  assignmentPeriod: assignmentPeriodProp = "",
  functionName: functionProp = "",
  pic: picProp = "",
  startDate: startDateProp = "",
  endDate: endDateProp = "",
}: {
  apiBase: string;
  search?: string;
  directorate?: string;
  status?: string;
  riskLevel?: string;
  origin?: string;
  company?: string;
  assignmentName?: string;
  assignmentPeriod?: string;
  functionName?: string;
  pic?: string;
  startDate?: string;
  endDate?: string;
}) {
  const [items, setItems] = useState<FindingItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [activeAction, setActiveAction] = useState<ActionMode | null>(null);
  const [activeItem, setActiveItem] = useState<FindingItem | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [notifications, setNotifications] = useState<ActivityNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [markingNotificationId, setMarkingNotificationId] = useState<number | null>(null);
  type EditDraftState = {
    issue_title: string;
    directorate: string;
    risk_level: FindingItem['risk_level'];
    status: FindingItem['status'];
    deadline_date: string;
    pic_name: string;
    assignment_name: string;
    assignment_period: string;
    origin: string;
    company: string;
    function: string;
    description: string;
  };

  const [editDraft, setEditDraft] = useState<EditDraftState>({
    issue_title: '',
    directorate: '',
    risk_level: 'Low',
    status: 'Open',
    deadline_date: '',
    pic_name: '',
    assignment_name: '',
    assignment_period: '',
    origin: '',
    company: '',
    function: '',
    description: '',
  });
  const notificationAccent: Record<ActivityNotification['level'], string> = {
    info: 'text-brand-navy',
    success: 'text-emerald-600',
    warning: 'text-amber-600',
    error: 'text-red-600',
  };

  const normalizeRemainingDays = (value: unknown): number | null => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'bigint') return Number(value);
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed.length) return null;
      const parsed = Number(trimmed);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  };

  const formatChangeValue = (value: unknown) => {
    if (value === null || value === undefined) return 'None';
    if (typeof value === 'string') return value || 'None';
    return String(value);
  };

  const loadNotifications = async () => {
    setNotificationsLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/v1/notifications`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load notifications');
      const data = await res.json();
      setNotifications(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    } finally {
      setNotificationsLoading(false);
    }
  };

  const markNotificationRead = async (notificationId: number) => {
    setMarkingNotificationId(notificationId);
    try {
      const res = await fetch(`${apiBase}/api/v1/notifications/${notificationId}/read`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to update notification');
      await loadNotifications();
    } catch (err) {
      console.error(err);
    } finally {
      setMarkingNotificationId(null);
    }
  };

  const loadLogs = async (findingCode: string) => {
    setLogsLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/v1/findings/${findingCode}/logs`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load activity log');
      const data = await res.json();
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    } finally {
      setLogsLoading(false);
    }
  };

  const fetchData = async () => {
    const params = new URLSearchParams({ page: String(page), limit: '10' });
    const setIfValue = (key: string, value?: string) => {
      if (!value) return;
      const trimmed = value.trim();
      if (trimmed.length === 0) return;
      params.set(key, trimmed);
    };
    setIfValue('search', searchProp);
    setIfValue('directorate_filter', directorateProp);
    setIfValue('status_filter', statusProp);
    setIfValue('risk_filter', riskLevelProp);
    setIfValue('origin_filter', originProp);
    setIfValue('company_filter', companyProp);
    setIfValue('assignment_name_filter', assignmentNameProp);
    setIfValue('assignment_period_filter', assignmentPeriodProp);
    setIfValue('function_filter', functionProp);
    setIfValue('pic_filter', picProp);
    setIfValue('start_date', startDateProp);
    setIfValue('end_date', endDateProp);
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/v1/findings?${params.toString()}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch findings');
      const json = await res.json();
      const normalized: FindingItem[] = Array.isArray(json.items)
        ? json.items.map((item: any) => ({
            ...item,
            deadline_date: item.deadline_date ?? null,
            remaining_days: normalizeRemainingDays(item.remaining_days),
          }))
        : [];
      setItems(normalized);
      setTotalPages(json.total_pages || 1);
      if (actionMessage?.type === 'error') {
        setActionMessage(null);
      }
    } catch (err) {
      console.error(err);
      setActionMessage({ type: 'error', text: 'Unable to load findings. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => {
    setPage(1);
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    searchProp,
    directorateProp,
    statusProp,
    riskLevelProp,
    originProp,
    companyProp,
    assignmentNameProp,
    assignmentPeriodProp,
    functionProp,
    picProp,
    startDateProp,
    endDateProp,
  ]);

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resolvePicName = (item: FindingItem) => {
    if (item.pic_name && item.pic_name.trim().length) return item.pic_name;
    if (Array.isArray(item.pic_details) && item.pic_details.length) {
      const primary = item.pic_details.find((detail) => detail?.name)?.name;
      if (primary) return primary;
    }
    return 'Unassigned';
  };

  const fallbackText = (value?: string | null, placeholder = '-') => {
    if (!value) return placeholder;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : placeholder;
  };

  const exportToCSV = () => {
    if (typeof window === 'undefined' || !items.length) return;
    const headers = [
      'Finding Code',
      'Directorate',
      'PIC',
      'Issue Title',
      'Assignment',
      'Origin',
      'Company',
      'Risk Level',
      'Actions',
      'Deadline',
      'Remaining Days',
    ];
    const rows = items.map((item) => [
      item.finding_code,
      item.directorate,
      resolvePicName(item).replace(/"/g, '""'),
      item.issue_title.replace(/"/g, '""'),
      fallbackText(item.assignment_name || item.assignment_period, ''),
      fallbackText(item.origin, ''),
      fallbackText(item.company, ''),
      item.risk_level,
      getBucketAction(typeof item.remaining_days === 'number' ? item.remaining_days : null).label,
      item.deadline_date ?? '',
      item.remaining_days ?? '',
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? '')}"`).join(','))
      .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `audit-findings_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportToPrintable = () => {
    if (typeof window === 'undefined' || !items.length) return;
    const popup = window.open('', '_blank', 'width=1024,height=768');
    if (!popup) return;
    const tableRows = items
      .map((item) => `
        <tr>
          <td>${item.finding_code}</td>
          <td>${formatDirectorateLabel(item.directorate)}</td>
          <td>${resolvePicName(item)}</td>
          <td>${item.issue_title}</td>
          <td>${fallbackText(item.assignment_name || item.assignment_period)}</td>
          <td>${fallbackText(item.origin)}</td>
          <td>${fallbackText(item.company)}</td>
          <td>${item.risk_level}</td>
          <td>${getBucketAction(typeof item.remaining_days === 'number' ? item.remaining_days : null).label}</td>
          <td>${formatDate(item.deadline_date ?? null)}</td>
          <td style="text-align:center;">${item.remaining_days ?? ''}</td>
        </tr>
      `)
      .join('');
    popup.document.write(`
      <html>
        <head>
          <title>Audit Findings Export</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #0b1f44; }
            h1 { font-size: 20px; margin-bottom: 16px; }
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid #cbd5f5; padding: 8px; font-size: 12px; }
            th { background: #f0f4ff; text-align: left; }
            td:nth-child(7) { text-align: center; }
          </style>
        </head>
        <body>
          <h1>Audit Findings Export</h1>
          <table>
            <thead>
              <tr>
                <th>Finding Code</th>
                <th>Directorate</th>
                <th>PIC</th>
                <th>Issue Title</th>
                <th>Assignment</th>
                <th>Origin</th>
                <th>Company</th>
                <th>Risk Level</th>
                <th>Actions</th>
                <th>Deadline</th>
                <th>Remaining (Days)</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
            </tbody>
          </table>
        </body>
      </html>
    `);
    popup.document.close();
    popup.focus();
    popup.print();
  };

  const openAction = (mode: ActionMode, item: FindingItem) => {
    setActionMessage(null);
    setActiveItem(item);
    setActiveAction(mode);
    if (mode === 'view') {
      loadLogs(item.finding_code);
    }
    if (mode === 'edit') {
      setEditDraft({
        issue_title: item.issue_title,
        directorate: item.directorate,
        risk_level: item.risk_level,
        status: item.status,
        deadline_date: item.deadline_date ? item.deadline_date.slice(0, 10) : '',
        pic_name: item.pic_name ?? '',
        assignment_name: item.assignment_name ?? '',
        assignment_period: item.assignment_period ?? '',
        origin: item.origin ?? '',
        company: item.company ?? '',
        function: item.function ?? '',
        description: item.description ?? '',
      });
    }
  };

  const closeAction = () => {
    setActiveAction(null);
    setActiveItem(null);
    setLogs([]);
  };

  const handleEditSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeItem) return;

    const payload: Record<string, unknown> = {};
    const applyStringChange = (
      field: string,
      newValue: string,
      currentValue?: string | null,
      { required = false }: { required?: boolean } = {}
    ) => {
      const trimmedNew = newValue.trim();
      const trimmedCurrent = (currentValue ?? '').trim();
      if (trimmedNew === trimmedCurrent) return;
      if (required && !trimmedNew) {
        throw new Error(`${field} is required`);
      }
      payload[field] = trimmedNew || null;
    };

    try {
      applyStringChange('issue_title', editDraft.issue_title, activeItem.issue_title, { required: true });
      applyStringChange('directorate', editDraft.directorate, activeItem.directorate, { required: true });
    } catch (validationError) {
      setActionMessage({
        type: 'error',
        text: validationError instanceof Error ? validationError.message : 'Validation error',
      });
      return;
    }

    if (editDraft.risk_level !== activeItem.risk_level) payload.risk_level = editDraft.risk_level;
    if (editDraft.status !== activeItem.status) payload.status = editDraft.status;

    const currentDeadline = activeItem.deadline_date ? activeItem.deadline_date.slice(0, 10) : '';
    if (editDraft.deadline_date !== currentDeadline) {
      payload.deadline_date = editDraft.deadline_date ? editDraft.deadline_date : null;
    }

    applyStringChange('pic_name', editDraft.pic_name, activeItem.pic_name);
    applyStringChange('assignment_name', editDraft.assignment_name, activeItem.assignment_name);
    applyStringChange('assignment_period', editDraft.assignment_period, activeItem.assignment_period);
    applyStringChange('origin', editDraft.origin, activeItem.origin);
    applyStringChange('company', editDraft.company, activeItem.company);
    applyStringChange('function', editDraft.function, activeItem.function);
    applyStringChange('description', editDraft.description, activeItem.description);

    if (Object.keys(payload).length === 0) {
      setActionMessage({ type: 'error', text: 'No changes detected. Update any field before saving.' });
      return;
    }

    payload.performed_by = 'audit-dashboard';
    setSaving(true);
    try {
      const res = await fetch(`${apiBase}/api/v1/findings/${activeItem.finding_code}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include',
      });
      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({ detail: 'Failed to update finding.' }));
        throw new Error(errorBody.detail || 'Failed to update finding.');
      }
      const updated = await res.json();
      setItems((prev) =>
        prev.map((item) =>
          item.finding_code === updated.finding_code
            ? {
                ...item,
                ...updated,
                deadline_date: updated.deadline_date ?? null,
                remaining_days: normalizeRemainingDays(updated.remaining_days),
              }
            : item
        )
      );
      setActiveItem((current) =>
        current && current.finding_code === updated.finding_code
          ? {
              ...current,
              ...updated,
              deadline_date: updated.deadline_date ?? null,
              remaining_days: normalizeRemainingDays(updated.remaining_days),
            }
          : current
      );
      setActionMessage({ type: 'success', text: 'Finding updated successfully.' });
      setActiveAction('view');
      await loadLogs(updated.finding_code);
      await loadNotifications();
      fetchData();
    } catch (err) {
      console.error(err);
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update finding.' });
    } finally {
      setSaving(false);
    }
  };


  return (
    <div className="card w-full overflow-x-auto p-6 space-y-4 animate-slide-in">
      {actionMessage && (
        <div
          className={`rounded-2xl px-4 py-2 text-sm ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-red-50 text-red-600'
          }`}
        >
          {actionMessage.text}
        </div>
      )}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h3 className="text-lg font-semibold text-brand-navy">Audit Finding Details</h3>
          <p className="text-xs text-slate-500">Showing results based on the active filters.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-xs text-slate-500">{items.length} records on this page</div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              className="flex items-center gap-2 !px-3 !py-1.5 text-xs"
              onClick={exportToCSV}
              disabled={!items.length}
              title="Export to Excel"
            >
              <FileSpreadsheet size={14} />
              Excel
            </Button>
            <Button
              variant="secondary"
              className="flex items-center gap-2 !px-3 !py-1.5 text-xs"
              onClick={exportToPrintable}
              disabled={!items.length}
              title="Export to PDF"
            >
              <FileText size={14} />
              PDF
            </Button>
          </div>
        </div>
      </div>
      <div className="space-y-2">
        {notificationsLoading && (
          <div className="rounded-2xl bg-brand-gray/60 px-4 py-2 text-xs text-slate-500">
            Loading notifications...
          </div>
        )}
        {!notificationsLoading && notifications.length > 0 && (
          <div className="rounded-2xl border border-slate-200/60 bg-brand-gray/60 p-3 text-sm text-slate-700">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-navy">
              <Bell size={14} />
              Recent Activity
            </div>
            <ul className="space-y-2">
              {notifications.slice(0, 3).map((note) => (
                <li key={note.id} className="flex flex-wrap items-center justify-between gap-2">
                  <div className={`flex-1 ${notificationAccent[note.level]}`}>
                    <div className="font-semibold">{note.title}</div>
                    <div className="text-xs text-slate-600">{note.message}</div>
                    <div className="text-[11px] text-slate-400">{formatDateTime(note.created_at)}</div>
                  </div>
                  {!note.is_read && (
                    <Button
                      variant="ghost"
                      className="!px-2 !py-1 text-xs text-brand-navy"
                      disabled={markingNotificationId === note.id}
                      onClick={() => markNotificationRead(note.id)}
                    >
                      {markingNotificationId === note.id ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Mark read'}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="w-full overflow-auto border border-slate-200/60 rounded-2xl shadow-sm">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="bg-brand-gray/60 text-brand-navy">
            <tr className="text-left">
              <th className="px-4 py-3">ID & Risk</th>
              <th className="px-4 py-3">Directorate</th>
              <th className="px-4 py-3">PIC</th>
              <th className="px-4 py-3">Issue Title</th>
              <th className="px-4 py-3">Assignment</th>
              <th className="px-4 py-3">Origin</th>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Deadline</th>
              <th className="px-4 py-3">Remaining (Days)</th>
              <th className="px-4 py-3">Actions</th>
              <th className="px-4 py-3 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="bg-white">
            {loading && (
              <tr>
                <td className="px-4 py-3" colSpan={11}><Skeleton className="h-6 w-full" /></td>
              </tr>
            )}
            {!loading && items.map((it) => {
              const deadlineRaw = it.deadline_date ?? null;
              const deadlineDate = deadlineRaw ? new Date(deadlineRaw) : null;
              const deadlineLabel = formatDate(deadlineRaw);
              const isDeadlinePast = Boolean(deadlineDate) && deadlineDate.getTime() < Date.now() && it.status !== 'Closed';
              const deadlineClasses = isDeadlinePast ? 'text-red-600 font-semibold' : 'text-slate-700';
              const picLabel = resolvePicName(it);
              const remainingValue = typeof it.remaining_days === 'number' ? it.remaining_days : null;
              const remainingClasses = remainingValue != null && remainingValue < 0 ? 'text-red-600 font-semibold' : 'text-slate-700';
              const bucketAction = getBucketAction(remainingValue);
              return (
                <tr
                  key={it.finding_code}
                  onClick={() => openAction('view', it)}
                  className="border-t border-slate-100/80 hover:bg-brand-gray/60 transition-colors animate-slide-in cursor-pointer"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-brand-navy">{it.finding_code}</span>
                      <RiskBadge risk={it.risk_level} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{formatDirectorateLabel(it.directorate)}</td>
                  <td className="px-4 py-3 text-slate-700">{picLabel}</td>
                  <td className="px-4 py-3 text-slate-700">{it.issue_title}</td>
                  <td className="px-4 py-3 text-slate-700">{fallbackText(it.assignment_name || it.assignment_period)}</td>
                  <td className="px-4 py-3 text-slate-700">{fallbackText(it.origin)}</td>
                  <td className="px-4 py-3 text-slate-700">{fallbackText(it.company)}</td>
                  <td className={`px-4 py-3 ${deadlineClasses}`}>{deadlineLabel}</td>
                  <td className={`px-4 py-3 text-center ${remainingClasses}`}>{remainingValue ?? '-'}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                        bucketAction.variant === 'red'
                          ? 'bg-brand-red/10 text-brand-red'
                          : bucketAction.variant === 'amber'
                          ? 'bg-amber-100 text-amber-800'
                          : bucketAction.variant === 'emerald'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                      title={
                        typeof remainingValue === 'number'
                          ? `Remaining days: ${remainingValue}`
                          : 'Remaining days: -'
                      }
                    >
                      {bucketAction.showMail && <Mail size={14} />}
                      {bucketAction.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        className="!px-2 !py-1 text-slate-500 hover:text-brand-navy"
                        onClick={(event) => {
                          event.stopPropagation();
                          openAction('view', it);
                        }}
                        title="View details"
                      >
                        <Eye size={16} />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between mt-4">
        <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
        <div className="text-slate-600">Page {page} of {totalPages}</div>
        <Button variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
      </div>
      {activeItem && activeAction && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm px-4">
          <div className="relative w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Finding Detail</p>
                <h4 className="mt-1 truncate text-lg font-semibold text-brand-navy">{activeItem.finding_code}</h4>
                <p className="mt-1 text-sm text-slate-500">Full context and recent updates</p>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700">
                    <span className="text-slate-500">Action</span>
                    {(() => {
                      const remaining = typeof activeItem.remaining_days === 'number' ? activeItem.remaining_days : null;
                      const action = getBucketAction(remaining);
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 ${
                            action.variant === 'red'
                              ? 'bg-brand-red/10 text-brand-red'
                              : action.variant === 'amber'
                              ? 'bg-amber-100 text-amber-800'
                              : action.variant === 'emerald'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {action.showMail && <Mail size={14} />}
                          {action.label}
                        </span>
                      );
                    })()}
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full bg-brand-gray/60 px-3 py-1 font-medium text-slate-700">
                    <span className="text-slate-500">Risk</span>
                    <RiskBadge risk={activeItem.risk_level} />
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full bg-brand-gray/60 px-3 py-1 font-medium text-slate-700">
                    <span className="text-slate-500">Status</span>
                    <StatusBadge status={activeItem.status} />
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeAction === 'view' && (
                  <Button className="!px-3 !py-1.5 text-xs" onClick={() => openAction('edit', activeItem)}>
                    <PencilLine size={14} />
                    Edit
                  </Button>
                )}
                <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={closeAction}>
                  Close
                </Button>
                <button
                  type="button"
                  className="ml-1 rounded-full p-2 text-slate-400 hover:bg-slate-50 hover:text-slate-600"
                  onClick={closeAction}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="max-h-[78vh] overflow-y-auto px-6 py-5">
              <div className="space-y-5">
              {activeAction === 'view' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 text-sm text-slate-700 sm:grid-cols-3">
                    <div className="bg-brand-gray/60 rounded-2xl p-3">
                      <h5 className="text-xs uppercase tracking-wide text-slate-500">Directorate</h5>
                      <p className="font-semibold text-brand-navy">{formatDirectorateLabel(activeItem.directorate)}</p>
                    </div>
                    <div className="bg-brand-gray/60 rounded-2xl p-3">
                      <h5 className="text-xs uppercase tracking-wide text-slate-500">Deadline</h5>
                      <p className={`font-semibold ${activeItem.deadline_date && new Date(activeItem.deadline_date).getTime() < Date.now() && activeItem.status !== 'Closed' ? 'text-brand-red' : 'text-brand-navy'}`}>
                        {formatDate(activeItem.deadline_date ?? null)}
                      </p>
                    </div>
                    <div className="bg-brand-gray/60 rounded-2xl p-3">
                      <h5 className="text-xs uppercase tracking-wide text-slate-500">Remaining Days</h5>
                      <p className={`font-semibold ${typeof activeItem.remaining_days === 'number' && activeItem.remaining_days < 0 ? 'text-brand-red' : 'text-brand-navy'}`}>
                        {typeof activeItem.remaining_days === 'number' ? activeItem.remaining_days : '-'}
                      </p>
                    </div>
                    <div className="bg-brand-gray/60 rounded-2xl p-3">
                      <h5 className="text-xs uppercase tracking-wide text-slate-500">PIC</h5>
                      <p className="font-semibold text-brand-navy">{resolvePicName(activeItem)}</p>
                    </div>
                    <div className="bg-brand-gray/60 rounded-2xl p-3">
                      <h5 className="text-xs uppercase tracking-wide text-slate-500">Assignment</h5>
                      <p className="font-semibold text-brand-navy">{fallbackText(activeItem.assignment_name || activeItem.assignment_period)}</p>
                    </div>
                    <div className="bg-brand-gray/60 rounded-2xl p-3">
                      <h5 className="text-xs uppercase tracking-wide text-slate-500">Origin</h5>
                      <p className="font-semibold text-brand-navy">{fallbackText(activeItem.origin)}</p>
                    </div>
                    <div className="bg-brand-gray/60 rounded-2xl p-3">
                      <h5 className="text-xs uppercase tracking-wide text-slate-500">Company</h5>
                      <p className="font-semibold text-brand-navy">{fallbackText(activeItem.company)}</p>
                    </div>
                    <div className="bg-brand-gray/60 rounded-2xl p-3 sm:col-span-3">
                      <h5 className="text-xs uppercase tracking-wide text-slate-500">Issue Title</h5>
                      <p className="font-semibold text-brand-navy">{activeItem.issue_title}</p>
                    </div>
                    <div className="bg-brand-gray/60 rounded-2xl p-3 sm:col-span-3">
                      <h5 className="text-xs uppercase tracking-wide text-slate-500">Finding Date</h5>
                      <p className="font-semibold text-brand-navy">{formatDate(activeItem.finding_date)}</p>
                    </div>
                    {activeItem.function && (
                      <div className="bg-brand-gray/60 rounded-2xl p-3">
                        <h5 className="text-xs uppercase tracking-wide text-slate-500">Function</h5>
                        <p className="font-semibold text-brand-navy">{activeItem.function}</p>
                      </div>
                    )}
                    {activeItem.description && (
                      <div className="bg-brand-gray/60 rounded-2xl p-3 sm:col-span-3">
                        <h5 className="text-xs uppercase tracking-wide text-slate-500">Description</h5>
                        <p className="text-sm text-slate-700">{activeItem.description}</p>
                      </div>
                    )}
                  </div>
                  <div className="rounded-2xl border border-slate-200/70 bg-white p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <h5 className="text-xs font-semibold uppercase tracking-wide text-brand-navy">Recent Updates</h5>
                      {logsLoading && <Loader2 className="h-3 w-3 animate-spin text-slate-500" />}
                    </div>
                    {!logsLoading && logs.length === 0 && (
                      <p className="text-xs text-slate-500">No activity recorded yet.</p>
                    )}
                    {!logsLoading && logs.length > 0 && (
                      <ul className="space-y-2 text-xs text-slate-600">
                        {logs.slice(0, 5).map((log) => (
                          <li key={log.id} className="rounded-2xl bg-slate-50 p-3">
                            <div className="flex items-center justify-between font-semibold text-brand-navy">
                              <span>{log.action.replace(/_/g, ' ')}</span>
                              <span className="text-[11px] text-slate-400">{formatDateTime(log.created_at)}</span>
                            </div>
                            <div className="text-[11px] text-slate-400">By {log.performed_by}</div>
                            {log.details && (
                              <ul className="mt-1 space-y-1">
                                {Object.entries(log.details).map(([field, change]) => {
                                  const { old, new: newValue } = change;
                                  return (
                                    <li key={field}>
                                      <span className="font-semibold text-brand-navy">{field}</span>
                                      : {formatChangeValue(old)} → {formatChangeValue(newValue)}
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
              {activeAction === 'edit' && (
                <form className="space-y-4" onSubmit={handleEditSubmit}>
                  <div>
                    <h4 className="text-lg font-semibold text-brand-navy">Edit Finding</h4>
                    <p className="text-sm text-slate-500">Adjust the information below and save to update the table.</p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>Issue Title</span>
                      <input
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.issue_title}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, issue_title: event.target.value }))}
                        required
                      />
                    </label>
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>Directorate</span>
                      <input
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.directorate}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, directorate: event.target.value }))}
                        required
                      />
                    </label>
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>Risk Level</span>
                      <select
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.risk_level}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, risk_level: event.target.value as FindingItem['risk_level'] }))}
                      >
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>Status</span>
                      <select
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.status}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, status: event.target.value as FindingItem['status'] }))}
                      >
                        <option value="Open">Open</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>Deadline</span>
                      <input
                        type="date"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.deadline_date}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, deadline_date: event.target.value }))}
                      />
                    </label>
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>PIC</span>
                      <input
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.pic_name}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, pic_name: event.target.value }))}
                      />
                    </label>
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>Assignment Name</span>
                      <input
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.assignment_name}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, assignment_name: event.target.value }))}
                      />
                    </label>
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>Assignment Period</span>
                      <input
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.assignment_period}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, assignment_period: event.target.value }))}
                      />
                    </label>
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>Origin</span>
                      <input
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.origin}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, origin: event.target.value }))}
                      />
                    </label>
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>Company</span>
                      <input
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.company}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, company: event.target.value }))}
                      />
                    </label>
                    <label className="space-y-1 text-sm text-slate-600">
                      <span>Function</span>
                      <input
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40"
                        value={editDraft.function}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, function: event.target.value }))}
                      />
                    </label>
                    <label className="space-y-1 text-sm text-slate-600 sm:col-span-2">
                      <span>Description</span>
                      <textarea
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/40 min-h-[96px]"
                        value={editDraft.description}
                        onChange={(event) => setEditDraft((draft) => ({ ...draft, description: event.target.value }))}
                      />
                    </label>
                  </div>
                  <div className="flex justify-end gap-3">
                    <Button variant="secondary" type="button" onClick={closeAction}>Cancel</Button>
                    <Button type="submit" disabled={saving} className="flex items-center gap-2">
                      {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                      {saving ? 'Saving...' : 'Save Changes'}
                    </Button>
                  </div>
                </form>
              )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

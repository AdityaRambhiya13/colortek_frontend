import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Download,
  Eye,
  EyeOff,
  Key,
  LogOut,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  TaskAPI,
  refreshTaskSession,
  taskErrorMessage,
  taskTokens,
  type AdminOverview,
  type AdminTaskFilters,
  type AssignableEmployee,
  type TaskAdmin,
  type MyTasksData,
  type ReminderConfig,
  type Task,
  type TaskAttachment,
  type TaskAuthUser,
  type TaskBucket,
  type TaskDetailData,
  type TaskNotification,
  type TaskPriority,
  type TaskStatus,
  type TaskUser,
} from '../services/taskApi';
import './TaskManager.css';

interface TaskManagerProps {
  onShowToast: (msg: string, type: 'success' | 'error' | 'warning' | 'info') => void;
  standalone?: boolean;
}

type ToastType = 'success' | 'error' | 'warning' | 'info';
type Notify = (msg: string, type?: ToastType) => void;
type ViewMode = 'admin' | 'employee';
type AdminTab = 'tasks' | 'employees' | 'activity' | 'team';

type ModalState =
  | { type: 'create'; task?: Task }
  | { type: 'bulk' }
  | { type: 'adminAssign'; parent?: Task }
  | { type: 'detail'; taskId: number }
  | { type: 'reminder' }
  | { type: 'user'; user?: TaskUser }
  | { type: 'extension'; taskId: number; deadline: string | null }
  | { type: 'blocker'; taskId: number }
  | null;

const PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];
const TASK_PAGE_SIZE = 25;
const STATUSES: TaskStatus[] = [
  'Assigned',
  'Acknowledged',
  'In Progress',
  'On Hold',
  'Extension Requested',
  'Completed',
  'Overdue',
  'Cancelled',
];

const EMPTY_MY: MyTasksData = {
  summary: {
    active: 0,
    due_today: 0,
    upcoming: 0,
    overdue: 0,
    completed: 0,
    high_priority: 0,
    sent_to_admin: 0,
  },
  tasks: [],
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const fmtDate = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const toLocalInput = (iso?: string | null, fallbackHours = 24): string => {
  const d = iso ? new Date(iso) : new Date(Date.now() + fallbackHours * 3600 * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const toIso = (localValue: string): string => {
  if (!localValue) return '';
  return new Date(localValue).toISOString();
};

const empLabel = (e: AssignableEmployee): string =>
  e.full_name ? `${e.full_name} (${e.username})` : e.username;

const formatActivityDetails = (action: string, details?: Record<string, unknown> | null): string => {
  if (!details || typeof details !== 'object') return '';
  const parts: string[] = [];
  if (action === 'EXTENSION_REQUESTED') {
    if (typeof details.requested_deadline === 'string') {
      parts.push(`Requested: ${fmtDate(details.requested_deadline)}`);
    }
    if (typeof details.reason === 'string' && details.reason.trim()) {
      parts.push(`Reason: ${details.reason.trim()}`);
    }
  } else if (action === 'EXTENSION_APPROVED' || action === 'EXTENSION_REJECTED') {
    if (typeof details.new_deadline === 'string' && details.new_deadline) {
      parts.push(`New deadline: ${fmtDate(details.new_deadline)}`);
    }
    if (typeof details.comment === 'string' && details.comment.trim()) {
      parts.push(`Note: ${details.comment.trim()}`);
    }
  } else if (action === 'BLOCKER_REPORTED') {
    if (typeof details.description === 'string' && details.description.trim()) {
      parts.push(`Blocker: ${details.description.trim()}`);
    }
  } else if (action === 'CANCELLED') {
    if (typeof details.reason === 'string' && details.reason.trim()) {
      parts.push(`Reason: ${details.reason.trim()}`);
    }
  } else if (action === 'STATUS_CHANGED') {
    if (typeof details.progress_percent === 'number') {
      parts.push(`${details.progress_percent}%`);
    }
    if (typeof details.completion_notes === 'string' && details.completion_notes.trim()) {
      parts.push(`Notes: ${details.completion_notes.trim()}`);
    }
    if (typeof details.comment === 'string' && details.comment.trim()) {
      parts.push(`Comment: ${details.comment.trim()}`);
    }
  } else if (action === 'ATTACHMENT_ADDED') {
    if (typeof details.filename === 'string') parts.push(details.filename);
  } else if (action === 'FOLLOW_UP_CREATED') {
    if (typeof details.follow_up_task_code === 'string') parts.push(`Follow-up ${details.follow_up_task_code}`);
  } else {
    const keys = Object.keys(details).filter((k) => details[k] !== undefined && details[k] !== null && details[k] !== '');
    if (keys.length) parts.push(`Changed: ${keys.join(', ')}`);
  }
  return parts.join(' • ');
};

const statusStyle = (status: string): React.CSSProperties => {
  const map: Record<string, { bg: string; color: string; border?: string }> = {
    Assigned: { bg: '#0f172a', color: '#ffffff' },
    Acknowledged: { bg: '#ccfbf1', color: '#0f766e' },
    'In Progress': { bg: '#0d9488', color: '#ffffff' },
    'On Hold': { bg: '#f1f5f9', color: '#1e293b', border: '1px solid #cbd5e1' },
    'Extension Requested': { bg: '#fff1f2', color: '#9f1239', border: '1px solid #fecdd3' },
    Completed: { bg: '#d1fae5', color: '#065f46' },
    Overdue: { bg: '#dc2626', color: '#ffffff' },
    Cancelled: { bg: '#e2e8f0', color: '#475569' },
  };
  const c = map[status] || { bg: '#e2e8f0', color: '#334155' };
  return {
    display: 'inline-block',
    padding: '4px 10px',
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 700,
    background: c.bg,
    color: c.color,
    border: c.border,
    whiteSpace: 'nowrap',
  };
};

const priorityStyle = (priority: string): React.CSSProperties => {
  const map: Record<string, { bg: string; color: string; border?: string }> = {
    Low: { bg: '#f8fafc', color: '#334155', border: '1px solid #e2e8f0' },
    Medium: { bg: '#ccfbf1', color: '#0f766e' },
    High: { bg: '#18181b', color: '#ffffff' },
    Urgent: { bg: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5' },
  };
  const c = map[priority] || map.Low;
  return {
    display: 'inline-block',
    padding: '4px 10px',
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 700,
    background: c.bg,
    color: c.color,
    border: c.border,
    whiteSpace: 'nowrap',
  };
};

const btnBase: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '8px 16px',
  borderRadius: 999,
  border: '1px solid transparent',
  fontSize: 12.5,
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'transform 0.16s ease, box-shadow 0.16s ease, background 0.16s ease, border-color 0.16s ease, filter 0.16s ease',
};

const btn = (
  variant: 'primary' | 'secondary' | 'danger' | 'ghost' | 'indigo',
  extra?: React.CSSProperties
): React.CSSProperties => {
  const variants: Record<string, React.CSSProperties> = {
    primary: {
      background: 'linear-gradient(135deg, #14b8a6 0%, #0d9488 55%, #0f766e 100%)',
      color: '#ffffff',
      borderColor: 'rgba(255,255,255,0.2)',
      boxShadow: '0 10px 22px -10px rgba(13,148,136,0.9)',
    },
    indigo: {
      background: 'linear-gradient(135deg, #1f2937 0%, #0a0f14 100%)',
      color: '#ffffff',
      borderColor: 'rgba(20,184,166,0.45)',
      boxShadow: '0 10px 22px -10px rgba(10,15,20,0.85)',
    },
    secondary: {
      background: 'rgba(255, 255, 255, 0.88)',
      color: '#0f172a',
      borderColor: 'rgba(15, 23, 42, 0.14)',
      boxShadow: '0 6px 14px -10px rgba(10,15,20,0.35)',
      backdropFilter: 'blur(10px)',
    },
    danger: {
      background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 55%, #b91c1c 100%)',
      color: '#ffffff',
      borderColor: 'rgba(255,255,255,0.18)',
      boxShadow: '0 10px 22px -10px rgba(220,38,38,0.88)',
    },
    ghost: { background: 'transparent', color: '#334155', borderColor: 'transparent' },
  };
  return { ...btnBase, ...variants[variant], ...extra };
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '9px 12px',
  borderRadius: 14,
  border: '1px solid rgba(15, 23, 42, 0.14)',
  background: 'rgba(255, 255, 255, 0.88)',
  color: '#0f172a',
  fontSize: 12.5,
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 11,
  fontWeight: 800,
  color: '#334155',
  marginBottom: 5,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
};

const cardStyle: React.CSSProperties = {
  background: 'linear-gradient(165deg, rgba(255,255,255,0.92) 0%, rgba(248,250,252,0.78) 100%)',
  border: '1px solid rgba(255,255,255,0.95)',
  borderRadius: 22,
  boxShadow: '0 20px 44px -28px rgba(10,15,20,0.45), 0 1px 0 rgba(255,255,255,0.95) inset',
  backdropFilter: 'blur(18px) saturate(155%)',
};

const Progress = ({ value }: { value: number }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
    <div style={{ flex: 1, minWidth: 54, height: 7, borderRadius: 999, background: 'rgba(15, 23, 42, 0.1)', overflow: 'hidden' }}>
      <div
        style={{
          width: `${Math.max(0, Math.min(100, Number(value) || 0))}%`,
          height: '100%',
          borderRadius: 999,
          background: 'linear-gradient(90deg, #0f172a 0%, #0d9488 60%, #14b8a6 100%)',
        }}
      />
    </div>
    <span style={{ fontSize: 11, fontWeight: 700, color: '#0f172a' }}>
      {Math.max(0, Math.min(100, Number(value) || 0))}%
    </span>
  </div>
);

const Modal: React.FC<{
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}> = ({ title, subtitle, onClose, children, footer, wide }) => {
  // Escape closes the dialog, matching the tap-outside behaviour.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(10,15,20,0.62)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '40px 16px',
        overflowY: 'auto',
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="tm-modal-card"
        style={{
          ...cardStyle,
          width: '100%',
          maxWidth: wide ? 900 : 620,
          padding: 0,
          overflow: 'hidden',
          boxShadow: '0 28px 70px -20px rgba(10,15,20,0.65)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
            padding: '16px 20px',
            borderBottom: '1px solid rgba(15,23,42,0.08)',
            background: 'linear-gradient(135deg, rgba(10,15,20,0.04), rgba(13,148,136,0.06))',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{title}</h3>
            {subtitle && <p style={{ margin: '4px 0 0', fontSize: 12, color: '#475569' }}>{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} style={btn('secondary', { padding: '7px 9px' })} aria-label="Close">
            <X size={14} />
          </button>
        </div>
        <div style={{ padding: 20 }}>{children}</div>
        {footer && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              padding: '12px 20px',
              borderTop: '1px solid rgba(15,23,42,0.08)',
              background: 'rgba(248,250,252,0.72)',
              flexWrap: 'wrap',
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode; hint?: string; style?: React.CSSProperties }> = ({
  label,
  children,
  hint,
  style,
}) => (
  <div style={{ marginBottom: 12, ...style }}>
    <label style={labelStyle}>{label}</label>
    {children}
    {hint && <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--text-secondary, #64748b)' }}>{hint}</p>}
  </div>
);

// ---------------------------------------------------------------------------
// Type-to-add assignee picker (no checkboxes)
// ---------------------------------------------------------------------------
const AssigneePicker: React.FC<{
  users: Array<{ username: string; full_name?: string | null }>;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}> = ({ users, value, onChange, placeholder }) => {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const resolve = (raw: string) => {
    const needle = raw.trim().toLowerCase();
    if (!needle) return null;
    return (
      users.find((u) => u.username.toLowerCase() === needle) ||
      users.find((u) => (u.full_name || '').trim().toLowerCase() === needle) ||
      users.find((u) => (u.username.toLowerCase().startsWith(needle) && needle.length >= 3)) ||
      null
    );
  };

  const addDraft = () => {
    const parts = draft
      .split(/[,;]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const next = [...value];
    const unknown: string[] = [];
    for (const part of parts) {
      const match = resolve(part);
      if (!match) {
        unknown.push(part);
        continue;
      }
      if (!next.some((u) => u.toLowerCase() === match.username.toLowerCase())) next.push(match.username);
    }
    setDraft(unknown.join(', '));
    setError(unknown.length ? `No Task Manager user matches: ${unknown.join(', ')}` : '');
    if (next.length !== value.length) onChange(next);
  };

  const suggestions = users
    .filter((u) => !value.some((v) => v.toLowerCase() === u.username.toLowerCase()))
    .slice(0, 8);

  return (
    <div>
      <div
        onClick={() => inputRef.current?.focus()}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 6,
          minHeight: 42,
          padding: '6px 8px',
          borderRadius: 10,
          border: `1px solid ${error ? '#fca5a5' : 'var(--border-color, #dbe3ef)'}`,
          background: '#fbfdff',
          cursor: 'text',
        }}
      >
        {value.map((name) => (
          <span
            key={name}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              padding: '4px 6px 4px 11px',
              borderRadius: 999,
              border: '1px solid rgba(13,148,136,0.35)',
              background: 'linear-gradient(135deg, #0f172a, #0f766e)',
              color: '#ffffff',
              fontSize: 11.5,
              fontWeight: 700,
            }}
          >
            {name}
            <button
              type="button"
              aria-label={`Remove ${name}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange(value.filter((v) => v !== name));
              }}
              style={{
                display: 'inline-flex',
                padding: 2,
                border: 'none',
                background: 'transparent',
                color: '#ccfbf1',
                cursor: 'pointer',
              }}
            >
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          list="tm-assignee-options"
          value={draft}
          placeholder={value.length ? 'Add another name…' : placeholder || 'Type a name and press Enter'}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
              e.preventDefault();
              addDraft();
            } else if (e.key === 'Backspace' && !draft && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
          onBlur={() => {
            if (draft.trim()) addDraft();
          }}
          style={{
            flex: '1 1 160px',
            minWidth: 140,
            padding: '4px 2px',
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: 'var(--text-primary, #1e293b)',
            fontSize: 12.5,
          }}
        />
      </div>
      <datalist id="tm-assignee-options">
        {users.map((u) => (
          <option key={u.username} value={u.username}>
            {u.full_name || u.username}
          </option>
        ))}
      </datalist>
      {error ? (
        <p style={{ margin: '5px 0 0', fontSize: 11, color: '#dc2626' }}>{error}</p>
      ) : (
        <p style={{ margin: '5px 0 0', fontSize: 11, color: 'var(--text-secondary, #64748b)' }}>
          Type a name and press Enter. {value.length > 0 ? `${value.length} selected.` : 'Suggestions match active users.'}
        </p>
      )}
      {suggestions.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 5, marginTop: 6 }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-secondary)' }}>Quick add:</span>
          {suggestions.map((u) => (
            <button
              key={u.username}
              type="button"
              onClick={() => {
                onChange([...value, u.username]);
                setError('');
              }}
              style={btn('secondary', { padding: '2px 9px', fontSize: 10.5, borderRadius: 999 })}
            >
              {u.username}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Create / edit task
// ---------------------------------------------------------------------------
const CreateTaskModal: React.FC<{
  existing?: Task;
  employees: AssignableEmployee[];
  onClose: () => void;
  onSaved: () => void;
  notify: Notify;
}> = ({ existing, employees, onClose, onSaved, notify }) => {
  const isEdit = Boolean(existing);
  const [title, setTitle] = useState(existing?.title || '');
  const [description, setDescription] = useState(existing?.description || '');
  const [instructions, setInstructions] = useState(existing?.instructions || '');
  const [priority, setPriority] = useState<TaskPriority>(existing?.priority || 'Medium');
  const [status, setStatus] = useState<TaskStatus>(existing?.status || 'Assigned');
  const [estimated, setEstimated] = useState<string>(
    isEdit
      ? (existing?.estimated_duration_minutes != null ? String(existing.estimated_duration_minutes) : '')
      : '60'
  );
  const [startAt, setStartAt] = useState(existing?.start_at ? toLocalInput(existing.start_at) : '');
  const [deadline, setDeadline] = useState(toLocalInput(existing?.deadline, 24));
  const [assignees, setAssignees] = useState<string[]>(existing?.assigned_to || []);
  const [mode, setMode] = useState<'shared' | 'individual'>('shared');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      notify('Task title is required.', 'error');
      return;
    }
    if (!deadline) {
      notify('Deadline is required.', 'error');
      return;
    }
    if (startAt && new Date(deadline).getTime() <= new Date(startAt).getTime()) {
      notify('Deadline must be after Start Date & Time.', 'error');
      return;
    }
    if (!assignees.length) {
      notify('Select at least one assignee.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (isEdit && existing) {
        await TaskAPI.update(existing.id, {
          title: title.trim(),
          description: description.trim(),
          instructions: instructions.trim(),
          priority,
          status,
          start_at: startAt ? toIso(startAt) : null,
          deadline: toIso(deadline),
          estimated_duration_minutes: estimated ? Number(estimated) : null,
          assigned_to: assignees,
        });
        notify('Task updated.', 'success');
      } else {
        const res = await TaskAPI.create({
          title: title.trim(),
          description: description.trim(),
          instructions: instructions.trim(),
          priority,
          start_at: startAt ? toIso(startAt) : null,
          deadline: toIso(deadline),
          estimated_duration_minutes: estimated ? Number(estimated) : null,
          assigned_to: assignees,
          assignment_mode: mode,
        });
        if (file && res.tasks?.length) {
          for (const created of res.tasks) {
            try {
              await TaskAPI.uploadAttachment(created.id, file);
            } catch (err) {
              notify(`Task created, but attachment failed: ${taskErrorMessage(err)}`, 'warning');
            }
          }
        }
        notify(`Assigned ${res.count || 1} task(s) and sent notifications.`, 'success');
      }
      onSaved();
      onClose();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isEdit && existing ? `Edit Task ${existing.task_code}` : 'Assign New Task'}
      subtitle="Admins can assign tasks to any active Task Manager user."
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" style={btn('secondary')} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="task-form" style={btn('primary')} disabled={saving}>
            {isEdit ? 'Save Changes' : 'Create & Notify'}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit}>
        <Field label="Task Title *">
          <input style={inputStyle} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={250} />
        </Field>
        <Field label="Description">
          <textarea
            style={{ ...inputStyle, minHeight: 70, resize: 'vertical' }}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={5000}
          />
        </Field>
        <Field label="Additional Instructions">
          <textarea
            style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            maxLength={3000}
          />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Priority">
            <select style={inputStyle} value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Estimated Duration (minutes)">
            <input
              style={inputStyle}
              type="number"
              min={1}
              max={525600}
              value={estimated}
              onChange={(e) => setEstimated(e.target.value)}
            />
          </Field>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Start Date & Time">
            <input style={inputStyle} type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          </Field>
          <Field label="Deadline *">
            <input
              style={inputStyle}
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              required
            />
          </Field>
        </div>
        <Field
          label="Assign To *"
          hint="Type a name and press Enter, or tap a quick-add chip. Only active Task Manager users are accepted."
        >
          {employees.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              No Task Manager users yet. Add a user in the Team tab first.
            </div>
          ) : (
            <AssigneePicker users={employees} value={assignees} onChange={setAssignees} placeholder="Type a name…" />
          )}
        </Field>
        {isEdit ? (
          <Field label="Status">
            <select style={inputStyle} value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Multi-Employee Mode">
              <select style={inputStyle} value={mode} onChange={(e) => setMode(e.target.value as 'shared' | 'individual')}>
                <option value="shared">One shared task for selected users</option>
                <option value="individual">Separate individual task per user</option>
              </select>
            </Field>
            <Field label="Optional Attachment">
              <input
                style={{ ...inputStyle, paddingTop: 6 }}
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </Field>
          </div>
        )}
      </form>
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// Bulk assign
// ---------------------------------------------------------------------------
interface BulkRow {
  key: number;
  title: string;
  employee: string;
  priority: TaskPriority;
  deadline: string;
  instructions: string;
}

const BulkTaskModal: React.FC<{
  employees: AssignableEmployee[];
  onClose: () => void;
  onSaved: () => void;
  notify: Notify;
}> = ({ employees, onClose, onSaved, notify }) => {
  const nextKey = useRef(2);
  const [rows, setRows] = useState<BulkRow[]>(() => [
    { key: 0, title: '', employee: employees[0]?.username || '', priority: 'Medium', deadline: toLocalInput(null), instructions: '' },
    { key: 1, title: '', employee: employees[0]?.username || '', priority: 'Medium', deadline: toLocalInput(null), instructions: '' },
  ]);
  const [saving, setSaving] = useState(false);

  const updateRow = (key: number, patch: Partial<BulkRow>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rows.some((r) => !r.title.trim() || !r.employee || !r.deadline)) {
      notify('Every row needs a title, employee and deadline.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await TaskAPI.bulkCreate(
        rows.map((r) => ({
          title: r.title.trim(),
          assigned_to: [r.employee],
          priority: r.priority,
          deadline: toIso(r.deadline),
          instructions: r.instructions.trim(),
          description: '',
          assignment_mode: 'shared',
        }))
      );
      notify(`Created ${res.count} task(s) in bulk.`, 'success');
      onSaved();
      onClose();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Bulk Assign Multiple Tasks"
      subtitle="Each row creates one task for the selected user."
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" style={btn('secondary')} onClick={() => setRows((prev) => [...prev, {
            key: nextKey.current++,
            title: '',
            employee: employees[0]?.username || '',
            priority: 'Medium',
            deadline: toLocalInput(null),
            instructions: '',
          }])}>
            + Add Row
          </button>
          <button type="button" style={btn('secondary')} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="bulk-form" style={btn('indigo')} disabled={saving}>
            Create All & Notify
          </button>
        </>
      }
    >
      <form id="bulk-form" onSubmit={submit}>
        {rows.map((row, index) => (
          <div
            key={row.key}
            style={{ border: '1px solid var(--border-color, #e2e8f0)', borderRadius: 10, padding: 12, marginBottom: 10 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 12 }}>Row {index + 1}</strong>
              {rows.length > 1 && (
                <button
                  type="button"
                  style={btn('ghost', { color: '#dc2626', padding: 2 })}
                  onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Field label="Title *" style={{ marginBottom: 8 }}>
                <input
                  style={inputStyle}
                  value={row.title}
                  onChange={(e) => updateRow(row.key, { title: e.target.value })}
                  required
                />
              </Field>
              <Field label="Assignee *" style={{ marginBottom: 8 }}>
                <select
                  style={inputStyle}
                  value={row.employee}
                  onChange={(e) => updateRow(row.key, { employee: e.target.value })}
                >
                  {employees.map((emp) => (
                    <option key={emp.username} value={emp.username}>
                      {empLabel(emp)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Priority" style={{ marginBottom: 8 }}>
                <select
                  style={inputStyle}
                  value={row.priority}
                  onChange={(e) => updateRow(row.key, { priority: e.target.value as TaskPriority })}
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Deadline *" style={{ marginBottom: 8 }}>
                <input
                  style={inputStyle}
                  type="datetime-local"
                  value={row.deadline}
                  onChange={(e) => updateRow(row.key, { deadline: e.target.value })}
                  required
                />
              </Field>
            </div>
            <Field label="Instructions / Notes" style={{ marginBottom: 0 }}>
              <input
                style={inputStyle}
                value={row.instructions}
                onChange={(e) => updateRow(row.key, { instructions: e.target.value })}
              />
            </Field>
          </div>
        ))}
      </form>
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// Assign follow-up to a Task Manager Admin
// ---------------------------------------------------------------------------
const AssignAdminModal: React.FC<{
  parent?: Task;
  onClose: () => void;
  onSaved: () => void;
  notify: Notify;
}> = ({ parent, onClose, onSaved, notify }) => {
  const [admins, setAdmins] = useState<TaskAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [chosen, setChosen] = useState<string[]>([]);
  const [title, setTitle] = useState(parent ? `Follow-up: [${parent.task_code}] ${parent.title}` : '');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [deadline, setDeadline] = useState(toLocalInput(null));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await TaskAPI.getTaskAdmins();
        if (!cancelled) {
          setAdmins(list);
          if (list[0]) setChosen([list[0].username]);
        }
      } catch (err) {
        if (!cancelled) notify(taskErrorMessage(err), 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [notify]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !deadline) {
      notify('Title and deadline are required.', 'error');
      return;
    }
    if (!chosen.length) {
      notify('Select at least one Task Manager Admin.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await TaskAPI.assignToAdmin({
        title: title.trim(),
        description: description.trim(),
        instructions: instructions.trim(),
        priority,
        deadline: toIso(deadline),
        assigned_to: chosen,
        parent_task_id: parent?.id ?? null,
      });
      notify(`Task [${res.task?.task_code || ''}] assigned to admin.`, 'success');
      onSaved();
      onClose();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={parent ? `Follow-up for Admin (${parent.task_code})` : 'Assign Task / Follow-up to Task Manager Admin'}
      subtitle="Employees can raise tasks or follow-ups for Task Manager Administrators."
      onClose={onClose}
      footer={
        <>
          <button type="button" style={btn('secondary')} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="admin-assign-form" style={btn('indigo')} disabled={saving || loading}>
            Assign & Notify Admin
          </button>
        </>
      }
    >
      <form id="admin-assign-form" onSubmit={submit}>
        <Field label="Task Title *">
          <input
            style={inputStyle}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="What needs Admin attention?"
          />
        </Field>
        <Field label="Details / Context">
          <textarea
            style={{ ...inputStyle, minHeight: 70, resize: 'vertical' }}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <Field label="Notes / Requested Action">
          <textarea
            style={{ ...inputStyle, minHeight: 55, resize: 'vertical' }}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Priority">
            <select style={inputStyle} value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Requested Deadline *">
            <input
              style={inputStyle}
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              required
            />
          </Field>
        </div>
        <Field
          label="Select Task Manager Admin(s) *"
          hint="Type a name and press Enter, or tap a quick-add chip."
        >
          {loading ? (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Loading administrators…</div>
          ) : admins.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              No Task Manager Administrators found. Create one in Team / Logins with the Admin role.
            </div>
          ) : (
            <AssigneePicker users={admins} value={chosen} onChange={setChosen} placeholder="Type an admin name…" />
          )}
        </Field>
      </form>
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// Task detail
// ---------------------------------------------------------------------------
const TaskDetailModal: React.FC<{
  taskId: number;
  user: TaskAuthUser;
  onClose: () => void;
  onChanged: () => void;
  notify: Notify;
  onFollowUp: (task: Task) => void;
  onRequestExtension: (taskId: number, deadline: string | null) => void;
  onReportBlocker: (taskId: number) => void;
}> = ({ taskId, user, onClose, onChanged, notify, onFollowUp, onRequestExtension, onReportBlocker }) => {
  const [data, setData] = useState<TaskDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [status, setStatus] = useState<'Acknowledged' | 'In Progress' | 'On Hold' | 'Completed'>('In Progress');
  const [progress, setProgress] = useState(0);
  const [actualMinutes, setActualMinutes] = useState('');
  const [notes, setNotes] = useState('');
  const [extDeadline, setExtDeadline] = useState('');
  const [extComment, setExtComment] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const detail = await TaskAPI.getTaskDetail(taskId);
      setData(detail);
      const t = detail.task;
      if (['Acknowledged', 'In Progress', 'On Hold', 'Completed'].includes(t.status)) {
        setStatus(t.status as 'Acknowledged' | 'In Progress' | 'On Hold' | 'Completed');
      }
      setProgress(Number(t.progress_percent || 0));
      setActualMinutes(t.actual_duration_minutes != null ? String(t.actual_duration_minutes) : '');
      setNotes(t.completion_notes || '');
      const latestExtReq = (detail.activity || []).find((a) => a.action === 'EXTENSION_REQUESTED');
      const requestedDl = typeof latestExtReq?.details?.requested_deadline === 'string'
        ? latestExtReq.details.requested_deadline
        : null;
      setExtDeadline(toLocalInput(requestedDl || t.deadline));
    } catch (err) {
      const message = taskErrorMessage(err);
      setLoadError(message);
      notify(message, 'error');
    } finally {
      setLoading(false);
    }
  }, [taskId, notify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const refresh = async () => {
    await load();
    onChanged();
  };

  const saveStatus = async () => {
    setBusy(true);
    try {
      await TaskAPI.updateStatus(taskId, {
        status,
        progress_percent: progress,
        actual_duration_minutes: actualMinutes ? Number(actualMinutes) : null,
        completion_notes: notes.trim(),
      });
      notify('Task status updated.', 'success');
      await refresh();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const decideExtension = async (approved: boolean) => {
    setBusy(true);
    try {
      await TaskAPI.decideExtension(
        taskId,
        approved,
        approved && extDeadline ? toIso(extDeadline) : null,
        extComment.trim()
      );
      notify(approved ? 'Extension approved.' : 'Extension declined.', approved ? 'success' : 'info');
      await refresh();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const uploadFile = async (file: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      await TaskAPI.uploadAttachment(taskId, file);
      notify('Attachment uploaded.', 'success');
      await refresh();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const isAdmin = Boolean(user.is_admin);
  const t = data?.task;
  const isTerminal = t ? t.status === 'Completed' || t.status === 'Cancelled' : false;
  const me = (user.username || '').toLowerCase();
  const isAssignedToMe = Boolean(t && (t.assigned_to || []).some((u) => String(u).toLowerCase() === me));
  const latestExtensionReq = (data?.activity || []).find((a) => a.action === 'EXTENSION_REQUESTED');
  const reqDeadlineIso = typeof latestExtensionReq?.details?.requested_deadline === 'string'
    ? latestExtensionReq.details.requested_deadline
    : null;
  const reqReason = typeof latestExtensionReq?.details?.reason === 'string'
    ? latestExtensionReq.details.reason
    : '';

  return (
    <Modal
      title={t ? `[${t.task_code}] ${t.title}` : 'Task Details'}
      subtitle={t ? `${t.priority} priority • ${t.status}` : 'Loading…'}
      onClose={onClose}
      wide
      footer={
        <>
          {t && !isAdmin && (
            <button type="button" style={btn('indigo')} onClick={() => onFollowUp(t)}>
              Follow-up for Admin
            </button>
          )}
          <button type="button" style={btn('secondary')} onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      {loading ? (
        <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)' }}>
          <RefreshCw size={18} className="spin" /> Loading task…
        </div>
      ) : !t ? (
        <div style={{ padding: 24, textAlign: 'center' }}>
          <AlertTriangle size={22} color="#dc2626" />
          <p style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 700, color: '#b91c1c' }}>
            This task could not be opened.
          </p>
          <p style={{ margin: '4px 0 12px', fontSize: 12, color: 'var(--text-secondary)' }}>
            {loadError || 'It may have been deleted, or you no longer have access to it.'}
          </p>
          <button type="button" style={btn('secondary')} onClick={() => void load()}>
            <RefreshCw size={13} /> Try again
          </button>
        </div>
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 8,
              background: '#f8fafc',
              padding: 12,
              borderRadius: 10,
              marginBottom: 14,
              fontSize: 12.5,
            }}
          >
            <div>
              <strong>Assigned To:</strong> {(t.assigned_to || []).join(', ') || '—'}
            </div>
            <div>
              <strong>Assigned By:</strong> {t.created_by || '—'}
            </div>
            <div>
              <strong>Assigned At:</strong> {fmtDate(t.assigned_at)}
            </div>
            <div>
              <strong>Deadline:</strong> {fmtDate(t.deadline)}
            </div>
            <div>
              <strong>Estimated:</strong> {t.estimated_duration_minutes ? `${t.estimated_duration_minutes} min` : '—'}
            </div>
            <div>
              <strong>Actual:</strong> {t.actual_duration_minutes ? `${t.actual_duration_minutes} min` : '—'}
            </div>
            <div>
              <strong>Progress:</strong> <Progress value={t.progress_percent} />
            </div>
            <div>
              <strong>Status:</strong> <span style={statusStyle(t.status)}>{t.status}</span>
            </div>
          </div>

          {t.description && (
            <div style={{ marginBottom: 12 }}>
              <strong style={{ fontSize: 12.5 }}>Description</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13, whiteSpace: 'pre-wrap', color: '#334155' }}>{t.description}</p>
            </div>
          )}
          {t.instructions && (
            <div style={{ marginBottom: 12, background: '#ecfdf5', padding: 10, borderRadius: 8 }}>
              <strong style={{ fontSize: 12.5, color: '#065f46' }}>Instructions</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13, whiteSpace: 'pre-wrap', color: '#064e3b' }}>{t.instructions}</p>
            </div>
          )}
          {t.completion_notes && (
            <div style={{ marginBottom: 12, background: '#eff6ff', padding: 10, borderRadius: 8 }}>
              <strong style={{ fontSize: 12.5 }}>Completion Notes</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13 }}>{t.completion_notes}</p>
            </div>
          )}

          {isAdmin && t.status === 'Extension Requested' && (
            <div style={{ marginBottom: 14, padding: 14, borderRadius: 16, background: 'linear-gradient(135deg, #fff1f2, rgba(255,255,255,0.92))', border: '1px solid #fecdd3' }}>
              <strong style={{ fontSize: 12.5, color: '#9f1239' }}>Extension Request Pending Decision</strong>
              {(reqDeadlineIso || reqReason) && (
                <div style={{ marginTop: 6, fontSize: 12, color: '#881337' }}>
                  {reqDeadlineIso && (
                    <div>
                      <strong>Requested Deadline:</strong> {fmtDate(reqDeadlineIso)}
                    </div>
                  )}
                  {reqReason && (
                    <div style={{ marginTop: 2 }}>
                      <strong>Reason:</strong> {reqReason}
                    </div>
                  )}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
                <input
                  style={inputStyle}
                  type="datetime-local"
                  value={extDeadline}
                  onChange={(e) => setExtDeadline(e.target.value)}
                />
                <input
                  style={inputStyle}
                  placeholder="Decision comment (optional)"
                  value={extComment}
                  onChange={(e) => setExtComment(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" style={btn('primary')} disabled={busy} onClick={() => void decideExtension(true)}>
                  Approve Extension
                </button>
                <button type="button" style={btn('danger')} disabled={busy} onClick={() => void decideExtension(false)}>
                  Reject
                </button>
              </div>
            </div>
          )}

          {!isTerminal && (isAdmin || isAssignedToMe) && (
            <div style={{ marginBottom: 14, padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <strong style={{ fontSize: 12.5 }}>Update Progress & Status</strong>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8 }}>
                <Field label="Status" style={{ marginBottom: 8 }}>
                  <select
                    style={inputStyle}
                    value={status}
                    onChange={(e) => setStatus(e.target.value as typeof status)}
                  >
                    {(['Acknowledged', 'In Progress', 'On Hold', 'Completed'] as const).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={`Progress: ${progress}%`} style={{ marginBottom: 8 }}>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={progress}
                    onChange={(e) => setProgress(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </Field>
                <Field label="Actual Duration (min, optional)" style={{ marginBottom: 8 }}>
                  <input
                    style={inputStyle}
                    type="number"
                    min={0}
                    value={actualMinutes}
                    onChange={(e) => setActualMinutes(e.target.value)}
                  />
                </Field>
                <Field label="Completion / Status Notes" style={{ marginBottom: 8 }}>
                  <input style={inputStyle} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </Field>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" style={btn('primary')} disabled={busy} onClick={() => void saveStatus()}>
                  Save Status Update
                </button>
                {isAssignedToMe && (
                  <>
                    <button
                      type="button"
                      style={btn('indigo')}
                      disabled={busy}
                      onClick={() => onRequestExtension(taskId, t.deadline)}
                    >
                      Request Extension
                    </button>
                    <button type="button" style={btn('danger')} disabled={busy} onClick={() => onReportBlocker(taskId)}>
                      Report Blocker
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 12.5 }}>Attachments ({(data?.attachments || []).length})</strong>
              <label style={btn('secondary', { cursor: 'pointer' })}>
                + Upload File
                <input
                  type="file"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    void uploadFile(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {(data?.attachments || []).length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>No attachments.</div>
            ) : (
              (data?.attachments || []).map((a: TaskAttachment) => (
                <div
                  key={a.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 0',
                    borderBottom: '1px solid #e2e8f0',
                    fontSize: 12,
                  }}
                >
                  <span>
                    {a.filename} ({Math.max(1, Math.round((a.size_bytes || 0) / 1024))} KB) — by {a.uploaded_by}
                  </span>
                  <button
                    type="button"
                    style={btn('secondary', { padding: '4px 8px' })}
                    onClick={() => {
                      TaskAPI.downloadAttachment(t.id, a.id, a.filename).catch((err) =>
                        notify(taskErrorMessage(err), 'error')
                      );
                    }}
                  >
                    Download
                  </button>
                </div>
              ))
            )}
          </div>

          <div>
            <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 8 }}>Activity History</strong>
            {(data?.activity || []).length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>No history yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(data?.activity || []).map((a) => {
                  const detailText = formatActivityDetails(a.action, a.details);
                  return (
                    <div key={a.id} style={{ fontSize: 12, borderLeft: '3px solid #0d9488', paddingLeft: 10 }}>
                      <div>
                        <strong>{a.actor}</strong> • {a.action}
                        {a.new_status ? ` (${a.old_status || '—'} → ${a.new_status})` : ''}
                      </div>
                      {detailText && (
                        <div style={{ fontSize: 11.5, color: '#334155', marginTop: 2 }}>{detailText}</div>
                      )}
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{fmtDate(a.created_at)}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// Extension request / blocker
// ---------------------------------------------------------------------------
const ExtensionModal: React.FC<{
  taskId: number;
  deadline: string | null;
  onClose: () => void;
  onSaved: () => void;
  notify: Notify;
}> = ({ taskId, deadline, onClose, onSaved, notify }) => {
  const [newDeadline, setNewDeadline] = useState(toLocalInput(deadline));
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeadline || reason.trim().length < 3) {
      notify('Provide a proposed deadline and a reason.', 'error');
      return;
    }
    setSaving(true);
    try {
      await TaskAPI.requestExtension(taskId, toIso(newDeadline), reason.trim());
      notify('Extension request sent to admin.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Request Deadline Extension"
      onClose={onClose}
      footer={
        <>
          <button type="button" style={btn('secondary')} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="ext-form" style={btn('indigo')} disabled={saving}>
            Submit Request
          </button>
        </>
      }
    >
      <form id="ext-form" onSubmit={submit}>
        <Field label="Proposed New Deadline *">
          <input
            style={inputStyle}
            type="datetime-local"
            value={newDeadline}
            onChange={(e) => setNewDeadline(e.target.value)}
            required
          />
        </Field>
        <Field label="Reason *">
          <textarea
            style={{ ...inputStyle, minHeight: 90, resize: 'vertical' }}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain why more time is needed…"
            required
          />
        </Field>
      </form>
    </Modal>
  );
};

const BlockerModal: React.FC<{
  taskId: number;
  onClose: () => void;
  onSaved: () => void;
  notify: Notify;
}> = ({ taskId, onClose, onSaved, notify }) => {
  const [description, setDescription] = useState('');
  const [putOnHold, setPutOnHold] = useState(true);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (description.trim().length < 3) {
      notify('Describe the blocker first.', 'error');
      return;
    }
    setSaving(true);
    try {
      await TaskAPI.reportBlocker(taskId, description.trim(), putOnHold);
      notify('Blocker reported to administrator.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Report Blocker / Difficulty"
      onClose={onClose}
      footer={
        <>
          <button type="button" style={btn('secondary')} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="blocker-form" style={btn('danger')} disabled={saving}>
            Report Blocker
          </button>
        </>
      }
    >
      <form id="blocker-form" onSubmit={submit}>
        <Field label="Describe the difficulty or blocker *">
          <textarea
            style={{ ...inputStyle, minHeight: 100, resize: 'vertical' }}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is blocking progress?"
            required
          />
        </Field>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
          <input type="checkbox" checked={putOnHold} onChange={(e) => setPutOnHold(e.target.checked)} />
          Put task status On Hold
        </label>
      </form>
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// Reminder config
// ---------------------------------------------------------------------------
const ReminderModal: React.FC<{ onClose: () => void; notify: Notify }> = ({ onClose, notify }) => {
  const [cfg, setCfg] = useState<ReminderConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await TaskAPI.getReminderConfig();
        if (!cancelled) setCfg(data);
      } catch (err) {
        if (!cancelled) notify(taskErrorMessage(err), 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [notify]);

  const save = async () => {
    if (!cfg) return;
    setSaving(true);
    try {
      await TaskAPI.updateReminderConfig(cfg);
      notify('Reminder settings saved.', 'success');
      onClose();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Reminder & Notification Preferences"
      onClose={onClose}
      footer={
        <>
          <button type="button" style={btn('secondary')} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" style={btn('primary')} onClick={() => void save()} disabled={saving || loading || !cfg}>
            Save Preferences
          </button>
        </>
      }
    >
      {loading || !cfg ? (
        <div style={{ textAlign: 'center', padding: 20, color: 'var(--text-secondary)' }}>Loading preferences…</div>
      ) : (
        <>
          {(
            [
              ['notify_on_assign', 'Notify immediately on task assignment'],
              ['remind_24h_before', 'Remind 24 hours before deadline'],
              ['remind_2h_before', 'Remind 2 hours before deadline'],
              ['remind_at_deadline', 'Remind at exact deadline'],
              ['enable_push', 'Enable browser/device Web Push notifications'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, marginBottom: 10 }}>
              <input
                type="checkbox"
                checked={Boolean(cfg[key])}
                onChange={(e) => setCfg({ ...cfg, [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 6 }}>
            <Field label="Overdue Repeat (minutes, 0 = off)">
              <input
                style={inputStyle}
                type="number"
                min={0}
                max={10080}
                value={cfg.overdue_repeat_minutes}
                onChange={(e) => setCfg({ ...cfg, overdue_repeat_minutes: Number(e.target.value || 0) })}
              />
            </Field>
            <Field label="Custom Pre-Deadline Minutes">
              <input
                style={inputStyle}
                value={(cfg.custom_intervals_minutes || []).join(', ')}
                onChange={(e) =>
                  setCfg({
                    ...cfg,
                    custom_intervals_minutes: e.target.value
                      .split(',')
                      .map((x) => parseInt(x.trim(), 10))
                      .filter((n) => Number.isFinite(n) && n > 0),
                  })
                }
                placeholder="e.g. 720, 30"
              />
            </Field>
          </div>
        </>
      )}
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// Task Manager user (login id + password)
// ---------------------------------------------------------------------------
const UserModal: React.FC<{
  existing?: TaskUser;
  onClose: () => void;
  onSaved: () => void;
  notify: Notify;
}> = ({ existing, onClose, onSaved, notify }) => {
  const isEdit = Boolean(existing);
  const [username, setUsername] = useState(existing?.username || '');
  const [fullName, setFullName] = useState(existing?.full_name || '');
  const [role, setRole] = useState<'employee' | 'admin'>(existing?.role || 'employee');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      notify('Username is required.', 'error');
      return;
    }
    if (!isEdit && password.length < 6) {
      notify('Set a password of at least 6 characters.', 'error');
      return;
    }
    if (isEdit && password && password.length < 6) {
      notify('New password must be at least 6 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (isEdit && existing) {
        await TaskAPI.updateUser(existing.id, {
          full_name: fullName.trim(),
          role,
          password: password || undefined,
        });
        notify(password ? 'User updated and password reset.' : 'User updated.', 'success');
      } else {
        await TaskAPI.createUser({
          username: username.trim(),
          full_name: fullName.trim(),
          role,
          password,
        });
        notify('Task Manager user created. Share the username and password.', 'success');
      }
      onSaved();
      onClose();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isEdit && existing ? `Edit User: ${existing.username}` : 'Add Task Manager User'}
      subtitle="Every Task Manager user signs in with a username and password."
      onClose={onClose}
      footer={
        <>
          <button type="button" style={btn('secondary')} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="user-form" style={btn('primary')} disabled={saving}>
            {isEdit ? 'Save Changes' : 'Create User'}
          </button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Username / Login ID *">
            <input
              style={inputStyle}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={isEdit}
              pattern="[A-Za-z0-9_.-]{3,64}"
              placeholder="e.g. rahul_ops"
              required
            />
          </Field>
          <Field label="Full Name">
            <input
              style={inputStyle}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
            />
          </Field>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Role">
            <select style={inputStyle} value={role} onChange={(e) => setRole(e.target.value as 'employee' | 'admin')}>
              <option value="employee">Employee</option>
              <option value="admin">Task Admin</option>
            </select>
          </Field>
          <Field
            label={isEdit ? 'New Password (leave blank to keep)' : 'Password *'}
            hint={isEdit ? 'Fill to reset the password.' : 'Minimum 6 characters.'}
          >
            <input
              style={inputStyle}
              type="password"
              minLength={isEdit ? undefined : 6}
              maxLength={72}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required={!isEdit}
              autoComplete="new-password"
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------
export const TaskManager: React.FC<TaskManagerProps> = ({ onShowToast, standalone }) => {
  const notify = useCallback<Notify>(
    (msg, type = 'info') => {
      onShowToast(msg, type);
    },
    [onShowToast]
  );

  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<TaskAuthUser | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('employee');
  const [adminTab, setAdminTab] = useState<AdminTab>(() => {
    const tab = new URLSearchParams(window.location.search).get('tab');
    return tab === 'employees' || tab === 'activity' || tab === 'team' ? tab : 'tasks';
  });

  // Login form
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Data
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [myData, setMyData] = useState<MyTasksData>(EMPTY_MY);
  const [employees, setEmployees] = useState<AssignableEmployee[]>([]);
  const [taskUsers, setTaskUsers] = useState<TaskUser[]>([]);
  const [notifications, setNotifications] = useState<TaskNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);

  // Admin filters
  const [filterEmployee, setFilterEmployee] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [adminKpiMode, setAdminKpiMode] = useState<'' | 'pending_only' | 'approaching_only'>('');
  const [filterSearch, setFilterSearch] = useState('');
  const [debouncedFilterSearch, setDebouncedFilterSearch] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');

  // Employee filters
  const [bucket, setBucket] = useState<TaskBucket>('all');
  const [empSearch, setEmpSearch] = useState('');
  const [debouncedEmpSearch, setDebouncedEmpSearch] = useState('');
  const adminReqIdRef = useRef(0);
  const mineReqIdRef = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedFilterSearch(filterSearch), 250);
    return () => clearTimeout(t);
  }, [filterSearch]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedEmpSearch(empSearch), 250);
    return () => clearTimeout(t);
  }, [empSearch]);

  // Task table pagination keeps large workspaces responsive.
  const [taskPage, setTaskPage] = useState(1);

  // Push
  const [pushStatus, setPushStatus] = useState<'unsupported' | 'denied' | 'prompt' | 'subscribed'>('prompt');

  // UI
  const [modal, setModal] = useState<ModalState>(null);
  const [wsStatus, setWsStatus] = useState<'online' | 'connecting' | 'offline'>('connecting');

  // Deep links: ?tab=team&action=add-user and push click-through ?taskId=...
  const applyDeepLink = useCallback((me: TaskAuthUser) => {
    const params = new URLSearchParams(window.location.search);
    let changed = false;

    if (me.is_admin && params.get('action') === 'add-user') {
      setViewMode('admin');
      setAdminTab('team');
      setModal({ type: 'user' });
      params.delete('action');
      changed = true;
    } else {
      const rawTaskId = params.get('taskId');
      const taskId = rawTaskId ? Number(rawTaskId) : 0;
      if (Number.isFinite(taskId) && taskId > 0) {
        setModal({ type: 'detail', taskId });
        params.delete('taskId');
        changed = true;
      }
    }

    if (changed) {
      const url = new URL(window.location.href);
      url.search = params.toString();
      window.history.replaceState({}, '', url);
    }
  }, []);

  // ---- session bootstrap -------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await TaskAPI.me();
        if (!cancelled) {
          setUser(me);
          setViewMode(me.is_admin ? 'admin' : 'employee');
          applyDeepLink(me);
        }
      } catch {
        /* not signed in to the task portal */
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyDeepLink]);

  // Service worker push click-through: focus the app and open the task.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; taskId?: number | string | null; url?: string } | null;
      if (!data || data.type !== 'OPEN_TASK') return;
      let rawId: string | number | null | undefined = data.taskId;
      if ((rawId === null || rawId === undefined || rawId === '') && data.url) {
        try {
          rawId = new URL(data.url, window.location.origin).searchParams.get('taskId');
        } catch {
          rawId = null;
        }
      }
      const taskId = Number(rawId);
      if (Number.isFinite(taskId) && taskId > 0) {
        setModal({ type: 'detail', taskId });
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  // Remove the old /tasks/ service worker from browsers that used the static portal.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        for (const reg of regs) {
          const url = reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || '';
          if (url.includes('/tasks/sw.js')) void reg.unregister();
        }
      })
      .catch(() => {
        /* service worker cleanup is best-effort */
      });
  }, []);

  useEffect(() => {
    const handler = () => {
      setUser(null);
      notify('Your Task Manager session expired. Please sign in again.', 'warning');
    };
    window.addEventListener('task-auth-expired', handler);
    return () => window.removeEventListener('task-auth-expired', handler);
  }, [notify]);

  // Close the notifications panel when tapping anywhere outside it.
  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const panel = notifRef.current;
      if (panel && !panel.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [notifOpen]);

  // ---- data loaders ------------------------------------------------------
  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await TaskAPI.getNotifications();
      setNotifications(data.items || []);
      setUnread(data.unread_count || 0);
    } catch {
      /* notifications are non-critical */
    }
  }, [user]);

  const loadAdminDirectory = useCallback(async () => {
    if (!user?.is_admin) return;
    try {
      const [emps, users] = await Promise.all([
        TaskAPI.getAssignableEmployees(),
        TaskAPI.listUsers(),
      ]);
      setEmployees(emps);
      setTaskUsers(users);
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    }
  }, [user, notify]);

  const loadAdminOverview = useCallback(async () => {
    if (!user?.is_admin) return;
    const reqId = ++adminReqIdRef.current;
    setLoading(true);
    try {
      const params: AdminTaskFilters = {};
      if (filterEmployee) params.employee = filterEmployee;
      if (filterPriority) params.priority = filterPriority;
      if (adminKpiMode === 'pending_only') {
        params.pending_only = true;
      } else if (adminKpiMode === 'approaching_only') {
        params.approaching_only = true;
      } else if (filterStatus) {
        params.status = filterStatus;
      }
      if (debouncedFilterSearch.trim()) params.search = debouncedFilterSearch.trim();
      if (filterFrom) params.date_from = new Date(`${filterFrom}T00:00:00`).toISOString();
      if (filterTo) params.date_to = new Date(`${filterTo}T23:59:59.999`).toISOString();
      const ov = await TaskAPI.getAdminOverview(params);
      if (reqId === adminReqIdRef.current) {
        setOverview(ov);
      }
    } catch (err) {
      if (reqId === adminReqIdRef.current) {
        notify(taskErrorMessage(err), 'error');
      }
    } finally {
      if (reqId === adminReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [user, filterEmployee, filterPriority, filterStatus, adminKpiMode, debouncedFilterSearch, filterFrom, filterTo, notify]);

  const loadAdmin = useCallback(async () => {
    await Promise.all([loadAdminOverview(), loadAdminDirectory()]);
  }, [loadAdminOverview, loadAdminDirectory]);

  const loadMine = useCallback(async () => {
    if (!user) return;
    const reqId = ++mineReqIdRef.current;
    setLoading(true);
    try {
      const data = await TaskAPI.getMyTasks({
        bucket,
        search: debouncedEmpSearch.trim() || undefined,
        tz_offset_minutes: -new Date().getTimezoneOffset(),
      });
      if (reqId === mineReqIdRef.current) {
        setMyData(data);
      }
    } catch (err) {
      if (reqId === mineReqIdRef.current) {
        notify(taskErrorMessage(err), 'error');
      }
    } finally {
      if (reqId === mineReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [user, bucket, debouncedEmpSearch, notify]);

  const refreshActive = useCallback(async () => {
    if (!user) return;
    if (viewMode === 'admin' && user.is_admin) {
      await Promise.all([loadAdminOverview(), loadNotifications()]);
    } else {
      await Promise.all([loadMine(), loadNotifications()]);
    }
  }, [user, viewMode, loadAdminOverview, loadMine, loadNotifications]);

  // Keep the latest refresh function without forcing the WebSocket to reconnect
  // every time a filter changes.
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    refreshRef.current = refreshActive;
  }, [refreshActive]);

  useEffect(() => {
    if (!user || viewMode !== 'admin' || !user.is_admin) return;
    const timer = setTimeout(() => {
      void loadAdminDirectory();
    }, 0);
    return () => clearTimeout(timer);
  }, [user, viewMode, loadAdminDirectory]);

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      if (viewMode === 'admin' && user.is_admin) {
        void loadAdminOverview();
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [user, viewMode, loadAdminOverview]);

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      if (viewMode === 'employee' || !user.is_admin) {
        void loadMine();
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [user, viewMode, loadMine]);

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      void loadNotifications();
    }, 0);
    return () => clearTimeout(timer);
  }, [user, loadNotifications]);

  // ---- live updates ------------------------------------------------------
  useEffect(() => {
    if (!user) return;
    let stopped = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let socket: WebSocket | null = null;
    let ping: ReturnType<typeof setInterval> | null = null;

    const connect = () => {
      if (stopped) return;
      setWsStatus('connecting');
      try {
        socket = TaskAPI.connectWebSocket();
      } catch {
        setWsStatus('offline');
        return;
      }
      socket.onopen = () => {
        attempt = 0;
        setWsStatus('online');
        ping = setInterval(() => {
          if (socket && socket.readyState === WebSocket.OPEN) socket.send('ping');
        }, 25000);
      };
      socket.onmessage = (event) => {
        if (event.data === 'pong') return;
        try {
          const parsed = JSON.parse(event.data) as { type?: string; notification?: TaskNotification };
          if (parsed.type === 'task_notification') {
            if (parsed.notification?.title) notify(parsed.notification.title, 'info');
            void refreshRef.current();
          }
        } catch {
          /* ignore malformed frames */
        }
      };
      socket.onclose = (event) => {
        if (ping) clearInterval(ping);
        ping = null;
        setWsStatus('offline');
        if (stopped) return;
        const reconnect = () => {
          attempt += 1;
          const delay = Math.min(30000, 1500 * Math.pow(1.6, attempt));
          timer = setTimeout(connect, delay);
        };
        if (event.code === 4001) {
          // Access token expired: try refreshing once, with bounded backoff on failure.
          void refreshTaskSession().then((ok) => {
            if (stopped) return;
            if (ok) {
              attempt = 0;
              timer = setTimeout(connect, 400);
            } else if (attempt < 3) {
              reconnect();
            }
          });
        } else {
          reconnect();
        }
      };
      socket.onerror = () => setWsStatus('offline');
    };

    connect();

    const poll = setInterval(() => {
      void refreshRef.current();
    }, 30000);

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (ping) clearInterval(ping);
      clearInterval(poll);
      try {
        socket?.close();
      } catch {
        /* ignore */
      }
    };
  }, [user, notify]);

  // ---- push status -------------------------------------------------------
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        if (!cancelled) setPushStatus('unsupported');
        return;
      }
      if (Notification.permission === 'denied') {
        if (!cancelled) setPushStatus('denied');
        return;
      }
      if (Notification.permission !== 'granted') {
        if (!cancelled) setPushStatus('prompt');
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration('/');
        if (reg) void reg.update().catch(() => undefined);
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (!cancelled) setPushStatus(sub ? 'subscribed' : 'prompt');
      } catch {
        if (!cancelled) setPushStatus('prompt');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const enablePush = async () => {
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        notify('Push notifications are not supported by this browser.', 'error');
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        notify('Notification permission was denied.', 'warning');
        setPushStatus('denied');
        return;
      }
      const reg = await navigator.serviceWorker.register('/task-manager-sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      void reg.update().catch(() => undefined);
      const publicKey = await TaskAPI.getVapidPublicKey();
      if (!publicKey) {
        notify('Push is not configured on the server yet.', 'warning');
        return;
      }
      const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
      const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
      const raw = window.atob(base64);
      const keyBytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i += 1) keyBytes[i] = raw.charCodeAt(i);
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes });
      }
      await TaskAPI.subscribePush(sub.toJSON());
      setPushStatus('subscribed');
      notify('Push notifications enabled.', 'success');
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    }
  };

  const sendTestPush = async () => {
    try {
      const res = await TaskAPI.testPush();
      notify(`Sent test push to ${res.sent_count || 0} device(s).`, 'success');
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    }
  };

  // ---- auth actions ------------------------------------------------------
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!loginUsername.trim() || !loginPassword) {
      setLoginError('Enter your username and password.');
      return;
    }
    setLoggingIn(true);
    try {
      const me = await TaskAPI.login(loginUsername.trim(), loginPassword);
      setUser(me);
      setViewMode(me.is_admin ? 'admin' : 'employee');
      applyDeepLink(me);
      setLoginPassword('');
      notify(`Welcome, ${me.username}.`, 'success');
    } catch (err) {
      setLoginError(taskErrorMessage(err));
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (sub?.endpoint) {
          await TaskAPI.unsubscribePush(sub.endpoint).catch(() => undefined);
          await sub.unsubscribe().catch(() => undefined);
        }
      }
    } catch {
      /* push cleanup is best-effort */
    }
    try {
      await TaskAPI.logout();
    } catch {
      taskTokens.clear();
    }
    setUser(null);
    setOverview(null);
    setMyData(EMPTY_MY);
    setEmployees([]);
    setTaskUsers([]);
    setNotifications([]);
    setUnread(0);
    setModal(null);
  };

  // ---- notifications -----------------------------------------------------
  const openNotification = (n: TaskNotification) => {
    setNotifOpen(false);

    // Open the task immediately; marking read happens in the background so a
    // slow request can never block the click.
    const metaTaskId = Number((n.metadata as Record<string, unknown> | null)?.task_id);
    const taskId = n.task_id ?? (Number.isFinite(metaTaskId) && metaTaskId > 0 ? metaTaskId : null);
    if (taskId) {
      setModal({ type: 'detail', taskId });
    } else {
      notify(n.message || n.title, 'info');
    }

    if (!n.is_read) {
      void (async () => {
        try {
          await TaskAPI.markNotificationsRead({ notification_ids: [n.id] });
          await loadNotifications();
        } catch {
          /* ignore */
        }
      })();
    }
  };

  const markAllRead = async () => {
    try {
      await TaskAPI.markNotificationsRead({ mark_all: true });
      await loadNotifications();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    }
  };

  // ---- quick actions -----------------------------------------------------
  const quickStatus = async (taskId: number, status: 'In Progress' | 'Completed', progressPercent: number) => {
    try {
      await TaskAPI.updateStatus(taskId, { status, progress_percent: progressPercent });
      notify(status === 'Completed' ? 'Task marked Completed!' : 'Task started.', 'success');
      await refreshActive();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    }
  };

  const acknowledge = async (taskId: number) => {
    try {
      await TaskAPI.acknowledge(taskId);
      notify('Task acknowledged.', 'success');
      await refreshActive();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    }
  };

  const cancelTask = async (taskId: number) => {
    const reason = window.prompt('Reason for cancelling this task (optional):');
    if (reason === null) return;
    try {
      await TaskAPI.cancel(taskId, reason);
      notify('Task cancelled.', 'info');
      await refreshActive();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    }
  };

  const toggleUser = async (u: TaskUser) => {
    try {
      await TaskAPI.updateUser(u.id, { is_active: !u.is_active });
      notify(`User ${u.username} ${u.is_active ? 'disabled' : 'enabled'}.`, 'info');
      await loadAdmin();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    }
  };

  const deleteUser = async (u: TaskUser) => {
    if (!window.confirm(`Delete Task Manager user '${u.username}'? Their tasks stay, but they can no longer sign in.`)) return;
    try {
      await TaskAPI.deleteUser(u.id);
      notify(`Deleted user ${u.username}.`, 'info');
      await loadAdmin();
    } catch (err) {
      notify(taskErrorMessage(err), 'error');
    }
  };

  const meLower = (user?.username || '').toLowerCase();

  // ---- login screen ------------------------------------------------------
  if (booting) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: standalone ? '100vh' : '60vh', gap: 10 }}>
        <RefreshCw size={18} className="spin" color="#0d9488" />
        <span style={{ fontSize: 13, color: '#475569' }}>Loading Task Manager…</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className="tm-app tm-login"
        style={{
          minHeight: standalone ? '100vh' : 'calc(100vh - 90px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 16px',
          background: 'linear-gradient(135deg, #070b0f 0%, #0f172a 52%, #082f2c 100%)',
          overflowY: 'auto',
        }}
      >
        <div className="tm-login-card" style={{ ...cardStyle, width: '100%', maxWidth: 420, padding: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'linear-gradient(135deg, #14b8a6, #0d9488)',
                color: '#fff',
                boxShadow: '0 10px 20px -8px rgba(13,148,136,0.75)',
              }}
            >
              <ShieldCheck size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a' }}>Colortek Task Manager</h2>
              <p style={{ margin: 0, fontSize: 12, color: '#475569' }}>Sign in with your login ID and password</p>
            </div>
          </div>

          <div
            style={{
              margin: '14px 0 18px',
              padding: 11,
              borderRadius: 14,
              background: 'rgba(13, 148, 136, 0.08)',
              border: '1px solid rgba(13, 148, 136, 0.2)',
              color: '#0f766e',
              fontSize: 11.5,
              lineHeight: 1.5,
            }}
          >
            Employees and admins share this portal. Admins can assign tasks to anyone; employees can raise tasks and
            follow-ups for Task Manager Administrators. Accounts are managed under Team / Logins.
          </div>

          <form onSubmit={handleLogin}>
            <Field label="Login ID">
              <input
                style={inputStyle}
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                required
              />
            </Field>
            <Field label="Password">
              <div style={{ position: 'relative' }}>
                <input
                  style={{ ...inputStyle, paddingRight: 38 }}
                  type={showPassword ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    color: 'var(--text-secondary)',
                  }}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </Field>

            {loginError && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  gap: 6,
                  alignItems: 'flex-start',
                  background: '#fee2e2',
                  color: '#991b1b',
                  padding: '8px 10px',
                  borderRadius: 8,
                  fontSize: 12,
                  marginBottom: 12,
                }}
              >
                <AlertCircle size={14} style={{ marginTop: 1, flexShrink: 0 }} />
                <span>{loginError}</span>
              </div>
            )}

            <button type="submit" style={btn('primary', { width: '100%', padding: '10px 12px' })} disabled={loggingIn}>
              {loggingIn ? <RefreshCw size={15} className="spin" /> : <Key size={15} />}
              {loggingIn ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <p style={{ margin: '14px 0 0', fontSize: 11.5, color: 'var(--text-secondary)', textAlign: 'center' }}>
            No password yet? Ask your Task Manager administrator to create or reset it.
          </p>
        </div>
      </div>
    );
  }

  // ---- authenticated shell ----------------------------------------------
  const adminView = viewMode === 'admin' && user.is_admin;
  const adminSummary = overview?.summary;

  const kpis: Array<{
    id: string;
    label: string;
    value: number;
    color: string;
    status: string;
    kpiMode: '' | 'pending_only' | 'approaching_only';
  }> = [
    { id: 'total', label: 'Total Assigned', value: adminSummary?.total_tasks ?? 0, color: '#0f172a', status: '', kpiMode: '' },
    { id: 'completed', label: 'Completed', value: adminSummary?.completed_tasks ?? 0, color: '#0d9488', status: 'Completed', kpiMode: '' },
    { id: 'in_progress', label: 'In Progress', value: adminSummary?.in_progress_tasks ?? 0, color: '#0f766e', status: 'In Progress', kpiMode: '' },
    { id: 'pending', label: 'Pending', value: adminSummary?.pending_tasks ?? 0, color: '#18181b', status: '', kpiMode: 'pending_only' },
    { id: 'overdue', label: 'Overdue', value: adminSummary?.overdue_tasks ?? 0, color: '#dc2626', status: 'Overdue', kpiMode: '' },
    { id: 'approaching', label: 'Due < 24h', value: adminSummary?.approaching_deadline_tasks ?? 0, color: '#0d9488', status: '', kpiMode: 'approaching_only' },
  ];

  const mySummary = myData.summary;
  const myKpis: Array<{ key: TaskBucket; label: string; value: number; color: string }> = [
    { key: 'all', label: 'Active Tasks', value: mySummary.active, color: '#0f172a' },
    { key: 'due_today', label: 'Due Today', value: mySummary.due_today, color: '#0d9488' },
    { key: 'upcoming', label: 'Upcoming', value: mySummary.upcoming, color: '#0f766e' },
    { key: 'overdue', label: 'Overdue', value: mySummary.overdue, color: '#dc2626' },
    { key: 'high_priority', label: 'High / Urgent', value: mySummary.high_priority, color: '#b91c1c' },
    { key: 'completed', label: 'Completed', value: mySummary.completed, color: '#0d9488' },
    { key: 'sent_to_admin', label: 'Sent to Admin', value: mySummary.sent_to_admin, color: '#0f172a' },
  ];

  const adminTasks = overview?.tasks || [];
  const myTasks = myData.tasks || [];

  // Every Task Manager login shows up here, even before it has any tasks.
  const employeeRows = (() => {
    const stats = new Map((overview?.employee_stats || []).map((s) => [s.employee.toLowerCase(), s]));
    const rows = taskUsers.map((u) => {
      const s = stats.get(u.username.toLowerCase());
      stats.delete(u.username.toLowerCase());
      return {
        key: `user-${u.id}`,
        username: u.username,
        fullName: u.full_name || '',
        role: u.role,
        isActive: u.is_active,
        total_assigned: s?.total_assigned ?? 0,
        completed: s?.completed ?? 0,
        in_progress: s?.in_progress ?? 0,
        pending: s?.pending ?? 0,
        overdue: s?.overdue ?? 0,
        completion_rate: s?.completion_rate ?? 0,
      };
    });
    for (const s of stats.values()) {
      rows.push({
        key: `stat-${s.employee}`,
        username: s.employee,
        fullName: '',
        role: 'employee' as const,
        isActive: true,
        total_assigned: s.total_assigned,
        completed: s.completed,
        in_progress: s.in_progress,
        pending: s.pending,
        overdue: s.overdue,
        completion_rate: s.completion_rate,
      });
    }
    return rows.sort((a, b) => a.username.localeCompare(b.username));
  })();

  const selectAdminTab = (tab: AdminTab) => {
    setAdminTab(tab);
    setTaskPage(1);
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'task_manager');
    if (tab === 'tasks') url.searchParams.delete('tab');
    else url.searchParams.set('tab', tab);
    window.history.replaceState({}, '', url);
  };

  const exportTasksCsv = (tasks: Task[]) => {
    if (!tasks.length) {
      notify('There are no tasks to export.', 'warning');
      return;
    }
    const header = ['Code', 'Title', 'Assigned To', 'Priority', 'Status', 'Progress', 'Deadline', 'Created By'];
    const rows = tasks.map((t) => [
      t.task_code,
      t.title,
      (t.assigned_to || []).join('; '),
      t.priority,
      t.status,
      `${t.progress_percent ?? 0}%`,
      t.deadline || '',
      t.created_by || '',
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `task-manager-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    notify(`Exported ${tasks.length} task(s) to CSV.`, 'success');
  };

  const renderTaskTable = (tasks: Task[], admin: boolean) => {
    const totalPages = Math.max(1, Math.ceil(tasks.length / TASK_PAGE_SIZE));
    const currentPage = Math.min(taskPage, totalPages);
    const start = (currentPage - 1) * TASK_PAGE_SIZE;
    const visibleTasks = tasks.slice(start, start + TASK_PAGE_SIZE);

    return (
      <>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                {['Code', 'Task', 'Assigned To', 'Priority', 'Status', 'Progress', 'Deadline', 'Actions'].map((h) => (
                  <th
                    key={h}
                    style={{
                      padding: '9px 10px',
                      borderBottom: '1px solid #e2e8f0',
                      fontSize: 10.5,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: 'var(--text-secondary)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)' }}>
                    {admin ? 'No tasks match your filters.' : 'No tasks in this category.'}
                  </td>
                </tr>
              ) : (
                visibleTasks.map((t) => {
                  const assignedToMe = (t.assigned_to || []).some((u) => String(u).toLowerCase() === meLower);
                  const terminal = t.status === 'Completed' || t.status === 'Cancelled';
                  return (
                    <tr key={t.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '9px 10px', fontWeight: 700, whiteSpace: 'nowrap' }}>{t.task_code}</td>
                      <td style={{ padding: '9px 10px', minWidth: 200 }}>
                        <div style={{ fontWeight: 700 }}>{t.title}</div>
                        {t.description && (
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{t.description.slice(0, 80)}</div>
                        )}
                        {!admin && !assignedToMe && (
                          <div style={{ fontSize: 10.5, color: '#0d9488', fontWeight: 600, marginTop: 2 }}>
                            Sent to admin: {(t.assigned_to || []).join(', ')}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '9px 10px', maxWidth: 170 }}>
                        {(t.assigned_to || []).map((u) => (
                          <span key={u} style={{ ...priorityStyle('Low'), margin: '1px 2px' }}>
                            {u}
                          </span>
                        ))}
                      </td>
                      <td style={{ padding: '9px 10px' }}>
                        <span style={priorityStyle(t.priority)}>{t.priority}</span>
                      </td>
                      <td style={{ padding: '9px 10px' }}>
                        <span style={statusStyle(t.status)}>{t.status}</span>
                      </td>
                      <td style={{ padding: '9px 10px', minWidth: 90 }}>
                        <Progress value={t.progress_percent} />
                      </td>
                      <td style={{ padding: '9px 10px', fontSize: 11, whiteSpace: 'nowrap' }}>{fmtDate(t.deadline)}</td>
                      <td style={{ padding: '9px 10px' }}>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          <button type="button" style={btn('secondary', { padding: '5px 8px', fontSize: 11 })} onClick={() => setModal({ type: 'detail', taskId: t.id })}>
                            {admin ? 'Details' : 'Open'}
                          </button>
                          {admin && (
                            <>
                              <button type="button" style={btn('secondary', { padding: '5px 8px', fontSize: 11 })} onClick={() => setModal({ type: 'create', task: t })}>
                                Edit
                              </button>
                              {!terminal && (
                                <button type="button" style={btn('danger', { padding: '5px 8px', fontSize: 11 })} onClick={() => void cancelTask(t.id)}>
                                  Cancel
                                </button>
                              )}
                            </>
                          )}
                          {!admin && assignedToMe && t.status === 'Assigned' && (
                            <button type="button" style={btn('indigo', { padding: '5px 8px', fontSize: 11 })} onClick={() => void acknowledge(t.id)}>
                              Acknowledge
                            </button>
                          )}
                          {!admin && assignedToMe && !terminal && t.status !== 'In Progress' && (
                            <button type="button" style={btn('primary', { padding: '5px 8px', fontSize: 11 })} onClick={() => void quickStatus(t.id, 'In Progress', 10)}>
                              Start
                            </button>
                          )}
                          {!admin && assignedToMe && !terminal && (
                            <button type="button" style={btn('primary', { padding: '5px 8px', fontSize: 11 })} onClick={() => void quickStatus(t.id, 'Completed', 100)}>
                              Complete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {tasks.length > TASK_PAGE_SIZE && (
          <div className="tm-pagination">
            <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              Showing <strong>{start + 1}</strong>–<strong>{Math.min(start + TASK_PAGE_SIZE, tasks.length)}</strong> of{' '}
              <strong>{tasks.length}</strong> tasks
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button type="button" style={btn('secondary')} disabled={currentPage <= 1} onClick={() => setTaskPage(currentPage - 1)}>
                Previous
              </button>
              <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Page {currentPage} of {totalPages}
              </span>
              <button type="button" style={btn('secondary')} disabled={currentPage >= totalPages} onClick={() => setTaskPage(currentPage + 1)}>
                Next
              </button>
            </div>
          </div>
        )}
      </>
    );
  };

  const tabBtn = (tab: AdminTab, label: string) => (
    <button
      key={tab}
      type="button"
      onClick={() => selectAdminTab(tab)}
      style={{
        ...btn('ghost', { borderRadius: 999, padding: '7px 15px' }),
        background: adminTab === tab ? 'linear-gradient(135deg, #0a0f14 0%, #0d9488 100%)' : 'transparent',
        color: adminTab === tab ? '#ffffff' : '#334155',
        fontWeight: adminTab === tab ? 800 : 600,
        boxShadow: adminTab === tab ? '0 8px 18px -8px rgba(13,148,136,0.75)' : 'none',
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="tm-app" style={{ padding: 18, paddingBottom: 40, minHeight: standalone ? '100vh' : undefined }}>
      {/* Header */}
      <div
        className="tm-header"
        style={{
          ...cardStyle,
          padding: '14px 18px',
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'linear-gradient(135deg, #14b8a6, #0d9488)',
              color: '#fff',
              boxShadow: '0 8px 20px -6px rgba(20,184,166,0.75)',
            }}
          >
            <CheckSquareIcon />
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.15, color: '#ffffff' }}>Task Manager</div>
            <div className="tm-subtitle" style={{ fontSize: 11, color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  display: 'inline-block',
                  background: wsStatus === 'online' ? '#14b8a6' : wsStatus === 'connecting' ? '#f59e0b' : '#ef4444',
                  boxShadow: wsStatus === 'online' ? '0 0 8px rgba(20,184,166,0.85)' : undefined,
                }}
              />
              {wsStatus === 'online' ? 'Live' : wsStatus === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
              <span>•</span>
              {user.username} ({user.is_admin ? 'Boss / Admin' : 'Employee'})
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            style={btn('secondary', { padding: '7px 12px', background: 'rgba(255,255,255,0.14)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.24)' })}
            onClick={() => void enablePush()}
            disabled={pushStatus === 'unsupported' || pushStatus === 'denied'}
            title="Browser push notifications"
          >
            <Bell size={14} />
            {pushStatus === 'subscribed' ? 'Push Active' : pushStatus === 'unsupported' ? 'Push Unsupported' : pushStatus === 'denied' ? 'Push Blocked' : 'Enable Push'}
          </button>
          {pushStatus === 'subscribed' && (
            <button
              type="button"
              style={btn('secondary', { padding: '7px 12px', background: 'rgba(255,255,255,0.12)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.22)' })}
              onClick={() => void sendTestPush()}
            >
              Test Push
            </button>
          )}

          <div ref={notifRef} style={{ position: 'relative' }}>
            <button
              type="button"
              style={btn('secondary', { padding: '7px 11px', position: 'relative', background: 'rgba(255,255,255,0.14)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.24)' })}
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
            >
              <Bell size={14} />
              {unread > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -6,
                    minWidth: 17,
                    height: 17,
                    borderRadius: 999,
                    background: '#dc2626',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 4px',
                  }}
                >
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </button>
            {notifOpen && (
              <div
                className="tm-notif-panel"
                style={{
                  ...cardStyle,
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 8px)',
                  width: 340,
                  maxHeight: 400,
                  overflowY: 'auto',
                  zIndex: 50,
                  padding: 0,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderBottom: '1px solid #e2e8f0',
                  }}
                >
                  <strong style={{ fontSize: 12 }}>Notifications</strong>
                  <button type="button" style={btn('ghost', { fontSize: 11, padding: 2 })} onClick={() => void markAllRead()}>
                    Mark all read
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: 'var(--text-secondary)' }}>
                    No notifications yet.
                  </div>
                ) : (
                  notifications.slice(0, 30).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => void openNotification(n)}
                      style={{
                        display: 'block',
                        width: '100%',
                        textAlign: 'left',
                        border: 'none',
                        borderBottom: '1px solid #f1f5f9',
                        background: n.is_read ? 'rgba(255,255,255,0.85)' : 'rgba(20,184,166,0.1)',
                        padding: '9px 12px',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: 12, fontWeight: 700 }}>{n.title}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{n.message}</div>
                      <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{fmtDate(n.created_at)}</div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            style={btn('secondary', { padding: '7px 11px', background: 'rgba(255,255,255,0.14)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.24)' })}
            onClick={() => void refreshActive()}
            title="Refresh"
          >
            <RefreshCw size={14} className={loading ? 'spin' : undefined} />
          </button>

          {user.is_admin && (
            <button
              type="button"
              style={btn('primary', { padding: '7px 14px' })}
              onClick={() => {
                setViewMode(adminView ? 'employee' : 'admin');
                setTaskPage(1);
              }}
            >
              {adminView ? 'My Tasks View' : 'Admin Dashboard'}
            </button>
          )}

          <button type="button" style={btn('danger', { padding: '7px 14px' })} onClick={() => void handleLogout()}>
            <LogOut size={14} />
            Logout
          </button>
        </div>
      </div>

      {/* Overdue banner */}
      {((adminView && (adminSummary?.overdue_tasks || 0) > 0) || (!adminView && mySummary.overdue > 0)) && (
        <div
          className="tm-overdue-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            borderRadius: 16,
            padding: '10px 14px',
            marginBottom: 14,
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <AlertTriangle size={15} />
            {adminView
              ? `Attention: ${adminSummary?.overdue_tasks} task(s) are currently OVERDUE.`
              : `You have ${mySummary.overdue} OVERDUE task(s) requiring attention.`}
          </span>
          <button
            type="button"
            style={btn('danger', { padding: '5px 9px', fontSize: 11 })}
            onClick={() => {
              if (adminView) {
                setAdminKpiMode('');
                setFilterStatus('Overdue');
                setTaskPage(1);
              } else {
                setBucket('overdue');
                setTaskPage(1);
              }
            }}
          >
            Show overdue
          </button>
        </div>
      )}

      {/* Admin */}
      {adminView ? (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <div className="tm-tabs">
              {tabBtn('tasks', 'Tasks')}
              {tabBtn('employees', 'Employees')}
              {tabBtn('activity', 'Activity')}
              {tabBtn('team', 'Team / Logins')}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" style={btn('primary')} onClick={() => setModal({ type: 'create' })}>
                + New Task
              </button>
              <button type="button" style={btn('indigo')} onClick={() => setModal({ type: 'bulk' })}>
                Bulk Assign
              </button>
              <button
                type="button"
                style={btn('secondary')}
                onClick={() => {
                  selectAdminTab('team');
                  setModal({ type: 'user' });
                }}
              >
                <UserPlus size={14} /> Add Login
              </button>
              <button
                type="button"
                style={btn('secondary')}
                onClick={() => exportTasksCsv(adminTasks)}
                disabled={adminTasks.length === 0}
                title="Download the current task list as CSV"
              >
                <Download size={14} /> Export
              </button>
              <button type="button" style={btn('secondary')} onClick={() => setModal({ type: 'reminder' })}>
                <Settings size={14} /> Reminders
              </button>
            </div>
          </div>

          {adminTab === 'tasks' && (
            <>
              <div
                className="tm-kpi-grid"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                {kpis.map((k) => {
                  const isActiveKpi = k.kpiMode
                    ? adminKpiMode === k.kpiMode
                    : !adminKpiMode && filterStatus === k.status;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      className={`tm-kpi${isActiveKpi ? ' tm-kpi-active' : ''}`}
                      onClick={() => {
                        setAdminKpiMode(k.kpiMode);
                        setFilterStatus(k.status);
                        setTaskPage(1);
                      }}
                      style={{
                        ...cardStyle,
                        padding: '14px 16px',
                        textAlign: 'left',
                        cursor: 'pointer',
                        borderColor: isActiveKpi ? '#0d9488' : undefined,
                      }}
                    >
                      <div style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)', fontWeight: 700 }}>
                        {k.label}
                      </div>
                      <div style={{ fontSize: 22, fontWeight: 800, color: k.color }}>{k.value}</div>
                      {k.label === 'Total Assigned' && (
                        <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>Completion: {adminSummary?.completion_rate ?? 0}%</div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="tm-toolbar" style={{ ...cardStyle, padding: 12, marginBottom: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
                  <select style={inputStyle} value={filterEmployee} onChange={(e) => { setFilterEmployee(e.target.value); setTaskPage(1); }}>
                    <option value="">All Employees</option>
                    {employees.map((e) => (
                      <option key={e.username} value={e.username}>
                        {empLabel(e)}
                      </option>
                    ))}
                  </select>
                  <select style={inputStyle} value={filterPriority} onChange={(e) => { setFilterPriority(e.target.value); setTaskPage(1); }}>
                    <option value="">All Priorities</option>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <select style={inputStyle} value={filterStatus} onChange={(e) => { setAdminKpiMode(''); setFilterStatus(e.target.value); setTaskPage(1); }}>
                    <option value="">All Statuses</option>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <input style={inputStyle} type="date" value={filterFrom} onChange={(e) => { setFilterFrom(e.target.value); setTaskPage(1); }} title="Deadline from" />
                  <input style={inputStyle} type="date" value={filterTo} onChange={(e) => { setFilterTo(e.target.value); setTaskPage(1); }} title="Deadline to" />
                  <div style={{ position: 'relative' }}>
                    <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input
                      style={{ ...inputStyle, paddingLeft: 28 }}
                      placeholder="Search tasks…"
                      value={filterSearch}
                      onChange={(e) => {
                        setFilterSearch(e.target.value);
                        setTaskPage(1);
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="tm-table-card" style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
                {renderTaskTable(adminTasks, true)}
              </div>
            </>
          )}

          {adminTab === 'employees' && (
            <div className="tm-table-card" style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                      {['Employee', 'Assigned', 'Completed', 'In Progress', 'Pending', 'Overdue', 'Completion'].map((h) => (
                        <th key={h} style={{ padding: '9px 10px', borderBottom: '1px solid #e2e8f0', fontSize: 10.5, textTransform: 'uppercase', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {employeeRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)' }}>
                          No Task Manager users yet. Add one in Team / Logins.
                        </td>
                      </tr>
                    ) : (
                      employeeRows.map((e) => (
                        <tr key={e.key} style={{ borderBottom: '1px solid #f1f5f9', opacity: e.isActive ? 1 : 0.6 }}>
                          <td style={{ padding: '9px 10px' }}>
                            <div style={{ fontWeight: 700 }}>{e.username}</div>
                            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                              {e.fullName || '—'}
                              {e.role === 'admin' ? ' · Admin' : ''}
                              {!e.isActive ? ' · Disabled' : ''}
                            </div>
                          </td>
                          <td style={{ padding: '9px 10px' }}>{e.total_assigned}</td>
                          <td style={{ padding: '9px 10px', color: '#059669', fontWeight: 700 }}>{e.completed}</td>
                          <td style={{ padding: '9px 10px' }}>{e.in_progress}</td>
                          <td style={{ padding: '9px 10px' }}>{e.pending}</td>
                          <td style={{ padding: '9px 10px', color: e.overdue > 0 ? '#dc2626' : '#64748b', fontWeight: 700 }}>{e.overdue}</td>
                          <td style={{ padding: '9px 10px', minWidth: 140 }}>
                            <Progress value={e.completion_rate} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {adminTab === 'activity' && (
            <div style={{ ...cardStyle, padding: 14 }}>
              {(overview?.recent_activity || []).length === 0 ? (
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>No recent activity.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {(overview?.recent_activity || []).map((a) => {
                    const detailText = formatActivityDetails(a.action, a.details);
                    return (
                      <div key={a.id} style={{ borderLeft: '3px solid #0d9488', paddingLeft: 10, fontSize: 12 }}>
                        <div>
                          <strong>{a.actor}</strong> —{' '}
                          <span style={priorityStyle('Medium')}>{a.action}</span> on{' '}
                          <strong>
                            [{a.task_code}] {a.task_title}
                          </strong>
                        </div>
                        {detailText && (
                          <div style={{ fontSize: 11.5, color: '#334155', marginTop: 2 }}>{detailText}</div>
                        )}
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {fmtDate(a.created_at)}
                          {a.new_status ? ` • ${a.old_status || '—'} → ${a.new_status}` : ''}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {adminTab === 'team' && (
            <div className="tm-table-card" style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: 12, borderBottom: '1px solid #e2e8f0', flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ fontSize: 13 }}>Task Manager Logins</strong>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    Every user signs in with a username and password. They cannot access the Lab software.
                  </div>
                </div>
                <button type="button" style={btn('primary')} onClick={() => setModal({ type: 'user' })}>
                  <UserPlus size={14} /> Add User
                </button>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                      {['Login ID', 'Full Name', 'Role', 'Status', 'Created', 'Actions'].map((h) => (
                        <th key={h} style={{ padding: '9px 10px', borderBottom: '1px solid #e2e8f0', fontSize: 10.5, textTransform: 'uppercase', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {taskUsers.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)' }}>
                          No Task Manager users yet. Click “Add User” to create the first login.
                        </td>
                      </tr>
                    ) : (
                      taskUsers.map((u) => (
                        <tr key={u.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '9px 10px', fontWeight: 700 }}>{u.username}</td>
                          <td style={{ padding: '9px 10px' }}>{u.full_name || '—'}</td>
                          <td style={{ padding: '9px 10px' }}>
                            <span style={priorityStyle(u.role === 'admin' ? 'High' : 'Low')}>
                              {u.role === 'admin' ? 'Admin' : 'Employee'}
                            </span>
                          </td>
                          <td style={{ padding: '9px 10px' }}>
                            <span style={statusStyle(u.is_active ? 'Completed' : 'Cancelled')}>
                              {u.is_active ? 'Active' : 'Disabled'}
                            </span>
                          </td>
                          <td style={{ padding: '9px 10px', fontSize: 11 }}>{fmtDate(u.created_at || null)}</td>
                          <td style={{ padding: '9px 10px' }}>
                            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                              <button type="button" style={btn('secondary', { padding: '5px 8px', fontSize: 11 })} onClick={() => setModal({ type: 'user', user: u })}>
                                <Key size={12} /> Edit / Reset
                              </button>
                              <button type="button" style={btn('secondary', { padding: '5px 8px', fontSize: 11 })} onClick={() => void toggleUser(u)}>
                                {u.is_active ? 'Disable' : 'Enable'}
                              </button>
                              <button type="button" style={btn('danger', { padding: '5px 8px', fontSize: 11 })} onClick={() => void deleteUser(u)}>
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Employee */}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 800 }}>My Tasks</div>
              {loading && <RefreshCw size={13} className="spin" color="var(--text-secondary)" />}
            </div>
            <button type="button" style={btn('indigo')} onClick={() => setModal({ type: 'adminAssign' })}>
              <UserPlus size={14} /> Assign Task to Admin
            </button>
          </div>

          <div className="tm-kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 12 }}>
            {myKpis.map((k) => (
              <button
                key={k.key}
                type="button"
                className={`tm-kpi${bucket === k.key ? ' tm-kpi-active' : ''}`}
                onClick={() => {
                  setBucket(k.key);
                  setTaskPage(1);
                }}
                style={{
                  ...cardStyle,
                  padding: '14px 16px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: bucket === k.key ? '#0d9488' : undefined,
                }}
              >
                <div style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)', fontWeight: 700 }}>
                  {k.label}
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: k.color }}>{k.value}</div>
              </button>
            ))}
          </div>

          <div className="tm-toolbar" style={{ ...cardStyle, padding: 12, marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
              <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                style={{ ...inputStyle, paddingLeft: 28 }}
                placeholder="Search my tasks…"
                value={empSearch}
                onChange={(e) => {
                  setEmpSearch(e.target.value);
                  setTaskPage(1);
                }}
              />
            </div>
            <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              Showing: <strong>{myKpis.find((k) => k.key === bucket)?.label || 'Active Tasks'}</strong>
            </span>
          </div>

          <div className="tm-table-card" style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>{renderTaskTable(myTasks, false)}</div>
        </>
      )}

      {/* Modals */}
      {modal?.type === 'create' && (
        <CreateTaskModal
          existing={modal.task}
          employees={employees}
          onClose={() => setModal(null)}
          onSaved={() => void refreshActive()}
          notify={notify}
        />
      )}
      {modal?.type === 'bulk' && (
        <BulkTaskModal employees={employees} onClose={() => setModal(null)} onSaved={() => void refreshActive()} notify={notify} />
      )}
      {modal?.type === 'adminAssign' && (
        <AssignAdminModal
          parent={modal.parent}
          onClose={() => setModal(null)}
          onSaved={() => void refreshActive()}
          notify={notify}
        />
      )}
      {modal?.type === 'detail' && (
        <TaskDetailModal
          taskId={modal.taskId}
          user={user}
          onClose={() => setModal(null)}
          onChanged={() => void refreshActive()}
          notify={notify}
          onFollowUp={(t) => setModal({ type: 'adminAssign', parent: t })}
          onRequestExtension={(taskId, deadline) => setModal({ type: 'extension', taskId, deadline })}
          onReportBlocker={(taskId) => setModal({ type: 'blocker', taskId })}
        />
      )}
      {modal?.type === 'reminder' && <ReminderModal onClose={() => setModal(null)} notify={notify} />}
      {modal?.type === 'user' && (
        <UserModal
          existing={modal.user}
          onClose={() => setModal(null)}
          onSaved={() => void Promise.all([loadAdmin(), loadNotifications()])}
          notify={notify}
        />
      )}
      {modal?.type === 'extension' && (
        <ExtensionModal
          taskId={modal.taskId}
          deadline={modal.deadline}
          onClose={() => setModal(null)}
          onSaved={() => void refreshActive()}
          notify={notify}
        />
      )}
      {modal?.type === 'blocker' && (
        <BlockerModal
          taskId={modal.taskId}
          onClose={() => setModal(null)}
          onSaved={() => void refreshActive()}
          notify={notify}
        />
      )}
    </div>
  );
};

const CheckSquareIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 11 12 14 22 4" />
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </svg>
);

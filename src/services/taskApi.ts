import axios from 'axios';
import type { AxiosRequestConfig } from 'axios';
import { API_BASE_URL } from './api';

// ---------------------------------------------------------------------------
// Task Manager API client
// ---------------------------------------------------------------------------
// The Task Manager is a self-contained portal: it has its own login, its own
// CSRF cookie and its own refresh cycle. It deliberately does NOT reuse the main
// app's axios instance, because that instance redirects to the Lab login page on
// a 401 and would kick task employees out of their own portal.

const TASK_ACCESS_KEY = 'task_access_token';
const TASK_CSRF_KEY = 'task_csrf_token';

const readCookie = (name: string): string => {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + escaped + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : '';
};

export const taskTokens = {
  get access(): string {
    try {
      return sessionStorage.getItem(TASK_ACCESS_KEY) || '';
    } catch {
      return '';
    }
  },
  set access(value: string) {
    try {
      if (value) sessionStorage.setItem(TASK_ACCESS_KEY, value);
      else sessionStorage.removeItem(TASK_ACCESS_KEY);
    } catch {
      /* ignore storage failures */
    }
  },
  get csrf(): string {
    try {
      return sessionStorage.getItem(TASK_CSRF_KEY) || '';
    } catch {
      return '';
    }
  },
  set csrf(value: string) {
    try {
      if (value) sessionStorage.setItem(TASK_CSRF_KEY, value);
      else sessionStorage.removeItem(TASK_CSRF_KEY);
    } catch {
      /* ignore storage failures */
    }
  },
  clear() {
    taskTokens.access = '';
    taskTokens.csrf = '';
  },
};

export const taskClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  withCredentials: true,
});

const isMutating = (method?: string) =>
  !!method && ['post', 'put', 'patch', 'delete'].includes(method.toLowerCase());

taskClient.interceptors.request.use((config) => {
  const method = config.method;
  // Always prefer the live cookie: /task-auth/login and /task-auth/refresh rotate it.
  const csrf = readCookie('csrf_token') || taskTokens.csrf;
  if (csrf && isMutating(method)) {
    config.headers['X-CSRF-Token'] = csrf;
  }
  const access = taskTokens.access;
  if (access) {
    config.headers['Authorization'] = `Bearer ${access}`;
  }
  return config;
});

let refreshPromise: Promise<boolean> | null = null;

export const refreshTaskSession = (): Promise<boolean> => {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const hadTaskToken = Boolean(taskTokens.access);
    try {
      const csrf = readCookie('csrf_token') || taskTokens.csrf;
      const res = await axios.post(
        `${API_BASE_URL}/task-auth/refresh`,
        {},
        {
          withCredentials: true,
          timeout: 15000,
          headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
        }
      );
      if (res.data?.access_token) taskTokens.access = res.data.access_token;
      if (res.data?.csrf_token) taskTokens.csrf = res.data.csrf_token;
      return true;
    } catch {
      if (!hadTaskToken) {
        // Embedded Lab admins use the Lab refresh_token cookie when no dedicated task token exists.
        try {
          const csrf = readCookie('csrf_token');
          const labRes = await axios.post(
            `${API_BASE_URL}/auth/refresh`,
            {},
            {
              withCredentials: true,
              timeout: 15000,
              headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
            }
          );
          if (labRes.data?.csrf_token) taskTokens.csrf = labRes.data.csrf_token;
          return true;
        } catch {
          /* fall through */
        }
      }
      taskTokens.clear();
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
};

type RetryableConfig = AxiosRequestConfig & { _taskRetry?: boolean; _csrfRetry?: boolean };

taskClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config as RetryableConfig | undefined;
    const status = error?.response?.status;
    const url: string = original?.url || '';
    const isAuthPath = url.includes('/task-auth/');

    if (status === 401 && original && !original._taskRetry && !isAuthPath) {
      original._taskRetry = true;
      const ok = await refreshTaskSession();
      if (ok) return taskClient(original);
      taskTokens.clear();
      window.dispatchEvent(new CustomEvent('task-auth-expired'));
    }

    // Stale CSRF cookie (e.g. the Lab session replaced it): resync once.
    if (status === 403 && original && !original._csrfRetry && !isAuthPath) {
      const detail = error?.response?.data?.detail;
      if (typeof detail === 'string' && detail.toLowerCase().includes('csrf')) {
        original._csrfRetry = true;
        try {
          const me = await taskClient.get('/task-auth/me', { _taskRetry: true } as RetryableConfig);
          if (me.data?.csrf_token) taskTokens.csrf = me.data.csrf_token;
          return taskClient(original);
        } catch {
          /* fall through */
        }
      }
    }

    return Promise.reject(error);
  }
);

export const taskErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail || error.response?.data?.message;
    if (typeof detail === 'string' && detail.trim()) return detail;
    if (Array.isArray(detail) && detail.length) {
      const first = detail[0];
      if (typeof first === 'string') return first;
      if (first && typeof first.msg === 'string') return first.msg;
    }
    if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout')) {
      return 'The server took too long to respond. Please try again.';
    }
    if (error.message === 'Network Error' && !error.response) {
      return 'Network error: the backend may be waking up. Please retry in 30-60 seconds.';
    }
    if (error.response?.status === 403) return 'You do not have permission to perform this action.';
    if (error.response?.status === 503) return 'The service is temporarily unavailable. Please retry.';
    return `Request failed (${error.response?.status ?? 'network'}).`;
  }
  return error instanceof Error ? error.message : 'Something went wrong.';
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type TaskStatus =
  | 'Assigned'
  | 'Acknowledged'
  | 'In Progress'
  | 'On Hold'
  | 'Extension Requested'
  | 'Completed'
  | 'Overdue'
  | 'Cancelled';
export type TaskBucket =
  | 'all'
  | 'active'
  | 'due_today'
  | 'upcoming'
  | 'overdue'
  | 'completed'
  | 'high_priority'
  | 'sent_to_admin';

export interface Task {
  id: number;
  task_code: string;
  title: string;
  description: string;
  instructions: string;
  priority: TaskPriority;
  status: TaskStatus;
  progress_percent: number;
  created_by: string;
  assigned_at: string | null;
  start_at: string | null;
  deadline: string | null;
  estimated_duration_minutes: number | null;
  actual_duration_minutes: number | null;
  completed_at: string | null;
  completion_notes: string;
  is_bulk_group_id: string | null;
  updated_at: string | null;
  assigned_to: string[];
}

export interface TaskCreateRequest {
  title: string;
  description?: string;
  instructions?: string;
  assigned_to: string[];
  assignment_mode?: 'shared' | 'individual';
  priority?: TaskPriority;
  start_at?: string | null;
  deadline: string;
  estimated_duration_minutes?: number | null;
}

export interface TaskUpdateRequest {
  title?: string;
  description?: string;
  instructions?: string;
  priority?: TaskPriority;
  start_at?: string | null;
  deadline?: string | null;
  estimated_duration_minutes?: number | null;
  assigned_to?: string[];
  status?: TaskStatus;
}

export interface TaskStatusUpdateRequest {
  status: 'Acknowledged' | 'In Progress' | 'On Hold' | 'Completed';
  progress_percent?: number;
  actual_duration_minutes?: number | null;
  completion_notes?: string;
  comment?: string;
}

export interface AdminTaskSummary {
  total_tasks: number;
  completed_tasks: number;
  pending_tasks: number;
  in_progress_tasks: number;
  overdue_tasks: number;
  cancelled_tasks: number;
  approaching_deadline_tasks: number;
  completion_rate: number;
}

export interface EmployeeStats {
  employee: string;
  total_assigned: number;
  completed: number;
  in_progress: number;
  pending: number;
  overdue: number;
  completion_rate: number;
}

export interface RecentActivity {
  id: number;
  task_id: number;
  task_code: string;
  task_title: string;
  actor: string;
  action: string;
  old_status: string | null;
  new_status: string | null;
  details: Record<string, unknown>;
  created_at: string | null;
}

export interface AdminOverview {
  summary: AdminTaskSummary;
  employee_stats: EmployeeStats[];
  tasks: Task[];
  recent_activity: RecentActivity[];
}

export interface MyTaskSummary {
  active: number;
  due_today: number;
  upcoming: number;
  overdue: number;
  completed: number;
  high_priority: number;
  sent_to_admin: number;
}

export interface MyTasksData {
  summary: MyTaskSummary;
  tasks: Task[];
}

export interface TaskActivityItem {
  id: number;
  actor: string;
  action: string;
  old_status: string | null;
  new_status: string | null;
  details: Record<string, unknown>;
  created_at: string | null;
}

export interface TaskAttachment {
  id: number;
  uploaded_by: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  created_at: string | null;
}

export interface TaskDetailData {
  task: Task;
  activity: TaskActivityItem[];
  attachments: TaskAttachment[];
}

export interface TaskNotification {
  id: number;
  task_id: number | null;
  event_type: string;
  title: string;
  message: string;
  metadata: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  created_at: string | null;
}

export interface NotificationList {
  unread_count: number;
  items: TaskNotification[];
}

export interface AssignableEmployee {
  id?: number;
  username: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at?: string | null;
}

export interface TaskAdmin {
  username: string;
  source?: string;
}

export interface TaskUser {
  id: number;
  username: string;
  full_name: string;
  role: 'employee' | 'admin';
  is_active: boolean;
  created_by?: string;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface TaskAuthUser {
  username: string;
  is_admin: boolean;
  roles: string[];
  csrf_token?: string;
  full_name?: string;
  access_token?: string;
}

export interface ReminderConfig {
  notify_on_assign: boolean;
  remind_24h_before: boolean;
  remind_2h_before: boolean;
  remind_at_deadline: boolean;
  overdue_repeat_minutes: number;
  custom_intervals_minutes: number[];
  enable_push: boolean;
  updated_by?: string;
  updated_at?: string;
}

export interface AdminTaskFilters {
  employee?: string;
  priority?: string;
  status?: string;
  pending_only?: boolean;
  approaching_only?: boolean;
  search?: string;
  date_from?: string;
  date_to?: string;
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------
export const TaskAPI = {
  // Auth
  login: async (username: string, password: string): Promise<TaskAuthUser> => {
    const res = await taskClient.post('/task-auth/login', { username, password });
    if (res.data?.access_token) taskTokens.access = res.data.access_token;
    if (res.data?.csrf_token) taskTokens.csrf = res.data.csrf_token;
    return res.data;
  },
  me: async (): Promise<TaskAuthUser> => {
    const res = await taskClient.get('/task-auth/me');
    if (res.data?.csrf_token) taskTokens.csrf = res.data.csrf_token;
    return res.data;
  },
  logout: async () => {
    await taskClient.post('/task-auth/logout');
    taskTokens.clear();
  },

  // Tasks
  create: async (payload: TaskCreateRequest) => {
    const res = await taskClient.post('/tasks', payload);
    return res.data as { status: string; count: number; tasks: Task[] };
  },
  bulkCreate: async (tasks: TaskCreateRequest[]) => {
    const res = await taskClient.post('/tasks/bulk', { tasks });
    return res.data as { status: string; count: number; tasks: Task[] };
  },
  update: async (taskId: number, payload: TaskUpdateRequest) => {
    const res = await taskClient.patch(`/tasks/${taskId}`, payload);
    return res.data as { status: string; task: Task };
  },
  cancel: async (taskId: number, reason = '') => {
    const res = await taskClient.post(`/tasks/${taskId}/cancel`, { reason });
    return res.data;
  },
  getMyTasks: async (params?: {
    bucket?: TaskBucket;
    status?: string;
    priority?: string;
    search?: string;
    tz_offset_minutes?: number;
  }): Promise<MyTasksData> => {
    const res = await taskClient.get('/tasks/my', { params });
    return res.data;
  },
  getAdminOverview: async (params?: AdminTaskFilters): Promise<AdminOverview> => {
    const res = await taskClient.get('/tasks/admin/overview', { params });
    return res.data;
  },
  getTaskDetail: async (taskId: number): Promise<TaskDetailData> => {
    const res = await taskClient.get(`/tasks/${taskId}`);
    return res.data;
  },

  // Employee actions
  acknowledge: async (taskId: number) => {
    const res = await taskClient.post(`/tasks/${taskId}/acknowledge`);
    return res.data;
  },
  updateStatus: async (taskId: number, payload: TaskStatusUpdateRequest) => {
    const res = await taskClient.post(`/tasks/${taskId}/status`, payload);
    return res.data;
  },
  requestExtension: async (taskId: number, requestedDeadline: string, reason: string) => {
    const res = await taskClient.post(`/tasks/${taskId}/request-extension`, {
      requested_deadline: requestedDeadline,
      reason,
    });
    return res.data;
  },
  reportBlocker: async (taskId: number, description: string, putOnHold: boolean) => {
    const res = await taskClient.post(`/tasks/${taskId}/report-blocker`, {
      description,
      put_on_hold: putOnHold,
    });
    return res.data;
  },
  decideExtension: async (taskId: number, approved: boolean, newDeadline?: string | null, comment = '') => {
    const res = await taskClient.post(`/tasks/${taskId}/extension-decision`, {
      approved,
      new_deadline: newDeadline || null,
      comment,
    });
    return res.data;
  },

  // Assignments
  assignToAdmin: async (payload: TaskCreateRequest & { parent_task_id?: number | null }) => {
    const res = await taskClient.post('/tasks/assign-to-admin', payload);
    return res.data as { status: string; task: Task };
  },
  getAssignableEmployees: async (): Promise<AssignableEmployee[]> => {
    const res = await taskClient.get('/tasks/employees');
    return res.data?.employees || [];
  },
  getTaskAdmins: async (): Promise<TaskAdmin[]> => {
    const res = await taskClient.get('/tasks/admins');
    return res.data?.admins || [];
  },

  // Notifications
  getNotifications: async (limit = 50): Promise<NotificationList> => {
    const res = await taskClient.get('/tasks/notifications/me', { params: { limit } });
    return res.data;
  },
  markNotificationsRead: async (payload: { notification_ids?: number[]; mark_all?: boolean }) => {
    const res = await taskClient.post('/tasks/notifications/mark-read', payload);
    return res.data;
  },

  // Attachments
  uploadAttachment: async (taskId: number, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await taskClient.post(`/tasks/${taskId}/attachments`, formData);
    return res.data;
  },
  downloadAttachment: async (taskId: number, attachmentId: number, filename: string) => {
    const res = await taskClient.get(`/tasks/${taskId}/attachments/${attachmentId}`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data as Blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'attachment';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  // Reminder configuration (admin)
  getReminderConfig: async (): Promise<ReminderConfig> => {
    const res = await taskClient.get('/tasks/reminder-config');
    return res.data;
  },
  updateReminderConfig: async (payload: ReminderConfig) => {
    const res = await taskClient.put('/tasks/reminder-config', payload);
    return res.data;
  },

  // Task Manager users (admin)
  listUsers: async (): Promise<TaskUser[]> => {
    const res = await taskClient.get('/task-auth/users');
    return res.data?.users || [];
  },
  createUser: async (payload: { username: string; full_name: string; role: 'employee' | 'admin'; password: string }) => {
    const res = await taskClient.post('/task-auth/users', payload);
    return res.data as { status: string; user: TaskUser };
  },
  updateUser: async (
    userId: number,
    payload: { full_name?: string; role?: 'employee' | 'admin'; is_active?: boolean; password?: string }
  ) => {
    const res = await taskClient.patch(`/task-auth/users/${userId}`, payload);
    return res.data as { status: string; user: TaskUser };
  },
  deleteUser: async (userId: number) => {
    const res = await taskClient.delete(`/task-auth/users/${userId}`);
    return res.data;
  },

  // WebSocket
  connectWebSocket: () => {
    const base = API_BASE_URL.replace(/^http/i, 'ws');
    const tokenPart = taskTokens.access ? `?token=${encodeURIComponent(taskTokens.access)}` : '';
    return new WebSocket(`${base}/ws/tasks${tokenPart}`);
  },

  // Web Push
  getVapidPublicKey: async (): Promise<string> => {
    const res = await taskClient.get('/task-push/vapid-public-key');
    return res.data?.public_key || '';
  },
  subscribePush: async (subscription: PushSubscriptionJSON) => {
    const res = await taskClient.post('/task-push/subscribe', {
      endpoint: subscription.endpoint,
      keys: subscription.keys,
    });
    return res.data;
  },
  unsubscribePush: async (endpoint: string) => {
    const res = await taskClient.post('/task-push/unsubscribe', { endpoint });
    return res.data;
  },
  testPush: async () => {
    const res = await taskClient.post('/task-push/test');
    return res.data as { sent_count: number };
  },
};

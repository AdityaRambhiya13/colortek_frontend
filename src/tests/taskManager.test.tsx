import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { TaskManager } from '../pages/TaskManager';
import { TaskAPI } from '../services/taskApi';

class MockWebSocket {
  static OPEN = 1;
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  send = vi.fn();
  close = vi.fn();
}

describe('TaskManager workflow & UI regression tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    vi.stubGlobal('WebSocket', MockWebSocket);
    vi.spyOn(TaskAPI, 'connectWebSocket').mockImplementation(() => new MockWebSocket() as unknown as WebSocket);
    vi.spyOn(TaskAPI, 'getNotifications').mockResolvedValue({ unread_count: 0, items: [] });
  });

  it('Admin KPI cards send pending_only and approaching_only filters and Edit preserves empty duration', async () => {
    vi.spyOn(TaskAPI, 'me').mockResolvedValue({
      username: 'boss',
      is_admin: true,
      roles: ['admin', 'task_admin'],
    });
    const overviewSpy = vi.spyOn(TaskAPI, 'getAdminOverview').mockResolvedValue({
      summary: {
        total_tasks: 2,
        completed_tasks: 0,
        pending_tasks: 1,
        in_progress_tasks: 1,
        overdue_tasks: 0,
        cancelled_tasks: 0,
        approaching_deadline_tasks: 1,
        completion_rate: 0,
      },
      employee_stats: [],
      tasks: [
        {
          id: 101,
          task_code: 'TSK-0101',
          title: 'Batch Check',
          description: '',
          instructions: '',
          priority: 'High',
          status: 'Extension Requested',
          progress_percent: 25,
          created_by: 'boss',
          assigned_at: '2026-12-01T08:00:00Z',
          start_at: null,
          deadline: '2026-12-02T10:00:00Z',
          estimated_duration_minutes: null,
          actual_duration_minutes: null,
          completed_at: null,
          completion_notes: '',
          is_bulk_group_id: null,
          updated_at: '2026-12-01T08:00:00Z',
          assigned_to: ['worker_a'],
        },
      ],
      recent_activity: [],
    });
    vi.spyOn(TaskAPI, 'getAssignableEmployees').mockResolvedValue([
      { id: 1, username: 'worker_a', full_name: 'Worker A', role: 'employee', is_active: true },
    ]);
    vi.spyOn(TaskAPI, 'listUsers').mockResolvedValue([
      { id: 1, username: 'worker_a', full_name: 'Worker A', role: 'employee', is_active: true },
    ]);

    render(<TaskManager onShowToast={vi.fn()} />);

    await waitFor(
      () => {
        expect(screen.getByText('TSK-0101')).toBeInTheDocument();
      },
      { timeout: 4000 }
    );

    fireEvent.click(screen.getByRole('button', { name: /Pending/i }));
    await waitFor(() => {
      expect(overviewSpy).toHaveBeenLastCalledWith(expect.objectContaining({ pending_only: true }));
    });

    fireEvent.click(screen.getByRole('button', { name: /Due < 24h/i }));
    await waitFor(() => {
      expect(overviewSpy).toHaveBeenLastCalledWith(expect.objectContaining({ approaching_only: true }));
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await waitFor(() => {
      expect(screen.getByText('Edit Task TSK-0101')).toBeInTheDocument();
    });
    const estInput = screen.getByRole('spinbutton');
    expect((estInput as HTMLInputElement).value).toBe('');
  }, 15000);

  it('TaskDetailModal renders extension request details and activity details', async () => {
    vi.spyOn(TaskAPI, 'me').mockResolvedValue({
      username: 'boss',
      is_admin: true,
      roles: ['admin', 'task_admin'],
    });
    vi.spyOn(TaskAPI, 'getAdminOverview').mockResolvedValue({
      summary: {
        total_tasks: 1,
        completed_tasks: 0,
        pending_tasks: 1,
        in_progress_tasks: 0,
        overdue_tasks: 0,
        cancelled_tasks: 0,
        approaching_deadline_tasks: 0,
        completion_rate: 0,
      },
      employee_stats: [],
      tasks: [
        {
          id: 202,
          task_code: 'TSK-0202',
          title: 'Viscosity QC',
          description: '',
          instructions: '',
          priority: 'Urgent',
          status: 'Extension Requested',
          progress_percent: 40,
          created_by: 'boss',
          assigned_at: '2026-12-01T08:00:00Z',
          start_at: null,
          deadline: '2026-12-01T18:00:00Z',
          estimated_duration_minutes: 60,
          actual_duration_minutes: null,
          completed_at: null,
          completion_notes: '',
          is_bulk_group_id: null,
          updated_at: '2026-12-01T08:00:00Z',
          assigned_to: ['worker_a'],
        },
      ],
      recent_activity: [],
    });
    vi.spyOn(TaskAPI, 'getAssignableEmployees').mockResolvedValue([]);
    vi.spyOn(TaskAPI, 'listUsers').mockResolvedValue([]);
    vi.spyOn(TaskAPI, 'getTaskDetail').mockResolvedValue({
      task: {
        id: 202,
        task_code: 'TSK-0202',
        title: 'Viscosity QC',
        description: '',
        instructions: '',
        priority: 'Urgent',
        status: 'Extension Requested',
        progress_percent: 40,
        created_by: 'boss',
        assigned_at: '2026-12-01T08:00:00Z',
        start_at: null,
        deadline: '2026-12-01T18:00:00Z',
        estimated_duration_minutes: 60,
        actual_duration_minutes: null,
        completed_at: null,
        completion_notes: '',
        is_bulk_group_id: null,
        updated_at: '2026-12-01T08:00:00Z',
        assigned_to: ['worker_a'],
      },
      activity: [
        {
          id: 1,
          actor: 'worker_a',
          action: 'EXTENSION_REQUESTED',
          old_status: 'In Progress',
          new_status: 'Extension Requested',
          details: {
            requested_deadline: '2026-12-03T12:00:00Z',
            reason: 'Waiting for raw material QC',
          },
          created_at: '2026-12-01T11:00:00Z',
        },
        {
          id: 2,
          actor: 'worker_a',
          action: 'BLOCKER_REPORTED',
          old_status: 'In Progress',
          new_status: 'On Hold',
          details: { description: 'Viscometer calibration pending' },
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      attachments: [],
    });

    render(<TaskManager onShowToast={vi.fn()} />);

    await waitFor(
      () => {
        expect(screen.getByText('Details')).toBeInTheDocument();
      },
      { timeout: 4000 }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));

    await waitFor(
      () => {
        expect(screen.getByText('Extension Request Pending Decision')).toBeInTheDocument();
        expect(screen.getAllByText(/Waiting for raw material QC/).length).toBe(2);
        expect(screen.getByText(/Viscometer calibration pending/)).toBeInTheDocument();
      },
      { timeout: 4000 }
    );
  }, 15000);

  it('Employee Sent to Admin KPI requests sent_to_admin bucket', async () => {
    vi.spyOn(TaskAPI, 'me').mockResolvedValue({
      username: 'worker_a',
      is_admin: false,
      roles: ['task_employee'],
    });
    const mySpy = vi.spyOn(TaskAPI, 'getMyTasks').mockResolvedValue({
      summary: {
        active: 1,
        due_today: 0,
        upcoming: 1,
        overdue: 0,
        completed: 0,
        high_priority: 0,
        sent_to_admin: 2,
      },
      tasks: [],
    });

    render(<TaskManager onShowToast={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('Sent to Admin')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Sent to Admin/i }));

    await waitFor(
      () => {
        expect(mySpy).toHaveBeenLastCalledWith(
          expect.objectContaining({
            bucket: 'sent_to_admin',
            tz_offset_minutes: expect.any(Number),
          })
        );
      },
      { timeout: 4000 }
    );
  }, 15000);
});

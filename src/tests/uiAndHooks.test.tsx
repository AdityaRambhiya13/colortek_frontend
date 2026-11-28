import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { calculateDistanceMeters } from '../hooks/useGeofence';
import { ConfirmModal } from '../components/ConfirmModal';
import { ComplaintsMain } from '../pages/ComplaintsMain';

describe('UI Components, Geofence Math & Complaint Row Isolation', () => {
  it('computes realistic Haversine distance in meters', () => {
    // Identical coordinates -> 0m
    expect(calculateDistanceMeters(19.076, 72.8777, 19.076, 72.8777)).toBe(0);

    // ~1 degree latitude at equator is ~111.19 km
    const degLatMeters = calculateDistanceMeters(0, 0, 1, 0);
    expect(degLatMeters).toBeGreaterThan(110500);
    expect(degLatMeters).toBeLessThan(112000);

    // Short distance (~100-120m step)
    const shortMeters = calculateDistanceMeters(19.076, 72.8777, 19.077, 72.8777);
    expect(shortMeters).toBeGreaterThan(100);
    expect(shortMeters).toBeLessThan(120);
  });

  it('supports Escape key, Confirm, and Cancel callbacks on ConfirmModal', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmModal
        isOpen={true}
        title="Delete Formulation"
        message="Are you sure you want to delete this entry?"
        confirmText="Delete"
        cancelText="Keep"
        variant="danger"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Delete Formulation')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Close confirmation dialog'));
    expect(onCancel).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('keeps initial complaint customerFormulation rows independent without shared object mutation', () => {
    sessionStorage.setItem('product_name', 'prod_a');
    const { container } = render(
      <ComplaintsMain
        activeSubView="complaints"
        onShowToast={vi.fn()}
        onChangeView={vi.fn()}
      />
    );

    const row0Rm = container.querySelector('#cust-form-0-rm') as HTMLInputElement | null;
    const row1Rm = container.querySelector('#cust-form-1-rm') as HTMLInputElement | null;
    expect(row0Rm).not.toBeNull();
    expect(row1Rm).not.toBeNull();

    fireEvent.change(row0Rm!, { target: { value: 'Epoxy Resin A' } });
    expect(row0Rm!.value).toBe('Epoxy Resin A');
    expect(row1Rm!.value).toBe('');
  });
});

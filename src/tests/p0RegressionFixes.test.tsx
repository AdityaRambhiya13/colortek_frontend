import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BatchAuditSystemHealth } from '../pages/BatchAuditSystemHealth';
import { MasterFormulation } from '../pages/MasterFormulation';
import { ProductionMain } from '../pages/ProductionMain';
import { FormulationPanel } from '../pages/Cms/components/FormulationPanel';
import { useExports } from '../pages/Cms/hooks/useExports';
import { AdminAPI, MasterFormulationAPI } from '../services/api';

const addPageSpy = vi.fn();

vi.mock('jspdf', () => ({
  jsPDF: class {
    setFont = vi.fn();
    setFontSize = vi.fn();
    setTextColor = vi.fn();
    setDrawColor = vi.fn();
    setLineWidth = vi.fn();
    setFillColor = vi.fn();
    rect = vi.fn();
    line = vi.fn();
    text = vi.fn();
    splitTextToSize = vi.fn((txt: string) => [txt]);
    addPage = addPageSpy;
    save = vi.fn();
  },
}));

vi.mock('jspdf-autotable', () => ({
  default: vi.fn(),
}));

describe('P0 & UI Regression Coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it('BatchAuditSystemHealth displays degraded state when crypto or storage fails', async () => {
    vi.spyOn(AdminAPI, 'getSystemHealth').mockResolvedValue([
      true,
      {
        status: 'degraded',
        uptime_seconds: 120,
        database: { connected: true, latency_ms: 5, pool_size: 10 },
        encryption: { crypto_roundtrip_test: false, ciphers_loaded: 0 },
        storage: { uploads_dir_ok: false, backups_dir_ok: true, exports_dir_ok: true },
        audit: { total_logs: 10, total_users: 2, total_products: 1 },
      } as never,
    ]);
    vi.spyOn(AdminAPI, 'getDuplicateBatches').mockResolvedValue([
      true,
      {
        formula_duplicates: [],
        batch_no_duplicates: [],
        available_products: ['isotrap'],
        summary: { total_formula_groups: 0, total_batch_groups: 0 },
      } as never,
    ]);

    render(<BatchAuditSystemHealth onShowToast={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /System Health/i }));

    await waitFor(() => {
      expect(screen.getByText('Check Failed')).toBeInTheDocument();
      expect(screen.getByText('Self-Test Failed')).toBeInTheDocument();
      expect(screen.getByText('DEGRADED')).toBeInTheDocument();
    });
  });

  it('MasterFormulation does not grant admin privilege to username "adi" or 5 non-admin roles', async () => {
    sessionStorage.setItem('product_name', 'isotrap');
    sessionStorage.setItem('username', 'adi');
    sessionStorage.setItem('user_roles', 'cms,mf,qc,lab,production');
    vi.spyOn(MasterFormulationAPI, 'getBatchList').mockResolvedValue([true, []]);

    render(<MasterFormulation viewMode="master_formulation" onShowToast={vi.fn()} />);

    await waitFor(() => {
      expect(MasterFormulationAPI.getBatchList).toHaveBeenCalled();
    });
    expect(screen.queryByTitle(/Delete/i)).not.toBeInTheDocument();
  });

  it('ProductionMain renders history tabs for dispatch_history and daily_production_history instead of fallback placeholder', () => {
    sessionStorage.setItem('product_name', 'isotrap');
    const { rerender } = render(<ProductionMain activeSubView="dispatch_history" onShowToast={vi.fn()} />);
    expect(screen.queryByText(/Live Production Monitor/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Search History Log/i)).toBeInTheDocument();

    rerender(<ProductionMain activeSubView="daily_production_history" onShowToast={vi.fn()} />);
    expect(screen.queryByText(/Live Production Monitor/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Daily History Logs/i)).toBeInTheDocument();
  });

  it('FormulationPanel generates side-scoped DOM ids for right panel', () => {
    const noop = vi.fn();
    const { container } = render(
      <FormulationPanel
        side="right"
        activeSubView="lab_formulations"
        isLab={true}
        loading={false}
        form={{ refNo: '', batchNo: '', product: '', rmLot: '', rmName: '', testDate: '', reportDate: '', formulaDate: '' }}
        setForm={noop}
        rows={[{ sr: '1', mr: '', material: '', qty: '', solid: '', selected: false }]}
        setRows={noop}
        testRows={[{ method: 'Viscosity', standard: '', result: '', selected: false }]}
        setTestRows={noop}
        remarks=""
        setRemarks={noop}
        duplicateMatches={[]}
        duplicateDetails={null}
        selectedDuplicateBatchNo={null}
        filterType="exact"
        setFilterType={noop}
        onCopy={noop}
        handleSaveFull={noop}
        handleClearAllFields={noop}
        handleAddRow={noop}
        handleDeleteSelectedRows={noop}
        handleOCRUpload={noop}
        handleFilterMatches={noop}
        openStarModal={noop}
        calculateTotalSolidQty={() => '0.00'}
        calculateFormulationSolidity={() => '0.00'}
        calculateTotalWeight={() => '0.00'}
        handleHeaderFieldKeyDown={noop}
        handleCellKeyDown={noop}
        handleAddTestRow={noop}
        handleDeleteSelectedTests={noop}
        handleTestCellKeyDown={noop}
        handleSaveMaster={noop}
        handleRmApproval={noop}
        fetchDuplicateDetails={noop}
        handleDismissDuplicateOverlay={noop}
        handleLoadDuplicateToSide={noop}
      />
    );

    expect(container.querySelector('#right-material-container')).not.toBeNull();
    expect(container.querySelector('#right-test-container')).not.toBeNull();
    expect(container.querySelector('#right-remarks')).not.toBeNull();
    expect(container.querySelector('#left-material-container')).toBeNull();
  });

  it('useExports generateFormulationPrintPDF adds page breaks when rows overflow y > 265', () => {
    const { generateFormulationPrintPDF } = useExports({
      leftForm: {},
      rightForm: {},
      leftRows: [],
      rightRows: [],
      leftTestRows: [],
      rightTestRows: [],
      leftRemarks: '',
      rightRemarks: '',
      activeSubView: 'past_lab_formulations',
      calculateTotalWeight: () => 0,
      productName: 'TEST',
      onShowToast: vi.fn(),
      setLoading: vi.fn(),
      selectedPastBatches: [],
      setSelectedPastBatches: vi.fn(),
      printSlot: 'top-left',
    });

    const largeInventory = Array.from({ length: 30 }, (_, i) => ({
      sr_no: String(i + 1),
      material: `Raw Material ${i + 1}`,
      qty: '10.0',
    }));

    generateFormulationPrintPDF({
      batch_no: 'OVERFLOW-1',
      ref_no: 'REF-1',
      product: 'Coating',
      inventory: largeInventory,
      tests: [],
    });

    expect(addPageSpy).toHaveBeenCalled();
  });
});

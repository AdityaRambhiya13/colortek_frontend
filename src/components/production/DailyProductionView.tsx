import React from 'react';
import {
  Factory, RefreshCw, Download, Printer, History,
  FileText, Table, Search, X, ChevronLeft, ChevronRight
} from 'lucide-react';
import type { DailyProductionHistoryLog, DailyProductionRow } from './types';

const DP_COL_KEYS = ['customer_name', 'product_name_field', 'batch_no', 'qty', 'qty_unit', 'charged_by'];

export interface DailyProductionViewProps {
  activeTab: 'entry' | 'history';
  setActiveTab: (tab: 'entry' | 'history') => void;
  loading: boolean;
  dpDate: string;
  setDpDate: (date: string) => void;
  dpTotalKgs: number;
  dpTotalLtr: number;
  dpRows: DailyProductionRow[];
  loadDpDayEntries: () => void;
  handleDpSaveAndExport: () => void;
  updateDpRow: (idx: number, field: string, val: string) => void;
  handleGridKeyDown: (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colIndex: number,
    colKeys: string[],
    maxRows: number,
    prefix: string
  ) => void;
  dpHistoryFilters: {
    start_date: string;
    end_date: string;
    customer: string;
    batch: string;
    product: string;
  };
  setDpHistoryFilters: React.Dispatch<
    React.SetStateAction<{
      start_date: string;
      end_date: string;
      customer: string;
      batch: string;
      product: string;
    }>
  >;
  handleDpHistorySearch: (page: number) => void;
  dpHistoryPage: number;
  dpHistoryTotalPages: number;
  dpHistoryScrollRef: React.RefObject<HTMLDivElement | null>;
  onDpHistoryScroll: React.UIEventHandler<HTMLDivElement>;
  dpHistoryLogs: DailyProductionHistoryLog[];
  dpHistoryStartIdx: number;
  dpHistoryEndIdx: number;
  exportDpHistoryToPdf: () => void;
  exportDpHistoryToExcel: () => void;
}

export const DailyProductionView: React.FC<DailyProductionViewProps> = ({
  activeTab,
  setActiveTab,
  loading,
  dpDate,
  setDpDate,
  dpTotalKgs,
  dpTotalLtr,
  dpRows,
  loadDpDayEntries,
  handleDpSaveAndExport,
  updateDpRow,
  handleGridKeyDown,
  dpHistoryFilters,
  setDpHistoryFilters,
  handleDpHistorySearch,
  dpHistoryPage,
  dpHistoryTotalPages,
  dpHistoryScrollRef,
  onDpHistoryScroll,
  dpHistoryLogs,
  dpHistoryStartIdx,
  dpHistoryEndIdx,
  exportDpHistoryToPdf,
  exportDpHistoryToExcel,
}) => {
  return (
    <div className="glass-card animated-fade" style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '24px', backgroundColor: '#ffffff', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)' }}>
      {/* Tab Selector */}
      <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', gap: '16px', paddingBottom: '12px' }}>
        <button
          className={`theme-switch-btn ${activeTab === 'entry' ? 'btn-primary' : ''}`}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            fontWeight: 600,
            backgroundColor: activeTab === 'entry' ? '#0f172a' : 'transparent',
            color: activeTab === 'entry' ? '#ffffff' : '#64748b',
            border: 'none',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
          onClick={() => setActiveTab('entry')}
        >
          Daily Entry Grid
        </button>
        <button
          className={`theme-switch-btn ${activeTab === 'history' ? 'btn-primary' : ''}`}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            fontWeight: 600,
            backgroundColor: activeTab === 'history' ? '#0f172a' : 'transparent',
            color: activeTab === 'history' ? '#ffffff' : '#64748b',
            border: 'none',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
          onClick={() => setActiveTab('history')}
        >
          Daily History Logs
        </button>
      </div>

      {activeTab === 'entry' ? (
        <>
          {/* Toolbar Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', paddingBottom: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ backgroundColor: '#eff6ff', padding: '8px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Factory size={24} color="#3b82f6" />
              </div>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>Daily Production</h3>
                <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>Production Department</p>
              </div>
            </div>

            {/* Center Block Date & Totals */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', margin: '0 auto' }}>
              <div style={{ display: 'flex', flexDirection: 'column', width: '130px' }}>
                <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '2px' }}>Date</span>
                <input
                  type="date"
                  style={{
                    padding: '6px 10px',
                    fontSize: '0.85rem',
                    fontWeight: 'bold',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    textAlign: 'center',
                    outline: 'none'
                  }}
                  value={dpDate}
                  onChange={e => setDpDate(e.target.value)}
                />
              </div>

              <div style={{ height: '30px', width: '1px', backgroundColor: '#e2e8f0' }} />

              <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#16a34a' }}>Kgs: {dpTotalKgs.toFixed(2)}</span>
                <div style={{ height: '20px', width: '1px', backgroundColor: '#e2e8f0' }} />
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#2563eb' }}>Ltr: {dpTotalLtr.toFixed(2)}</span>
                <div style={{ height: '20px', width: '1px', backgroundColor: '#e2e8f0' }} />
                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#1e293b' }}>Total: {(dpTotalKgs + dpTotalLtr).toFixed(2)}</span>
              </div>
            </div>

            {/* Right Buttons */}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={loadDpDayEntries}
                disabled={loading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  opacity: loading ? 0.65 : 1,
                }}
              >
                <RefreshCw size={14} /> Refresh
              </button>
              <button
                onClick={handleDpSaveAndExport}
                disabled={loading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  opacity: loading ? 0.65 : 1,
                }}
              >
                <Download size={14} /> Export
              </button>
              <button
                onClick={handleDpSaveAndExport}
                disabled={loading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#3b82f6',
                  color: '#ffffff',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  opacity: loading ? 0.65 : 1,
                }}
              >
                <Printer size={14} /> Print
              </button>
            </div>
          </div>

          {/* Grid 20 Rows */}
          <div className="table-scroll-container" style={{ maxHeight: '500px', border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '1790px' }}>
              <thead>
                <tr style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                  <th style={{ width: '90px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Sr</th>
                  <th style={{ width: '380px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Customer Name</th>
                  <th style={{ width: '480px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Product Name</th>
                  <th style={{ width: '280px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Batch No.</th>
                  <th style={{ width: '180px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Quantity</th>
                  <th style={{ width: '150px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Unit</th>
                  <th style={{ width: '330px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Charged By</th>
                </tr>
              </thead>
              <tbody>
                {dpRows.map((r, idx) => {
                  const isEven = idx % 2 === 0;
                  const rowBg = isEven ? '#ffffff' : '#f8fafc';

                  const prodFull = r.product_name_field || '';
                  const displayProd = prodFull.includes(' - ') ? prodFull.split(' - ')[1] : prodFull;

                  return (
                    <tr key={idx} style={{ height: '44px', backgroundColor: rowBg }}>
                      <td style={{ textAlign: 'center', fontWeight: 600, border: '1px solid #cbd5e1', color: '#475569' }}>{idx + 1}</td>
                      <td style={{ border: '1px solid #cbd5e1', padding: 0 }}>
                        <input
                          id={`dp-input-${idx}-customer_name`}
                          type="text"
                          className="cell-input"
                          style={{
                            width: '100%',
                            border: 'none',
                            padding: '10px 8px',
                            backgroundColor: 'transparent',
                            outline: 'none'
                          }}
                          value={r.customer_name}
                          readOnly
                          placeholder="Customer"
                        />
                      </td>
                      <td style={{ border: '1px solid #cbd5e1', padding: 0 }}>
                        <input
                          id={`dp-input-${idx}-product_name_field`}
                          type="text"
                          className="cell-input"
                          style={{
                            width: '100%',
                            border: 'none',
                            padding: '10px 8px',
                            backgroundColor: 'transparent',
                            outline: 'none'
                          }}
                          value={displayProd}
                          readOnly
                          placeholder="Product description"
                        />
                      </td>
                      <td style={{ border: '1px solid #cbd5e1', padding: 0 }}>
                        <input
                          id={`dp-input-${idx}-batch_no`}
                          type="text"
                          className="cell-input"
                          style={{
                            width: '100%',
                            border: 'none',
                            padding: '10px 8px',
                            backgroundColor: 'transparent',
                            textAlign: 'center',
                            fontWeight: 'bold',
                            textTransform: 'uppercase',
                            outline: 'none'
                          }}
                          value={r.batch_no}
                          onChange={e => updateDpRow(idx, 'batch_no', e.target.value)}
                          onKeyDown={e => handleGridKeyDown(e, idx, 2, DP_COL_KEYS, 20, 'dp')}
                          placeholder="BATCH NO"
                        />
                      </td>
                      <td style={{ border: '1px solid #cbd5e1', padding: 0 }}>
                        <input
                          id={`dp-input-${idx}-qty`}
                          type="text"
                          className="cell-input"
                          style={{
                            width: '100%',
                            border: 'none',
                            padding: '10px 8px',
                            backgroundColor: 'transparent',
                            textAlign: 'center',
                            outline: 'none'
                          }}
                          value={r.qty}
                          onChange={e => updateDpRow(idx, 'qty', e.target.value)}
                          onKeyDown={e => handleGridKeyDown(e, idx, 3, DP_COL_KEYS, 20, 'dp')}
                          placeholder="0.00"
                        />
                      </td>
                      <td style={{ textAlign: 'center', border: '1px solid #cbd5e1', padding: '4px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '4px 12px',
                            borderRadius: '12px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            backgroundColor: r.qty_unit === 'kgs' ? '#e8f5e9' : '#e3f2fd',
                            color: r.qty_unit === 'kgs' ? '#2e7d32' : '#1565c0',
                            border: `1px solid ${r.qty_unit === 'kgs' ? '#a5d6a7' : '#90caf9'}`
                          }}
                        >
                          {r.qty_unit}
                        </span>
                      </td>
                      <td style={{ border: '1px solid #cbd5e1', padding: 0 }}>
                        <input
                          id={`dp-input-${idx}-charged_by`}
                          type="text"
                          className="cell-input"
                          style={{
                            width: '100%',
                            border: 'none',
                            padding: '10px 8px',
                            backgroundColor: 'transparent',
                            textAlign: 'center',
                            textTransform: 'uppercase',
                            outline: 'none'
                          }}
                          value={r.charged_by}
                          onChange={e => updateDpRow(idx, 'charged_by', e.target.value.toUpperCase())}
                          onKeyDown={e => handleGridKeyDown(e, idx, 5, DP_COL_KEYS, 20, 'dp')}
                          placeholder="USER"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* History Header Toolbar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ backgroundColor: '#f1f5f9', padding: '8px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <History size={24} color="#64748b" />
              </div>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>Daily Production History</h3>
                <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>History Logs & Audit Trails</p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={exportDpHistoryToPdf}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                <FileText size={14} /> PDF
              </button>
              <button
                onClick={exportDpHistoryToExcel}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#15803d',
                  color: '#ffffff',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                <Table size={14} /> Excel
              </button>
            </div>
          </div>

          {/* Advanced Filter Inputs Container */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: '12px',
            backgroundColor: '#f8fafc',
            padding: '16px',
            borderRadius: '8px',
            border: '1px solid #e2e8f0',
            alignItems: 'flex-end'
          }}>
            <div className="form-input-container" style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '4px' }}>From Date</span>
              <input
                type="text"
                className="field-input"
                placeholder="DD-MM-YYYY"
                style={{ padding: '8px 10px', fontSize: '0.85rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                value={dpHistoryFilters.start_date}
                onChange={e => setDpHistoryFilters(p => ({ ...p, start_date: e.target.value }))}
              />
            </div>
            <div className="form-input-container" style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '4px' }}>To Date</span>
              <input
                type="text"
                className="field-input"
                placeholder="DD-MM-YYYY"
                style={{ padding: '8px 10px', fontSize: '0.85rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                value={dpHistoryFilters.end_date}
                onChange={e => setDpHistoryFilters(p => ({ ...p, end_date: e.target.value }))}
              />
            </div>
            <div className="form-input-container" style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '4px' }}>Customer Name</span>
              <input
                type="text"
                className="field-input"
                placeholder="Customer filter"
                style={{ padding: '8px 10px', fontSize: '0.85rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                value={dpHistoryFilters.customer}
                onChange={e => setDpHistoryFilters(p => ({ ...p, customer: e.target.value }))}
              />
            </div>
            <div className="form-input-container" style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '4px' }}>Batch No.</span>
              <input
                type="text"
                className="field-input"
                placeholder="Batch filter"
                style={{ padding: '8px 10px', fontSize: '0.85rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                value={dpHistoryFilters.batch}
                onChange={e => setDpHistoryFilters(p => ({ ...p, batch: e.target.value }))}
              />
            </div>
            <div className="form-input-container" style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '4px' }}>Product Name</span>
              <input
                type="text"
                className="field-input"
                placeholder="Product filter"
                style={{ padding: '8px 10px', fontSize: '0.85rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                value={dpHistoryFilters.product}
                onChange={e => setDpHistoryFilters(p => ({ ...p, product: e.target.value }))}
              />
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => handleDpHistorySearch(1)}
                disabled={loading}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  backgroundColor: '#3b82f6',
                  color: '#ffffff',
                  border: 'none',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  opacity: loading ? 0.65 : 1,
                  height: '36px'
                }}
                title="Search"
              >
                <Search size={14} /> Search
              </button>
              <button
                onClick={() => {
                  setDpHistoryFilters({
                    start_date: '',
                    end_date: '',
                    customer: '',
                    batch: '',
                    product: ''
                  });
                  setTimeout(() => handleDpHistorySearch(1), 50);
                }}
                disabled={loading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#ef4444',
                  color: '#ffffff',
                  border: 'none',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  height: '36px'
                }}
                title="Clear Filters"
              >
                <X size={14} /> Clear
              </button>
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              backgroundColor: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              padding: '4px 8px',
              height: '36px',
              justifyContent: 'center'
            }}>
              <button
                disabled={dpHistoryPage <= 1 || loading}
                onClick={() => handleDpHistorySearch(dpHistoryPage - 1)}
                style={{ border: 'none', background: 'none', cursor: dpHistoryPage <= 1 ? 'default' : 'pointer', color: dpHistoryPage <= 1 ? '#cbd5e1' : '#0f172a', display: 'flex', alignItems: 'center' }}
              >
                <ChevronLeft size={16} />
              </button>
              <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#334155' }}>
                Page {dpHistoryPage} of {dpHistoryTotalPages}
              </span>
              <button
                disabled={dpHistoryPage >= dpHistoryTotalPages || loading}
                onClick={() => handleDpHistorySearch(dpHistoryPage + 1)}
                style={{ border: 'none', background: 'none', cursor: dpHistoryPage >= dpHistoryTotalPages ? 'default' : 'pointer', color: dpHistoryPage >= dpHistoryTotalPages ? '#cbd5e1' : '#0f172a', display: 'flex', alignItems: 'center' }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* History Table Container */}
          <div ref={dpHistoryScrollRef} onScroll={onDpHistoryScroll} className="table-scroll-container" style={{ maxHeight: '450px', border: '1px solid #cbd5e1', borderRadius: '8px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '1350px' }}>
              <thead>
                <tr style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                  <th style={{ width: '140px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Production Date</th>
                  <th style={{ width: '280px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Customer Name</th>
                  <th style={{ width: '330px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Product Name</th>
                  <th style={{ width: '180px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Batch No.</th>
                  <th style={{ width: '100px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Quantity</th>
                  <th style={{ width: '80px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Unit</th>
                  <th style={{ width: '150px', textAlign: 'center', backgroundColor: '#0f172a', color: '#f8fafc', fontWeight: 600, fontSize: '13px', padding: '12px 8px', border: '1px solid #334155' }}>Charged By</th>
                </tr>
              </thead>
              <tbody>
                {dpHistoryLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: '#64748b', fontSize: '0.85rem', fontWeight: 500, backgroundColor: '#ffffff' }}>
                      No historical production batches logged for selected filters.
                    </td>
                  </tr>
                ) : (
                  <>
                    {dpHistoryStartIdx > 0 && (
                      <tr>
                        <td colSpan={7} style={{ height: `${dpHistoryStartIdx * 40}px`, border: 0, padding: 0 }} />
                      </tr>
                    )}
                    {dpHistoryLogs.slice(dpHistoryStartIdx, dpHistoryEndIdx).map((log, slicedIdx) => {
                      const idx = dpHistoryStartIdx + slicedIdx;
                      const isEven = idx % 2 === 0;
                      const rowBg = isEven ? '#ffffff' : '#f8fafc';

                      const prodFull = log.product_name_field || '';
                      const displayProd = prodFull.includes(' - ') ? prodFull.split(' - ')[1] : prodFull;

                      return (
                        <tr key={idx} style={{ height: '40px', backgroundColor: rowBg }}>
                          <td style={{ textAlign: 'center', border: '1px solid #cbd5e1', padding: '8px', fontSize: '0.85rem', color: '#475569' }}>{log.date}</td>
                          <td style={{ border: '1px solid #cbd5e1', padding: '8px', fontSize: '0.85rem', fontWeight: 600, color: '#0f172a' }}>{log.customer_name}</td>
                          <td style={{ border: '1px solid #cbd5e1', padding: '8px', fontSize: '0.85rem', color: '#334155' }}>{displayProd}</td>
                          <td style={{ textAlign: 'center', fontWeight: 'bold', border: '1px solid #cbd5e1', padding: '8px', fontSize: '0.85rem', color: '#0f172a' }}>{log.batch_no}</td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold', border: '1px solid #cbd5e1', padding: '8px', fontSize: '0.85rem', color: '#16a34a' }}>{log.qty}</td>
                          <td style={{ textAlign: 'center', border: '1px solid #cbd5e1', padding: '4px' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 8px',
                                borderRadius: '10px',
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                backgroundColor: log.qty_unit === 'kgs' ? '#e8f5e9' : '#e3f2fd',
                                color: log.qty_unit === 'kgs' ? '#2e7d32' : '#1565c0',
                              }}
                            >
                              {log.qty_unit}
                            </span>
                          </td>
                          <td style={{ border: '1px solid #cbd5e1', padding: '8px', fontSize: '0.85rem', color: '#475569' }}>{log.charged_by}</td>
                        </tr>
                      );
                    })}
                    {dpHistoryEndIdx < dpHistoryLogs.length && (
                      <tr>
                        <td colSpan={7} style={{ height: `${(dpHistoryLogs.length - dpHistoryEndIdx) * 40}px`, border: 0, padding: 0 }} />
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

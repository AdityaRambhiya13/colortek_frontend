import React from 'react';
import {
  Factory, PlusCircle, Trash, Save, RefreshCw, Info,
  Plus, Eye, Table, Printer, CheckCircle2
} from 'lucide-react';
import { getStatusBadgeStyle, getStatusText } from '../../utils/productionExports';
import type { LiveProductionRow, LiveProductionStage, MasterProductOption } from './types';

const LP_COL_KEYS = ['customer_name', 'product_name', 'batch_no', 'balance_qty', 'charged_by'];

export interface LiveProductionViewProps {
  mode: 'live_production' | 'live_prod_view';
  loading: boolean;
  liveProdRows: LiveProductionRow[];
  masterProductList: MasterProductOption[];
  activeCell: { row: number; col: string; subview: string } | null;
  setActiveCell: (cell: { row: number; col: string; subview: string } | null) => void;
  lpTotalKgs: number;
  lpTotalLtrs: number;
  lpGrandTotal: number;
  lpAutosaveStatus: string;
  lpAutosaveColor: string;
  lpMonitorRefreshTime: string;
  addLpRow: () => void;
  deleteLpRow: () => void;
  saveLiveProductionState: (showToastMsg?: boolean, rowsToSave?: LiveProductionRow[]) => void;
  clearLpAll: () => void;
  handleLpFieldChange: (idx: number, field: string, val: string) => void;
  handleProductBlur: (idx: number, val: string) => void;
  handleGridKeyDown: (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colIndex: number,
    colKeys: string[],
    maxRows: number,
    prefix: string
  ) => void;
  handleOpenLpPkg: (idx: number) => void;
  handleLpStatusClick: (idx: number, stage: LiveProductionStage) => void;
  loadLiveProductionData: () => void;
  exportLiveProdToExcel: () => void;
  exportLiveProdToPdf: () => void;
  onOpenMonitorPkg: (idx: number) => void;
}

export const LiveProductionView: React.FC<LiveProductionViewProps> = ({
  mode,
  loading,
  liveProdRows,
  masterProductList,
  activeCell,
  setActiveCell,
  lpTotalKgs,
  lpTotalLtrs,
  lpGrandTotal,
  lpAutosaveStatus,
  lpAutosaveColor,
  lpMonitorRefreshTime,
  addLpRow,
  deleteLpRow,
  saveLiveProductionState,
  clearLpAll,
  handleLpFieldChange,
  handleProductBlur,
  handleGridKeyDown,
  handleOpenLpPkg,
  handleLpStatusClick,
  loadLiveProductionData,
  exportLiveProdToExcel,
  exportLiveProdToPdf,
  onOpenMonitorPkg,
}) => {
  if (mode === 'live_prod_view') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0px', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '15px 20px',
          borderBottom: '1px solid #cbd5e1',
          backgroundColor: '#0f172a',
          color: '#f8fafc'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Eye size={28} color="#f8fafc" />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#f8fafc', lineHeight: '1.2' }}>Live Production Monitor</span>
              <span style={{ fontSize: '11px', color: '#94a3b8' }}>View Only mode</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              onClick={loadLiveProductionData}
              disabled={loading}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#10b981',
                color: '#ffffff',
                padding: '8px 16px',
                borderRadius: '6px',
                fontWeight: 'bold',
                fontSize: '13px',
                border: 'none',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.65 : 1,
              }}
            >
              <RefreshCw size={16} /> Refresh
            </button>
            <button
              onClick={exportLiveProdToExcel}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#3b82f6',
                color: '#ffffff',
                padding: '8px 16px',
                borderRadius: '6px',
                fontWeight: 'bold',
                fontSize: '13px',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <Table size={16} /> Excel Report
            </button>
            <button
              onClick={exportLiveProdToPdf}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#8b5cf6',
                color: '#ffffff',
                padding: '8px 16px',
                borderRadius: '6px',
                fontWeight: 'bold',
                fontSize: '13px',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <Printer size={16} /> PDF Print
            </button>

            <div style={{ height: '24px', width: '1px', backgroundColor: 'rgba(255,255,255,0.2)', margin: '0 8px' }} />

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '600', color: '#10b981' }}>
              <CheckCircle2 size={14} />
              <span>Refreshed at: {lpMonitorRefreshTime}</span>
            </div>
          </div>
        </div>

        <div className="table-scroll-container" style={{ maxHeight: '600px', overflowX: 'auto', overflowY: 'auto', backgroundColor: '#f1f5f9', padding: '0px' }}>
          <table style={{ minWidth: '1530px', borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%' }}>
            <thead>
              <tr style={{ height: '45px', borderBottom: '3px solid #10b981' }}>
                <th style={{ width: '160px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Customer</th>
                <th style={{ width: '250px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Product Name</th>
                <th style={{ width: '150px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Batch</th>
                <th style={{ width: '120px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Qty</th>
                <th style={{ width: '110px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Unit</th>
                <th style={{ width: '170px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>In Charge</th>
                <th style={{ width: '170px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Packaging</th>
                <th style={{ width: '105px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Prod</th>
                <th style={{ width: '105px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>QC</th>
                <th style={{ width: '105px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Filt</th>
                <th style={{ width: '105px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>FG</th>
              </tr>
            </thead>
            <tbody>
              {liveProdRows.filter(r => !r.is_hidden && r.product_name).map((row) => {
                const idx = liveProdRows.indexOf(row);
                const rowBg = idx % 2 !== 0 ? '#f8fafc' : '#ffffff';

                return (
                  <tr key={idx} style={{ height: '55px' }}>
                    <td style={{ border: '1px solid #cbd5e1', padding: '10px', fontSize: '13px', fontWeight: 600, color: '#1e293b', backgroundColor: rowBg }}>
                      {row.customer_name}
                    </td>
                    <td style={{ border: '1px solid #cbd5e1', padding: '10px', fontSize: '13px', fontWeight: 600, color: '#0f172a', backgroundColor: rowBg }}>
                      {row.product_name}
                    </td>
                    <td style={{ border: '1px solid #cbd5e1', padding: '10px', fontSize: '13px', fontWeight: 'bold', color: '#1e293b', textAlign: 'center', backgroundColor: rowBg }}>
                      {row.batch_no}
                    </td>
                    <td style={{ border: '1px solid #cbd5e1', padding: '10px', fontSize: '13px', fontWeight: 'bold', color: '#16a34a', textAlign: 'center', backgroundColor: rowBg }}>
                      {row.balance_qty}
                    </td>
                    <td style={{ border: '1px solid #cbd5e1', padding: '10px', fontSize: '11px', fontWeight: 'bold', color: '#334155', textAlign: 'center', backgroundColor: rowBg }}>
                      {row.qty_unit.toUpperCase()}
                    </td>
                    <td style={{ border: '1px solid #cbd5e1', padding: '10px', fontSize: '13px', color: '#475569', backgroundColor: rowBg }}>
                      {row.charged_by}
                    </td>

                    <td
                      onClick={() => {
                        if (row.packaging_entries && row.packaging_entries.length > 0) {
                          onOpenMonitorPkg(idx);
                        }
                      }}
                      style={{
                        border: '1px solid #cbd5e1',
                        backgroundColor: rowBg,
                        cursor: row.packaging_entries && row.packaging_entries.length > 0 ? 'pointer' : 'default',
                        padding: '6px 10px',
                        fontSize: '11px',
                        color: '#1e3a8a',
                        fontWeight: '600',
                        verticalAlign: 'middle',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'pre-line'
                      }}
                    >
                      {row.packaging_entries && row.packaging_entries.length > 0 ? (
                        row.packaging_entries.map((p) => `${p.packets} x ${p.size} ${p.unit}`).join('\n')
                      ) : (
                        <span style={{ color: '#94a3b8' }}>None</span>
                      )}
                    </td>

                    {(['production', 'qc', 'filteration', 'fg'] as const).map((stage, sIdx) => {
                      const statusVal = String(row[`${stage}_status`] || 'waiting');
                      const badgeStyle = getStatusBadgeStyle(statusVal);
                      const badgeText = getStatusText(statusVal);
                      return (
                        <td key={sIdx} style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'center', backgroundColor: rowBg }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              width: '100%',
                              height: '34px',
                              borderRadius: '4px',
                              fontSize: '10px',
                              ...badgeStyle
                            }}
                          >
                            {badgeText}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0px', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '15px 20px',
        borderBottom: '1px solid #cbd5e1',
        backgroundColor: '#0f172a',
        color: '#f8fafc'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Factory size={28} color="#f8fafc" />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#f8fafc', lineHeight: '1.2' }}>Live Production</span>
            <span style={{ fontSize: '11px', color: '#94a3b8' }}>Production Department</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '6px 16px', backgroundColor: '#d1fae5', borderRadius: '8px', border: '1px solid #10b981', minWidth: '100px' }}>
            <span style={{ fontSize: '9px', color: '#475569', fontWeight: 600 }}>KILOGRAMS</span>
            <span style={{ fontSize: '16px', fontWeight: 'bold', color: '#065f46' }}>{lpTotalKgs.toFixed(2)}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '6px 16px', backgroundColor: '#e0f2fe', borderRadius: '8px', border: '1px solid #3b82f6', minWidth: '100px' }}>
            <span style={{ fontSize: '9px', color: '#475569', fontWeight: 600 }}>LITERS</span>
            <span style={{ fontSize: '16px', fontWeight: 'bold', color: '#1e40af' }}>{lpTotalLtrs.toFixed(2)}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '6px 16px', backgroundColor: '#f1f5f9', borderRadius: '8px', border: '1px solid #cbd5e1', minWidth: '100px' }}>
            <span style={{ fontSize: '9px', color: '#475569', fontWeight: 600 }}>TOTAL QTY</span>
            <span style={{ fontSize: '16px', fontWeight: 'bold', color: '#1e293b' }}>{lpGrandTotal.toFixed(2)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={addLpRow}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#10b981',
              color: '#ffffff',
              padding: '8px 16px',
              borderRadius: '6px',
              fontWeight: 'bold',
              fontSize: '13px',
              border: 'none',
              cursor: 'pointer'
            }}
          >
            <PlusCircle size={16} /> Add Row
          </button>
          <button
            onClick={deleteLpRow}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#ef4444',
              color: '#ffffff',
              padding: '8px 16px',
              borderRadius: '6px',
              fontWeight: 'bold',
              fontSize: '13px',
              border: 'none',
              cursor: 'pointer'
            }}
          >
            <Trash size={16} /> Delete
          </button>
          <button
            onClick={() => saveLiveProductionState(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#3b82f6',
              color: '#ffffff',
              padding: '8px 16px',
              borderRadius: '6px',
              fontWeight: 'bold',
              fontSize: '13px',
              border: 'none',
              cursor: 'pointer'
            }}
          >
            <Save size={16} /> Save
          </button>
          <button
            onClick={clearLpAll}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#f59e0b',
              color: '#ffffff',
              padding: '8px 16px',
              borderRadius: '6px',
              fontWeight: 'bold',
              fontSize: '13px',
              border: 'none',
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={16} /> Clear
          </button>

          <div style={{ height: '24px', width: '1px', backgroundColor: 'rgba(255,255,255,0.2)', margin: '0 8px' }} />

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '600', color: lpAutosaveColor }}>
            <Info size={14} />
            <span>{lpAutosaveStatus}</span>
          </div>
        </div>
      </div>

      <datalist id="lp-products-list">
        {masterProductList.map((item, pIdx) => {
          const displayVal = item.sub_product ? `${item.product} - ${item.sub_product}` : item.product;
          return <option key={pIdx} value={displayVal.toUpperCase()} />;
        })}
      </datalist>

      <div className="table-scroll-container" style={{ maxHeight: '600px', overflowX: 'auto', overflowY: 'auto', backgroundColor: '#f1f5f9', padding: '0px' }}>
        <table style={{ minWidth: '1530px', borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%' }}>
          <thead>
            <tr style={{ height: '45px', borderBottom: '3px solid #3b82f6' }}>
              <th style={{ width: '160px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Customer</th>
              <th style={{ width: '250px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Product Name</th>
              <th style={{ width: '150px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Batch</th>
              <th style={{ width: '120px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Qty</th>
              <th style={{ width: '110px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Unit</th>
              <th style={{ width: '170px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>In Charge</th>
              <th style={{ width: '170px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Packaging</th>
              <th style={{ width: '105px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Prod</th>
              <th style={{ width: '105px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>QC</th>
              <th style={{ width: '105px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>Filt</th>
              <th style={{ width: '105px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '12px', textAlign: 'center', padding: '5px' }}>FG</th>
            </tr>
          </thead>
          <tbody>
            {liveProdRows.filter(r => !r.is_hidden).map((row) => {
              const idx = liveProdRows.indexOf(row);
              const rowBg = idx % 2 !== 0 ? '#f8fafc' : '#ffffff';

              const getCellStyle = (colName: string) => {
                const isFocused = activeCell?.row === idx && activeCell?.col === colName && activeCell?.subview === 'lp';
                return {
                  border: isFocused ? '2px solid #3b82f6' : '1px solid #cbd5e1',
                  padding: '0px',
                  height: '55px',
                  backgroundColor: isFocused ? '#e0f2fe' : rowBg,
                  position: 'relative' as const
                };
              };

              const getInputProps = (colName: string, alignment: 'center' | 'left', colIndex: number) => ({
                id: `lp-input-${idx}-${colName}`,
                type: 'text',
                className: 'cell-input',
                style: {
                  border: 'none',
                  outline: 'none',
                  width: '100%',
                  height: '100%',
                  background: 'transparent',
                  textTransform: 'uppercase' as const,
                  textAlign: alignment,
                  padding: '10px',
                  fontSize: '13px',
                  fontWeight: 500
                },
                value: String(row[colName] ?? ''),
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => handleLpFieldChange(idx, colName, e.target.value.toUpperCase()),
                onFocus: () => setActiveCell({ row: idx, col: colName, subview: 'lp' }),
                onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
                  setActiveCell(null);
                  if (colName === 'product_name') {
                    handleProductBlur(idx, e.target.value);
                  } else {
                    saveLiveProductionState(false);
                  }
                },
                onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => handleGridKeyDown(e, idx, colIndex, LP_COL_KEYS, liveProdRows.length, 'lp')
              });

              return (
                <tr key={idx} style={{ height: '55px' }}>
                  <td style={getCellStyle('customer_name')}>
                    <input {...getInputProps('customer_name', 'left', 0)} placeholder="Customer" />
                  </td>
                  <td style={getCellStyle('product_name')}>
                    <input {...getInputProps('product_name', 'left', 1)} list="lp-products-list" placeholder="Product Name" />
                  </td>
                  <td style={getCellStyle('batch_no')}>
                    <input {...getInputProps('batch_no', 'center', 2)} placeholder="Batch" />
                  </td>
                  <td style={getCellStyle('balance_qty')}>
                    <input {...getInputProps('balance_qty', 'center', 3)} placeholder="Qty" />
                  </td>

                  <td style={{ border: '1px solid #cbd5e1', padding: 0 }}>
                    <select
                      value={row.qty_unit}
                      onChange={e => {
                        handleLpFieldChange(idx, 'qty_unit', e.target.value);
                        setTimeout(() => saveLiveProductionState(false), 50);
                      }}
                      className="cell-input"
                      style={{
                        border: 'none',
                        outline: 'none',
                        width: '100%',
                        height: '100%',
                        background: 'transparent',
                        textAlign: 'center',
                        fontWeight: '600',
                        fontSize: '11px',
                        textTransform: 'uppercase',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="kgs">KGS</option>
                      <option value="ltr">LTR</option>
                    </select>
                  </td>

                  <td style={getCellStyle('charged_by')}>
                    <input {...getInputProps('charged_by', 'left', 4)} placeholder="In Charge" />
                  </td>

                  <td
                    role="button"
                    tabIndex={0}
                    aria-label="Edit packaging entries"
                    onClick={() => handleOpenLpPkg(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenLpPkg(idx);
                      }
                    }}
                    style={{
                      border: '1px solid #3b82f6',
                      backgroundColor: '#e0f2fe',
                      cursor: 'pointer',
                      padding: '6px 10px',
                      fontSize: '11px',
                      color: '#1e3a8a',
                      fontWeight: '600',
                      verticalAlign: 'middle',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'pre-line'
                    }}
                  >
                    {row.packaging_entries && row.packaging_entries.length > 0 ? (
                      row.packaging_entries.map((p) => `${p.packets} x ${p.size} ${p.unit}`).join('\n')
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#3b82f6', justifyContent: 'center' }}>
                        <Plus size={12} /> Add Pkg
                      </div>
                    )}
                  </td>

                  {(['production', 'qc', 'filteration', 'fg'] as const).map((stage, sIdx) => {
                    const statusVal = String(row[`${stage}_status`] || 'waiting');
                    const badgeStyle = getStatusBadgeStyle(statusVal);
                    const badgeText = getStatusText(statusVal);
                    return (
                      <td key={sIdx} style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'center' }}>
                        <button
                          type="button"
                          aria-label={`${stage} status: ${badgeText}`}
                          onClick={() => handleLpStatusClick(idx, stage)}
                          style={{
                            width: '100%',
                            height: '100%',
                            minHeight: '34px',
                            border: 'none',
                            borderRadius: '4px',
                            fontSize: '10px',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                            ...badgeStyle
                          }}
                        >
                          {badgeText}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

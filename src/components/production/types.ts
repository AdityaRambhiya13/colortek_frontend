export interface ProductionPackageEntry {
  packets: string | number;
  size: string | number;
  unit: string;
}

export type LiveProductionStage = 'production' | 'qc' | 'filteration' | 'fg';

export interface LiveProductionRow {
  customer_name: string;
  product_name: string;
  batch_no: string;
  balance_qty: number | string;
  qty_unit: string;
  charged_by: string;
  packaging_entries: ProductionPackageEntry[];
  total_qty: number;
  production_status: string;
  qc_status: string;
  filteration_status: string;
  fg_status: string;
  is_hidden: boolean;
  row_index: number;
  is_changed: boolean;
  [key: string]: unknown;
}

export interface MasterProductOption {
  product: string;
  sub_product?: string;
}

export interface BpbsRecipeRow {
  sr_no: string;
  item: string;
  qty1: string;
  qty2: string;
  mrno: string;
  inputtime: string;
  chargedby: string;
  [key: string]: unknown;
}

export interface DispatchBatchOption {
  id: number | null;
  batch_no: string;
  balance: number;
}

export interface DispatchRegisterRow {
  id: number | null;
  product_name_field: string;
  batch_no: string;
  packaging_details: ProductionPackageEntry[];
  total_qty: number;
  selected_fg_id: number | null;
  available_batches: DispatchBatchOption[];
  batch_balances: Record<string, number>;
}

export interface DispatchHistoryLog {
  dispatch_date: string;
  customer_name: string;
  product_name_field: string;
  batch_no: string;
  packaging_details?: ProductionPackageEntry[];
  total_qty: number | string;
}

export interface InwardRegisterRow {
  general_no: string;
  inward_letter_no: string;
  inward_letter_date: string;
  transporter_name: string;
  supplier_code: string;
  invoice_no: string;
  material: string;
  lot_batch_no: string;
  quantity: string;
  unit: string;
  mfg_date: string;
  expiry_date: string;
  ok: string;
  rejected: string;
  report_given_by: string;
  remarks?: string;
  [key: string]: string | undefined;
}

export interface DailyProductionRow {
  id: number | null;
  customer_name: string;
  product_name_field: string;
  batch_no: string;
  qty: string;
  qty_unit: string;
  charged_by: string;
  date?: string;
}

export interface DailyProductionHistoryLog {
  date: string;
  customer_name: string;
  product_name_field: string;
  batch_no: string;
  qty: string | number;
  qty_unit: string;
  charged_by: string;
}

export interface FgStorageRow {
  id?: number | string;
  particulars: string;
  product?: string;
  batch_no: string;
  date: string;
  qty_in_kgs_ltr: string | number;
  production: string | number;
  total: string | number;
  dispatch: string | number;
  balance: string | number;
  allotment: string;
  location: string;
  remarks: string;
  approved_by_qc?: boolean;
  [key: string]: unknown;
}

export interface RmsStorageRow {
  id?: number | string;
  particulars: string;
  product?: string;
  batch_no: string;
  date: string;
  qty_in_kgs_ltr: string | number;
  production: string | number;
  total: string | number;
  dispatch: string | number;
  balance: string | number;
  allotment: string;
  location: string;
  remarks: string;
  approved_by_qc?: boolean;
  [key: string]: unknown;
}

export interface MrqRow {
  sr_no: string;
  department: string;
  date: string;
  product_or_material: string;
  quantity: string;
  expected_date: string;
  remarks: string;
  purpose: string;
  indented_by: string;
  verified_by: string;
  approved_by: string;
  [key: string]: string;
}

export interface RjmRow {
  sr_no: string;
  customer_name: string;
  product_name: string;
  return_date: string;
  replacement_date: string;
  kgs: string;
  remarks: string;
  [key: string]: string;
}

export interface SubAccount {
  id: number;
  account_id: number;
  code: string;
  name: string;
}

export interface Account {
  id: number;
  code: string;
  name: string;
  type: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense';
  nature: 'Debit' | 'Credit';
  level: 'Class' | 'Group' | 'Subgroup' | 'Account';
  parent_id: number | null;
}

export interface Transaction {
  id?: number;
  account_id: number;
  sub_account_id?: number | null;
  account_name?: string;
  account_code?: string;
  sub_account_name?: string;
  debit: number;
  credit: number;
  currency_id?: number | null;
  currency_code?: string;
  currency_symbol?: string;
  exchange_rate?: number;
  notes?: string;
  subtasks?: string[]; // Array of subtask descriptions
}

export interface CustomReport {
  id?: number;
  name: string;
  date_range: {
    start: string;
    end: string;
  };
  account_ids: number[];
  data_points: string[]; // e.g., 'balance', 'total_debit', 'total_credit'
  created_at?: string;
}

export interface JournalEntry {
  id: number;
  date: string;
  due_date?: string;
  description: string;
  document_type: string;
  document_number: string;
  transactions: Transaction[];
}

export interface TrialBalanceItem {
  code: string;
  name: string;
  nature: string;
  total_debit: number;
  total_credit: number;
}

export interface ReportItem {
  type: string;
  code: string;
  name: string;
  balance: number;
}

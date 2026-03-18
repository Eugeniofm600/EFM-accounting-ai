import express, { Request, Response, NextFunction } from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import cors from "cors";
import morgan from "morgan";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database("accounting.db");
const JWT_SECRET = process.env.JWT_SECRET || "super-secret-key-change-me";

// Email Transporter (SMTP)
// To use real email, set these env vars: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.ethereal.email",
  port: parseInt(process.env.SMTP_PORT || "587"),
  secure: process.env.SMTP_PORT === "465",
  auth: {
    user: process.env.SMTP_USER || "ethereal_user", // Fallback to ethereal for testing
    pass: process.env.SMTP_PASS || "ethereal_pass",
  },
});

const sendOTP = async (email: string, otp: string, type: 'reset' | 'master') => {
  const subject = type === 'reset' ? "Recuperação de Palavra-passe - PGC Mozambique" : "Código de Segurança Master - PGC Mozambique";
  const text = `O seu código OTP é: ${otp}. Este código expira em 10 minutos.`;

  console.log(`\n==================================================`);
  console.log(`[SECURITY] OTP GENERATED FOR: ${email}`);
  console.log(`[SECURITY] CODE: ${otp}`);
  console.log(`[SECURITY] TYPE: ${type.toUpperCase()}`);
  console.log(`==================================================\n`);

  try {
    // Only attempt real send if SMTP_USER is configured
    if (process.env.SMTP_USER) {
      await transporter.sendMail({
        from: `"PGC Mozambique Support" <${process.env.SMTP_USER}>`,
        to: email,
        subject,
        text,
      });
      console.log(`[EMAIL] OTP sent successfully to ${email}`);
      return true;
    } else {
      console.log(`[EMAIL] SMTP not configured. OTP logged to console only.`);
      return false;
    }
  } catch (error) {
    console.error(`[EMAIL] Failed to send OTP to ${email}:`, error);
    return false;
  }
};

const sendAlert = async (email: string, subject: string, message: string) => {
  console.log(`\n==================================================`);
  console.log(`[ALERT] SENDING TO: ${email}`);
  console.log(`[ALERT] SUBJECT: ${subject}`);
  console.log(`[ALERT] MESSAGE: ${message}`);
  console.log(`==================================================\n`);

  try {
    if (process.env.SMTP_USER) {
      await transporter.sendMail({
        from: `"PGC Mozambique System" <${process.env.SMTP_USER}>`,
        to: email,
        subject,
        text: message,
      });
      return true;
    }
  } catch (error) {
    console.error(`[EMAIL] Failed to send alert to ${email}:`, error);
  }
  return false;
};

// Initialize Database Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS Companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    nuit TEXT UNIQUE NOT NULL,
    address TEXT,
    phone TEXT,
    email TEXT,
    base_currency_id INTEGER,
    status TEXT CHECK(status IN ('active', 'inactive')) DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (base_currency_id) REFERENCES Currencies(id)
  );

  CREATE TABLE IF NOT EXISTS UserCompanies (
    user_id INTEGER NOT NULL,
    company_id INTEGER NOT NULL,
    role TEXT CHECK(role IN ('admin', 'accountant', 'manager', 'viewer')) DEFAULT 'accountant',
    PRIMARY KEY (user_id, company_id),
    FOREIGN KEY (user_id) REFERENCES Users(id),
    FOREIGN KEY (company_id) REFERENCES Companies(id)
  );

  CREATE TABLE IF NOT EXISTS Users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT CHECK(role IN ('admin', 'accountant', 'manager', 'viewer')) DEFAULT 'accountant',
    status TEXT CHECK(status IN ('pending', 'active', 'inactive')) DEFAULT 'pending',
    failed_login_attempts INTEGER DEFAULT 0,
    lockout_until DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS PasswordResets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    otp_code TEXT NOT NULL,
    expires_at DATETIME NOT NULL,
    used BOOLEAN DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS Currencies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL, -- e.g., 'MZN', 'USD', 'EUR'
    name TEXT NOT NULL,
    symbol TEXT NOT NULL,
    is_base BOOLEAN DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS ExchangeRates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_currency_id INTEGER NOT NULL,
    to_currency_id INTEGER NOT NULL,
    rate REAL NOT NULL,
    effective_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (from_currency_id) REFERENCES Currencies(id),
    FOREIGN KEY (to_currency_id) REFERENCES Currencies(id)
  );

  CREATE TABLE IF NOT EXISTS MasterAdmin (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    last_authentication_date DATETIME,
    otp_code TEXT,
    otp_expires_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS Permissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL,
    access_level INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS AuthTokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT NOT NULL,
    expiration_date DATETIME NOT NULL,
    is_revoked BOOLEAN DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES Users(id)
  );

  CREATE TABLE IF NOT EXISTS AccessLogs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    login_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    ip_address TEXT,
    status TEXT,
    FOREIGN KEY (user_id) REFERENCES Users(id)
  );

  CREATE TABLE IF NOT EXISTS FiscalYears (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    year INTEGER NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    status TEXT CHECK(status IN ('open', 'closed')) DEFAULT 'open',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES Companies(id),
    UNIQUE(company_id, year)
  );

  CREATE TABLE IF NOT EXISTS ChartOfAccounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT CHECK(type IN ('Asset', 'Liability', 'Equity', 'Revenue', 'Expense')) NOT NULL,
    nature TEXT CHECK(nature IN ('Debit', 'Credit')) NOT NULL,
    level TEXT CHECK(level IN ('Class', 'Group', 'Subgroup', 'Account')) NOT NULL,
    parent_id INTEGER,
    FOREIGN KEY (company_id) REFERENCES Companies(id),
    FOREIGN KEY (parent_id) REFERENCES ChartOfAccounts(id),
    UNIQUE(company_id, code)
  );

  CREATE TABLE IF NOT EXISTS SubAccounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    account_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    FOREIGN KEY (company_id) REFERENCES Companies(id),
    FOREIGN KEY (account_id) REFERENCES ChartOfAccounts(id),
    UNIQUE(company_id, account_id, code)
  );

  CREATE TABLE IF NOT EXISTS JournalEntries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    fiscal_year_id INTEGER,
    date TEXT NOT NULL,
    due_date TEXT,
    description TEXT NOT NULL,
    document_type TEXT,
    document_number TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES Companies(id),
    FOREIGN KEY (fiscal_year_id) REFERENCES FiscalYears(id)
  );

  CREATE TABLE IF NOT EXISTS Transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    journal_entry_id INTEGER NOT NULL,
    account_id INTEGER NOT NULL,
    sub_account_id INTEGER,
    debit_amount REAL DEFAULT 0,
    credit_amount REAL DEFAULT 0,
    currency_id INTEGER,
    exchange_rate REAL DEFAULT 1.0,
    notes TEXT,
    subtasks TEXT, -- JSON array of subtask strings
    FOREIGN KEY (journal_entry_id) REFERENCES JournalEntries(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES ChartOfAccounts(id),
    FOREIGN KEY (sub_account_id) REFERENCES SubAccounts(id),
    FOREIGN KEY (currency_id) REFERENCES Currencies(id)
  );

  CREATE TABLE IF NOT EXISTS CustomReports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    company_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    date_range_start TEXT NOT NULL,
    date_range_end TEXT NOT NULL,
    account_ids TEXT, -- JSON array of account IDs
    data_points TEXT, -- JSON array of data point strings
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES Users(id),
    FOREIGN KEY (company_id) REFERENCES Companies(id)
  );

  CREATE TABLE IF NOT EXISTS AccountingRules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    rule_name TEXT NOT NULL,
    description TEXT NOT NULL,
    related_accounts TEXT, -- JSON array of account codes
    FOREIGN KEY (company_id) REFERENCES Companies(id)
  );

  CREATE TABLE IF NOT EXISTS AI_Classification_Log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    input_text TEXT NOT NULL,
    suggested_account TEXT NOT NULL,
    confidence_score REAL,
    user_feedback TEXT, -- 'correct' or 'incorrect'
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES Companies(id)
  );

  CREATE TABLE IF NOT EXISTS RiskModels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    beta REAL DEFAULT 1.0,
    volatility REAL DEFAULT 0.0,
    expected_return REAL DEFAULT 0.0,
    last_updated DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS MarketData (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    country TEXT DEFAULT 'Mozambique',
    risk_free_rate REAL DEFAULT 0.10, -- 10% proxy
    inflation REAL DEFAULT 0.05,
    market_return REAL DEFAULT 0.15,
    tax_rate REAL DEFAULT 0.32, -- 32% IRPC
    last_updated DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS RiskForecast (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    predicted_volatility REAL,
    predicted_wacc REAL,
    confidence_level REAL,
    forecast_date TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS Documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    file_url TEXT,
    extracted_text TEXT,
    document_type TEXT,
    linked_entry_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES Companies(id),
    FOREIGN KEY (linked_entry_id) REFERENCES JournalEntries(id)
  );
`);

// Migration: Ensure columns exist for existing tables
const migrate = () => {
  const tableInfo = (table: string) => db.prepare(`PRAGMA table_info(${table})`).all() as any[];
  
  // Users table migrations
  const usersCols = tableInfo('Users').map(c => c.name);
  if (!usersCols.includes('failed_login_attempts')) {
    db.exec("ALTER TABLE Users ADD COLUMN failed_login_attempts INTEGER DEFAULT 0");
  }
  if (!usersCols.includes('lockout_until')) {
    db.exec("ALTER TABLE Users ADD COLUMN lockout_until DATETIME");
  }

  // Transactions table migrations
  const transCols = tableInfo('Transactions').map(c => c.name);
  if (!transCols.includes('currency_id')) {
    db.exec("ALTER TABLE Transactions ADD COLUMN currency_id INTEGER REFERENCES Currencies(id)");
  }
  if (!transCols.includes('exchange_rate')) {
    db.exec("ALTER TABLE Transactions ADD COLUMN exchange_rate REAL DEFAULT 1.0");
  }
  if (!transCols.includes('notes')) {
    db.exec("ALTER TABLE Transactions ADD COLUMN notes TEXT");
  }
  // Add company_id to existing tables
  const tablesToMigrate = ['ChartOfAccounts', 'SubAccounts', 'JournalEntries', 'Documents', 'CustomReports', 'AccountingRules', 'AI_Classification_Log', 'AccessLogs'];
  tablesToMigrate.forEach(table => {
    const cols = tableInfo(table).map(c => c.name);
    if (!cols.includes('company_id')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN company_id INTEGER REFERENCES Companies(id)`);
    }
  });

  // Add fiscal_year_id to JournalEntries
  const jeCols = tableInfo('JournalEntries').map(c => c.name);
  if (!jeCols.includes('fiscal_year_id')) {
    db.exec("ALTER TABLE JournalEntries ADD COLUMN fiscal_year_id INTEGER REFERENCES FiscalYears(id)");
  }
};

migrate();

// Migration: Add new tables if they don't exist (handled by CREATE TABLE IF NOT EXISTS)

// Seed Default Company if empty
const companyCount = db.prepare("SELECT COUNT(*) as count FROM Companies").get() as { count: number };
if (companyCount.count === 0) {
  db.prepare("INSERT INTO Companies (name, nuit, address, phone, email, status) VALUES (?, ?, ?, ?, ?, ?)")
    .run("Empresa Padrão", "123456789", "Av. Eduardo Mondlane, Maputo", "+258 84 000 0000", "contato@empresa.co.mz", "active");
  
  // Assign admin to default company
  const admin = db.prepare("SELECT id FROM Users WHERE role = 'admin'").get() as { id: number };
  if (admin) {
    db.prepare("INSERT OR IGNORE INTO UserCompanies (user_id, company_id, role) VALUES (?, ?, ?)")
      .run(admin.id, 1, 'admin');
  }
}

// Seed Sample PGC Mozambique Data if empty
const accountCount = db.prepare("SELECT COUNT(*) as count FROM ChartOfAccounts").get() as { count: number };
if (accountCount.count === 0) {
  const pgcData = [
    // Classe 1: Meios Disponíveis
    { code: '1', name: 'Meios Disponíveis', type: 'Asset', nature: 'Debit', level: 'Class', parent_id: null },
    { code: '1.1', name: 'Caixa', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '1' },
    { code: '1.2', name: 'Bancos', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '1' },
    { code: '1.3', name: 'Outros Meios Disponíveis', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '1' },
    
    // Classe 2: Inventários e Activos Biológicos
    { code: '2', name: 'Inventários e Activos Biológicos', type: 'Asset', nature: 'Debit', level: 'Class', parent_id: null },
    { code: '2.1', name: 'Compras', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '2' },
    { code: '2.2', name: 'Mercadorias', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '2' },
    { code: '2.3', name: 'Produtos Acabados e Intermédios', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '2' },
    { code: '2.4', name: 'Subprodutos, Desperdícios, Resíduos e Refugos', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '2' },
    { code: '2.5', name: 'Produtos e Trabalhos em Curso', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '2' },
    { code: '2.6', name: 'Matérias-Primas, Auxiliares e de Embalagem', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '2' },
    { code: '2.7', name: 'Activos Biológicos', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '2' },
    { code: '2.8', name: 'Regularização de Inventários', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '2' },
    { code: '2.9', name: 'Provisões para Depreciação de Inventários', type: 'Asset', nature: 'Credit', level: 'Group', parent_id: '2' },

    // Classe 3: Investimentos de Capital
    { code: '3', name: 'Investimentos de Capital', type: 'Asset', nature: 'Debit', level: 'Class', parent_id: null },
    { code: '3.1', name: 'Investimentos Financeiros', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '3' },
    { code: '3.2', name: 'Activos Tangíveis', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '3' },
    { code: '3.3', name: 'Activos Intangíveis', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '3' },
    { code: '3.4', name: 'Propriedades de Investimento', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '3' },
    { code: '3.5', name: 'Activos Não Correntes Detidos para Venda', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '3' },
    { code: '3.8', name: 'Amortizações Acumuladas', type: 'Asset', nature: 'Credit', level: 'Group', parent_id: '3' },
    { code: '3.9', name: 'Imparidade de Investimentos de Capital', type: 'Asset', nature: 'Credit', level: 'Group', parent_id: '3' },

    // Classe 4: Contas a Receber, Contas a Pagar, Acréscimos e Diferimentos
    { code: '4', name: 'Contas a Receber, Contas a Pagar, Acréscimos e Diferimentos', type: 'Asset', nature: 'Debit', level: 'Class', parent_id: null },
    { code: '4.1', name: 'Clientes', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '4' },
    { code: '4.2', name: 'Fornecedores', type: 'Liability', nature: 'Credit', level: 'Group', parent_id: '4' },
    { code: '4.3', name: 'Empréstimos Obtidos', type: 'Liability', nature: 'Credit', level: 'Group', parent_id: '4' },
    { code: '4.4', name: 'Estado', type: 'Liability', nature: 'Credit', level: 'Group', parent_id: '4' },
    { code: '4.5', name: 'Outros Devedores', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '4' },
    { code: '4.6', name: 'Outros Credores', type: 'Liability', nature: 'Credit', level: 'Group', parent_id: '4' },
    { code: '4.8', name: 'Acréscimos e Diferimentos', type: 'Asset', nature: 'Debit', level: 'Group', parent_id: '4' },
    { code: '4.9', name: 'Provisões para Cobrança Duvidosa', type: 'Asset', nature: 'Credit', level: 'Group', parent_id: '4' },

    // Classe 5: Capital Próprio e Reservas
    { code: '5', name: 'Capital Próprio e Reservas', type: 'Equity', nature: 'Credit', level: 'Class', parent_id: null },
    { code: '5.1', name: 'Capital', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '5' },
    { code: '5.2', name: 'Acções Próprias', type: 'Equity', nature: 'Debit', level: 'Group', parent_id: '5' },
    { code: '5.3', name: 'Prémios de Emissão', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '5' },
    { code: '5.4', name: 'Reservas Legais', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '5' },
    { code: '5.5', name: 'Reservas Livres', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '5' },
    { code: '5.6', name: 'Reservas de Reavaliação', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '5' },
    { code: '5.7', name: 'Outras Variações no Capital Próprio', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '5' },
    { code: '5.8', name: 'Resultados Transitados', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '5' },
    { code: '5.9', name: 'Resultado Líquido do Exercício', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '5' },

    // Classe 6: Gastos e Perdas
    { code: '6', name: 'Gastos e Perdas', type: 'Expense', nature: 'Debit', level: 'Class', parent_id: null },
    { code: '6.1', name: 'Custo das Mercadorias Vendidas e das Matérias Consumidas', type: 'Expense', nature: 'Debit', level: 'Group', parent_id: '6' },
    { code: '6.2', name: 'Fornecimentos e Serviços de Terceiros', type: 'Expense', nature: 'Debit', level: 'Group', parent_id: '6' },
    { code: '6.3', name: 'Gastos com o Pessoal', type: 'Expense', nature: 'Debit', level: 'Group', parent_id: '6' },
    { code: '6.4', name: 'Amortizações do Exercício', type: 'Expense', nature: 'Debit', level: 'Group', parent_id: '6' },
    { code: '6.5', name: 'Provisões e Imparidades do Exercício', type: 'Expense', nature: 'Debit', level: 'Group', parent_id: '6' },
    { code: '6.6', name: 'Outros Gastos e Perdas Operacionais', type: 'Expense', nature: 'Debit', level: 'Group', parent_id: '6' },
    { code: '6.7', name: 'Gastos e Perdas Financeiros', type: 'Expense', nature: 'Debit', level: 'Group', parent_id: '6' },
    { code: '6.8', name: 'Outros Gastos e Perdas Não Operacionais', type: 'Expense', nature: 'Debit', level: 'Group', parent_id: '6' },
    { code: '6.9', name: 'Imposto sobre o Rendimento', type: 'Expense', nature: 'Debit', level: 'Group', parent_id: '6' },

    // Classe 7: Rendimentos e Ganhos
    { code: '7', name: 'Rendimentos e Ganhos', type: 'Revenue', nature: 'Credit', level: 'Class', parent_id: null },
    { code: '7.1', name: 'Vendas', type: 'Revenue', nature: 'Credit', level: 'Group', parent_id: '7' },
    { code: '7.2', name: 'Prestações de Serviços', type: 'Revenue', nature: 'Credit', level: 'Group', parent_id: '7' },
    { code: '7.3', name: 'Trabalhos para a Própria Entidade', type: 'Revenue', nature: 'Credit', level: 'Group', parent_id: '7' },
    { code: '7.4', name: 'Subsídios à Exploração', type: 'Revenue', nature: 'Credit', level: 'Group', parent_id: '7' },
    { code: '7.5', name: 'Reversões de Amortizações, Provisões e Imparidades', type: 'Revenue', nature: 'Credit', level: 'Group', parent_id: '7' },
    { code: '7.6', name: 'Outros Rendimentos e Ganhos Operacionais', type: 'Revenue', nature: 'Credit', level: 'Group', parent_id: '7' },
    { code: '7.7', name: 'Rendimentos e Ganhos Financeiros', type: 'Revenue', nature: 'Credit', level: 'Group', parent_id: '7' },
    { code: '7.8', name: 'Outros Rendimentos e Ganhos Não Operacionais', type: 'Revenue', nature: 'Credit', level: 'Group', parent_id: '7' },

    // Classe 8: Resultados
    { code: '8', name: 'Resultados', type: 'Equity', nature: 'Credit', level: 'Class', parent_id: null },
    { code: '8.1', name: 'Resultados Operacionais', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '8' },
    { code: '8.2', name: 'Resultados Financeiros', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '8' },
    { code: '8.3', name: 'Resultados Correntes', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '8' },
    { code: '8.4', name: 'Resultados Não Operacionais', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '8' },
    { code: '8.5', name: 'Resultados Antes de Impostos', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '8' },
    { code: '8.8', name: 'Resultado Líquido do Exercício', type: 'Equity', nature: 'Credit', level: 'Group', parent_id: '8' },
  ];

  const insertAccount = db.prepare("INSERT INTO ChartOfAccounts (company_id, code, name, type, nature, level, parent_id) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const codeToId: Record<string, number> = {};

  for (const acc of pgcData) {
    const parentId = acc.parent_id ? codeToId[acc.parent_id] : null;
    const result = insertAccount.run(1, acc.code, acc.name, acc.type, acc.nature, acc.level, parentId);
    codeToId[acc.code] = result.lastInsertRowid as number;
  }
}

// Seed Accounting Rules if empty
const ruleCount = db.prepare("SELECT COUNT(*) as count FROM AccountingRules").get() as { count: number };
if (ruleCount.count === 0) {
  const rules = [
    {
      name: 'NCRF 1 - Estrutura Conceptual',
      desc: 'Define os conceitos fundamentais para a preparação e apresentação de demonstrações financeiras.',
      accounts: JSON.stringify(['1', '2', '3', '4', '5'])
    },
    {
      name: 'NCRF 2 - Demonstrações Financeiras',
      desc: 'Estabelece as bases para a apresentação de demonstrações financeiras de finalidade geral.',
      accounts: JSON.stringify(['8'])
    },
    {
      name: 'NCRF 9 - Inventários',
      desc: 'Prescreve o tratamento contabilístico para inventários.',
      accounts: JSON.stringify(['2', '6.1'])
    },
    {
      name: 'NCRF 13 - Activos Tangíveis',
      desc: 'Prescreve o tratamento contabilístico para activos tangíveis.',
      accounts: JSON.stringify(['3.2', '6.4'])
    },
    {
      name: 'NCRF 20 - Rendas e Proveitos',
      desc: 'Estabelece o tratamento contabilístico de rendas e proveitos provenientes de certas transacções e acontecimentos.',
      accounts: JSON.stringify(['7.1', '7.2'])
    }
  ];

  const insertRule = db.prepare("INSERT INTO AccountingRules (rule_name, description, related_accounts) VALUES (?, ?, ?)");
  for (const rule of rules) {
    insertRule.run(rule.name, rule.desc, rule.accounts);
  }
}

// Seed Currencies
const currencyCount = db.prepare("SELECT COUNT(*) as count FROM Currencies").get() as { count: number };
if (currencyCount.count === 0) {
  db.prepare("INSERT INTO Currencies (code, name, symbol, is_base) VALUES (?, ?, ?, ?)").run('MZN', 'Metical Moçambicano', 'MT', 1);
  db.prepare("INSERT INTO Currencies (code, name, symbol, is_base) VALUES (?, ?, ?, ?)").run('USD', 'Dólar Americano', '$', 0);
  db.prepare("INSERT INTO Currencies (code, name, symbol, is_base) VALUES (?, ?, ?, ?)").run('EUR', 'Euro', '€', 0);
  db.prepare("INSERT INTO Currencies (code, name, symbol, is_base) VALUES (?, ?, ?, ?)").run('ZAR', 'Rand Sul-Africano', 'R', 0);
}

// Seed Admin User
const adminEmail = "mandhate@gmail.com";
const adminPassword = "Admin@123";
const adminHash = bcrypt.hashSync(adminPassword, 10);

const existingAdmin = db.prepare("SELECT * FROM Users WHERE email = ?").get(adminEmail) as any;
if (!existingAdmin) {
  db.prepare("INSERT INTO Users (name, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?)")
    .run("Admin Master", adminEmail, adminHash, 'admin', 'active');
  console.log(`[SEED] Admin user ${adminEmail} created.`);
} else {
  // Update to ensure credentials and role are correct
  db.prepare("UPDATE Users SET password_hash = ?, role = 'admin', status = 'active' WHERE email = ?")
    .run(adminHash, adminEmail);
  console.log(`[SEED] Admin user ${adminEmail} updated/verified.`);
}

// Seed Master Admin
const masterAdmin = db.prepare("SELECT * FROM MasterAdmin WHERE email = ?").get(adminEmail);
if (!masterAdmin) {
  db.prepare("INSERT INTO MasterAdmin (email, last_authentication_date) VALUES (?, ?)").run(adminEmail, new Date().toISOString());
} else {
  // Ensure the master admin has a recent auth date to avoid lockout
  db.prepare("UPDATE MasterAdmin SET last_authentication_date = ? WHERE email = ?").run(new Date().toISOString(), adminEmail);
}

// Seed Permissions
const permCount = db.prepare("SELECT COUNT(*) as count FROM Permissions").get() as { count: number };
if (permCount.count === 0) {
  db.prepare("INSERT INTO Permissions (role, access_level) VALUES (?, ?)").run('admin', 100);
  db.prepare("INSERT INTO Permissions (role, access_level) VALUES (?, ?)").run('accountant', 50);
  db.prepare("INSERT INTO Permissions (role, access_level) VALUES (?, ?)").run('manager', 75);
  db.prepare("INSERT INTO Permissions (role, access_level) VALUES (?, ?)").run('viewer', 10);
}

// Middleware
const authenticateToken = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: "Access denied. No token provided." });

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) return res.status(403).json({ error: "Invalid token." });
    
    // Check if token is revoked
    const isRevoked = db.prepare("SELECT is_revoked FROM AuthTokens WHERE token = ?").get(token) as { is_revoked: number } | undefined;
    if (isRevoked?.is_revoked) return res.status(403).json({ error: "Token revoked." });

    (req as any).user = user;
    next();
  });
};

const checkCompanyAccess = (req: Request, res: Response, next: NextFunction) => {
  const companyId = req.headers['x-company-id'];
  const fiscalYearId = req.headers['x-fiscal-year-id'];
  const user = (req as any).user;

  if (!companyId) return res.status(400).json({ error: "Company ID required in headers." });

  const access = db.prepare("SELECT * FROM UserCompanies WHERE user_id = ? AND company_id = ?").get(user.id, companyId);
  if (!access && user.role !== 'admin') {
    return res.status(403).json({ error: "You do not have access to this company." });
  }

  (req as any).companyId = companyId;
  (req as any).fiscalYearId = fiscalYearId;
  next();
};

const checkMasterAdminStatus = (req: Request, res: Response, next: NextFunction) => {
  const master = db.prepare("SELECT last_authentication_date FROM MasterAdmin WHERE email = ?").get("mandhate@gmail.com") as { last_authentication_date: string };
  if (!master) return next(); // Should not happen

  const lastAuth = new Date(master.last_authentication_date);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - lastAuth.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays > 180) {
    return res.status(403).json({ 
      error: "Master Admin authentication expired. System locked.",
      requiresMasterAuth: true 
    });
  }
  next();
};

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(morgan("dev"));
  app.use(express.json());

  // Auth Routes
  app.post("/api/auth/register", async (req, res) => {
    const { name, email, password, role } = req.body;
    try {
      const password_hash = await bcrypt.hash(password, 10);
      const result = db.prepare("INSERT INTO Users (name, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?)")
        .run(name, email, password_hash, role || 'accountant', 'pending');
      res.status(201).json({ id: result.lastInsertRowid, message: "Registration successful. Pending approval." });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body;
    const user = db.prepare("SELECT * FROM Users WHERE email = ?").get(email) as any;

    if (!user) {
      return res.status(401).json({ error: "Credenciais inválidas." });
    }

    // Check lockout
    if (user.lockout_until && new Date(user.lockout_until) > new Date()) {
      return res.status(403).json({ error: "Conta bloqueada temporariamente devido a múltiplas tentativas falhadas." });
    }

    if (!(await bcrypt.compare(password, user.password_hash))) {
      const attempts = (user.failed_login_attempts || 0) + 1;
      let lockoutUntil = null;
      if (attempts >= 5) {
        lockoutUntil = new Date();
        lockoutUntil.setMinutes(lockoutUntil.getMinutes() + 15); // 15 min lockout
        
        // Send lockout alert
        sendAlert(user.email, "Conta Bloqueada Temporariamente - PGC Mozambique", 
          `A sua conta foi bloqueada por 15 minutos devido a 5 tentativas falhadas de login. Se não foi você, por favor contacte o administrador.`);
      } else if (attempts === 3) {
        // Send warning alert on 3rd attempt
        sendAlert(user.email, "Tentativas de Login Falhadas - PGC Mozambique", 
          `Detetámos 3 tentativas falhadas de login na sua conta. Por favor, verifique as suas credenciais.`);
      }
      
      db.prepare("UPDATE Users SET failed_login_attempts = ?, lockout_until = ? WHERE id = ?")
        .run(attempts, lockoutUntil ? lockoutUntil.toISOString() : null, user.id);
      
      return res.status(401).json({ error: "Credenciais inválidas." });
    }

    if (user.status !== 'active') {
      return res.status(403).json({ error: "A conta não está ativa. Por favor, contacte o administrador." });
    }

    // Reset failed attempts on success
    db.prepare("UPDATE Users SET failed_login_attempts = 0, lockout_until = NULL WHERE id = ?").run(user.id);

    // Get user companies
    const companies = db.prepare(`
      SELECT c.*, uc.role as user_role
      FROM Companies c
      JOIN UserCompanies uc ON c.id = uc.company_id
      WHERE uc.user_id = ?
    `).all(user.id);

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    const expiration = new Date();
    expiration.setHours(expiration.getHours() + 24);

    db.prepare("INSERT INTO AuthTokens (user_id, token, expiration_date) VALUES (?, ?, ?)")
      .run(user.id, token, expiration.toISOString());

    db.prepare("INSERT INTO AccessLogs (user_id, ip_address, status) VALUES (?, ?, ?)")
      .run(user.id, req.ip, 'success');

    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, companies } });
  });

  app.post("/api/auth/forgot-password", async (req, res) => {
    const { email } = req.body;
    const user = db.prepare("SELECT * FROM Users WHERE email = ?").get(email);
    if (!user) {
      return res.status(404).json({ error: "Utilizador não encontrado." });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = new Date();
    expires.setMinutes(expires.getMinutes() + 10);

    db.prepare("INSERT INTO PasswordResets (email, otp_code, expires_at) VALUES (?, ?, ?)")
      .run(email, otp, expires.toISOString());

    const sent = await sendOTP(email, otp, 'reset');
    
    // Debug Mode: Return OTP in response if SMTP failed or if in debug
    const debugResponse = !sent || process.env.DEBUG_MODE === 'true';

    res.json({ 
      message: "Código de recuperação enviado para o seu email.",
      debug_otp: debugResponse ? otp : undefined // ONLY for dev/debug
    });
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    const { email, otp, newPassword } = req.body;
    
    const reset = db.prepare("SELECT * FROM PasswordResets WHERE email = ? AND otp_code = ? AND used = 0 AND expires_at > ?")
      .get(email, otp, new Date().toISOString()) as any;

    if (!reset) {
      return res.status(401).json({ error: "Código inválido ou expirado." });
    }

    // Validate password strength
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!passwordRegex.test(newPassword)) {
      return res.status(400).json({ 
        error: "A palavra-passe deve ter pelo menos 8 caracteres, incluir letras maiúsculas, minúsculas, números e símbolos." 
      });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    db.prepare("UPDATE Users SET password_hash = ?, failed_login_attempts = 0, lockout_until = NULL WHERE email = ?").run(hash, email);
    db.prepare("UPDATE PasswordResets SET used = 1 WHERE id = ?").run(reset.id);

    res.json({ message: "Palavra-passe redefinida com sucesso." });
  });

  app.post("/api/auth/master-otp", async (req, res) => {
    const { email } = req.body;
    if (email !== "mandhate@gmail.com") return res.status(403).json({ error: "Unauthorized." });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = new Date();
    expires.setMinutes(expires.getMinutes() + 10);

    db.prepare("UPDATE MasterAdmin SET otp_code = ?, otp_expires_at = ? WHERE email = ?")
      .run(otp, expires.toISOString(), email);

    const sent = await sendOTP(email, otp, 'master');
    const debugResponse = !sent || process.env.DEBUG_MODE === 'true';

    res.json({ 
      message: "OTP sent to your email.",
      debug_otp: debugResponse ? otp : undefined // ONLY for dev/debug
    });
  });

  app.post("/api/auth/master-verify", (req, res) => {
    const { email, otp } = req.body;
    const master = db.prepare("SELECT * FROM MasterAdmin WHERE email = ?").get(email) as any;

    if (!master || master.otp_code !== otp || new Date(master.otp_expires_at) < new Date()) {
      return res.status(401).json({ error: "Invalid or expired OTP." });
    }

    db.prepare("UPDATE MasterAdmin SET last_authentication_date = ?, otp_code = NULL, otp_expires_at = NULL WHERE email = ?")
      .run(new Date().toISOString(), email);

    res.json({ message: "Master authentication successful. System unlocked." });
  });

  app.get("/api/auth/me", authenticateToken, (req, res) => {
    const user = (req as any).user;
    const companies = db.prepare(`
      SELECT c.*, uc.role as user_role
      FROM Companies c
      JOIN UserCompanies uc ON c.id = uc.company_id
      WHERE uc.user_id = ?
    `).all(user.id);
    res.json({ user, companies });
  });

  // Company Routes
  app.get("/api/companies", authenticateToken, (req, res) => {
    const user = (req as any).user;
    let companies;
    if (user.role === 'admin') {
      companies = db.prepare("SELECT * FROM Companies").all();
    } else {
      companies = db.prepare(`
        SELECT c.*, uc.role as user_role
        FROM Companies c
        JOIN UserCompanies uc ON c.id = uc.company_id
        WHERE uc.user_id = ?
      `).all(user.id);
    }
    res.json(companies);
  });

  app.post("/api/companies", authenticateToken, (req, res) => {
    if ((req as any).user.role !== 'admin') return res.status(403).json({ error: "Admin access required." });
    const { name, nuit, address, phone, email, base_currency_id } = req.body;
    
    if (!name || !nuit) return res.status(400).json({ error: "Nome e NUIT são obrigatórios." });
    
    // NUIT validation: up to 12 digits
    const nuitRegex = /^\d{1,12}$/;
    if (!nuitRegex.test(nuit)) {
      return res.status(400).json({ error: "O NUIT deve conter até 12 dígitos numéricos." });
    }

    try {
      const result = db.prepare("INSERT INTO Companies (name, nuit, address, phone, email, base_currency_id) VALUES (?, ?, ?, ?, ?, ?)")
        .run(name, nuit, address, phone, email, base_currency_id);
      
      // Auto-assign the creator if they are admin
      db.prepare("INSERT INTO UserCompanies (user_id, company_id, role) VALUES (?, ?, ?)")
        .run((req as any).user.id, result.lastInsertRowid, 'admin');

      res.status(201).json({ id: result.lastInsertRowid, message: "Company created successfully." });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.put("/api/companies/:id", authenticateToken, (req, res) => {
    if ((req as any).user.role !== 'admin') return res.status(403).json({ error: "Admin access required." });
    const { name, nuit, address, phone, email, base_currency_id, status } = req.body;
    db.prepare("UPDATE Companies SET name = ?, nuit = ?, address = ?, phone = ?, email = ?, base_currency_id = ?, status = ? WHERE id = ?")
      .run(name, nuit, address, phone, email, base_currency_id, status, req.params.id);
    res.json({ message: "Company updated." });
  });

  app.post("/api/companies/:id/assign", authenticateToken, (req, res) => {
    if ((req as any).user.role !== 'admin') return res.status(403).json({ error: "Admin access required." });
    const { user_id, role } = req.body;
    try {
      db.prepare("INSERT OR REPLACE INTO UserCompanies (user_id, company_id, role) VALUES (?, ?, ?)")
        .run(user_id, req.params.id, role);
      res.json({ message: "User assigned to company." });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Fiscal Year Routes
  app.get("/api/fiscal-years", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const years = db.prepare("SELECT * FROM FiscalYears WHERE company_id = ? ORDER BY year DESC").all(companyId);
    res.json(years);
  });

  app.post("/api/fiscal-years", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { year, start_date, end_date } = req.body;
    try {
      const result = db.prepare("INSERT INTO FiscalYears (company_id, year, start_date, end_date, status) VALUES (?, ?, ?, ?, ?)")
        .run(companyId, year, start_date || `${year}-01-01`, end_date || `${year}-12-31`, 'open');
      res.status(201).json({ id: result.lastInsertRowid, message: "Fiscal year created successfully." });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post("/api/fiscal-years/:id/close", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    const { retainedEarningsAccountId } = req.body;

    if (!retainedEarningsAccountId) {
      return res.status(400).json({ error: "Conta de Resultados Acumulados é necessária para o encerramento." });
    }

    try {
      const fiscalYear = db.prepare("SELECT * FROM FiscalYears WHERE id = ? AND company_id = ?").get(id, companyId) as any;
      if (!fiscalYear) return res.status(404).json({ error: "Exercício não encontrado." });
      if (fiscalYear.status === 'closed') return res.status(400).json({ error: "Exercício já está encerrado." });

      // 1. Check for unbalanced entries
      const unbalanced = db.prepare(`
        SELECT je.id, je.description, SUM(t.debit_amount) as debits, SUM(t.credit_amount) as credits
        FROM JournalEntries je
        JOIN Transactions t ON je.id = t.journal_entry_id
        WHERE je.fiscal_year_id = ?
        GROUP BY je.id
        HAVING ABS(SUM(t.debit_amount) - SUM(t.credit_amount)) > 0.01
      `).all(id);

      if (unbalanced.length > 0) {
        return res.status(400).json({ error: "Existem lançamentos não balanceados. Corrija-os antes de encerrar.", details: unbalanced });
      }

      // 2. Calculate Net Income (Revenue - Expense)
      const results = db.prepare(`
        SELECT a.type, SUM(t.credit_amount - t.debit_amount) as balance
        FROM Transactions t
        JOIN ChartOfAccounts a ON t.account_id = a.id
        JOIN JournalEntries je ON t.journal_entry_id = je.id
        WHERE je.fiscal_year_id = ? AND a.type IN ('Revenue', 'Expense')
        GROUP BY a.type
      `).all(id) as any[];

      const revenue = results.find(r => r.type === 'Revenue')?.balance || 0;
      const expense = -(results.find(r => r.type === 'Expense')?.balance || 0); 
      const netIncome = revenue - expense;

      // 3. Create Closing Journal Entry
      const closingDate = fiscalYear.end_date;
      const closingEntryId = db.prepare(`
        INSERT INTO JournalEntries (company_id, fiscal_year_id, date, description, document_type)
        VALUES (?, ?, ?, ?, ?)
      `).run(companyId, id, closingDate, `Encerramento de Exercício ${fiscalYear.year}`, 'Closing').lastInsertRowid;

      // Zero out Revenue and Expense accounts
      const accountsToZero = db.prepare(`
        SELECT a.id, a.type, SUM(t.debit_amount) as debits, SUM(t.credit_amount) as credits
        FROM Transactions t
        JOIN ChartOfAccounts a ON t.account_id = a.id
        JOIN JournalEntries je ON t.journal_entry_id = je.id
        WHERE je.fiscal_year_id = ? AND a.type IN ('Revenue', 'Expense')
        GROUP BY a.id
      `).all(id) as any[];

      const insertTrans = db.prepare(`
        INSERT INTO Transactions (journal_entry_id, account_id, debit_amount, credit_amount, notes)
        VALUES (?, ?, ?, ?, ?)
      `);

      for (const acc of accountsToZero) {
        const balance = acc.type === 'Revenue' ? (acc.credits - acc.debits) : (acc.debits - acc.credits);
        if (Math.abs(balance) < 0.01) continue;

        if (acc.type === 'Revenue') {
          // Debit Revenue to zero it
          insertTrans.run(closingEntryId, acc.id, balance, 0, "Zera conta de proveitos");
        } else {
          // Credit Expense to zero it
          insertTrans.run(closingEntryId, acc.id, 0, balance, "Zera conta de gastos");
        }
      }

      // Transfer Net Income to Retained Earnings
      if (netIncome > 0) {
        // Profit: Credit Retained Earnings
        insertTrans.run(closingEntryId, retainedEarningsAccountId, 0, netIncome, "Transferência de Lucro do Exercício");
      } else if (netIncome < 0) {
        // Loss: Debit Retained Earnings
        insertTrans.run(closingEntryId, retainedEarningsAccountId, Math.abs(netIncome), 0, "Transferência de Prejuízo do Exercício");
      }

      // 4. Update Fiscal Year Status
      db.prepare("UPDATE FiscalYears SET status = 'closed' WHERE id = ?").run(id);

      res.json({ message: `Exercício ${fiscalYear.year} encerrado com sucesso. Resultado: ${netIncome.toFixed(2)}` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });
  app.get("/api/admin/users", authenticateToken, (req, res) => {
    if ((req as any).user.role !== 'admin') return res.status(403).json({ error: "Admin access required." });
    const users = db.prepare("SELECT id, name, email, role, status, created_at FROM Users").all();
    res.json(users);
  });

  app.put("/api/admin/users/:id", authenticateToken, (req, res) => {
    if ((req as any).user.role !== 'admin') return res.status(403).json({ error: "Admin access required." });
    const { status, role } = req.body;
    
    // Get current user info to check for changes
    const user = db.prepare("SELECT * FROM Users WHERE id = ?").get(req.params.id) as any;
    if (!user) return res.status(404).json({ error: "User not found." });

    db.prepare("UPDATE Users SET status = ?, role = ? WHERE id = ?").run(status, role, req.params.id);
    
    // Send alert if status changed
    if (status !== user.status) {
      sendAlert(user.email, "Alteração de Estado da Conta - PGC Mozambique", 
        `O estado da sua conta foi alterado para: ${status.toUpperCase()}.`);
    }

    res.json({ message: "User updated." });
  });

  // Apply Master Admin Check to all other API routes
  app.use("/api", authenticateToken);
  app.use("/api", checkMasterAdminStatus);

  // API Routes
  
  // Currencies
  app.get("/api/currencies", authenticateToken, (req, res) => {
    const currencies = db.prepare("SELECT * FROM Currencies").all();
    res.json(currencies);
  });

  app.get("/api/exchange-rates", authenticateToken, (req, res) => {
    const rates = db.prepare(`
      SELECT er.*, f.code as from_code, t.code as to_code
      FROM ExchangeRates er
      JOIN Currencies f ON er.from_currency_id = f.id
      JOIN Currencies t ON er.to_currency_id = t.id
      ORDER BY er.effective_date DESC
    `).all();
    res.json(rates);
  });

  app.post("/api/exchange-rates", authenticateToken, (req, res) => {
    if ((req as any).user.role !== 'admin') return res.status(403).json({ error: "Admin access required." });
    const { from_currency_id, to_currency_id, rate } = req.body;
    try {
      db.prepare("INSERT INTO ExchangeRates (from_currency_id, to_currency_id, rate) VALUES (?, ?, ?)")
        .run(from_currency_id, to_currency_id, rate);
      res.json({ message: "Taxa de câmbio atualizada." });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // Accounts
  app.get("/api/accounts", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const accounts = db.prepare("SELECT * FROM ChartOfAccounts WHERE company_id = ? ORDER BY code").all(companyId);
    res.json(accounts);
  });

  app.post("/api/accounts", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { code, name, type, nature, level, parent_id } = req.body;
    if (!code || !name || !type || !nature || !level) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    try {
      const result = db.prepare("INSERT INTO ChartOfAccounts (company_id, code, name, type, nature, level, parent_id) VALUES (?, ?, ?, ?, ?, ?, ?)").run(companyId, code, name, type, nature, level, parent_id || null);
      res.json({ id: result.lastInsertRowid, message: "Account created successfully" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put("/api/accounts/:id", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    const { code, name, type, nature, level, parent_id } = req.body;
    try {
      // Verify ownership
      const account = db.prepare("SELECT id FROM ChartOfAccounts WHERE id = ? AND company_id = ?").get(id, companyId);
      if (!account) return res.status(403).json({ error: "Unauthorized" });

      db.prepare("UPDATE ChartOfAccounts SET code = ?, name = ?, type = ?, nature = ?, level = ?, parent_id = ? WHERE id = ?").run(code, name, type, nature, level, parent_id || null, id);
      res.json({ message: "Account updated successfully" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete("/api/accounts/:id", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    try {
      // Verify ownership
      const account = db.prepare("SELECT id FROM ChartOfAccounts WHERE id = ? AND company_id = ?").get(id, companyId);
      if (!account) return res.status(403).json({ error: "Unauthorized" });

      // Check if has transactions
      const transactions = db.prepare("SELECT COUNT(*) as count FROM Transactions WHERE account_id = ?").get(id) as { count: number };
      if (transactions.count > 0) {
        return res.status(400).json({ error: "Cannot delete account with transactions" });
      }
      // Check if has sub-accounts
      const subAccounts = db.prepare("SELECT COUNT(*) as count FROM SubAccounts WHERE account_id = ?").get(id) as { count: number };
      if (subAccounts.count > 0) {
        return res.status(400).json({ error: "Cannot delete account with sub-accounts" });
      }
      db.prepare("DELETE FROM ChartOfAccounts WHERE id = ?").run(id);
      res.json({ message: "Account deleted successfully" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Journal Entries
  app.get("/api/journal-entries", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const fiscalYearId = (req as any).fiscalYearId;
    
    let query = `
      SELECT je.*, 
             json_group_array(json_object(
               'id', t.id,
               'account_id', t.account_id,
               'sub_account_id', t.sub_account_id,
               'account_name', a.name,
               'account_code', a.code,
               'sub_account_name', sa.name,
               'debit', t.debit_amount,
               'credit', t.credit_amount,
               'currency_id', t.currency_id,
               'currency_code', c.code,
               'currency_symbol', c.symbol,
               'exchange_rate', t.exchange_rate,
               'notes', t.notes,
               'subtasks', t.subtasks
             )) as transactions
      FROM JournalEntries je
      LEFT JOIN Transactions t ON je.id = t.journal_entry_id
      LEFT JOIN ChartOfAccounts a ON t.account_id = a.id
      LEFT JOIN SubAccounts sa ON t.sub_account_id = sa.id
      LEFT JOIN Currencies c ON t.currency_id = c.id
      WHERE je.company_id = ?
    `;
    
    const params: any[] = [companyId];
    if (fiscalYearId) {
      query += " AND je.fiscal_year_id = ?";
      params.push(fiscalYearId);
    }
    
    query += " GROUP BY je.id ORDER BY je.date DESC";
    
    const entries = db.prepare(query).all(...params);
    
    // Parse JSON string from SQLite
    const parsedEntries = entries.map((e: any) => ({
      ...e,
      transactions: JSON.parse(e.transactions).map((t: any) => ({
        ...t,
        subtasks: t.subtasks ? JSON.parse(t.subtasks) : []
      }))
    }));
    
    res.json(parsedEntries);
  });

  app.post("/api/journal-entries", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const fiscalYearId = (req as any).fiscalYearId;
    const { date, due_date, description, document_type, document_number, transactions } = req.body;
    
    if (fiscalYearId) {
      const fy = db.prepare("SELECT status FROM FiscalYears WHERE id = ?").get(fiscalYearId) as { status: string };
      if (fy?.status === 'closed') return res.status(403).json({ error: "Não é possível criar lançamentos num exercício encerrado." });
    }

    // Validate double entry
    const totalDebit = transactions.reduce((sum: number, t: any) => sum + (Number(t.debit) || 0), 0);
    const totalCredit = transactions.reduce((sum: number, t: any) => sum + (Number(t.credit) || 0), 0);
    
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      return res.status(400).json({ error: "Double-entry validation failed: Debits must equal Credits." });
    }

    // Cross-class validation
    const accountIds = transactions.map((t: any) => t.account_id);
    const accountsInfo = db.prepare(`SELECT id, code FROM ChartOfAccounts WHERE id IN (${accountIds.join(',')})`).all() as { id: number, code: string }[];
    
    const classes = new Set(accountsInfo.map(a => a.code.split('.')[0][0]));
    let warning = null;
    if (classes.size > 1) {
      warning = "Aviso: Este lançamento envolve contas de classes diferentes (ex: Classe " + Array.from(classes).join(" e ") + "). Verifique se a operação está correta de acordo com o PGC-NIRF.";
    }

    const insertEntry = db.prepare("INSERT INTO JournalEntries (company_id, fiscal_year_id, date, due_date, description, document_type, document_number) VALUES (?, ?, ?, ?, ?, ?, ?)");
    const insertTransaction = db.prepare("INSERT INTO Transactions (journal_entry_id, account_id, sub_account_id, debit_amount, credit_amount, currency_id, exchange_rate, notes, subtasks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");

    const transaction = db.transaction(() => {
      const entryResult = insertEntry.run(companyId, fiscalYearId, date, due_date || null, description, document_type, document_number);
      const entryId = entryResult.lastInsertRowid;

      for (const t of transactions) {
        insertTransaction.run(
          entryId, 
          t.account_id, 
          t.sub_account_id || null, 
          t.debit || 0, 
          t.credit || 0, 
          t.currency_id || null,
          t.exchange_rate || 1.0,
          t.notes || null, 
          t.subtasks ? JSON.stringify(t.subtasks) : null
        );
      }
      return entryId;
    });

    try {
      const entryId = transaction();
      res.json({ id: entryId, message: "Journal entry created successfully", warning });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put("/api/journal-entries/:id", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    const { date, due_date, description, document_type, document_number, transactions } = req.body;

    try {
      const entry = db.prepare("SELECT fiscal_year_id FROM JournalEntries WHERE id = ? AND company_id = ?").get(id, companyId) as any;
      if (!entry) return res.status(404).json({ error: "Lançamento não encontrado." });

      if (entry.fiscal_year_id) {
        const fy = db.prepare("SELECT status FROM FiscalYears WHERE id = ?").get(entry.fiscal_year_id) as { status: string };
        if (fy?.status === 'closed') return res.status(403).json({ error: "Não é possível editar lançamentos num exercício encerrado." });
      }

      const updateEntry = db.prepare("UPDATE JournalEntries SET date = ?, due_date = ?, description = ?, document_type = ?, document_number = ? WHERE id = ?");
      const deleteTransactions = db.prepare("DELETE FROM Transactions WHERE journal_entry_id = ?");
      const insertTransaction = db.prepare("INSERT INTO Transactions (journal_entry_id, account_id, sub_account_id, debit_amount, credit_amount, currency_id, exchange_rate, notes, subtasks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");

      const transactionUpdate = db.transaction(() => {
        updateEntry.run(date, due_date || null, description, document_type, document_number, id);
        deleteTransactions.run(id);
        for (const t of transactions) {
          insertTransaction.run(id, t.account_id, t.sub_account_id || null, t.debit || 0, t.credit || 0, t.currency_id || null, t.exchange_rate || 1.0, t.notes || null, t.subtasks ? JSON.stringify(t.subtasks) : null);
        }
      });

      transactionUpdate();
      res.json({ message: "Journal entry updated successfully" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/journal-entries/:id", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;

    try {
      const entry = db.prepare("SELECT fiscal_year_id FROM JournalEntries WHERE id = ? AND company_id = ?").get(id, companyId) as any;
      if (!entry) return res.status(404).json({ error: "Lançamento não encontrado." });

      if (entry.fiscal_year_id) {
        const fy = db.prepare("SELECT status FROM FiscalYears WHERE id = ?").get(entry.fiscal_year_id) as { status: string };
        if (fy?.status === 'closed') return res.status(403).json({ error: "Não é possível eliminar lançamentos num exercício encerrado." });
      }

      db.prepare("DELETE FROM JournalEntries WHERE id = ?").run(id);
      res.json({ message: "Journal entry deleted successfully" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Custom Reports
  app.get("/api/custom-reports", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const reports = db.prepare("SELECT * FROM CustomReports WHERE user_id = ? AND company_id = ? ORDER BY created_at DESC").all((req as any).user.id, companyId);
    res.json(reports.map((r: any) => ({
      ...r,
      account_ids: r.account_ids ? JSON.parse(r.account_ids) : [],
      data_points: r.data_points ? JSON.parse(r.data_points) : []
    })));
  });

  app.post("/api/custom-reports", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { name, date_range, account_ids, data_points } = req.body;
    try {
      const result = db.prepare(`
        INSERT INTO CustomReports (user_id, company_id, name, date_range_start, date_range_end, account_ids, data_points)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        (req as any).user.id,
        companyId,
        name,
        date_range.start,
        date_range.end,
        JSON.stringify(account_ids),
        JSON.stringify(data_points)
      );
      res.json({ id: result.lastInsertRowid, message: "Custom report configuration saved" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete("/api/custom-reports/:id", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    try {
      // Verify ownership
      const report = db.prepare("SELECT id FROM CustomReports WHERE id = ? AND company_id = ? AND user_id = ?").get(id, companyId, (req as any).user.id);
      if (!report) return res.status(403).json({ error: "Unauthorized" });

      db.prepare("DELETE FROM CustomReports WHERE id = ?").run(id);
      res.json({ message: "Report deleted" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Reports: Trial Balance
  app.get("/api/reports/trial-balance", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const fiscalYearId = (req as any).fiscalYearId;
    const { startDate, endDate, accountType } = req.query;
    
    let query = `
      SELECT a.code, a.name, a.nature, a.type,
             SUM(t.debit_amount) as total_debit,
             SUM(t.credit_amount) as total_credit
      FROM ChartOfAccounts a
      LEFT JOIN Transactions t ON a.id = t.account_id
      LEFT JOIN JournalEntries je ON t.journal_entry_id = je.id
      WHERE a.company_id = ?
    `;
    
    const params: any[] = [companyId];
    if (fiscalYearId) {
      query += " AND je.fiscal_year_id = ?";
      params.push(fiscalYearId);
    } else {
      query += " AND (je.date >= ? OR ? IS NULL) AND (je.date <= ? OR ? IS NULL)";
      params.push(startDate || null, startDate || null, endDate || null, endDate || null);
    }
    
    query += `
      AND (a.type = ? OR ? IS NULL)
      GROUP BY a.id
      HAVING total_debit > 0 OR total_credit > 0
      ORDER BY a.code
    `;
    params.push(accountType || null, accountType || null);
    
    const data = db.prepare(query).all(...params);
    res.json(data);
  });

  // Reports: Balance Sheet
  app.get("/api/reports/balance-sheet", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const fiscalYearId = (req as any).fiscalYearId;
    const { startDate, endDate, accountType } = req.query;
    
    let query = `
      SELECT a.type, a.code, a.name,
             (SUM(t.debit_amount) - SUM(t.credit_amount)) as balance
      FROM ChartOfAccounts a
      LEFT JOIN Transactions t ON a.id = t.account_id
      LEFT JOIN JournalEntries je ON t.journal_entry_id = je.id
      WHERE a.company_id = ?
      AND a.type IN ('Asset', 'Liability', 'Equity')
    `;
    
    const params: any[] = [companyId];
    if (fiscalYearId) {
      query += " AND je.fiscal_year_id = ?";
      params.push(fiscalYearId);
    } else {
      query += " AND (je.date >= ? OR ? IS NULL) AND (je.date <= ? OR ? IS NULL)";
      params.push(startDate || null, startDate || null, endDate || null, endDate || null);
    }
    
    query += `
      AND (a.type = ? OR ? IS NULL)
      GROUP BY a.id
      ORDER BY a.code
    `;
    params.push(accountType || null, accountType || null);
    
    const data = db.prepare(query).all(...params);
    res.json(data);
  });

  // Reports: Income Statement
  app.get("/api/reports/income-statement", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const fiscalYearId = (req as any).fiscalYearId;
    const { startDate, endDate, accountType } = req.query;
    
    let query = `
      SELECT a.type, a.code, a.name,
             (SUM(t.credit_amount) - SUM(t.debit_amount)) as balance
      FROM ChartOfAccounts a
      LEFT JOIN Transactions t ON a.id = t.account_id
      LEFT JOIN JournalEntries je ON t.journal_entry_id = je.id
      WHERE a.company_id = ?
      AND a.type IN ('Revenue', 'Expense')
    `;
    
    const params: any[] = [companyId];
    if (fiscalYearId) {
      query += " AND je.fiscal_year_id = ?";
      params.push(fiscalYearId);
    } else {
      query += " AND (je.date >= ? OR ? IS NULL) AND (je.date <= ? OR ? IS NULL)";
      params.push(startDate || null, startDate || null, endDate || null, endDate || null);
    }
    
    query += `
      AND (a.type = ? OR ? IS NULL)
      GROUP BY a.id
      ORDER BY a.code
    `;
    params.push(accountType || null, accountType || null);
    
    const data = db.prepare(query).all(...params);
    res.json(data);
  });

  // Sub-Accounts Endpoints
  app.get("/api/subaccounts/all", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const subAccounts = db.prepare("SELECT sa.* FROM SubAccounts sa JOIN ChartOfAccounts a ON sa.account_id = a.id WHERE a.company_id = ? ORDER BY sa.code").all(companyId);
    res.json(subAccounts);
  });

  app.get("/api/accounts/:id/subaccounts", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    const subAccounts = db.prepare(`
      SELECT sa.* 
      FROM SubAccounts sa 
      JOIN ChartOfAccounts a ON sa.account_id = a.id 
      WHERE sa.account_id = ? AND a.company_id = ? 
      ORDER BY sa.code
    `).all(id, companyId);
    res.json(subAccounts);
  });

  app.post("/api/subaccounts", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { account_id, code, name } = req.body;
    if (!account_id || !code || !name) {
      return res.status(400).json({ error: "Missing required fields: account_id, code, name" });
    }
    
    // Verify account belongs to company
    const account = db.prepare("SELECT id FROM ChartOfAccounts WHERE id = ? AND company_id = ?").get(account_id, companyId);
    if (!account) {
      return res.status(403).json({ error: "Unauthorized: Account does not belong to this company" });
    }

    try {
      const result = db.prepare("INSERT INTO SubAccounts (account_id, code, name) VALUES (?, ?, ?)").run(account_id, code, name);
      res.json({ id: result.lastInsertRowid, message: "Sub-account created successfully" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put("/api/subaccounts/:id", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    const { code, name } = req.body;
    if (!code || !name) {
      return res.status(400).json({ error: "Missing required fields: code, name" });
    }
    try {
      // Verify ownership
      const subAccount = db.prepare("SELECT sa.id FROM SubAccounts sa JOIN ChartOfAccounts a ON sa.account_id = a.id WHERE sa.id = ? AND a.company_id = ?").get(id, companyId);
      if (!subAccount) return res.status(403).json({ error: "Unauthorized" });

      db.prepare("UPDATE SubAccounts SET code = ?, name = ? WHERE id = ?").run(code, name, id);
      res.json({ message: "Sub-account updated successfully" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete("/api/subaccounts/:id", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    try {
      // Verify ownership
      const subAccount = db.prepare("SELECT sa.id FROM SubAccounts sa JOIN ChartOfAccounts a ON sa.account_id = a.id WHERE sa.id = ? AND a.company_id = ?").get(id, companyId);
      if (!subAccount) return res.status(403).json({ error: "Unauthorized" });

      db.prepare("DELETE FROM SubAccounts WHERE id = ?").run(id);
      res.json({ message: "Sub-account deleted successfully" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Accounting Rules
  app.get("/api/accounting-rules", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const rules = db.prepare("SELECT * FROM AccountingRules WHERE company_id = ?").all(companyId);
    res.json(rules.map((r: any) => ({ 
      ...r, 
      related_accounts: typeof r.related_accounts === 'string' ? JSON.parse(r.related_accounts) : r.related_accounts 
    })));
  });

  app.post("/api/accounting-rules", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { rule_name, description, related_accounts } = req.body;
    try {
      const result = db.prepare("INSERT INTO AccountingRules (company_id, rule_name, description, related_accounts) VALUES (?, ?, ?, ?)")
        .run(companyId, rule_name, description, JSON.stringify(related_accounts));
      res.json({ id: result.lastInsertRowid, message: "Rule created" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put("/api/accounting-rules/:id", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    const { rule_name, description, related_accounts } = req.body;
    try {
      // Verify ownership
      const rule = db.prepare("SELECT id FROM AccountingRules WHERE id = ? AND company_id = ?").get(id, companyId);
      if (!rule) return res.status(403).json({ error: "Unauthorized" });

      db.prepare("UPDATE AccountingRules SET rule_name = ?, description = ?, related_accounts = ? WHERE id = ?")
        .run(rule_name, description, JSON.stringify(related_accounts), id);
      res.json({ message: "Rule updated" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete("/api/accounting-rules/:id", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    try {
      // Verify ownership
      const rule = db.prepare("SELECT id FROM AccountingRules WHERE id = ? AND company_id = ?").get(id, companyId);
      if (!rule) return res.status(403).json({ error: "Unauthorized" });

      db.prepare("DELETE FROM AccountingRules WHERE id = ?").run(id);
      res.json({ message: "Rule deleted" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // AI Classification Log
  app.post("/api/ai-classification-log", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { input_text, suggested_account, confidence_score, user_feedback } = req.body;
    try {
      const result = db.prepare("INSERT INTO AI_Classification_Log (company_id, input_text, suggested_account, confidence_score, user_feedback) VALUES (?, ?, ?, ?, ?)").run(companyId, input_text, suggested_account, confidence_score, user_feedback || null);
      res.json({ id: result.lastInsertRowid, message: "Log entry created" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put("/api/ai-classification-log/:id/feedback", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    const { user_feedback } = req.body;
    try {
      // Verify ownership
      const log = db.prepare("SELECT id FROM AI_Classification_Log WHERE id = ? AND company_id = ?").get(id, companyId);
      if (!log) return res.status(403).json({ error: "Unauthorized" });

      db.prepare("UPDATE AI_Classification_Log SET user_feedback = ? WHERE id = ?").run(user_feedback, id);
      res.json({ message: "Feedback updated" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // Documents
  app.get("/api/documents", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const docs = db.prepare("SELECT * FROM Documents WHERE company_id = ? ORDER BY created_at DESC").all(companyId);
    res.json(docs);
  });

  app.post("/api/documents", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { file_name, file_url, extracted_text, document_type, linked_entry_id } = req.body;
    try {
      const result = db.prepare("INSERT INTO Documents (company_id, file_name, file_url, extracted_text, document_type, linked_entry_id) VALUES (?, ?, ?, ?, ?, ?)").run(companyId, file_name, file_url, extracted_text || null, document_type || null, linked_entry_id || null);
      res.json({ id: result.lastInsertRowid, message: "Document saved" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put("/api/documents/:id/link", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const { id } = req.params;
    const { linked_entry_id } = req.body;
    try {
      // Verify document belongs to company
      const doc = db.prepare("SELECT id FROM Documents WHERE id = ? AND company_id = ?").get(id, companyId);
      if (!doc) {
        return res.status(403).json({ error: "Unauthorized: Document does not belong to this company" });
      }
      db.prepare("UPDATE Documents SET linked_entry_id = ? WHERE id = ?").run(linked_entry_id, id);
      res.json({ message: "Document linked successfully" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // --- Financial Risk & Quantitative Analysis ---

  app.get("/api/market-data", (req, res) => {
    let data = db.prepare("SELECT * FROM MarketData ORDER BY last_updated DESC LIMIT 1").get();
    if (!data) {
      db.prepare("INSERT INTO MarketData (country, risk_free_rate, inflation, market_return, tax_rate) VALUES (?, ?, ?, ?, ?)")
        .run('Mozambique', 0.10, 0.05, 0.15, 0.32);
      data = db.prepare("SELECT * FROM MarketData ORDER BY last_updated DESC LIMIT 1").get();
    }
    res.json(data);
  });

  app.post("/api/market-data", (req, res) => {
    const { risk_free_rate, inflation, market_return, tax_rate } = req.body;
    try {
      db.prepare("INSERT INTO MarketData (risk_free_rate, inflation, market_return, tax_rate) VALUES (?, ?, ?, ?)")
        .run(risk_free_rate, inflation, market_return, tax_rate);
      res.json({ message: "Market data updated" });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get("/api/risk-models", (req, res) => {
    let model = db.prepare("SELECT * FROM RiskModels ORDER BY last_updated DESC LIMIT 1").get();
    if (!model) {
      db.prepare("INSERT INTO RiskModels (beta, volatility, expected_return) VALUES (?, ?, ?)")
        .run(1.2, 0.25, 0.18);
      model = db.prepare("SELECT * FROM RiskModels ORDER BY last_updated DESC LIMIT 1").get();
    }
    res.json(model);
  });

  app.get("/api/financial-analysis", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    try {
      const market = db.prepare("SELECT * FROM MarketData ORDER BY last_updated DESC LIMIT 1").get() as any;
      const risk = db.prepare("SELECT * FROM RiskModels ORDER BY last_updated DESC LIMIT 1").get() as any;
      
      // CAPM: Re = Rf + beta * (Rm - Rf)
      const costOfEquity = market.risk_free_rate + risk.beta * (market.market_return - market.risk_free_rate);
      
      // Simplified WACC Calculation
      // E: Equity, D: Debt, V: Total Value, Rd: Cost of Debt, T: Tax Rate
      // For this demo, we'll pull totals from the ledger
      const equityAccounts = db.prepare("SELECT SUM(balance) as total FROM (SELECT SUM(debit_amount - credit_amount) as balance FROM Transactions t JOIN ChartOfAccounts a ON t.account_id = a.id WHERE a.type = 'Equity' AND a.company_id = ?)").get(companyId) as any;
      const liabilityAccounts = db.prepare("SELECT SUM(balance) as total FROM (SELECT SUM(credit_amount - debit_amount) as balance FROM Transactions t JOIN ChartOfAccounts a ON t.account_id = a.id WHERE a.type = 'Liability' AND a.company_id = ?)").get(companyId) as any;
      
      const E = Math.abs(equityAccounts.total || 1000000); // Default for demo if empty
      const D = Math.abs(liabilityAccounts.total || 500000);
      const V = E + D;
      const Rd = 0.12; // 12% Cost of Debt (Average in MZ)
      const T = market.tax_rate;
      
      const wacc = (E / V * costOfEquity) + (D / V * Rd * (1 - T));
      
      // GARCH(1,1) Simulation for demo
      // sigma2_t = omega + alpha * epsilon2_t-1 + beta_garch * sigma2_t-1
      const omega = 0.0001;
      const alpha = 0.05;
      const beta_garch = 0.90;
      const prev_sigma2 = Math.pow(risk.volatility, 2) || 0.04;
      const epsilon2 = 0.002; // Simulated shock
      const current_sigma2 = omega + alpha * epsilon2 + beta_garch * prev_sigma2;
      const current_volatility = Math.sqrt(current_sigma2);
 
      // Risk Classification
      let classification = 'Low';
      if (wacc > 0.18) classification = 'High';
      else if (wacc > 0.12) classification = 'Medium';
 
      res.json({
        wacc: parseFloat(wacc.toFixed(6)),
        costOfEquity: parseFloat(costOfEquity.toFixed(6)),
        volatility: parseFloat(current_volatility.toFixed(6)),
        riskClassification: classification,
        marketData: market,
        riskModel: risk,
        structure: { E, D, V }
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });
 
  app.get("/api/risk-forecast", authenticateToken, checkCompanyAccess, (req, res) => {
    const companyId = (req as any).companyId;
    const forecasts = db.prepare("SELECT * FROM RiskForecast ORDER BY created_at DESC LIMIT 12").all();
    // For now RiskForecast is global in this simplified demo, but could be per company
    res.json(forecasts);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

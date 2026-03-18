import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  BookOpen, 
  ListTree, 
  FileText, 
  Plus, 
  ChevronRight, 
  TrendingUp, 
  PieChart,
  ArrowRightLeft,
  Menu,
  X,
  Save,
  Trash2,
  Edit2,
  Download,
  Search,
  Sparkles,
  Camera,
  FileUp,
  BrainCircuit,
  Loader2,
  CheckCircle2,
  AlertCircle,
  PenLine,
  BookText,
  ThumbsUp,
  ThumbsDown,
  ShieldAlert,
  Activity,
  MessageCircle,
  ExternalLink,
  Percent,
  User,
  LogOut,
  Settings,
  Mic,
  MicOff
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer,
  Cell
} from 'recharts';
import { GoogleGenAI, Type } from "@google/genai";
import { Account, JournalEntry, TrialBalanceItem, ReportItem, Transaction, SubAccount } from './types';

// --- Utilities ---

const formatCurrency = (amount: number, currencySymbol: string = 'MT') => {
  return new Intl.NumberFormat('pt-MZ', {
    style: 'currency',
    currency: 'MZN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount).replace('MTN', currencySymbol).replace('MZN', currencySymbol);
};

// --- Components ---

const Card = ({ children, title, icon: Icon, className }: { children: React.ReactNode, title?: string, icon?: any, className?: string, key?: any }) => (
  <div className={`bg-white rounded-2xl p-6 shadow-sm border border-slate-100 mb-4 ${className || ''}`}>
    {title && (
      <div className="flex items-center gap-2 mb-4">
        {Icon && <Icon className="w-5 h-5 text-indigo-600" />}
        <h3 className="font-semibold text-slate-800">{title}</h3>
      </div>
    )}
    {children}
  </div>
);

const Stat = ({ label, value, subValue, trend }: { label: string, value: string | number, subValue?: string, trend?: 'up' | 'down' }) => (
  <div className="flex flex-col">
    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</span>
    <div className="flex items-baseline gap-2 mt-1">
      <span className="text-2xl font-bold text-slate-900">{typeof value === 'number' ? formatCurrency(value) : value}</span>
      {trend && (
        <span className={`text-xs font-bold ${trend === 'up' ? 'text-emerald-500' : 'text-rose-500'}`}>
          {trend === 'up' ? '↑' : '↓'}
        </span>
      )}
    </div>
    {subValue && <span className="text-xs text-slate-400 mt-0.5">{subValue}</span>}
  </div>
);

// --- Main App ---

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'accounts' | 'journal' | 'ledger' | 'reports' | 'documents' | 'rules' | 'admin'>('dashboard');
  const [isListening, setIsListening] = useState(false);
  const [voiceSearchText, setVoiceSearchText] = useState('');
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [companies, setCompanies] = useState<any[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null);
  const [fiscalYears, setFiscalYears] = useState<any[]>([]);
  const [selectedFiscalYearId, setSelectedFiscalYearId] = useState<number | null>(null);

  const processVoiceCommand = async (text: string) => {
    setIsProcessingVoice(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Interprete a seguinte intenção de voz do utilizador num sistema de contabilidade: "${text}".
        
        O sistema possui as seguintes abas: 'dashboard', 'accounts' (Plano de Contas), 'journal' (Lançamentos), 'ledger' (Diário), 'reports' (Relatórios), 'documents' (Documentos).
        
        Retorne um JSON com:
        - interpreted_text: o texto corrigido e interpretado.
        - action: uma das seguintes ações: 'change_tab', 'filter_ledger', 'open_modal', 'none'.
        - target: o nome da aba ou modal (ex: 'dashboard', 'new_entry', 'reports').
        - data: dados adicionais como filtros (ex: { search: 'março', start_date: '2025-03-01' }).
        
        Exemplos:
        - "mostrar saldo" -> { "action": "change_tab", "target": "dashboard" }
        - "ver despesas de março" -> { "action": "change_tab", "target": "ledger", "data": { "search": "março" } }
        - "lançar pagamento" -> { "action": "change_tab", "target": "journal" }
        - "relatório de 2025" -> { "action": "change_tab", "target": "reports", "data": { "year": "2025" } }`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              interpreted_text: { type: Type.STRING },
              action: { type: Type.STRING, enum: ['change_tab', 'filter_ledger', 'open_modal', 'none'] },
              target: { type: Type.STRING },
              data: { type: Type.OBJECT }
            },
            required: ['interpreted_text', 'action']
          }
        }
      });

      const result = JSON.parse(response.text || '{}');
      console.log("[VOICE] Interpreted:", result);

      if (result.action === 'change_tab') {
        setActiveTab(result.target as any);
        if (result.data?.search) setLedgerSearch(result.data.search);
      } else if (result.action === 'filter_ledger') {
        setActiveTab('ledger');
        setLedgerSearch(result.data?.search || '');
      } else if (result.action === 'open_modal') {
        if (result.target === 'new_entry') {
          setActiveTab('journal');
        }
      }

      setVoiceSearchText(result.interpreted_text);
      setTimeout(() => setVoiceSearchText(''), 5000);
    } catch (error) {
      console.error("[VOICE] Error processing command:", error);
    } finally {
      setIsProcessingVoice(false);
    }
  };

  const startVoiceSearch = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("O seu navegador não suporta reconhecimento de voz.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-MZ'; // Portuguese (Mozambique)
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setVoiceSearchText('A ouvir...');
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setVoiceSearchText(transcript);
      processVoiceCommand(transcript);
    };

    recognition.onerror = (event: any) => {
      console.error("[VOICE] Recognition error:", event.error);
      setIsListening(false);
      setVoiceSearchText('Erro ao ouvir.');
      setTimeout(() => setVoiceSearchText(''), 3000);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
  };
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'reset'>('login');
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [masterAuthRequired, setMasterAuthRequired] = useState(false);
  const [masterEmail, setMasterEmail] = useState('mandhate@gmail.com');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '', role: 'accountant' });
  const [authError, setAuthError] = useState('');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [currencies, setCurrencies] = useState<any[]>([]);
  const [customReports, setCustomReports] = useState<any[]>([]);
  const [showAddReportModal, setShowAddReportModal] = useState(false);
  const [newReport, setNewReport] = useState({ name: '', date_range: { start: '', end: '' }, account_ids: [] as number[], data_points: [] as string[] });
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [selectedAccountForSub, setSelectedAccountForSub] = useState<Account | null>(null);
  const [subAccounts, setSubAccounts] = useState<SubAccount[]>([]);
  const [allSubAccounts, setAllSubAccounts] = useState<SubAccount[]>([]);
  const [showAddSubModal, setShowAddSubModal] = useState(false);
  const [editingSub, setEditingSub] = useState<SubAccount | null>(null);
  const [newSub, setNewSub] = useState({ code: '', name: '' });
  const [showAddAccountModal, setShowAddAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [newAccount, setNewAccount] = useState({
    code: '',
    name: '',
    type: 'Asset' as Account['type'],
    nature: 'Debit' as Account['nature'],
    level: 'Account' as Account['level'],
    parent_id: null as number | null
  });
  const [accountSearch, setAccountSearch] = useState('');
  const [accountTypeFilter, setAccountTypeFilter] = useState('');
  const [ledgerStartDate, setLedgerStartDate] = useState('');
  const [ledgerEndDate, setLedgerEndDate] = useState('');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [aiAssistantInput, setAiAssistantInput] = useState('');
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<any>(null);
  const [currentLogId, setCurrentLogId] = useState<number | null>(null);
  const [aiFeedback, setAiFeedback] = useState<'correct' | 'incorrect' | null>(null);
  const [accountingRules, setAccountingRules] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [riskData, setRiskData] = useState<any>(null);
  const [riskForecasts, setRiskForecasts] = useState<any[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<any | null>(null);
  const [activeDocumentId, setActiveDocumentId] = useState<number | null>(null);
  const [showAIReviewModal, setShowAIReviewModal] = useState(false);
  const [pendingAIData, setPendingAIData] = useState<any | null>(null);
  const [showAddRuleModal, setShowAddRuleModal] = useState(false);
  const [editingRule, setEditingRule] = useState<any | null>(null);
  const [newRule, setNewRule] = useState({
    rule_name: '',
    description: '',
    related_accounts: ''
  });

  useEffect(() => {
    if (token) {
      checkMe();
    } else {
      setLoading(false);
    }
  }, [token]);

  const secureFetch = async (url: string, options: any = {}) => {
    const headers = {
      ...options.headers,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'x-company-id': selectedCompanyId?.toString() || '',
      'x-fiscal-year-id': selectedFiscalYearId?.toString() || ''
    };
    const res = await fetch(url, { ...options, headers });
    if (res.status === 403) {
      const data = await res.json();
      if (data.requiresMasterAuth) {
        setMasterAuthRequired(true);
      }
    }
    if (res.status === 401) {
      setToken(null);
      setUser(null);
      localStorage.removeItem('token');
    }
    return res;
  };

  const checkMe = async () => {
    try {
      const res = await secureFetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setCompanies(data.companies || []);
        if (data.companies && data.companies.length > 0 && !selectedCompanyId) {
          setSelectedCompanyId(data.companies[0].id);
        }
      }
    } catch (err) {
      console.error("Auth check failed", err);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authForm.email, password: authForm.password })
      });
      const data = await res.json();
      if (res.ok) {
        setToken(data.token);
        setUser(data.user);
        setCompanies(data.companies || []);
        if (data.companies && data.companies.length > 0) {
          setSelectedCompanyId(data.companies[0].id);
        }
        localStorage.setItem('token', data.token);
      } else {
        setAuthError(data.error);
      }
    } catch (err) {
      setAuthError("Login failed. Please try again.");
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(authForm)
      });
      const data = await res.json();
      if (res.ok) {
        setAuthMode('login');
        setAuthError("Registration successful. Please wait for admin approval.");
      } else {
        setAuthError(data.error);
      }
    } catch (err) {
      setAuthError("Registration failed.");
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail })
      });
      const data = await res.json();
      if (res.ok) {
        setAuthMode('reset');
        setAuthError(data.message);
        if (data.debug_otp) {
          setResetOtp(data.debug_otp);
          console.log(`[DEBUG] OTP auto-filled: ${data.debug_otp}`);
        }
      } else {
        setAuthError(data.error);
      }
    } catch (err) {
      setAuthError("Erro ao solicitar recuperação.");
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail, otp: resetOtp, newPassword })
      });
      const data = await res.json();
      if (res.ok) {
        setAuthMode('login');
        setAuthError(data.message);
      } else {
        setAuthError(data.error);
      }
    } catch (err) {
      setAuthError("Erro ao redefinir palavra-passe.");
    }
  };

  const handleMasterOtpRequest = async () => {
    try {
      const res = await fetch('/api/auth/master-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: masterEmail })
      });
      const data = await res.json();
      if (res.ok) {
        setOtpSent(true);
        if (data.debug_otp) {
          setOtp(data.debug_otp);
          console.log(`[DEBUG] Master OTP auto-filled: ${data.debug_otp}`);
        }
      }
    } catch (err) {
      console.error("OTP request failed");
    }
  };

  const handleMasterVerify = async () => {
    try {
      const res = await fetch('/api/auth/master-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: masterEmail, otp })
      });
      if (res.ok) {
        setMasterAuthRequired(false);
        setOtpSent(false);
        setOtp('');
        fetchData();
      }
    } catch (err) {
      console.error("Verification failed");
    }
  };

  const fetchSubAccounts = async (accountId: number) => {
    try {
      const res = await secureFetch(`/api/accounts/${accountId}/subaccounts`);
      setSubAccounts(await res.json());
    } catch (err) {
      console.error("Failed to fetch sub-accounts", err);
    }
  };

  const handleAddSubAccount = async () => {
    if (!selectedAccountForSub && !editingSub) return;
    
    const url = editingSub ? `/api/subaccounts/${editingSub.id}` : '/api/subaccounts';
    const method = editingSub ? 'PUT' : 'POST';
    const body = editingSub 
      ? { code: newSub.code, name: newSub.name }
      : { account_id: selectedAccountForSub?.id, code: newSub.code, name: newSub.name };

    try {
      const res = await secureFetch(url, {
        method,
        body: JSON.stringify(body)
      });
      if (res.ok) {
        setNewSub({ code: '', name: '' });
        setEditingSub(null);
        if (selectedAccountForSub) fetchSubAccounts(selectedAccountForSub.id);
        fetchData(); // Refresh allSubAccounts for journal
        alert(editingSub ? "Sub-conta atualizada!" : "Sub-conta adicionada!");
      } else {
        const err = await res.json();
        alert(err.error);
      }
    } catch (err) {
      alert("Erro ao processar sub-conta");
    }
  };

  const handleSaveAccount = async () => {
    const url = editingAccount ? `/api/accounts/${editingAccount.id}` : '/api/accounts';
    const method = editingAccount ? 'PUT' : 'POST';

    try {
      const res = await secureFetch(url, {
        method,
        body: JSON.stringify(newAccount)
      });
      if (res.ok) {
        setShowAddAccountModal(false);
        setEditingAccount(null);
        setNewAccount({
          code: '',
          name: '',
          type: 'Asset',
          nature: 'Debit',
          level: 'Account',
          parent_id: null
        });
        fetchData();
        alert(editingAccount ? "Conta atualizada!" : "Conta criada!");
      } else {
        const err = await res.json();
        alert(err.error);
      }
    } catch (err) {
      alert("Erro ao processar conta");
    }
  };

  const handleDeleteAccount = async (id: number) => {
    if (!confirm("Eliminar esta conta? Esta ação não pode ser desfeita.")) return;
    try {
      const res = await secureFetch(`/api/accounts/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchData();
        alert("Conta eliminada com sucesso!");
      } else {
        const err = await res.json();
        alert(err.error);
      }
    } catch (err) {
      alert("Erro ao eliminar conta");
    }
  };

  useEffect(() => {
    if (token && selectedCompanyId) {
      fetchFiscalYears();
    }
  }, [token, selectedCompanyId]);

  const fetchFiscalYears = async () => {
    try {
      const res = await secureFetch('/api/fiscal-years');
      if (res.ok) {
        const data = await res.json();
        setFiscalYears(data);
        if (data.length > 0 && !selectedFiscalYearId) {
          setSelectedFiscalYearId(data[0].id);
        }
      }
    } catch (err) {
      console.error("Failed to fetch fiscal years", err);
    }
  };

  useEffect(() => {
    if (token && selectedCompanyId && selectedFiscalYearId) {
      fetchData();
    }
  }, [token, selectedCompanyId, selectedFiscalYearId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [accRes, entryRes, allSubRes, rulesRes, docsRes, riskRes, forecastRes, currRes, reportRes] = await Promise.all([
        secureFetch('/api/accounts'),
        secureFetch('/api/journal-entries'),
        secureFetch('/api/subaccounts/all'),
        secureFetch('/api/accounting-rules'),
        secureFetch('/api/documents'),
        secureFetch('/api/financial-analysis'),
        secureFetch('/api/risk-forecast'),
        secureFetch('/api/currencies'),
        secureFetch('/api/custom-reports')
      ]);

      if (accRes.ok) setAccounts(await accRes.json());
      if (entryRes.ok) setEntries(await entryRes.json());
      if (allSubRes.ok) setAllSubAccounts(await allSubRes.json());
      if (rulesRes.ok) setAccountingRules(await rulesRes.json());
      if (docsRes.ok) setDocuments(await docsRes.json());
      if (riskRes.ok) setRiskData(await riskRes.json());
      if (forecastRes.ok) setRiskForecasts(await forecastRes.json());
      if (currRes.ok) setCurrencies(await currRes.json());
      if (reportRes.ok) setCustomReports(await reportRes.json());
      
      if (user?.role === 'admin') {
        const usersRes = await secureFetch('/api/admin/users');
        if (usersRes.ok) setAdminUsers(await usersRes.json());
      }
    } catch (err) {
      console.error("Failed to fetch data", err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateUserStatus = async (userId: number, status: string, role: string) => {
    try {
      const res = await secureFetch(`/api/admin/users/${userId}`, {
        method: 'PUT',
        body: JSON.stringify({ status, role })
      });
      if (res.ok) {
        fetchData();
        alert("Utilizador atualizado com sucesso!");
      }
    } catch (err) {
      console.error("Failed to update user", err);
    }
  };

  const renderAddReportModal = () => (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
          <h2 className="text-xl font-bold text-slate-900">Novo Relatório Customizado</h2>
          <button onClick={() => setShowAddReportModal(false)}><X className="w-6 h-6 text-slate-400" /></button>
        </div>
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nome do Relatório</label>
            <input 
              type="text" 
              placeholder="Ex: Vendas Trimestrais"
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
              value={newReport.name}
              onChange={e => setNewReport({...newReport, name: e.target.value})}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data Início</label>
              <input 
                type="date" 
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                value={newReport.date_range.start}
                onChange={e => setNewReport({...newReport, date_range: {...newReport.date_range, start: e.target.value}})}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data Fim</label>
              <input 
                type="date" 
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                value={newReport.date_range.end}
                onChange={e => setNewReport({...newReport, date_range: {...newReport.date_range, end: e.target.value}})}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Pontos de Dados</label>
            <div className="flex flex-wrap gap-2 mt-2">
              {['Balanço', 'Demonstração Resultados', 'Fluxo Caixa', 'Rácios'].map(dp => (
                <button 
                  key={dp}
                  onClick={() => {
                    const updated = newReport.data_points.includes(dp)
                      ? newReport.data_points.filter(i => i !== dp)
                      : [...newReport.data_points, dp];
                    setNewReport({...newReport, data_points: updated});
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors ${newReport.data_points.includes(dp) ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                >
                  {dp}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="p-6 bg-slate-50 flex gap-3">
          <button 
            onClick={() => setShowAddReportModal(false)}
            className="flex-1 py-3 text-slate-500 font-bold text-sm hover:bg-slate-100 rounded-2xl transition-colors"
          >
            Cancelar
          </button>
          <button 
            onClick={handleSaveCustomReport}
            disabled={!newReport.name || !newReport.date_range.start || !newReport.date_range.end}
            className="flex-1 py-3 bg-indigo-600 text-white rounded-2xl font-bold text-sm shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-colors disabled:opacity-50"
          >
            Guardar Relatório
          </button>
        </div>
      </motion.div>
    </div>
  );

  const handleCreateCompany = async (companyData: any) => {
    try {
      const res = await secureFetch('/api/companies', {
        method: 'POST',
        body: JSON.stringify(companyData)
      });
      if (res.ok) {
        const data = await res.json();
        alert("Empresa criada com sucesso!");
        // Re-fetch user to update companies list
        checkMe();
      } else {
        const err = await res.json();
        alert(err.error);
      }
    } catch (err) {
      console.error("Failed to create company", err);
    }
  };

  const handleCreateFiscalYear = async (year: number) => {
    try {
      const res = await secureFetch('/api/fiscal-years', {
        method: 'POST',
        body: JSON.stringify({ year })
      });
      if (res.ok) {
        fetchFiscalYears();
      } else {
        const data = await res.json();
        alert(data.error || "Erro ao criar exercício.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCloseFiscalYear = async (id: number) => {
    const accountCode = prompt("Por favor introduza o código da conta de Resultados Acumulados (ex: 5.1):");
    if (!accountCode) return;

    const account = accounts.find(a => a.code === accountCode);
    if (!account) return alert("Conta não encontrada.");

    if (!confirm(`Tem a certeza que deseja encerrar o exercício? Esta ação é irreversível e irá zerar as contas de proveitos e gastos.`)) return;

    try {
      const res = await secureFetch(`/api/fiscal-years/${id}/close`, {
        method: 'POST',
        body: JSON.stringify({ retainedEarningsAccountId: account.id })
      });
      if (res.ok) {
        alert("Exercício encerrado com sucesso!");
        fetchFiscalYears();
        fetchData();
      } else {
        const data = await res.json();
        alert(data.error || "Erro ao encerrar exercício.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const renderAdmin = () => (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-slate-800">Gestão de Utilizadores</h2>
      </div>
      
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold tracking-wider">
              <tr>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Papel</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {adminUsers.map(u => (
                <tr key={u.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-4 font-medium text-slate-700">{u.name}</td>
                  <td className="px-4 py-4 text-slate-500">{u.email}</td>
                  <td className="px-4 py-4">
                    <select 
                      value={u.role}
                      onChange={(e) => handleUpdateUserStatus(u.id, u.status, e.target.value)}
                      className="bg-transparent border-none text-xs font-bold text-indigo-600 focus:ring-0 cursor-pointer"
                    >
                      <option value="admin">Admin</option>
                      <option value="accountant">Contabilista</option>
                      <option value="manager">Gestor</option>
                      <option value="viewer">Visualizador</option>
                    </select>
                  </td>
                  <td className="px-4 py-4">
                    <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                      u.status === 'active' ? 'bg-emerald-100 text-emerald-600' : 
                      u.status === 'pending' ? 'bg-amber-100 text-amber-600' : 
                      'bg-rose-100 text-rose-600'
                    }`}>
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right space-x-2">
                    {u.status === 'pending' && (
                      <button 
                        onClick={() => handleUpdateUserStatus(u.id, 'active', u.role)}
                        className="text-emerald-600 hover:text-emerald-700 font-bold text-xs"
                      >
                        Aprovar
                      </button>
                    )}
                    {u.status === 'active' ? (
                      <button 
                        onClick={() => handleUpdateUserStatus(u.id, 'inactive', u.role)}
                        className="text-rose-600 hover:text-rose-700 font-bold text-xs"
                      >
                        Desativar
                      </button>
                    ) : u.status !== 'pending' && (
                      <button 
                        onClick={() => handleUpdateUserStatus(u.id, 'active', u.role)}
                        className="text-emerald-600 hover:text-emerald-700 font-bold text-xs"
                      >
                        Ativar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Empresas" icon={BookOpen}>
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {companies.map(c => (
              <div key={c.id} className="p-4 border border-slate-100 rounded-2xl flex justify-between items-center">
                <div>
                  <h4 className="font-bold text-slate-800">{c.name}</h4>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">NUIT: {c.nuit}</p>
                </div>
                <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                  c.status === 'active' ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'
                }`}>
                  {c.status}
                </span>
              </div>
            ))}
          </div>
          
          <div className="pt-4 border-t border-slate-100">
            <h4 className="text-xs font-bold text-slate-500 uppercase mb-3">Adicionar Nova Empresa</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input 
                type="text" 
                placeholder="Nome da Empresa" 
                className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                id="new-company-name"
              />
              <input 
                type="text" 
                placeholder="NUIT" 
                className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                id="new-company-nuit"
              />
              <button 
                onClick={() => {
                  const name = (document.getElementById('new-company-name') as HTMLInputElement).value;
                  const nuit = (document.getElementById('new-company-nuit') as HTMLInputElement).value;
                  
                  if (!name || !nuit) {
                    alert("Por favor preencha o nome e o NUIT.");
                    return;
                  }

                  // NUIT validation: up to 12 digits
                  const nuitRegex = /^\d{1,12}$/;
                  if (!nuitRegex.test(nuit)) {
                    alert("O NUIT deve conter até 12 dígitos numéricos.");
                    return;
                  }

                  handleCreateCompany({ name, nuit, address: '', phone: '', email: '', base_currency_id: 1 });
                  (document.getElementById('new-company-name') as HTMLInputElement).value = '';
                  (document.getElementById('new-company-nuit') as HTMLInputElement).value = '';
                }}
                className="md:col-span-2 bg-indigo-600 text-white py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors"
              >
                Criar Empresa
              </button>
            </div>
          </div>
        </div>
      </Card>

      <Card title="Exercícios Fiscais" icon={Calendar}>
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fiscalYears.map(fy => (
              <div key={fy.id} className="p-4 border border-slate-100 rounded-2xl flex justify-between items-center">
                <div>
                  <h4 className="font-bold text-slate-800">{fy.year}</h4>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                    {fy.start_date} - {fy.end_date}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                    fy.status === 'open' ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'
                  }`}>
                    {fy.status === 'open' ? 'Aberto' : 'Encerrado'}
                  </span>
                  {fy.status === 'open' && (
                    <button 
                      onClick={() => handleCloseFiscalYear(fy.id)}
                      className="p-1.5 bg-rose-50 text-rose-600 rounded-lg hover:bg-rose-100 transition-colors"
                      title="Encerrar Exercício"
                    >
                      <Lock className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          
          <div className="pt-4 border-t border-slate-100">
            <h4 className="text-xs font-bold text-slate-500 uppercase mb-3">Abrir Novo Exercício</h4>
            <div className="flex gap-3">
              <input 
                type="number" 
                placeholder="Ano (ex: 2025)" 
                className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                id="new-fy-year"
                defaultValue={new Date().getFullYear()}
              />
              <button 
                onClick={() => {
                  const year = (document.getElementById('new-fy-year') as HTMLInputElement).value;
                  if (!year) return alert("Por favor introduza o ano.");
                  handleCreateFiscalYear(Number(year));
                }}
                className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors"
              >
                Abrir Exercício
              </button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );

  const renderDashboard = () => {
    // Calculate some basic ratios
    const assets = accounts.filter(a => a.type === 'Asset');
    const liabilities = accounts.filter(a => a.type === 'Liability');
    const equity = accounts.filter(a => a.type === 'Equity');
    
    const totalAssets = balanceSheet.filter(i => i.type === 'Asset').reduce((sum, i) => sum + i.balance, 0);
    const totalLiabilities = Math.abs(balanceSheet.filter(i => i.type === 'Liability').reduce((sum, i) => sum + i.balance, 0));

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Card>
            <Stat label="Total Ativos" value={totalAssets} trend="up" subValue="+12% este mês" />
          </Card>
          <Card>
            <Stat label="Total Passivos" value={totalLiabilities} trend="down" subValue="-5% este mês" />
          </Card>
        </div>

        <Card title="Rácios Financeiros" icon={TrendingUp}>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <p className="text-sm font-medium text-slate-700">Liquidez Corrente</p>
                <p className="text-xs text-slate-500">Ativo Corrente / Passivo Corrente</p>
              </div>
              <span className="text-lg font-bold text-indigo-600">2.67</span>
            </div>
            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
              <div className="bg-indigo-600 h-full" style={{ width: '70%' }}></div>
            </div>
            
            <div className="flex justify-between items-center pt-2">
              <div>
                <p className="text-sm font-medium text-slate-700">Autonomia Financeira</p>
                <p className="text-xs text-slate-500">Capital Próprio / Ativo Total</p>
              </div>
              <span className="text-lg font-bold text-emerald-600">62%</span>
            </div>
          </div>
        </Card>

        <Card title="Transações Recentes" icon={ArrowRightLeft}>
          <div className="space-y-3">
            {entries.slice(0, 3).map(entry => (
              <div key={entry.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-xl">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{entry.description}</p>
                  <p className="text-xs text-slate-500">{entry.date}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  };

  const renderAccounts = () => {
    const filteredAccounts = accounts.filter(acc => {
      const matchesSearch = acc.name.toLowerCase().includes(accountSearch.toLowerCase()) || 
                           acc.code.includes(accountSearch);
      const matchesType = !accountTypeFilter || acc.type === accountTypeFilter;
      return matchesSearch && matchesType;
    });

    return (
      <div className="space-y-4 pb-20">
        <div className="flex flex-col gap-4 mb-2">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold text-slate-900">Plano de Contas (PGC)</h2>
            <button 
              onClick={() => {
                setEditingAccount(null);
                setNewAccount({
                  code: '',
                  name: '',
                  type: 'Asset',
                  nature: 'Debit',
                  level: 'Account',
                  parent_id: null
                });
                setShowAddAccountModal(true);
              }}
              className="p-2 bg-indigo-600 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-lg shadow-indigo-100"
            >
              <Plus className="w-4 h-4" /> Nova Conta
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="relative">
              <input 
                type="text" 
                placeholder="Pesquisar por nome ou código..."
                className="w-full p-3 pl-10 pr-10 bg-white border border-slate-200 rounded-2xl text-sm shadow-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                value={accountSearch}
                onChange={e => setAccountSearch(e.target.value)}
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              {accountSearch && (
                <button 
                  onClick={() => setAccountSearch('')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <select 
              className="w-full p-3 bg-white border border-slate-200 rounded-2xl text-sm shadow-sm"
              value={accountTypeFilter}
              onChange={e => setAccountTypeFilter(e.target.value)}
            >
              <option value="">Todos os Tipos</option>
              <option value="Asset">Ativos</option>
              <option value="Liability">Passivos</option>
              <option value="Equity">Capital Próprio</option>
              <option value="Revenue">Rendimentos</option>
              <option value="Expense">Gastos</option>
            </select>
          </div>
        </div>

        <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
          {filteredAccounts.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-slate-400 text-sm">Nenhuma conta encontrada.</p>
            </div>
          ) : (
            filteredAccounts.map(acc => (
              <div key={acc.id} className="border-b border-slate-50 last:border-0">
                <div className="flex items-center group">
                  <div 
                    onClick={() => {
                      if (selectedAccountForSub?.id === acc.id) {
                        setSelectedAccountForSub(null);
                      } else {
                        setSelectedAccountForSub(acc);
                        fetchSubAccounts(acc.id);
                      }
                    }}
                    className={`flex-1 p-4 flex items-center gap-4 cursor-pointer hover:bg-slate-50 transition-colors ${acc.level === 'Class' ? 'bg-slate-50/20 font-bold' : ''}`}
                  >
                    <span className="text-xs font-mono text-indigo-600 w-12">{acc.code}</span>
                    <div className="flex-1">
                      <p className="text-sm text-slate-800">{acc.name}</p>
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">{acc.type} • {acc.nature}</p>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-slate-300 transition-transform ${selectedAccountForSub?.id === acc.id ? 'rotate-90' : ''}`} />
                  </div>
                  
                  <div className="pr-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={() => {
                        setEditingAccount(acc);
                        setNewAccount({
                          code: acc.code,
                          name: acc.name,
                          type: acc.type,
                          nature: acc.nature,
                          level: acc.level,
                          parent_id: acc.parent_id
                        });
                        setShowAddAccountModal(true);
                      }}
                      className="p-2 text-slate-400 hover:text-indigo-600 transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => handleDeleteAccount(acc.id)}
                      className="p-2 text-slate-400 hover:text-rose-600 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                
                {selectedAccountForSub?.id === acc.id && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    className="bg-slate-50/30 px-4 pb-4"
                  >
                    <div className="pl-16 space-y-2 pt-2">
                      <div className="flex justify-between items-center mb-2">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Sub-contas</h4>
                        <button 
                          onClick={() => {
                            setEditingSub(null);
                            setNewSub({ code: '', name: '' });
                            setShowAddSubModal(true);
                          }}
                          className="text-[10px] font-bold text-indigo-600 uppercase flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Adicionar
                        </button>
                      </div>
                      
                      {subAccounts.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Nenhuma sub-conta definida.</p>
                      ) : (
                        subAccounts.map(sub => (
                          <div key={sub.id} className="flex justify-between items-center py-2 border-b border-slate-100 last:border-0">
                            <div className="flex gap-3">
                              <span className="text-[10px] font-mono text-slate-500">{sub.code}</span>
                              <span className="text-xs text-slate-700">{sub.name}</span>
                            </div>
                            <div className="flex gap-1">
                              <button 
                                onClick={() => {
                                  setEditingSub(sub);
                                  setNewSub({ code: sub.code, name: sub.name });
                                  setShowAddSubModal(true);
                                }}
                                className="text-indigo-400 p-1 hover:bg-indigo-50 rounded"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                              <button 
                                onClick={async () => {
                                  if (confirm("Eliminar sub-conta?")) {
                                    await fetch(`/api/subaccounts/${sub.id}`, { method: 'DELETE' });
                                    fetchSubAccounts(acc.id);
                                    fetchData();
                                  }
                                }}
                                className="text-rose-400 p-1 hover:bg-rose-50 rounded"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}

                      {/* Transações Section */}
                      <div className="mt-6 pt-4 border-t border-slate-100">
                        <div className="flex justify-between items-center mb-3">
                          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Transações Recentes</h4>
                          <div className="flex gap-4">
                            <div className="text-right">
                              <p className="text-[8px] font-bold text-slate-400 uppercase">Total Débito</p>
                              <p className="text-xs font-bold text-emerald-600">
                                {formatCurrency(entries.flatMap(e => e.transactions).filter(t => t.account_id === acc.id).reduce((sum, t) => sum + t.debit, 0))}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-[8px] font-bold text-slate-400 uppercase">Total Crédito</p>
                              <p className="text-xs font-bold text-rose-600">
                                {formatCurrency(entries.flatMap(e => e.transactions).filter(t => t.account_id === acc.id).reduce((sum, t) => sum + t.credit, 0))}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {(() => {
                            const accountTransactions = entries.flatMap(entry => 
                              entry.transactions
                                .filter(t => t.account_id === acc.id)
                                .map(t => ({ ...t, date: entry.date, description: entry.description, document_number: entry.document_number }))
                            ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5);

                            if (accountTransactions.length === 0) {
                              return <p className="text-xs text-slate-400 italic">Nenhuma transação registada para esta conta.</p>;
                            }

                            return accountTransactions.map((t, idx) => (
                              <div key={idx} className="flex justify-between items-center p-2 bg-white rounded-xl border border-slate-100 shadow-sm">
                                <div className="flex flex-col">
                                  <span className="text-[10px] font-bold text-slate-800">{t.description}</span>
                                  <span className="text-[8px] text-slate-400 uppercase font-bold">{t.date} • #{t.document_number}</span>
                                </div>
                                <div className="text-right">
                                  {t.debit > 0 && <span className="text-[10px] font-bold text-emerald-600">D: {formatCurrency(t.debit)}</span>}
                                  {t.credit > 0 && <span className="text-[10px] font-bold text-rose-600">C: {formatCurrency(t.credit)}</span>}
                                </div>
                              </div>
                            ));
                          })()}
                          {entries.flatMap(e => e.transactions).filter(t => t.account_id === acc.id).length > 5 && (
                            <button 
                              onClick={() => {
                                setLedgerSearch(acc.code);
                                setActiveTab('ledger');
                              }}
                              className="w-full py-1 text-[10px] font-bold text-indigo-600 uppercase hover:bg-indigo-50 rounded transition-colors"
                            >
                              Ver todas no Diário
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Add/Edit Account Modal */}
        <AnimatePresence>
          {showAddAccountModal && (
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl"
              >
                <div className="flex justify-between items-center mb-6">
                  <h3 className="font-bold text-slate-900">{editingAccount ? 'Editar Conta' : 'Nova Conta'}</h3>
                  <button onClick={() => setShowAddAccountModal(false)} className="text-slate-400"><X /></button>
                </div>
                
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Código</label>
                      <input 
                        type="text" 
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                        value={newAccount.code}
                        onChange={e => setNewAccount({...newAccount, code: e.target.value})}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Nível</label>
                      <select 
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                        value={newAccount.level}
                        onChange={e => setNewAccount({...newAccount, level: e.target.value as any})}
                      >
                        <option value="Class">Classe</option>
                        <option value="Group">Grupo</option>
                        <option value="Subgroup">Subgrupo</option>
                        <option value="Account">Conta</option>
                      </select>
                    </div>
                  </div>
                  
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Nome da Conta</label>
                    <input 
                      type="text" 
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                      value={newAccount.name}
                      onChange={e => setNewAccount({...newAccount, name: e.target.value})}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Tipo</label>
                      <select 
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                        value={newAccount.type}
                        onChange={e => setNewAccount({...newAccount, type: e.target.value as any})}
                      >
                        <option value="Asset">Ativo</option>
                        <option value="Liability">Passivo</option>
                        <option value="Equity">Capital Próprio</option>
                        <option value="Revenue">Rendimento</option>
                        <option value="Expense">Gasto</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Natureza</label>
                      <select 
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                        value={newAccount.nature}
                        onChange={e => setNewAccount({...newAccount, nature: e.target.value as any})}
                      >
                        <option value="Debit">Devedora</option>
                        <option value="Credit">Credora</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Conta Pai (Opcional)</label>
                    <select 
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                      value={newAccount.parent_id || ''}
                      onChange={e => setNewAccount({...newAccount, parent_id: e.target.value ? Number(e.target.value) : null})}
                    >
                      <option value="">Nenhuma</option>
                      {accounts.filter(a => a.level !== 'Account').map(a => (
                        <option key={a.id} value={a.id}>{a.code} - {a.name}</option>
                      ))}
                    </select>
                  </div>
                  
                  <button 
                    onClick={handleSaveAccount}
                    className="w-full p-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg shadow-indigo-100 mt-4"
                  >
                    {editingAccount ? 'Guardar Alterações' : 'Criar Conta'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Add Sub-account Modal */}
        <AnimatePresence>
          {showAddSubModal && (
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl"
              >
                <div className="flex justify-between items-center mb-6">
                  <h3 className="font-bold text-slate-900">{editingSub ? 'Editar Sub-conta' : 'Nova Sub-conta'}</h3>
                  <button 
                    onClick={() => {
                      setShowAddSubModal(false);
                      setEditingSub(null);
                      setNewSub({ code: '', name: '' });
                    }} 
                    className="text-slate-400"
                  >
                    <X />
                  </button>
                </div>
                
                <div className="space-y-4">
                  <p className="text-xs text-slate-500">
                    {editingSub ? 'Editando sub-conta da conta:' : 'Associada a:'} 
                    <span className="font-bold text-slate-700"> {selectedAccountForSub?.code} - {selectedAccountForSub?.name}</span>
                  </p>
                  
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Código da Sub-conta</label>
                    <input 
                      type="text" 
                      placeholder="Ex: 01"
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                      value={newSub.code}
                      onChange={e => setNewSub({...newSub, code: e.target.value})}
                    />
                  </div>
                  
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Nome da Sub-conta</label>
                    <input 
                      type="text" 
                      placeholder="Ex: Banco Standard Bank"
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                      value={newSub.name}
                      onChange={e => setNewSub({...newSub, name: e.target.value})}
                    />
                  </div>
                  
                  <button 
                    onClick={() => {
                      handleAddSubAccount();
                      setShowAddSubModal(false);
                    }}
                    className="w-full p-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg shadow-indigo-100 mt-4"
                  >
                    {editingSub ? 'Guardar Alterações' : 'Criar Sub-conta'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const [newEntry, setNewEntry] = useState({
    date: new Date().toISOString().split('T')[0],
    due_date: '',
    description: '',
    document_type: 'Factura',
    document_number: '',
    transactions: [
      { account_id: 0, sub_account_id: null as number | null, debit: 0, credit: 0, currency_id: null as number | null, exchange_rate: 1.0, notes: '', subtasks: [] as string[] },
      { account_id: 0, sub_account_id: null as number | null, debit: 0, credit: 0, currency_id: null as number | null, exchange_rate: 1.0, notes: '', subtasks: [] as string[] }
    ]
  });

  const handleAddTransaction = () => {
    setNewEntry({
      ...newEntry,
      transactions: [...newEntry.transactions, { account_id: 0, sub_account_id: null, debit: 0, credit: 0, currency_id: null, exchange_rate: 1.0, notes: '', subtasks: [] }]
    });
  };

  const handleSaveEntry = async () => {
    try {
      const res = await secureFetch('/api/journal-entries', {
        method: 'POST',
        body: JSON.stringify(newEntry)
      });
      if (res.ok) {
        const entryData = await res.json();
        
        // Link document if active
        if (activeDocumentId) {
          await secureFetch(`/api/documents/${activeDocumentId}/link`, {
            method: 'PUT',
            body: JSON.stringify({ linked_entry_id: entryData.id })
          });
          setActiveDocumentId(null);
        }

        if (entryData.warning) {
          alert(entryData.warning);
        } else {
          alert("Lançamento guardado com sucesso!");
        }
        fetchData();
        setActiveTab('ledger');
        setNewEntry({
          date: new Date().toISOString().split('T')[0],
          due_date: '',
          description: '',
          document_type: 'Factura',
          document_number: '',
          transactions: [
            { account_id: 0, sub_account_id: null, debit: 0, credit: 0, currency_id: null, exchange_rate: 1.0, notes: '', subtasks: [] },
            { account_id: 0, sub_account_id: null, debit: 0, credit: 0, currency_id: null, exchange_rate: 1.0, notes: '', subtasks: [] }
          ]
        });
        setAiAssistantInput('');
        setAiSuggestion(null);
      } else {
        const err = await res.json();
        alert(err.error);
      }
    } catch (err) {
      alert("Erro ao guardar lançamento");
    }
  };

  const handleSaveCustomReport = async () => {
    try {
      const res = await secureFetch('/api/custom-reports', {
        method: 'POST',
        body: JSON.stringify(newReport)
      });
      if (res.ok) {
        setShowAddReportModal(false);
        setNewReport({ name: '', date_range: { start: '', end: '' }, account_ids: [], data_points: [] });
        fetchData();
      }
    } catch (err) {
      console.error("Failed to save report", err);
    }
  };

  const handleDeleteCustomReport = async (id: number) => {
    try {
      const res = await secureFetch(`/api/custom-reports/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) fetchData();
    } catch (err) {
      console.error("Failed to delete report", err);
    }
  };

  const handleAISuggest = async () => {
    if (!aiAssistantInput.trim()) return;
    setIsProcessingAI(true);
    setAiSuggestion(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const model = "gemini-3.1-pro-preview";
      
      const prompt = `
        Como um especialista em contabilidade PGC-NIRF de Moçambique, analise a seguinte descrição de transação: "${aiAssistantInput}"
        
        Sugira o lançamento contabilístico correto (débito e crédito) usando as contas do PGC Moçambique.
        Identifique a regra PGC-NIRF aplicável.
        Explique o raciocínio de forma simples.
        
        Retorne APENAS um JSON no seguinte formato:
        {
          "description": "Descrição formal",
          "transactions": [
            { "account_code": "código", "debit": valor, "credit": valor, "reason": "porquê esta conta" }
          ],
          "rule": "Nome da regra PGC-NIRF",
          "explanation": "Explicação simples"
        }
        
        Contas disponíveis (códigos): ${accounts.map(a => a.code).join(', ')}
      `;

      const result = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: "application/json" }
      });

      const suggestion = JSON.parse(result.text || '{}');
      setAiSuggestion(suggestion);
      setAiFeedback(null);

      // Map suggested account codes to IDs
      const mappedTransactions = suggestion.transactions.map((st: any) => {
        const account = accounts.find(a => a.code === st.account_code);
        return {
          account_id: account ? account.id : 0,
          sub_account_id: null,
          debit: st.debit || 0,
          credit: st.credit || 0,
          currency_id: null,
          exchange_rate: 1.0,
          notes: st.reason || '',
          subtasks: []
        };
      });

      setNewEntry({
        ...newEntry,
        description: suggestion.description,
        transactions: mappedTransactions
      });

      // Log the classification
      const logRes = await fetch('/api/ai-classification-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input_text: aiAssistantInput,
          suggested_account: JSON.stringify(suggestion.transactions),
          confidence_score: 0.9,
          user_feedback: null
        })
      });

      if (logRes.ok) {
        const logData = await logRes.json();
        setCurrentLogId(logData.id);
      }
    } catch (err) {
      console.error("AI Error:", err);
      alert("Erro ao processar sugestão de IA");
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleAIFeedback = async (feedback: 'correct' | 'incorrect') => {
    if (!currentLogId) return;
    setAiFeedback(feedback);
    try {
      await fetch(`/api/ai-classification-log/${currentLogId}/feedback`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_feedback: feedback })
      });
    } catch (err) {
      console.error("Feedback Error:", err);
    }
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingAI(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64Data = (reader.result as string).split(',')[1];
      
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
        const model = "gemini-3.1-pro-preview";

        const prompt = `
          Analise este documento contabilístico (fatura/recibo).
          Extraia: Nome do fornecedor, Data, Valor Total, Descrição dos itens.
          Sugira o lançamento contabilístico PGC-NIRF Moçambique.
          
          Retorne APENAS um JSON:
          {
            "supplier": "Nome",
            "date": "YYYY-MM-DD",
            "amount": valor,
            "description": "Descrição",
            "document_type": "Fatura/Recibo",
            "document_number": "Nº",
            "suggested_entry": {
              "description": "Descrição formal",
              "transactions": [
                { "account_code": "código", "debit": valor, "credit": valor }
              ]
            }
          }
          
          Contas disponíveis: ${accounts.map(a => a.code).join(', ')}
        `;

        const result = await ai.models.generateContent({
          model,
          contents: {
            parts: [
              { text: prompt },
              { inlineData: { mimeType: file.type, data: base64Data } }
            ]
          },
          config: { responseMimeType: "application/json" }
        });

        if (!result.text) {
          throw new Error("AI returned empty response");
        }

        const docData = JSON.parse(result.text);
        
        // Save document metadata first
        const docRes = await secureFetch('/api/documents', {
          method: 'POST',
          body: JSON.stringify({
            file_name: file.name,
            file_url: null, // In a real app, upload to storage first
            extracted_text: JSON.stringify(docData),
            document_type: docData.document_type,
            linked_entry_id: null
          })
        });

        if (docRes.ok) {
          const docInfo = await docRes.json();
          setPendingAIData({ ...docData, id: docInfo.id });
          setShowAIReviewModal(true);
          fetchData(); // Refresh document list
        } else {
          throw new Error("Failed to save document metadata");
        }

      } catch (err) {
        console.error("OCR Error:", err);
        alert("Erro ao processar documento. Por favor, tente novamente.");
      } finally {
        setIsProcessingAI(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveRule = async () => {
    const url = editingRule ? `/api/accounting-rules/${editingRule.id}` : '/api/accounting-rules';
    const method = editingRule ? 'PUT' : 'POST';
    
    // Convert comma-separated string to array
    const accountsArray = newRule.related_accounts.split(',').map(s => s.trim()).filter(s => s !== '');

    try {
      const res = await secureFetch(url, {
        method,
        body: JSON.stringify({
          ...newRule,
          related_accounts: accountsArray
        })
      });
      if (res.ok) {
        setNewRule({ rule_name: '', description: '', related_accounts: '' });
        setEditingRule(null);
        setShowAddRuleModal(false);
        fetchData();
        alert(editingRule ? "Regra atualizada!" : "Regra criada!");
      } else {
        const err = await res.json();
        alert(err.error);
      }
    } catch (err) {
      alert("Erro ao processar regra");
    }
  };

  const handleDeleteRule = async (id: number) => {
    if (!confirm("Tem certeza que deseja excluir esta regra?")) return;
    try {
      const res = await secureFetch(`/api/accounting-rules/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchData();
        alert("Regra excluída!");
      }
    } catch (err) {
      alert("Erro ao excluir regra");
    }
  };

  const renderAIReviewModal = () => {
    if (!pendingAIData) return null;

    const suggestion = pendingAIData.suggested_entry;

    return (
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-[70] p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="bg-white rounded-3xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
        >
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              <h3 className="text-lg font-bold text-slate-900">Revisar Sugestão da IA</h3>
            </div>
            <button onClick={() => setShowAIReviewModal(false)} className="p-2 text-slate-400">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-6">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Dados Extraídos do Documento</label>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-slate-500 mb-0.5">Fornecedor</p>
                  <p className="font-bold text-slate-800">{pendingAIData.supplier}</p>
                </div>
                <div>
                  <p className="text-slate-500 mb-0.5">Data</p>
                  <p className="font-bold text-slate-800">{pendingAIData.date}</p>
                </div>
                <div>
                  <p className="text-slate-500 mb-0.5">Valor Total</p>
                  <p className="font-bold text-slate-800">{pendingAIData.amount?.toLocaleString()} MT</p>
                </div>
                <div>
                  <p className="text-slate-500 mb-0.5">Nº Documento</p>
                  <p className="font-bold text-slate-800">{pendingAIData.document_number}</p>
                </div>
              </div>
            </div>

            {suggestion && (
              <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-100">
                <label className="block text-[10px] font-bold text-indigo-400 uppercase tracking-widest mb-3">Tratamento Contabilístico Sugerido</label>
                <div className="space-y-4">
                  <div>
                    <p className="text-[10px] text-indigo-400 font-bold uppercase mb-1">Descrição do Lançamento</p>
                    <p className="text-xs font-bold text-indigo-900">{suggestion.description}</p>
                  </div>
                  
                  <div className="space-y-2">
                    <p className="text-[10px] text-indigo-400 font-bold uppercase mb-1">Partidas Dobradas (PGC-NIRF)</p>
                    <div className="bg-white/50 rounded-xl p-3 space-y-2">
                      {suggestion.transactions.map((t: any, idx: number) => (
                        <div key={idx} className="flex justify-between items-center text-[10px] border-b border-indigo-100/30 last:border-0 pb-1.5 last:pb-0">
                          <div className="flex flex-col">
                            <span className="text-indigo-700 font-mono font-bold">{t.account_code}</span>
                            <span className="text-slate-500 truncate max-w-[150px]">
                              {accounts.find(a => a.code === t.account_code)?.name || 'Conta não encontrada'}
                            </span>
                          </div>
                          <div className="flex gap-4">
                            {t.debit > 0 && (
                              <div className="text-right">
                                <p className="text-[8px] text-emerald-500 font-bold uppercase">Débito</p>
                                <p className="text-emerald-600 font-bold">{t.debit.toLocaleString()} MT</p>
                              </div>
                            )}
                            {t.credit > 0 && (
                              <div className="text-right">
                                <p className="text-[8px] text-rose-500 font-bold uppercase">Crédito</p>
                                <p className="text-rose-600 font-bold">{t.credit.toLocaleString()} MT</p>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button 
                onClick={() => {
                  setShowAIReviewModal(false);
                  setPendingAIData(null);
                  setActiveDocumentId(null);
                }}
                className="py-3 px-4 bg-slate-100 text-slate-600 rounded-2xl font-bold text-sm hover:bg-slate-200 transition-colors"
              >
                Rejeitar
              </button>
              <button 
                onClick={() => {
                  const mappedTransactions = suggestion.transactions.map((st: any) => {
                    const account = accounts.find(a => a.code === st.account_code);
                    return {
                      account_id: account ? account.id : 0,
                      sub_account_id: null,
                      debit: st.debit || 0,
                      credit: st.credit || 0
                    };
                  });
                  setNewEntry({
                    ...newEntry,
                    date: pendingAIData.date,
                    description: suggestion.description || pendingAIData.description,
                    document_type: pendingAIData.document_type,
                    document_number: pendingAIData.document_number,
                    transactions: mappedTransactions
                  });
                  setActiveDocumentId(pendingAIData.id);
                  setShowAIReviewModal(false);
                  setPendingAIData(null);
                  setActiveTab('journal');
                }}
                className="py-3 px-4 bg-indigo-600 text-white rounded-2xl font-bold text-sm shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirmar e Lançar
              </button>
            </div>
            
            <button 
              onClick={() => {
                const mappedTransactions = suggestion.transactions.map((st: any) => {
                  const account = accounts.find(a => a.code === st.account_code);
                  return {
                    account_id: account ? account.id : 0,
                    sub_account_id: null,
                    debit: st.debit || 0,
                    credit: st.credit || 0
                  };
                });
                setNewEntry({
                  ...newEntry,
                  date: pendingAIData.date,
                  description: suggestion.description || pendingAIData.description,
                  document_type: pendingAIData.document_type,
                  document_number: pendingAIData.document_number,
                  transactions: mappedTransactions
                });
                setActiveDocumentId(pendingAIData.id);
                setShowAIReviewModal(false);
                setPendingAIData(null);
                setActiveTab('journal');
              }}
              className="w-full py-3 text-indigo-600 font-bold text-xs hover:underline"
            >
              Editar Lançamento Manualmente
            </button>
          </div>
        </motion.div>
      </div>
    );
  };

  const renderJournal = () => {
    const currentFY = fiscalYears.find(fy => fy.id === selectedFiscalYearId);
    const isClosed = currentFY?.status === 'closed';

    return (
      <div className="space-y-4 pb-20">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-slate-900">Novo Lançamento Diário</h2>
            {isClosed && (
              <div className="flex items-center gap-2 px-3 py-1 bg-rose-50 text-rose-600 rounded-lg text-[10px] font-bold uppercase border border-rose-100">
                <Lock className="w-3 h-3" /> Exercício Encerrado
              </div>
            )}
          </div>
          <div className="flex gap-2">
          <label className="cursor-pointer p-2 bg-white border border-slate-200 rounded-xl shadow-sm hover:bg-slate-50 transition-colors flex items-center gap-2 text-xs font-bold text-slate-600">
            <Camera className="w-4 h-4 text-indigo-600" />
            <span className="hidden sm:inline">Digitalizar</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleDocumentUpload} />
          </label>
          <label className="cursor-pointer p-2 bg-white border border-slate-200 rounded-xl shadow-sm hover:bg-slate-50 transition-colors flex items-center gap-2 text-xs font-bold text-slate-600">
            <FileUp className="w-4 h-4 text-indigo-600" />
            <span className="hidden sm:inline">Upload</span>
            <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleDocumentUpload} />
          </label>
        </div>
      </div>

      {/* AI Assistant Field */}
      <Card className="bg-gradient-to-br from-indigo-50 to-white border-indigo-100">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest">Assistente AI PGC-NIRF</span>
          </div>
          <div className="relative">
            <input 
              type="text" 
              placeholder="Descreva a transação (ex: Compra de cadeiras de escritório)..."
              className="w-full pl-4 pr-12 py-3 bg-white border border-indigo-100 rounded-xl text-sm shadow-sm focus:ring-2 focus:ring-indigo-500/20 outline-none"
              value={aiAssistantInput}
              onChange={e => setAiAssistantInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAISuggest()}
            />
            <button 
              onClick={handleAISuggest}
              disabled={isProcessingAI || !aiAssistantInput.trim()}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-indigo-600 text-white rounded-lg disabled:opacity-50"
            >
              {isProcessingAI ? <Loader2 className="w-4 h-4 animate-spin" /> : <BrainCircuit className="w-4 h-4" />}
            </button>
          </div>
          {aiSuggestion && (
            <motion.div 
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 bg-white/80 border border-indigo-100 rounded-2xl space-y-4 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <div className="p-2 bg-indigo-50 rounded-xl">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="flex-1">
                  <p className="text-xs font-bold text-slate-800 mb-1">{aiSuggestion.rule}</p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{aiSuggestion.explanation}</p>
                </div>
              </div>

              <div className="space-y-2 border-t border-indigo-50 pt-3">
                <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest">Lançamento Sugerido</p>
                <div className="space-y-1.5">
                  {aiSuggestion.transactions.map((t: any, idx: number) => (
                    <div key={idx} className="flex justify-between items-center text-[10px] bg-slate-50/50 p-2 rounded-lg">
                      <div className="flex flex-col">
                        <span className="font-mono font-bold text-indigo-700">{t.account_code}</span>
                        <span className="text-slate-500 truncate max-w-[120px]">
                          {accounts.find(a => a.code === t.account_code)?.name || 'Conta não encontrada'}
                        </span>
                      </div>
                      <div className="flex gap-3">
                        {t.debit > 0 && (
                          <div className="text-right">
                            <span className="block text-[8px] text-emerald-500 font-bold uppercase">Débito</span>
                            <span className="font-bold text-emerald-600">{t.debit.toLocaleString()} MT</span>
                          </div>
                        )}
                        {t.credit > 0 && (
                          <div className="text-right">
                            <span className="block text-[8px] text-rose-500 font-bold uppercase">Crédito</span>
                            <span className="font-bold text-rose-600">{t.credit.toLocaleString()} MT</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-indigo-50 pt-3">
                <span className="text-[10px] text-slate-400 italic">Esta sugestão foi útil?</span>
                <div className="flex gap-2">
                  <button 
                    onClick={() => handleAIFeedback('correct')}
                    disabled={aiFeedback !== null}
                    className={`p-1.5 rounded-lg transition-colors ${aiFeedback === 'correct' ? 'bg-emerald-100 text-emerald-600' : 'hover:bg-slate-100 text-slate-400'}`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                  </button>
                  <button 
                    onClick={() => handleAIFeedback('incorrect')}
                    disabled={aiFeedback !== null}
                    className={`p-1.5 rounded-lg transition-colors ${aiFeedback === 'incorrect' ? 'bg-rose-100 text-rose-600' : 'hover:bg-slate-100 text-slate-400'}`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </Card>

      <Card>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data</label>
              <input 
                type="date" 
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                value={newEntry.date}
                onChange={e => setNewEntry({...newEntry, date: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Doc #</label>
              <input 
                type="text" 
                placeholder="Nº Documento"
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                value={newEntry.document_number}
                onChange={e => setNewEntry({...newEntry, document_number: e.target.value})}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Tipo Doc</label>
              <select 
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                value={newEntry.document_type}
                onChange={e => setNewEntry({...newEntry, document_type: e.target.value})}
              >
                <option value="Factura">Factura</option>
                <option value="Recibo">Recibo</option>
                <option value="VD">Venda a Dinheiro</option>
                <option value="Nota de Débito">Nota de Débito</option>
                <option value="Nota de Crédito">Nota de Crédito</option>
                <option value="Outro">Outro</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Vencimento</label>
              <input 
                type="date" 
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                value={newEntry.due_date}
                onChange={e => setNewEntry({...newEntry, due_date: e.target.value})}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Descrição</label>
            <input 
              type="text" 
              placeholder="Ex: Pagamento de Fornecedor"
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
              value={newEntry.description}
              onChange={e => setNewEntry({...newEntry, description: e.target.value})}
            />
          </div>
        </div>
      </Card>

      <div className="space-y-3">
        {newEntry.transactions.map((t, idx) => (
          <div key={idx}>
            <Card>
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-indigo-600">LINHA {idx + 1}</span>
                  {newEntry.transactions.length > 2 && (
                    <button 
                      onClick={() => {
                        const updated = [...newEntry.transactions];
                        updated.splice(idx, 1);
                        setNewEntry({...newEntry, transactions: updated});
                      }}
                      className="text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <select 
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                    value={t.account_id}
                    onChange={e => {
                      const updated = [...newEntry.transactions];
                      updated[idx].account_id = Number(e.target.value);
                      updated[idx].sub_account_id = null;
                      setNewEntry({...newEntry, transactions: updated});
                    }}
                  >
                    <option value="0">Seleccionar Conta...</option>
                    {accounts.map(a => (
                      <option key={a.id} value={a.id}>{a.code} - {a.name}</option>
                    ))}
                  </select>

                  <select 
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                    value={t.sub_account_id || 0}
                    onChange={e => {
                      const updated = [...newEntry.transactions];
                      updated[idx].sub_account_id = Number(e.target.value) || null;
                      setNewEntry({...newEntry, transactions: updated});
                    }}
                    disabled={!t.account_id}
                  >
                    <option value="0">Sub-conta (Opcional)</option>
                    {allSubAccounts.filter(sa => sa.account_id === t.account_id).map(sa => (
                      <option key={sa.id} value={sa.id}>{sa.code} - {sa.name}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[8px] font-bold text-slate-400 uppercase mb-1">Moeda / Câmbio</label>
                    <div className="flex gap-1">
                      <select 
                        className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        value={t.currency_id || ''}
                        onChange={e => {
                          const updated = [...newEntry.transactions];
                          updated[idx].currency_id = e.target.value ? Number(e.target.value) : null;
                          setNewEntry({...newEntry, transactions: updated});
                        }}
                      >
                        <option value="">Base (MT)</option>
                        {currencies.filter(c => !c.is_base).map(c => (
                          <option key={c.id} value={c.id}>{c.code}</option>
                        ))}
                      </select>
                      {t.currency_id && (
                        <input 
                          type="number" 
                          step="0.01"
                          placeholder="Taxa"
                          className="w-16 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                          value={t.exchange_rate}
                          onChange={e => {
                            const updated = [...newEntry.transactions];
                            updated[idx].exchange_rate = Number(e.target.value);
                            setNewEntry({...newEntry, transactions: updated});
                          }}
                        />
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[8px] font-bold text-emerald-500 uppercase mb-1">Débito</label>
                    <input 
                      type="number" 
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold text-emerald-600"
                      value={t.debit || ''}
                      onChange={e => {
                        const updated = [...newEntry.transactions];
                        updated[idx].debit = Number(e.target.value);
                        updated[idx].credit = 0;
                        setNewEntry({...newEntry, transactions: updated});
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[8px] font-bold text-rose-500 uppercase mb-1">Crédito</label>
                    <input 
                      type="number" 
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold text-rose-600"
                      value={t.credit || ''}
                      onChange={e => {
                        const updated = [...newEntry.transactions];
                        updated[idx].credit = Number(e.target.value);
                        updated[idx].debit = 0;
                        setNewEntry({...newEntry, transactions: updated});
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <input 
                    type="text" 
                    placeholder="Notas detalhadas..."
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs italic"
                    value={t.notes}
                    onChange={e => {
                      const updated = [...newEntry.transactions];
                      updated[idx].notes = e.target.value;
                      setNewEntry({...newEntry, transactions: updated});
                    }}
                  />
                  <div className="flex flex-wrap gap-1">
                    {t.subtasks.map((st, sIdx) => (
                      <div key={sIdx} className="flex items-center gap-1 bg-indigo-50 text-indigo-600 px-2 py-1 rounded-md text-[10px] font-medium">
                        <span>{st}</span>
                        <button onClick={() => {
                          const updated = [...newEntry.transactions];
                          updated[idx].subtasks.splice(sIdx, 1);
                          setNewEntry({...newEntry, transactions: updated});
                        }}><X className="w-3 h-3" /></button>
                      </div>
                    ))}
                    <input 
                      type="text" 
                      placeholder="+ Subtarefa"
                      className="bg-transparent border-none outline-none text-[10px] w-20"
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const val = (e.target as HTMLInputElement).value.trim();
                          if (val) {
                            const updated = [...newEntry.transactions];
                            updated[idx].subtasks.push(val);
                            setNewEntry({...newEntry, transactions: updated});
                            (e.target as HTMLInputElement).value = '';
                          }
                        }
                      }}
                    />
                  </div>
                </div>
              </div>
            </Card>
          </div>
        ))}
      </div>

      <div className="flex gap-4 mt-4">
        <button 
          onClick={handleAddTransaction}
          className="flex-1 p-3 bg-slate-100 text-slate-700 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4" /> Adicionar Linha
        </button>
        <button 
          onClick={handleSaveEntry}
          className="flex-1 p-3 bg-indigo-600 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-200"
        >
          <Save className="w-4 h-4" /> Guardar
        </button>
      </div>
    </div>
  );
};

  const handleExportCSV = (filteredEntries: JournalEntry[]) => {
    const headers = [
      'Data',
      'Descricao',
      'Tipo Doc',
      'Numero Doc',
      'Codigo Conta',
      'Nome Conta',
      'Sub-Conta',
      'Debito',
      'Credito'
    ];

    const rows = filteredEntries.flatMap(entry => 
      entry.transactions.map(t => [
        `"${entry.date}"`,
        `"${entry.description.replace(/"/g, '""')}"`,
        `"${entry.document_type.replace(/"/g, '""')}"`,
        `"${entry.document_number.toString().replace(/"/g, '""')}"`,
        `"${t.account_code}"`,
        `"${t.account_name.replace(/"/g, '""')}"`,
        t.sub_account_name ? `"${t.sub_account_name.replace(/"/g, '""')}"` : '""',
        t.debit,
        t.credit
      ])
    );

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `diario_lancamentos_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderLedger = () => {
    const currentFY = fiscalYears.find(fy => fy.id === selectedFiscalYearId);
    const isClosed = currentFY?.status === 'closed';

    const filteredEntries = entries.filter(entry => {
      const entryDate = new Date(entry.date);
      const start = ledgerStartDate ? new Date(ledgerStartDate) : null;
      const end = ledgerEndDate ? new Date(ledgerEndDate) : null;
      
      const matchesDate = (!start || entryDate >= start) && (!end || entryDate <= end);
      const matchesSearch = entry.description.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
                           entry.document_number.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
                           entry.transactions.some(t => 
                             t.account_name?.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
                             t.account_code?.toLowerCase().includes(ledgerSearch.toLowerCase())
                           );

      return matchesDate && matchesSearch;
    });

    return (
      <div className="space-y-4 pb-20">
        <div className="flex flex-col gap-4 mb-2">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold text-slate-900">Diário de Lançamentos</h2>
            <div className="flex items-center gap-4">
              {filteredEntries.length > 0 && (
                <button 
                  onClick={() => handleExportCSV(filteredEntries)}
                  className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest"
                  title="Exportar para CSV"
                >
                  <Download className="w-4 h-4" /> Exportar
                </button>
              )}
              {(ledgerStartDate || ledgerEndDate || ledgerSearch) && (
                <button 
                  onClick={() => {
                    setLedgerStartDate('');
                    setLedgerEndDate('');
                    setLedgerSearch('');
                  }}
                  className="text-[10px] font-bold text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-colors"
                >
                  Limpar Filtros
                </button>
              )}
            </div>
          </div>
          
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text"
                placeholder="Pesquisar por descrição, conta ou documento..."
                className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs shadow-sm focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
                value={ledgerSearch}
                onChange={e => setLedgerSearch(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Início</label>
                <input 
                  type="date" 
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs shadow-sm focus:ring-2 focus:ring-indigo-500/20 outline-none"
                  value={ledgerStartDate}
                  onChange={e => setLedgerStartDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Fim</label>
                <input 
                  type="date" 
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs shadow-sm focus:ring-2 focus:ring-indigo-500/20 outline-none"
                  value={ledgerEndDate}
                  onChange={e => setLedgerEndDate(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-3xl border border-slate-100 shadow-sm">
            <p className="text-slate-400 text-sm italic">Nenhum lançamento encontrado para os critérios selecionados.</p>
          </div>
        ) : (
          filteredEntries.map(entry => (
            <div key={entry.id}>
              <Card>
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-2">
                    {isClosed && <Lock className="w-4 h-4 text-rose-500" />}
                    <div>
                      <p className="text-sm font-bold text-slate-800">{entry.description}</p>
                      <p className="text-xs text-slate-500">
                        {entry.date} 
                        {entry.due_date && <span className="text-rose-500 font-medium"> (Vence: {entry.due_date})</span>}
                        • {entry.document_type} #{entry.document_number}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  {entry.transactions.map((t, idx) => (
                    <div key={idx} className="flex justify-between items-center text-xs p-2 bg-slate-50 rounded-lg">
                      <div className="flex flex-col">
                        <span className="font-mono text-indigo-600">{t.account_code}</span>
                        <span className="text-slate-700">
                          {t.account_name}
                          {t.sub_account_name && <span className="text-indigo-500 font-medium"> / {t.sub_account_name}</span>}
                        </span>
                        {t.notes && <p className="text-[10px] text-slate-500 mt-1 italic">"{t.notes}"</p>}
                        {t.subtasks && t.subtasks.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {t.subtasks.map((st, sIdx) => (
                              <span key={sIdx} className="text-[8px] bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded uppercase font-bold">
                                {st}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        {t.debit > 0 && (
                          <div className="flex flex-col">
                            <p className="font-bold text-slate-900">D: {formatCurrency(t.debit)}</p>
                            {t.currency_code && t.currency_code !== 'MZN' && (
                              <span className="text-[10px] text-slate-400 italic">
                                ({t.currency_symbol} {(t.debit / (t.exchange_rate || 1)).toFixed(2)})
                              </span>
                            )}
                          </div>
                        )}
                        {t.credit > 0 && (
                          <div className="flex flex-col">
                            <p className="font-bold text-slate-900">C: {formatCurrency(t.credit)}</p>
                            {t.currency_code && t.currency_code !== 'MZN' && (
                              <span className="text-[10px] text-slate-400 italic">
                                ({t.currency_symbol} {(t.credit / (t.exchange_rate || 1)).toFixed(2)})
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          ))
        )}
      </div>
    );
  };

  const [trialBalance, setTrialBalance] = useState<TrialBalanceItem[]>([]);
  const [balanceSheet, setBalanceSheet] = useState<ReportItem[]>([]);
  const [incomeStatement, setIncomeStatement] = useState<ReportItem[]>([]);
  const [reportFilters, setReportFilters] = useState({
    startDate: '',
    endDate: '',
    accountType: ''
  });

  const fetchReports = async () => {
    const params = new URLSearchParams();
    if (reportFilters.startDate) params.append('startDate', reportFilters.startDate);
    if (reportFilters.endDate) params.append('endDate', reportFilters.endDate);
    if (reportFilters.accountType) params.append('accountType', reportFilters.accountType);

    const queryString = params.toString() ? `?${params.toString()}` : '';

    try {
      const [tb, bs, is] = await Promise.all([
        secureFetch(`/api/reports/trial-balance${queryString}`).then(r => r.json()),
        secureFetch(`/api/reports/balance-sheet${queryString}`).then(r => r.json()),
        secureFetch(`/api/reports/income-statement${queryString}`).then(r => r.json())
      ]);
      setTrialBalance(tb);
      setBalanceSheet(bs);
      setIncomeStatement(is);
    } catch (err) {
      console.error("Failed to fetch reports", err);
    }
  };

  const exportBalanceSheetToCSV = () => {
    const headers = ['Tipo', 'Codigo', 'Conta', 'Saldo (MT)'];
    const rows = balanceSheet.map(item => [
      item.type === 'Asset' ? 'Ativo' : item.type === 'Liability' ? 'Passivo' : 'Capital Próprio',
      item.code,
      `"${item.name}"`,
      item.balance.toFixed(2)
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `balanco_patrimonial_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportTrialBalanceToCSV = () => {
    const headers = ['Codigo', 'Conta', 'Debito', 'Credito'];
    const rows = trialBalance.map(item => [
      item.code,
      `"${item.name}"`,
      item.total_debit.toFixed(2),
      item.total_credit.toFixed(2)
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `balancete_verificacao_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportIncomeStatementToCSV = () => {
    const headers = ['Tipo', 'Codigo', 'Conta', 'Saldo (MT)'];
    const rows = incomeStatement.map(item => [
      item.type === 'Revenue' ? 'Rendimento' : 'Gasto',
      item.code,
      `"${item.name}"`,
      Math.abs(item.balance).toFixed(2)
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `demonstracao_resultados_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  useEffect(() => {
    if (activeTab === 'reports') fetchReports();
  }, [activeTab, reportFilters]);

  const renderReports = () => {
    // Balance Sheet Calculations
    const currentAssetCodes = ['1', '2', '4.1', '4.5', '4.8', '4.9'];
    const nonCurrentAssetCodes = ['3'];
    const currentLiabilityCodes = ['4.2', '4.4', '4.6'];
    const nonCurrentLiabilityCodes = ['4.3'];

    const totalCurrentAssets = balanceSheet
      .filter(i => i.type === 'Asset' && currentAssetCodes.some(code => i.code.startsWith(code)))
      .reduce((sum, i) => sum + i.balance, 0);
    
    const totalNonCurrentAssets = balanceSheet
      .filter(i => i.type === 'Asset' && nonCurrentAssetCodes.some(code => i.code.startsWith(code)))
      .reduce((sum, i) => sum + i.balance, 0);

    const totalCurrentLiabilities = Math.abs(balanceSheet
      .filter(i => i.type === 'Liability' && currentLiabilityCodes.some(code => i.code.startsWith(code)))
      .reduce((sum, i) => sum + i.balance, 0));

    const totalNonCurrentLiabilities = Math.abs(balanceSheet
      .filter(i => i.type === 'Liability' && nonCurrentLiabilityCodes.some(code => i.code.startsWith(code)))
      .reduce((sum, i) => sum + i.balance, 0));

    const totalEquity = Math.abs(balanceSheet
      .filter(i => i.type === 'Equity')
      .reduce((sum, i) => sum + i.balance, 0));

    const chartData = [
      {
        name: 'Ativos',
        Ativos: totalCurrentAssets + totalNonCurrentAssets,
      },
      {
        name: 'Passivos + CP',
        Passivos: totalCurrentLiabilities + totalNonCurrentLiabilities,
        'Capital Próprio': totalEquity,
      }
    ];

    // Income Statement Calculations
    const getBalanceByPrefix = (items: ReportItem[], prefixes: string[]) => 
      items.filter(i => prefixes.some(p => i.code.startsWith(p))).reduce((sum, i) => sum + i.balance, 0);

    const grossProfit = getBalanceByPrefix(incomeStatement, ['7.1', '7.2', '6.1']);
    const operatingResult = getBalanceByPrefix(incomeStatement, ['7.1', '7.2', '7.3', '7.4', '7.5', '7.6', '6.1', '6.2', '6.3', '6.4', '6.5', '6.6']);
    const resultBeforeTaxes = getBalanceByPrefix(incomeStatement, ['7.1', '7.2', '7.3', '7.4', '7.5', '7.6', '7.7', '7.8', '6.1', '6.2', '6.3', '6.4', '6.5', '6.6', '6.7', '6.8']);
    
    const totalRevenues = incomeStatement.filter(i => i.type === 'Revenue').reduce((sum, i) => sum + i.balance, 0);
    const totalExpenses = Math.abs(incomeStatement.filter(i => i.type === 'Expense').reduce((sum, i) => sum + i.balance, 0));
    const netResult = totalRevenues - totalExpenses;

    const incomeChartData = [
      {
        name: 'Rendimentos',
        Valor: totalRevenues,
      },
      {
        name: 'Gastos',
        Valor: totalExpenses,
      }
    ];

    return (
      <div className="space-y-6 pb-20">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-bold text-slate-900">Relatórios Financeiros</h2>
          <div className="flex gap-2">
            <button 
              onClick={() => setShowAddReportModal(true)}
              className="py-2 px-4 bg-indigo-600 text-white rounded-xl font-bold text-xs shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Novo Relatório Customizado
            </button>
            <button 
              onClick={() => setReportFilters({ startDate: '', endDate: '', accountType: '' })}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700"
            >
              Limpar Filtros
            </button>
          </div>
        </div>

        {/* Custom Reports List */}
        {customReports.length > 0 && (
          <section>
            <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-3">Relatórios Guardados</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {customReports.map(report => (
                <div key={report.id} onClick={() => {
                  setReportFilters({
                    startDate: report.date_range_start,
                    endDate: report.date_range_end,
                    accountType: ''
                  });
                }}>
                  <Card className="hover:border-indigo-200 transition-colors cursor-pointer group">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-slate-800 group-hover:text-indigo-600 transition-colors">{report.name}</h4>
                        <p className="text-[10px] text-slate-400 mt-1">
                          {report.date_range_start} até {report.date_range_end}
                        </p>
                      </div>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCustomReport(report.id);
                        }}
                        className="p-1 text-slate-300 hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-1">
                      {report.data_points.map((dp: string) => (
                        <span key={dp} className="text-[8px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded uppercase">{dp}</span>
                      ))}
                    </div>
                  </Card>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Filtros */}
        <Card className="bg-slate-50/50 border-dashed">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Início</label>
              <input 
                type="date" 
                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-sm"
                value={reportFilters.startDate}
                onChange={e => setReportFilters({ ...reportFilters, startDate: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Fim</label>
              <input 
                type="date" 
                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-sm"
                value={reportFilters.endDate}
                onChange={e => setReportFilters({ ...reportFilters, endDate: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Tipo de Conta</label>
              <select 
                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-sm"
                value={reportFilters.accountType}
                onChange={e => setReportFilters({ ...reportFilters, accountType: e.target.value })}
              >
                <option value="">Todos os Tipos</option>
                <option value="Asset">Ativos</option>
                <option value="Liability">Passivos</option>
                <option value="Equity">Capital Próprio</option>
                <option value="Revenue">Rendimentos</option>
                <option value="Expense">Gastos</option>
              </select>
            </div>
          </div>
        </Card>
        
        <section>
          <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-3">Visualização do Balanço</h3>
          <Card className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis 
                  dataKey="name" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`}
                />
                <Tooltip 
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px' }} />
                <Bar dataKey="Ativos" stackId="a" fill="#4f46e5" radius={[6, 6, 0, 0]} barSize={60} />
                <Bar dataKey="Passivos" stackId="a" fill="#f43f5e" barSize={60} />
                <Bar dataKey="Capital Próprio" stackId="a" fill="#10b981" radius={[6, 6, 0, 0]} barSize={60} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </section>

        <section>
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest">Balancete de Verificação</h3>
            <button 
              onClick={exportTrialBalanceToCSV}
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="text-left py-2 font-bold text-slate-400 uppercase text-[10px]">Código</th>
                    <th className="text-left py-2 font-bold text-slate-400 uppercase text-[10px]">Conta</th>
                    <th className="text-right py-2 font-bold text-slate-400 uppercase text-[10px]">Débito</th>
                    <th className="text-right py-2 font-bold text-slate-400 uppercase text-[10px]">Crédito</th>
                  </tr>
                </thead>
                <tbody>
                  {trialBalance.map(item => (
                    <tr key={item.code} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                      <td className="py-2 font-mono text-indigo-600">{item.code}</td>
                      <td className="py-2 text-slate-700">{item.name}</td>
                      <td className="py-2 text-right font-mono">{item.total_debit > 0 ? formatCurrency(item.total_debit) : '-'}</td>
                      <td className="py-2 text-right font-mono">{item.total_credit > 0 ? formatCurrency(item.total_credit) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={2} className="py-2 px-2">Total</td>
                    <td className="py-2 text-right font-mono">{formatCurrency(trialBalance.reduce((sum, i) => sum + i.total_debit, 0))}</td>
                    <td className="py-2 text-right font-mono">{formatCurrency(trialBalance.reduce((sum, i) => sum + i.total_credit, 0))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </section>

        <section>
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest">Balanço</h3>
            <button 
              onClick={exportBalanceSheetToCSV}
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
          <Card>
            <div className="space-y-6">
              {/* Totais do Balanço */}
              <div className="grid grid-cols-2 gap-4 pb-4 border-b border-slate-100">
                <div className="p-3 bg-slate-50 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Ativo Circulante</p>
                  <p className="text-sm font-bold text-slate-900">{formatCurrency(totalCurrentAssets)}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Ativo Não Circulante</p>
                  <p className="text-sm font-bold text-slate-900">{formatCurrency(totalNonCurrentAssets)}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Passivo Circulante</p>
                  <p className="text-sm font-bold text-slate-900">{formatCurrency(totalCurrentLiabilities)}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Passivo Não Circulante</p>
                  <p className="text-sm font-bold text-slate-900">{formatCurrency(totalNonCurrentLiabilities)}</p>
                </div>
              </div>

              {['Asset', 'Liability', 'Equity'].map(type => (
                <div key={type} className="space-y-2">
                  <p className="text-xs font-bold text-indigo-600 uppercase">{type === 'Asset' ? 'Ativos' : type === 'Liability' ? 'Passivos' : 'Capital Próprio'}</p>
                  {balanceSheet.filter(i => i.type === type).map(item => (
                    <div key={item.code} className="flex justify-between text-sm border-b border-slate-50 pb-1">
                      <span className="text-slate-600">{item.name}</span>
                      <span className="font-mono font-bold text-slate-900">{formatCurrency(Math.abs(item.balance))}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-sm font-bold pt-1">
                    <span>Total {type === 'Asset' ? 'Ativos' : type === 'Liability' ? 'Passivos' : 'Capital Próprio'}</span>
                    <span>{formatCurrency(Math.abs(balanceSheet.filter(i => i.type === type).reduce((sum, i) => sum + i.balance, 0)))}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </section>

        <section>
          <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-3">Visualização de Resultados</h3>
          <Card className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={incomeChartData}
                margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis 
                  dataKey="name" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`}
                />
                <Tooltip 
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="Valor" radius={[6, 6, 0, 0]} barSize={60}>
                  {incomeChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.name === 'Rendimentos' ? '#10b981' : '#f43f5e'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </section>

        <section>
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest">Demonstração de Resultados</h3>
            <button 
              onClick={exportIncomeStatementToCSV}
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
          <Card>
            <div className="space-y-6">
              {/* Resultados Intermédios */}
              <div className="space-y-2 pb-4 border-b border-slate-100">
                <div className="flex justify-between items-center p-3 bg-emerald-50 rounded-2xl">
                  <span className="text-xs font-bold text-emerald-700 uppercase">Lucro Bruto</span>
                  <span className="text-sm font-bold text-emerald-900">{formatCurrency(grossProfit)}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-indigo-50 rounded-2xl">
                  <span className="text-xs font-bold text-indigo-700 uppercase">Resultado Operacional</span>
                  <span className="text-sm font-bold text-indigo-900">{formatCurrency(operatingResult)}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-100 rounded-2xl">
                  <span className="text-xs font-bold text-slate-700 uppercase">Resultado Antes de Impostos</span>
                  <span className="text-sm font-bold text-slate-900">{formatCurrency(resultBeforeTaxes)}</span>
                </div>
              </div>

              {['Revenue', 'Expense'].map(type => (
                <div key={type} className="space-y-2">
                  <div className="flex justify-between items-center">
                    <p className="text-xs font-bold text-indigo-600 uppercase">{type === 'Revenue' ? 'Rendimentos' : 'Gastos'}</p>
                    <span className="text-xs font-bold text-slate-400">
                      Total: {Math.abs(incomeStatement.filter(i => i.type === type).reduce((sum, i) => sum + i.balance, 0)).toLocaleString()} MT
                    </span>
                  </div>
                  {incomeStatement.filter(i => i.type === type).map(item => (
                    <div key={item.code} className="flex justify-between text-sm border-b border-slate-50 pb-1">
                      <span className="text-slate-600">{item.name}</span>
                      <span className="font-mono font-bold text-slate-900">{Math.abs(item.balance).toLocaleString()} MT</span>
                    </div>
                  ))}
                </div>
              ))}
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <div className="flex justify-between text-sm text-slate-500">
                  <span>Total de Rendimentos</span>
                  <span>{totalRevenues.toLocaleString()} MT</span>
                </div>
                <div className="flex justify-between text-sm text-slate-500">
                  <span>Total de Gastos</span>
                  <span>({totalExpenses.toLocaleString()}) MT</span>
                </div>
                <div className="pt-2 flex justify-between items-center border-t border-slate-50">
                  <span className="text-lg font-bold text-slate-900">
                    Resultado Líquido {netResult >= 0 ? '(Lucro)' : '(Prejuízo)'}
                  </span>
                  <span className={`text-lg font-bold ${netResult >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {netResult.toLocaleString()} MT
                  </span>
                </div>
              </div>
            </div>
          </Card>
        </section>
      </div>
    );
  };

  const renderDocuments = () => (
    <div className="space-y-4 pb-20">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-slate-900">Documentos Digitalizados</h2>
        <div className="flex gap-2">
          <label className="cursor-pointer p-2 bg-white border border-slate-200 rounded-xl shadow-sm hover:bg-slate-50 transition-colors flex items-center gap-2 text-xs font-bold text-slate-600">
            <Camera className="w-4 h-4 text-indigo-600" />
            <input type="file" accept="image/*" className="hidden" onChange={handleDocumentUpload} />
          </label>
          <label className="cursor-pointer p-2 bg-white border border-slate-200 rounded-xl shadow-sm hover:bg-slate-50 transition-colors flex items-center gap-2 text-xs font-bold text-slate-600">
            <FileUp className="w-4 h-4 text-indigo-600" />
            <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleDocumentUpload} />
          </label>
        </div>
      </div>
      
      <div className="grid grid-cols-1 gap-4">
        {documents.length === 0 ? (
          <Card className="flex flex-col items-center justify-center py-12 text-slate-400">
            <FileText className="w-12 h-12 mb-2 opacity-20" />
            <p className="text-sm">Nenhum documento encontrado</p>
          </Card>
        ) : (
          documents.map(doc => {
            const isLinked = !!doc.linked_entry_id;
            const linkedEntry = entries.find(e => e.id === doc.linked_entry_id);
            
            return (
              <Card 
                key={doc.id} 
                className={`flex items-center justify-between transition-all ${isLinked ? 'border-l-4 border-l-emerald-500' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${isLinked ? 'bg-emerald-50' : 'bg-indigo-50'}`}>
                    <FileText className={`w-5 h-5 ${isLinked ? 'text-emerald-600' : 'text-indigo-600'}`} />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">{doc.file_name}</p>
                    <div className="flex items-center gap-2">
                      <p className="text-[10px] text-slate-500 uppercase font-bold">
                        {doc.document_type} • {new Date(doc.created_at).toLocaleDateString()}
                      </p>
                      {isLinked && (
                        <div className="flex items-center gap-1">
                          <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-700 text-[8px] font-bold rounded uppercase">Lançado</span>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              if (linkedEntry) {
                                setLedgerSearch(linkedEntry.document_number);
                                setActiveTab('ledger');
                              }
                            }}
                            className="p-1 text-indigo-600 hover:bg-indigo-50 rounded transition-colors flex items-center gap-1"
                            title="Ver no Diário"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span className="text-[8px] font-bold">Ver Lançamento</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedDocument(doc)}
                  className="p-2 text-slate-400 hover:text-indigo-600"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </Card>
            );
          })
        )}
      </div>

      {selectedDocument && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-slate-900">Detalhes do Documento</h3>
              <button onClick={() => setSelectedDocument(null)} className="p-2 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-6">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Arquivo</label>
                <div className="flex justify-between items-center">
                  <p className="text-sm font-bold text-slate-800">{selectedDocument.file_name}</p>
                  {selectedDocument.linked_entry_id && (
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-1 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded-lg uppercase">Vinculado ao Lançamento #{selectedDocument.linked_entry_id}</span>
                      <button 
                        onClick={() => {
                          const linkedEntry = entries.find(e => e.id === selectedDocument.linked_entry_id);
                          if (linkedEntry) {
                            setLedgerSearch(linkedEntry.document_number);
                            setActiveTab('ledger');
                            setSelectedDocument(null);
                          }
                        }}
                        className="p-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-100 transition-colors"
                        title="Ir para o Diário"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {selectedDocument.extracted_text && (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Dados Extraídos (OCR)</label>
                    {(() => {
                      try {
                        const data = JSON.parse(selectedDocument.extracted_text);
                        return (
                          <div className="grid grid-cols-2 gap-4 text-xs">
                            <div>
                              <p className="text-slate-500">Fornecedor</p>
                              <p className="font-bold text-slate-800">{data.supplier}</p>
                            </div>
                            <div>
                              <p className="text-slate-500">Data</p>
                              <p className="font-bold text-slate-800">{data.date}</p>
                            </div>
                            <div>
                              <p className="text-slate-500">Valor</p>
                              <p className="font-bold text-slate-800">{data.amount?.toLocaleString()} MT</p>
                            </div>
                            <div>
                              <p className="text-slate-500">Nº Documento</p>
                              <p className="font-bold text-slate-800">{data.document_number}</p>
                            </div>
                          </div>
                        );
                      } catch (e) {
                        return <p className="text-xs text-slate-500 italic">Dados não disponíveis em formato estruturado.</p>;
                      }
                    })()}
                  </div>

                  <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-100">
                    <label className="block text-[10px] font-bold text-indigo-400 uppercase tracking-widest mb-2">Sugestão de Lançamento PGC-NIRF</label>
                    {(() => {
                      try {
                        const data = JSON.parse(selectedDocument.extracted_text);
                        const suggestion = data.suggested_entry;
                        if (!suggestion) return null;
                        return (
                          <div className="space-y-3">
                            <p className="text-xs font-bold text-indigo-900">{suggestion.description}</p>
                            <div className="space-y-1">
                              {suggestion.transactions.map((t: any, idx: number) => (
                                <div key={idx} className="flex justify-between text-[10px] border-b border-indigo-100/50 pb-1">
                                  <span className="text-indigo-700 font-mono">{t.account_code}</span>
                                  <div className="flex gap-4">
                                    {t.debit > 0 && <span className="text-emerald-600 font-bold">D: {t.debit.toLocaleString()}</span>}
                                    {t.credit > 0 && <span className="text-rose-600 font-bold">C: {t.credit.toLocaleString()}</span>}
                                  </div>
                                </div>
                              ))}
                            </div>
                            <button 
                              onClick={() => {
                                // Map to newEntry and switch tab
                                const mappedTransactions = suggestion.transactions.map((st: any) => {
                                  const account = accounts.find(a => a.code === st.account_code);
                                  return {
                                    account_id: account ? account.id : 0,
                                    sub_account_id: null,
                                    debit: st.debit || 0,
                                    credit: st.credit || 0
                                  };
                                });
                                setNewEntry({
                                  ...newEntry,
                                  date: data.date,
                                  description: data.description,
                                  document_type: data.document_type,
                                  document_number: data.document_number,
                                  transactions: mappedTransactions
                                });
                                setActiveDocumentId(selectedDocument.id);
                                setSelectedDocument(null);
                                setActiveTab('journal');
                              }}
                              className="w-full py-2 bg-indigo-600 text-white rounded-xl font-bold text-[10px] shadow-lg shadow-indigo-100"
                            >
                              Usar este Lançamento no Diário
                            </button>
                          </div>
                        );
                      } catch (e) {
                        return null;
                      }
                    })()}
                  </div>
                </div>
              )}

              <div className="pt-4">
                <button 
                  onClick={() => setSelectedDocument(null)}
                  className="w-full py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-sm"
                >
                  Fechar
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );

  const renderRules = () => (
    <div className="space-y-4 pb-20">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-slate-900">Regras PGC-NIRF</h2>
        <button 
          onClick={() => {
            setEditingRule(null);
            setNewRule({ rule_name: '', description: '', related_accounts: '' });
            setShowAddRuleModal(true);
          }}
          className="p-2 bg-indigo-600 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-lg shadow-indigo-100"
        >
          <Plus className="w-4 h-4" /> Nova Regra
        </button>
      </div>

      <div className="space-y-3">
        {accountingRules.map(rule => (
          <Card key={rule.id} title={rule.rule_name} icon={BookOpen}>
            <div className="flex justify-between items-start mb-2">
              <p className="text-xs text-slate-600 leading-relaxed flex-1">{rule.description}</p>
              <div className="flex gap-2 ml-4">
                <button 
                  onClick={() => {
                    setEditingRule(rule);
                    setNewRule({
                      rule_name: rule.rule_name,
                      description: rule.description,
                      related_accounts: rule.related_accounts.join(', ')
                    });
                    setShowAddRuleModal(true);
                  }}
                  className="p-1.5 text-slate-400 hover:text-indigo-600 transition-colors"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button 
                  onClick={() => handleDeleteRule(rule.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {rule.related_accounts.map((code: string) => (
                <span key={code} className="px-2 py-1 bg-slate-100 text-slate-600 rounded text-[10px] font-bold">
                  {code.trim()}
                </span>
              ))}
            </div>
          </Card>
        ))}
      </div>

      {showAddRuleModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl"
          >
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-slate-900">
                {editingRule ? 'Editar Regra' : 'Nova Regra PGC-NIRF'}
              </h3>
              <button onClick={() => setShowAddRuleModal(false)} className="p-2 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nome da Regra</label>
                <input 
                  type="text" 
                  placeholder="Ex: NCRF 9 - Inventários"
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  value={newRule.rule_name}
                  onChange={e => setNewRule({...newRule, rule_name: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Descrição</label>
                <textarea 
                  placeholder="Explique a aplicação desta regra..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm h-24 resize-none"
                  value={newRule.description}
                  onChange={e => setNewRule({...newRule, description: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Contas Relacionadas (códigos separados por vírgula)</label>
                <input 
                  type="text" 
                  placeholder="Ex: 2, 6.1, 7.1"
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  value={newRule.related_accounts}
                  onChange={e => setNewRule({...newRule, related_accounts: e.target.value})}
                />
                <p className="text-[10px] text-slate-400 mt-1 italic">Use os códigos principais ou específicos do PGC.</p>
              </div>

              <div className="pt-4 flex gap-3">
                <button 
                  onClick={() => setShowAddRuleModal(false)}
                  className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-sm"
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleSaveRule}
                  disabled={!newRule.rule_name || !newRule.description}
                  className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold text-sm shadow-lg shadow-indigo-100 disabled:opacity-50"
                >
                  {editingRule ? 'Atualizar' : 'Criar Regra'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );

  const renderRiskAnalysis = () => (
    <div className="space-y-4 pb-24">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-slate-900">Análise de Risco Financeiro</h2>
        <div className="flex gap-2">
          <button 
            onClick={() => window.open('https://wa.me/258849006460?text=Hello,%20I%20need%20assistance%20with%20the%20accounting%20application.', '_blank')}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-500 text-white rounded-xl text-xs font-bold hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-100"
          >
            <MessageCircle className="w-4 h-4" />
            Suporte WhatsApp
          </button>
        </div>
      </div>

      {!riskData ? (
        <Card className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4">
            <Card className="relative overflow-hidden">
              <div className={`absolute top-0 right-0 w-24 h-24 -mr-8 -mt-8 rounded-full opacity-10 ${
                riskData.riskClassification === 'Low' ? 'bg-emerald-500' : 
                riskData.riskClassification === 'Medium' ? 'bg-amber-500' : 'bg-rose-500'
              }`} />
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Classificação de Risco</span>
                <span className={`text-2xl font-black ${
                  riskData.riskClassification === 'Low' ? 'text-emerald-600' : 
                  riskData.riskClassification === 'Medium' ? 'text-amber-600' : 'text-rose-600'
                }`}>
                  {riskData.riskClassification === 'Low' ? 'BAIXO' : 
                   riskData.riskClassification === 'Medium' ? 'MÉDIO' : 'ALTO'}
                </span>
                <p className="text-[10px] text-slate-500 mt-2">Baseado em WACC e Volatilidade de Mercado</p>
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-4">
              <Card>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">WACC</span>
                  <span className="text-lg font-mono font-black text-slate-900">
                    {(riskData.wacc * 100).toFixed(6)}%
                  </span>
                  <div className="flex items-center gap-1 mt-1">
                    <Percent className="w-3 h-3 text-indigo-500" />
                    <span className="text-[8px] text-slate-500">Precisão 6 casas</span>
                  </div>
                </div>
              </Card>

              <Card>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Volatilidade</span>
                  <span className="text-lg font-mono font-black text-slate-900">
                    {(riskData.volatility * 100).toFixed(4)}%
                  </span>
                  <div className="flex items-center gap-1 mt-1 text-emerald-600">
                    <TrendingUp className="w-3 h-3" />
                    <span className="text-[8px] font-bold">GARCH(1,1)</span>
                  </div>
                </div>
              </Card>
            </div>
          </div>

          <Card title="Modelo CAPM" icon={Activity}>
            <div className="space-y-4">
              <div className="flex justify-between items-end">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Taxa Livre (Rf)</p>
                  <p className="text-sm font-bold text-slate-800">{(riskData.marketData.risk_free_rate * 100).toFixed(2)}%</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Beta (β)</p>
                  <p className="text-sm font-bold text-slate-800">{riskData.riskModel.beta.toFixed(2)}</p>
                </div>
              </div>
              <div className="p-3 bg-indigo-50 rounded-2xl border border-indigo-100">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-indigo-900">Custo de Equity (Re)</span>
                  <span className="text-lg font-black text-indigo-600">{(riskData.costOfEquity * 100).toFixed(4)}%</span>
                </div>
              </div>
            </div>
          </Card>

          <Card title="Estrutura de Capital" icon={PieChart}>
            <div className="space-y-4">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500">Equity (E)</span>
                <span className="font-bold text-slate-800">{riskData.structure.E.toLocaleString()} MT</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500">Dívida (D)</span>
                <span className="font-bold text-slate-800">{riskData.structure.D.toLocaleString()} MT</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
                <div 
                  className="h-full bg-indigo-500" 
                  style={{ width: `${(riskData.structure.E / riskData.structure.V) * 100}%` }} 
                />
                <div 
                  className="h-full bg-rose-400" 
                  style={{ width: `${(riskData.structure.D / riskData.structure.V) * 100}%` }} 
                />
              </div>
              <div className="flex justify-between text-[10px] font-bold uppercase">
                <span className="text-indigo-600">E {((riskData.structure.E / riskData.structure.V) * 100).toFixed(1)}%</span>
                <span className="text-rose-500">D {((riskData.structure.D / riskData.structure.V) * 100).toFixed(1)}%</span>
              </div>
            </div>
          </Card>

          <Card title="Previsão (AI/ML)" icon={Sparkles}>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={riskForecasts}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="forecast_date" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fontSize: 8, fill: '#64748b'}}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fontSize: 8, fill: '#64748b'}}
                    tickFormatter={(val) => `${(val * 100).toFixed(0)}%`}
                  />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', fontSize: '10px' }}
                    formatter={(val: number) => [`${(val * 100).toFixed(2)}%`, 'WACC Previsto']}
                  />
                  <Bar dataKey="predicted_wacc" radius={[4, 4, 0, 0]}>
                    {riskForecasts.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={index === riskForecasts.length - 1 ? '#6366f1' : '#e2e8f0'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </>
      )}
    </div>
  );

  if (loading) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
    </div>
  );

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-8 rounded-3xl shadow-2xl w-full max-w-md"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-xl shadow-indigo-100 mb-4">
              <BookOpen className="text-white w-10 h-10" />
            </div>
            <h1 className="text-2xl font-black text-slate-900">PGC Mozambique</h1>
            <p className="text-slate-500 font-medium">Sistema de Gestão Contabilística</p>
          </div>

          {authMode === 'login' || authMode === 'register' ? (
            <form onSubmit={authMode === 'login' ? handleLogin : handleRegister} className="space-y-4">
              {authMode === 'register' && (
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nome Completo</label>
                  <input 
                    type="text" 
                    required
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    value={authForm.name}
                    onChange={e => setAuthForm({...authForm, name: e.target.value})}
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Email</label>
                <input 
                  type="email" 
                  required
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  value={authForm.email}
                  onChange={e => setAuthForm({...authForm, email: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Palavra-passe</label>
                <input 
                  type="password" 
                  required
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  value={authForm.password}
                  onChange={e => setAuthForm({...authForm, password: e.target.value})}
                />
              </div>

              {authError && (
                <p className="text-xs font-bold text-rose-500 text-center">{authError}</p>
              )}

              <button 
                type="submit"
                className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-[0.98]"
              >
                {authMode === 'login' ? 'Entrar' : 'Registar'}
              </button>

              {authMode === 'login' && (
                <div className="text-center">
                  <button 
                    type="button"
                    onClick={() => setAuthMode('forgot')}
                    className="text-xs font-bold text-slate-400 hover:text-indigo-600"
                  >
                    Esqueceu a palavra-passe?
                  </button>
                </div>
              )}
            </form>
          ) : authMode === 'forgot' ? (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <h2 className="text-lg font-bold text-slate-800 text-center">Recuperar Acesso</h2>
              <p className="text-xs text-slate-500 text-center mb-4">Introduza o seu email de administrador para receber um código OTP.</p>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Email</label>
                <input 
                  type="email" 
                  required
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  value={resetEmail}
                  onChange={e => setResetEmail(e.target.value)}
                />
              </div>
              {authError && (
                <p className="text-xs font-bold text-rose-500 text-center">{authError}</p>
              )}
              <button 
                type="submit"
                className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-[0.98]"
              >
                Enviar Código
              </button>
              <div className="text-center">
                <button 
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className="text-xs font-bold text-indigo-600"
                >
                  Voltar ao Login
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <h2 className="text-lg font-bold text-slate-800 text-center">Redefinir Palavra-passe</h2>
              <p className="text-xs text-slate-500 text-center mb-4">Introduza o código recebido e a sua nova palavra-passe segura.</p>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Código OTP</label>
                <input 
                  type="text" 
                  required
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-center font-mono tracking-widest"
                  value={resetOtp}
                  onChange={e => setResetOtp(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nova Palavra-passe</label>
                <input 
                  type="password" 
                  required
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                />
              </div>
              {authError && (
                <p className="text-xs font-bold text-rose-500 text-center">{authError}</p>
              )}
              <button 
                type="submit"
                className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-[0.98]"
              >
                Redefinir Palavra-passe
              </button>
            </form>
          )}

          {(authMode === 'login' || authMode === 'register') && (
            <div className="mt-6 text-center">
              <button 
                onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                className="text-sm font-bold text-indigo-600 hover:text-indigo-700"
              >
                {authMode === 'login' ? 'Não tem conta? Registe-se' : 'Já tem conta? Entre aqui'}
              </button>
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  if (masterAuthRequired) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-8 rounded-3xl shadow-2xl w-full max-w-md text-center"
        >
          <ShieldAlert className="w-16 h-16 text-rose-500 mx-auto mb-4" />
          <h2 className="text-2xl font-black text-slate-900 mb-2">Verificação de Segurança</h2>
          <p className="text-slate-500 text-sm mb-8">
            A autenticação do Administrador Master expirou (180 dias). 
            Por favor, verifique a sua identidade para continuar.
          </p>

          {!otpSent ? (
            <div className="space-y-4">
              <input 
                type="email" 
                readOnly
                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center font-bold text-slate-600"
                value={masterEmail}
              />
              <button 
                onClick={handleMasterOtpRequest}
                className="w-full py-4 bg-rose-500 text-white rounded-2xl font-bold shadow-lg shadow-rose-100 hover:bg-rose-600 transition-all"
              >
                Enviar Código OTP
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <input 
                type="text" 
                placeholder="Introduza o código de 6 dígitos"
                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center font-mono text-2xl tracking-widest"
                value={otp}
                onChange={e => setOtp(e.target.value)}
                maxLength={6}
              />
              <button 
                onClick={handleMasterVerify}
                className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-bold shadow-lg shadow-emerald-100 hover:bg-emerald-600 transition-all"
              >
                Verificar e Desbloquear
              </button>
              <button 
                onClick={() => setOtpSent(false)}
                className="text-xs font-bold text-slate-400 hover:text-slate-600"
              >
                Reenviar código
              </button>
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 pb-24">
      {/* Header */}
      <header className="bg-white px-6 py-4 flex justify-between items-center sticky top-0 z-50 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-100">
            <BookOpen className="text-white w-6 h-6" />
          </div>
          <div>
            <h1 className="font-bold text-slate-900 leading-tight">PGC Mozambique</h1>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Sistema Contabilístico</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {companies.length > 0 && (
            <select 
              value={selectedCompanyId || ''} 
              onChange={(e) => setSelectedCompanyId(Number(e.target.value))}
              className="text-[10px] font-bold text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-2 py-1 outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {companies.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
          {fiscalYears.length > 0 && (
            <select 
              value={selectedFiscalYearId || ''} 
              onChange={(e) => setSelectedFiscalYearId(Number(e.target.value))}
              className="text-[10px] font-bold text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-2 py-1 outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {fiscalYears.map(fy => (
                <option key={fy.id} value={fy.id}>{fy.year} ({fy.status === 'open' ? 'Aberto' : 'Encerrado'})</option>
              ))}
            </select>
          )}
          <button 
            onClick={startVoiceSearch} 
            className={`p-2 rounded-xl transition-all ${isListening ? 'bg-rose-500 text-white animate-pulse' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'}`}
            title="Pesquisa por Voz"
          >
            {isListening ? <Mic className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
          <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2 text-slate-500">
            {isMenuOpen ? <X /> : <Menu />}
          </button>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 rounded-full border border-slate-100">
            <div className="w-6 h-6 bg-indigo-100 rounded-full flex items-center justify-center">
              <User className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-900 leading-none">{user?.name}</span>
              <span className="text-[8px] text-slate-400 font-bold uppercase tracking-tighter">{user?.role}</span>
            </div>
            <button 
              onClick={() => {
                setToken(null);
                setUser(null);
                localStorage.removeItem('token');
              }}
              className="ml-2 p-1 text-slate-400 hover:text-rose-500 transition-colors"
              title="Sair"
            >
              <LogOut className="w-3 h-3" />
            </button>
          </div>
        </div>
      </header>
      
      {/* Voice Search Status */}
      <AnimatePresence>
        {(isListening || voiceSearchText || isProcessingVoice) && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] w-[90%] max-w-xs"
          >
            <div className="bg-white/90 backdrop-blur-md border border-indigo-100 shadow-2xl rounded-2xl p-4 flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${isListening ? 'bg-rose-500 animate-pulse' : 'bg-indigo-600'}`}>
                {isProcessingVoice ? <Loader2 className="text-white w-5 h-5 animate-spin" /> : <Mic className="text-white w-5 h-5" />}
              </div>
              <div className="flex-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  {isListening ? 'A ouvir...' : isProcessingVoice ? 'A interpretar...' : 'Voz Interpretada'}
                </p>
                <p className="text-xs font-bold text-slate-800 line-clamp-1 italic">
                  "{voiceSearchText || 'Diga algo...'}"
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="px-6 py-6 max-w-lg mx-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'dashboard' && renderDashboard()}
            {activeTab === 'accounts' && renderAccounts()}
            {activeTab === 'journal' && renderJournal()}
            {activeTab === 'ledger' && renderLedger()}
            {activeTab === 'reports' && renderReports()}
            {activeTab === 'documents' && renderDocuments()}
            {activeTab === 'rules' && renderRules()}
            {activeTab === 'risk' && renderRiskAnalysis()}
            {activeTab === 'admin' && renderAdmin()}
          </motion.div>
        </AnimatePresence>

        <AnimatePresence>
          {showAIReviewModal && renderAIReviewModal()}
          {showAddReportModal && renderAddReportModal()}
        </AnimatePresence>
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-lg border-t border-slate-100 px-4 py-3 flex justify-between items-center z-50">
        <NavButton active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={LayoutDashboard} label="Início" />
        <NavButton active={activeTab === 'accounts'} onClick={() => setActiveTab('accounts')} icon={ListTree} label="Contas" />
        <NavButton active={activeTab === 'documents'} onClick={() => setActiveTab('documents')} icon={FileText} label="Docs" />
        <div className="relative -top-8">
          <button 
            onClick={() => setActiveTab('journal')}
            className="w-14 h-14 bg-indigo-600 rounded-full flex items-center justify-center shadow-xl shadow-indigo-200 text-white transform transition-transform active:scale-90"
          >
            <Plus className="w-8 h-8" />
          </button>
        </div>
        <NavButton active={activeTab === 'ledger'} onClick={() => setActiveTab('ledger')} icon={BookText} label="Diário" />
        <NavButton active={activeTab === 'risk'} onClick={() => setActiveTab('risk')} icon={ShieldAlert} label="Risco" />
        {user?.role === 'admin' && (
          <NavButton active={activeTab === 'admin'} onClick={() => setActiveTab('admin')} icon={Settings} label="Admin" />
        )}
        <NavButton active={activeTab === 'reports'} onClick={() => setActiveTab('reports')} icon={PieChart} label="Relatórios" />
      </nav>
    </div>
  );
}

const NavButton = ({ active, onClick, icon: Icon, label }: { active: boolean, onClick: () => void, icon: any, label: string }) => (
  <button 
    onClick={onClick}
    className={`flex flex-col items-center gap-1 transition-colors ${active ? 'text-indigo-600' : 'text-slate-400'}`}
  >
    <Icon className="w-6 h-6" />
    <span className="text-[10px] font-bold uppercase tracking-tighter">{label}</span>
  </button>
);

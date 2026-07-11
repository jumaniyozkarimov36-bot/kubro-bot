import React, { useState, useEffect } from "react";
import { 
  Bot, Settings, Shield, Bell, Users, CheckCircle, XCircle, 
  Clock, Server, ChevronDown, ChevronUp, Save, Eye, RefreshCw, 
  ListTodo, Code2, AlertTriangle, MessageSquareCode, Play, Volume2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

import RegistrationsList from "./components/RegistrationsList";
import BotSimulator from "./components/BotSimulator";
import DashboardCharts from "./components/DashboardCharts";
import PythonCodeViewer from "./components/PythonCodeViewer";

interface Registration {
  id: number;
  telegram_id?: string | number;
  username?: string;
  displayName: string;
  school_type: string;
  school_name: string;
  region: string;
  district: string;
  phone: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  created_at: string;
  source: "telegram" | "simulator";
}

interface BotConfig {
  botToken: string;
  adminChatId: string;
  channelUrl: string;
  isBotRunning: boolean;
}

export default function App() {
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [config, setConfig] = useState<BotConfig>({
    botToken: "",
    adminChatId: "",
    channelUrl: "",
    isBotRunning: true
  });
  const [botStatus, setBotStatus] = useState<"idle" | "polling" | "error" | "unconfigured">("idle");
  const [botError, setBotError] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [adminChatIdInput, setAdminChatIdInput] = useState("");
  const [channelUrlInput, setChannelUrlInput] = useState("");
  const [isBotRunningInput, setIsBotRunningInput] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"registrations" | "charts" | "code">("registrations");

  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const triggerToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  // Fetch all registrations and config data
  const fetchData = async () => {
    try {
      const regRes = await fetch("/api/registrations");
      if (regRes.ok) {
        const regData = await regRes.json();
        if (Array.isArray(regData) && regData.length > 0) {
          localStorage.setItem("kubroschool_backup_registrations", JSON.stringify(regData));
          setRegistrations(regData);
        } else {
          // If server is empty, check if we have client-side backup to restore
          const cached = localStorage.getItem("kubroschool_backup_registrations");
          if (cached) {
            const parsedCached = JSON.parse(cached);
            if (Array.isArray(parsedCached) && parsedCached.length > 0) {
              console.log("Server registration database is empty. Restoring from client-side backup...");
              setRegistrations(parsedCached);
              // POST backup to server to rebuild its database
              await fetch("/api/registrations/sync", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ registrations: parsedCached })
              });
            } else {
              setRegistrations([]);
            }
          } else {
            setRegistrations([]);
          }
        }
      }

      const configRes = await fetch("/api/config");
      if (configRes.ok) {
        const data = await configRes.json();
        setConfig(data.config);
        setBotStatus(data.botStatus);
        setBotError(data.botError);
        setLogs(data.logs || []);
        
        // Only set inputs if they aren't currently being edited (lazy update)
        if (!isConfigOpen) {
          setTokenInput(data.config.botToken);
          setAdminChatIdInput(data.config.adminChatId);
          setChannelUrlInput(data.config.channelUrl);
          setIsBotRunningInput(data.config.isBotRunning);
        }
      }
    } catch (e) {
      console.error("API Fetch Error:", e);
    }
  };

  // Poll data periodically (every 3.5 seconds) to maintain real-time feel
  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3500);
    return () => clearInterval(interval);
  }, [isConfigOpen]);

  // Save Settings
  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botToken: tokenInput,
          adminChatId: adminChatIdInput,
          channelUrl: channelUrlInput,
          isBotRunning: isBotRunningInput,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setConfig(data.config);
        setBotStatus(data.botStatus);
        triggerToast("Bot sozlamalari muvaffaqiyatli saqlandi!");
        setIsConfigOpen(false);
      } else {
        triggerToast("Xatolik yuz berdi. Tekshirib ko'ring.", "error");
      }
    } catch (err) {
      triggerToast("Ulanish xatosi.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  // Update registration status (Approve/Reject)
  const handleUpdateStatus = async (id: number, status: "APPROVED" | "REJECTED" | "PENDING") => {
    try {
      const res = await fetch(`/api/registrations/${id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      if (res.ok) {
        triggerToast(status === "APPROVED" ? "Ariza muvaffaqiyatli tasdiqlandi!" : "Ariza rad etildi.");
        fetchData();
      } else {
        triggerToast("Statusni o'zgartirishda xatolik", "error");
      }
    } catch (err) {
      triggerToast("Ulanish xatosi.", "error");
    }
  };

  // Delete registration
  const handleDeleteRegistration = async (id: number) => {
    if (!confirm("Haqiqatdan ham ushbu arizani o'chirmoqchimisiz?")) return;
    
    try {
      const res = await fetch(`/api/registrations/${id}`, {
        method: "DELETE",
      });

      if (res.ok) {
        triggerToast("Ariza o'chirib tashlandi.");
        fetchData();
      } else {
        triggerToast("O'chirishda xatolik yuz berdi.", "error");
      }
    } catch (err) {
      triggerToast("Ulanish xatosi.", "error");
    }
  };

  // Calculations for KPI Cards
  const totalApps = registrations.length;
  const pendingApps = registrations.filter(r => r.status === "PENDING").length;
  const approvedApps = registrations.filter(r => r.status === "APPROVED").length;
  const rejectedApps = registrations.filter(r => r.status === "REJECTED").length;

  return (
    <div className="min-h-screen bg-[#f5f5f0] text-[#2c2c2c] font-sans antialiased selection:bg-[#5a5a40]/20">
      {/* Dynamic Toast Notifications */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-5 py-3.5 rounded-full shadow-xl border text-sm font-semibold ${
              toast.type === "success" 
                ? "bg-[#5a5a40] border-[#4a4a34] text-white"
                : "bg-[#9c524c] border-[#7d413b] text-white"
            }`}
          >
            <CheckCircle className="h-4.5 w-4.5 text-white" />
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        
        {/* Navigation Header */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white border border-[#e5e5df] rounded-3xl p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-[#5a5a40] rounded-2xl shadow-sm text-white flex items-center justify-center shrink-0">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-serif font-bold italic text-[#1a1a1a] tracking-tight">Kubro School</h1>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[#f5f5f0] border border-[#d1d1c1] text-[#5a5a40] font-bold">v1.1</span>
              </div>
              <p className="text-[#5a5a40] text-xs sm:text-sm font-medium mt-0.5">Telegram bot boshqaruv va moderatsiya markazi</p>
            </div>
          </div>

          {/* Telemetry Status Grid */}
          <div className="flex flex-wrap items-center gap-3">
            {/* 24/7 Watchdog badge */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#4e6e50]/10 border border-[#4e6e50]/30 text-[#4e6e50] rounded-full text-[10px] font-bold uppercase tracking-wider">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4e6e50] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#4e6e50]"></span>
              </span>
              <span>24/7 Uzluksiz Polling</span>
            </div>

            {/* Status indicators */}
            <div className="flex items-center gap-2.5 px-3.5 py-1.8 rounded-full bg-[#f9f9f5] border border-[#ecece8] text-xs">
              <span className={`h-2 w-2 rounded-full ${
                botStatus === "polling" 
                  ? "bg-emerald-600 animate-pulse"
                  : botStatus === "error"
                    ? "bg-[#9c524c]"
                    : "bg-amber-600"
              }`} />
              <span className="text-[#2c2c2c] font-bold uppercase tracking-wider text-[10px]">
                {botStatus === "polling" 
                  ? "BOT 24/7 FAOL"
                  : botStatus === "error"
                    ? "Tizim xatosi"
                    : "Faol emas"}
              </span>
            </div>

            {/* Toggle Configuration Button */}
            <button
              onClick={() => setIsConfigOpen(!isConfigOpen)}
              className="flex items-center gap-2 px-5 py-2 bg-white hover:bg-[#f9f9f5] active:scale-[0.98] text-[#5a5a40] text-xs font-semibold rounded-full border border-[#5a5a40] shadow-sm transition cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              <span>Sozlamalar</span>
              {isConfigOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </header>

        {/* Configuration Drawer */}
        <AnimatePresence>
          {isConfigOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-white border border-[#e5e5df] rounded-3xl p-6 shadow-md space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-[#e5e5df]">
                  <Shield className="h-4.5 w-4.5 text-[#5a5a40]" />
                  <h3 className="text-[#1a1a1a] font-serif font-bold text-base">Bot va Aloqa Sozlamalari</h3>
                </div>

                <form onSubmit={handleSaveConfig} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                  {/* Bot Token input */}
                  <div className="space-y-1.5">
                    <label className="text-[#5a5a40] text-[10px] font-bold tracking-wider uppercase block">Telegram Bot Tokeni:</label>
                    <input
                      type="password"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="8903255554:AAHwiRKBG..."
                      className="w-full bg-white border border-[#e5e5df] text-[#2c2c2c] rounded-2xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#5a5a40] focus:ring-1 focus:ring-[#5a5a40] transition font-mono"
                    />
                  </div>

                  {/* Admin Chat ID */}
                  <div className="space-y-1.5">
                    <label className="text-[#5a5a40] text-[10px] font-bold tracking-wider uppercase block">Admin Chat ID (Moderatsiya):</label>
                    <input
                      type="text"
                      value={adminChatIdInput}
                      onChange={(e) => setAdminChatIdInput(e.target.value)}
                      placeholder="Foydalanuvchi yoki guruh ID"
                      className="w-full bg-white border border-[#e5e5df] text-[#2c2c2c] rounded-2xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#5a5a40] focus:ring-1 focus:ring-[#5a5a40] transition font-mono"
                    />
                  </div>

                  {/* Channel ID */}
                  <div className="space-y-1.5">
                    <label className="text-[#5a5a40] text-[10px] font-bold tracking-wider uppercase block">Arxiv Kanal URL (Kanalga yuborish):</label>
                    <input
                      type="text"
                      value={channelUrlInput}
                      onChange={(e) => setChannelUrlInput(e.target.value)}
                      placeholder="https://t.me/KubroSchool"
                      className="w-full bg-white border border-[#e5e5df] text-[#2c2c2c] rounded-2xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#5a5a40] focus:ring-1 focus:ring-[#5a5a40] transition font-mono"
                    />
                  </div>

                  {/* Buttons */}
                  <div className="flex gap-2">
                    <div className="flex-1 flex items-center justify-between px-3.5 py-2.5 bg-[#f9f9f5] border border-[#e5e5df] rounded-2xl">
                      <span className="text-[#5a5a40] text-[10px] font-bold tracking-wider uppercase">Faol:</span>
                      <input
                        type="checkbox"
                        checked={isBotRunningInput}
                        onChange={(e) => setIsBotRunningInput(e.target.checked)}
                        className="h-4.5 w-4.5 text-[#5a5a40] border-[#e5e5df] rounded bg-white focus:ring-0 cursor-pointer"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-5 py-2.5 bg-[#5a5a40] hover:bg-[#6b6b52] active:scale-[0.98] disabled:opacity-50 text-white text-xs font-semibold rounded-full shadow-md transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Save className="h-4 w-4" />
                      <span>{isSaving ? "Saqlanmoqda..." : "Saqlash"}</span>
                    </button>
                  </div>
                </form>

                {botError && (
                  <div className="p-3 bg-[#9c524c]/10 border border-[#9c524c]/30 text-[#9c524c] rounded-2xl text-xs flex items-center gap-2">
                    <AlertTriangle className="h-4.5 w-4.5 text-[#9c524c] shrink-0" />
                    <span><b>Telegram Xatosi:</b> {botError}</span>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Analytics Key Metrics (4 cards) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total */}
          <div className="bg-white border border-[#e5e5df] p-5 rounded-3xl flex items-center justify-between hover:border-[#d1d1c1] transition shadow-sm">
            <div className="space-y-1">
              <span className="text-[#5a5a40]/80 text-[10px] font-bold uppercase tracking-widest block">Jami arizalar</span>
              <span className="text-2xl sm:text-3xl font-serif font-bold text-[#1a1a1a] block">{totalApps}</span>
            </div>
            <div className="h-11 w-11 bg-[#f5f5f0] border border-[#ecece8] text-[#5a5a40] rounded-full flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </div>

          {/* Card 2: Pending */}
          <div className="bg-white border border-[#e5e5df] p-5 rounded-3xl flex items-center justify-between hover:border-[#d1d1c1] transition shadow-sm">
            <div className="space-y-1">
              <span className="text-[#b8860b]/80 text-[10px] font-bold uppercase tracking-widest block">Kutilmoqda</span>
              <span className="text-2xl sm:text-3xl font-serif font-bold text-[#b8860b] block">{pendingApps}</span>
            </div>
            <div className="h-11 w-11 bg-[#fcf9f2] border border-[#f5eeda] text-[#b8860b] rounded-full flex items-center justify-center">
              <Clock className="h-5 w-5 animate-pulse" />
            </div>
          </div>

          {/* Card 3: Approved */}
          <div className="bg-white border border-[#e5e5df] p-5 rounded-3xl flex items-center justify-between hover:border-[#d1d1c1] transition shadow-sm">
            <div className="space-y-1">
              <span className="text-[#4e6e50]/80 text-[10px] font-bold uppercase tracking-widest block">Tasdiqlangan</span>
              <span className="text-2xl sm:text-3xl font-serif font-bold text-[#4e6e50] block">{approvedApps}</span>
            </div>
            <div className="h-11 w-11 bg-[#f2f6f3] border border-[#e2ece5] text-[#4e6e50] rounded-full flex items-center justify-center">
              <CheckCircle className="h-5 w-5" />
            </div>
          </div>

          {/* Card 4: Rejected */}
          <div className="bg-white border border-[#e5e5df] p-5 rounded-3xl flex items-center justify-between hover:border-[#d1d1c1] transition shadow-sm">
            <div className="space-y-1">
              <span className="text-[#9c524c]/80 text-[10px] font-bold uppercase tracking-widest block">Rad etilgan</span>
              <span className="text-2xl sm:text-3xl font-serif font-bold text-[#9c524c] block">{rejectedApps}</span>
            </div>
            <div className="h-11 w-11 bg-[#fbf3f2] border border-[#f6e5e4] text-[#9c524c] rounded-full flex items-center justify-center">
              <XCircle className="h-5 w-5" />
            </div>
          </div>
        </div>

        {/* Primary Screen Grid split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Column - left (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Tab controls */}
            <div className="flex border border-[#e5e5df] gap-1.5 p-1.5 bg-[#ecece8]/60 rounded-2xl max-w-fit shadow-inner">
              <button
                onClick={() => setActiveTab("registrations")}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  activeTab === "registrations"
                    ? "bg-[#5a5a40] text-white shadow-md font-bold"
                    : "text-[#5a5a40] hover:text-[#1a1a1a] hover:bg-white/40"
                }`}
              >
                <ListTodo className="h-4 w-4" />
                <span>Arizalar Ro'yxati</span>
              </button>

              <button
                onClick={() => setActiveTab("charts")}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  activeTab === "charts"
                    ? "bg-[#5a5a40] text-white shadow-md font-bold"
                    : "text-[#5a5a40] hover:text-[#1a1a1a] hover:bg-white/40"
                }`}
              >
                <Server className="h-4 w-4" />
                <span>Analytics Grafiklar</span>
              </button>

              <button
                onClick={() => setActiveTab("code")}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  activeTab === "code"
                    ? "bg-[#5a5a40] text-white shadow-md font-bold"
                    : "text-[#5a5a40] hover:text-[#1a1a1a] hover:bg-white/40"
                }`}
              >
                <Code2 className="h-4 w-4" />
                <span>Python Bot Kodu</span>
              </button>
            </div>

            {/* Tab Content Rendering */}
            <div className="transition duration-150">
              {activeTab === "registrations" && (
                <RegistrationsList 
                  data={registrations}
                  onUpdateStatus={handleUpdateStatus}
                  onDelete={handleDeleteRegistration}
                />
              )}

              {activeTab === "charts" && (
                <DashboardCharts data={registrations} />
              )}

              {activeTab === "code" && (
                <PythonCodeViewer />
              )}
            </div>
          </div>

          {/* Sidebar / Simulator / Console - right (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            {/* 1. Bot Simulator */}
            <BotSimulator onRegistrationComplete={fetchData} />

            {/* 2. Live Bot Logs Stream console */}
            <div className="bg-white border border-[#e5e5df] rounded-3xl p-6 flex flex-col shadow-sm">
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#e5e5df]">
                <div className="flex items-center gap-2">
                  <MessageSquareCode className="h-4.5 w-4.5 text-[#5a5a40]" />
                  <h4 className="text-[#1a1a1a] font-serif font-bold text-base">Bot Console Loglari</h4>
                </div>
                <button
                  onClick={() => {
                    setLogs([]);
                    triggerToast("Console loglari tozalandi.");
                  }}
                  className="text-[10px] text-[#5a5a40]/70 hover:text-[#5a5a40] font-bold tracking-wider font-mono uppercase underline"
                >
                  tozalash
                </button>
              </div>

              {/* Terminal screen block */}
              <div className="h-40 bg-[#f9f9f5] rounded-2xl p-4 font-mono text-[11px] leading-relaxed text-[#2c2c2c] overflow-y-auto space-y-2 border border-[#e5e5df]">
                {logs.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-[#5a5a40]/40 text-[10px]">
                    Tizim xabarlari mavjud emas
                  </div>
                ) : (
                  logs.map((log, index) => {
                    let color = "text-[#2c2c2c]";
                    if (log.includes("xato") || log.includes("Error") || log.includes("Xatolik")) color = "text-[#9c524c] font-semibold";
                    if (log.includes("tasdiq") || log.includes("polling") || log.includes("ishga tushirildi")) color = "text-[#4e6e50] font-semibold";
                    if (log.includes("Yangi xabar")) color = "text-[#5a5a40] font-semibold";
                    
                    return (
                      <div key={index} className={`${color} break-all`}>
                        {log}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
        
      </div>
    </div>
  );
}

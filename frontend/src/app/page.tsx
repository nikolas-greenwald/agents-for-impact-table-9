'use client';

import React, { useEffect, useState } from 'react';
import AppSidebar, { HistoryEntry } from '@/components/AppSidebar';
import HomeChat from '@/components/HomeChat';
import MultiStepIntake from '@/components/MultiStepIntake';
import StatusView from '@/components/StatusView';
import TriageWorkspace from '@/components/TriageWorkspace';
import { buildMockBrief, checkBackendHealth, sendChatToAgent } from '@/lib/api';
import { ChatMessage, IntakePayload, StructuredBrief } from '@/lib/types';
import { Bot, FileText } from 'lucide-react';
import HopscotchLogo from '@/components/HopscotchLogo';

const DEFAULT_INTAKE: IntakePayload = {
  state_code: 'MS',
  referral_date: '2026-12-08',
  child_age_months: 22,
  concern_domain: 'Social-Communication / Autism Screen',
  home_address: '400 W Park Ave, Greenwood, MS 38930',
  home_tract_geoid: '28083950200',
  income_fpl_band: '<100% FPL',
  has_vehicle: false,
  public_transit_ok: true,
  tele_eval_ok: true,
  requires_bilingual: true,
  requires_medicaid: true,
  part_c_only: true,
  source_provider_id: 'SYN-PROV-MS-003',
  transmission_channel: 'ehr_electronic_portal',
};

const STORAGE_KEY = 'first_milestones_history_v1';

export default function HomePage() {
  const [view, setView] = useState<'home' | 'intake' | 'case' | 'status'>('home');
  const [lang, setLang] = useState<'en' | 'es'>('en');
  const [intake, setIntake] = useState<IntakePayload>(DEFAULT_INTAKE);
  const [brief, setBrief] = useState<StructuredBrief>(() => buildMockBrief(DEFAULT_INTAKE, false));
  const [homeMessages, setHomeMessages] = useState<ChatMessage[]>([]);
  const [caseMessages, setCaseMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [activeId, setActiveId] = useState<string | undefined>(undefined);
  const [apiSource, setApiSource] = useState<'live_adk' | 'mock_fallback'>('mock_fallback');
  const [backendHealthy, setBackendHealthy] = useState(false);
  const [sessionId, setSessionId] = useState('ms-session-default');

  useEffect(() => {
    setSessionId(`ms-session-${Math.random().toString(36).slice(2, 8)}`);
    checkBackendHealth().then(setBackendHealthy);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setHistory(JSON.parse(saved));
    } catch {
      // ignore storage errors
    }
  }, []);

  function pushHistory(entry: HistoryEntry) {
    setHistory((prev) => {
      const next = [entry, ...prev.filter((p) => p.id !== entry.id)].slice(0, 20);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function handleHomeMessagesChange(msgs: ChatMessage[]) {
    setHomeMessages(msgs);
    if (msgs.length > 0) {
      const firstUser = msgs.find((m) => m.role === 'user')?.markdown ?? 'ADK Chat';
      setActiveId(sessionId);
      pushHistory({
        id: sessionId,
        title: firstUser.slice(0, 42),
        subtitle: `${msgs.length} messages`,
        timestamp: new Date().toLocaleTimeString(),
        kind: 'chat',
        messages: msgs,
      });
    }
  }

  function handleNewChat() {
    const nextId = `ms-session-${Math.random().toString(36).slice(2, 8)}`;
    setHomeMessages([]);
    setSessionId(nextId);
    setActiveId(undefined);
    setView('home');
  }

  async function handleIntakeSubmit(payload: IntakePayload) {
    setIntake(payload);
    const prompt = `New MS referral: tract ${payload.home_tract_geoid}, age ${payload.child_age_months}m, concern "${payload.concern_domain}", ${
      payload.requires_medicaid ? 'Medicaid' : 'Non-Medicaid'
    }, ${payload.requires_bilingual ? 'Spanish bilingual needed' : 'English'}, ${
      payload.has_vehicle ? 'has vehicle' : 'zero-vehicle household'
    }, channel ${payload.transmission_channel}. Find a <=45-day pathway.`;

    try {
      const res = await sendChatToAgent(sessionId, prompt, payload, false);
      const msgs: ChatMessage[] = [
        { id: 'u-1', role: 'user', markdown: prompt, timestamp: new Date().toLocaleTimeString() },
        { id: 'a-1', role: 'assistant', markdown: res.assistant_markdown, timestamp: new Date().toLocaleTimeString() },
      ];
      const caseId = `case-${Date.now()}`;
      setApiSource(res.source);
      if (res.structured_brief) {
        setBrief(res.structured_brief);
      }
      setCaseMessages(msgs);
      setActiveId(caseId);
      pushHistory({
        id: caseId,
        title: `Tract ${payload.home_tract_geoid} · ${payload.child_age_months}m`,
        subtitle: `${res.structured_brief?.recommended_pathway?.total_days || '—'}d route · ${payload.concern_domain}`,
        timestamp: new Date().toLocaleTimeString(),
        kind: 'case',
        intake: payload,
        brief: res.structured_brief || brief,
        messages: msgs,
      });
      setView('case');
    } catch (err: any) {
      const msgs: ChatMessage[] = [
        { id: 'u-1', role: 'user', markdown: prompt, timestamp: new Date().toLocaleTimeString() },
        {
          id: 'err-1',
          role: 'assistant',
          markdown: `⚠️ **Unable to reach Google ADK Agent Server.**\n\n\`${err?.message || 'Connection failed'}\`\n\nPlease ensure \`python3 server.py\` is running on \`http://localhost:8080\`.`,
          timestamp: new Date().toLocaleTimeString(),
        },
      ];
      setCaseMessages(msgs);
      setView('case');
    }
  }

  function handleSelectHistory(entry: HistoryEntry) {
    setActiveId(entry.id);
    if (entry.kind === 'case' && entry.intake && entry.brief) {
      setIntake(entry.intake);
      setBrief(entry.brief);
      setCaseMessages(entry.messages);
      setView('case');
    } else {
      setHomeMessages(entry.messages);
      setView('home');
    }
  }

  function handleToggleArchive(id: string) {
    setHistory((prev) => {
      const next = prev.map((h) => (h.id === id ? { ...h, archived: !h.archived } : h));
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function handleDeleteHistory(id: string) {
    setHistory((prev) => {
      const next = prev.filter((h) => h.id !== id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (activeId === id) {
      setActiveId(undefined);
      if (view === 'home') setHomeMessages([]);
      if (view === 'case') setView('intake');
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-100 text-slate-900">
      <header className="sticky top-0 z-30 backdrop-blur-md bg-slate-950/95 text-white px-4 sm:px-6 py-2.5 border-b border-slate-800 flex flex-col gap-3 md:grid md:grid-cols-3 md:items-center shadow-sm">
        <div className="flex items-center gap-2.5 md:justify-self-start">
          <HopscotchLogo className="w-8 h-8 shrink-0 shadow-inner" />
          <div className="leading-tight">
            <h1 className="text-base font-bold tracking-tight sm:text-lg flex items-baseline gap-1">
              <span className="text-white">hopscotch</span>
              <span className="text-[#FF6B54]">health</span>
            </h1>
            <p className="text-[10.5px] text-slate-300 font-medium hidden sm:block">
              {lang === 'es' ? 'Enrutamiento pediátrico rápido' : 'Fast pediatric care routing'}
            </p>
          </div>
        </div>

        <nav
          aria-label="Workspace views"
          className="grid w-full grid-cols-2 gap-1 rounded-2xl border border-slate-800 bg-slate-900 p-1 sm:w-auto md:justify-self-center"
        >
          <button
            type="button"
            aria-current={view === 'home' ? 'page' : undefined}
            onClick={() => setView('home')}
            className={`inline-flex items-center min-h-10 justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition cursor-pointer ${
              view === 'home' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Bot className="size-4 shrink-0" /> {lang === 'es' ? 'Asistente IA' : 'AI Assistant'}
          </button>
          <button
            type="button"
            aria-current={view !== 'home' ? 'page' : undefined}
            onClick={() => setView(caseMessages.length > 0 ? 'case' : 'intake')}
            className={`inline-flex items-center min-h-10 justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition cursor-pointer ${
              view !== 'home' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <FileText className="size-4 shrink-0" /> {lang === 'es' ? 'Triaje de Casos' : 'Case Triage'}
          </button>
        </nav>

        <div className="hidden flex-wrap items-center gap-2 md:flex md:justify-self-end">
          <div className="inline-flex items-center rounded-full border border-slate-700 bg-slate-900 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2 py-0.5 rounded-full transition cursor-pointer ${
                lang === 'en' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('es')}
              className={`px-2 py-0.5 rounded-full transition cursor-pointer ${
                lang === 'es' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              ES
            </button>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">
            {lang === 'es' ? '100% Datos [Sintéticos]' : '100% [Synthetic] Providers & Logs'}
          </span>
          <button
            type="button"
            onClick={() => setView('status')}
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1 rounded-full border transition cursor-pointer ${
              view === 'status'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : backendHealthy
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${backendHealthy ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'}`} />
            {backendHealthy ? 'All Systems Operational' : 'System Status'}
          </button>
        </div>
      </header>

      {/* PERSISTENT SIDEBAR + MAIN CONTENT */}
      <div className="flex flex-col lg:flex-row w-full">
        <AppSidebar
          mode={view === 'home' ? 'chat' : 'case'}
          lang={lang}
          history={history}
          activeId={activeId}
          onSelectHistory={handleSelectHistory}
          onNewChat={handleNewChat}
          onOpenIntake={() => setView('intake')}
          onToggleArchive={handleToggleArchive}
          onDeleteHistory={handleDeleteHistory}
        />

        <div className="flex-1 min-w-0">
          {view === 'home' && (
            <HomeChat
              lang={lang}
              messages={homeMessages}
              onMessagesChange={handleHomeMessagesChange}
              onOpenIntake={() => setView('intake')}
              sessionId={sessionId}
              defaultIntake={intake}
              apiSource={apiSource}
              onSourceChange={setApiSource}
            />
          )}

          {view === 'intake' && (
            <MultiStepIntake
              lang={lang}
              initialValue={intake}
              onSubmit={handleIntakeSubmit}
            />
          )}

          {view === 'case' && (
            <TriageWorkspace
              key={activeId || sessionId}
              lang={lang}
              intake={intake}
              onUpdateIntake={setIntake}
              initialBrief={brief}
              initialMessages={caseMessages}
              sessionId={sessionId}
              apiSource={apiSource}
            />
          )}

          {view === 'status' && <StatusView onBack={() => setView('home')} />}
        </div>
      </div>
    </div>
  );
}

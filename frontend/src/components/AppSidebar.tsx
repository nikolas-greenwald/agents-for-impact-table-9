'use client';

import React from 'react';
import { ChatMessage, IntakePayload, StructuredBrief } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Bot, ClipboardPlus, History, Plus } from 'lucide-react';

export interface HistoryEntry {
  id: string;
  title: string;
  subtitle: string;
  timestamp: string;
  kind: 'chat' | 'case';
  intake?: IntakePayload;
  brief?: StructuredBrief;
  messages: ChatMessage[];
}

export default function AppSidebar({
  mode,
  history,
  activeId,
  onSelectHistory,
  onNewChat,
  onOpenIntake,
}: {
  mode: 'chat' | 'case';
  history: HistoryEntry[];
  activeId?: string;
  onSelectHistory: (entry: HistoryEntry) => void;
  onNewChat: () => void;
  onOpenIntake: () => void;
}) {
  const chatHistory = history.filter((h) => h.kind === 'chat');
  const caseHistory = history.filter((h) => h.kind === 'case');

  return (
    <aside className="w-full lg:w-72 shrink-0 bg-white border-b lg:border-b-0 lg:border-r-2 border-slate-300 shadow-[2px_0_8px_rgba(15,23,42,0.04)] flex flex-col p-4 gap-5 lg:h-[calc(100vh-61px)] overflow-y-auto">
      {/* Section 1: AI Assistant Chats (only when mode === 'chat') */}
      {mode === 'chat' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <Bot className="w-3.5 h-3.5 text-blue-600" /> AI Assistant
            </div>
            <Button type="button" size="sm" variant="outline" onClick={onNewChat} className="h-7 text-xs rounded-lg border-slate-300">
              <Plus className="w-3.5 h-3.5 mr-1" /> New Chat
            </Button>
          </div>
          <div className="space-y-2">
            {chatHistory.length === 0 ? (
              <div className="text-xs text-slate-400 p-3 rounded-xl border border-dashed border-slate-300 text-center">
                No AI chats yet
              </div>
            ) : (
              chatHistory.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onSelectHistory(h)}
                  className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                    activeId === h.id
                      ? 'border-slate-900 bg-slate-50 ring-2 ring-slate-900/10 shadow-xs'
                      : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 truncate">{h.title}</div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">{h.subtitle}</div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Section 2: Case Triage History (only when mode === 'case') */}
      {mode === 'case' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <History className="w-3.5 h-3.5 text-emerald-600" /> Case Triage
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onOpenIntake}
              className="h-7 text-xs rounded-lg border-slate-300 text-slate-800 hover:bg-slate-100"
            >
              <ClipboardPlus className="w-3.5 h-3.5 mr-1" /> New Intake
            </Button>
          </div>
          <div className="space-y-2">
            {caseHistory.length === 0 ? (
              <div className="text-xs text-slate-400 p-3 rounded-xl border border-dashed border-slate-300 text-center">
                No referral cases yet
              </div>
            ) : (
              caseHistory.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onSelectHistory(h)}
                  className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                    activeId === h.id
                      ? 'border-slate-900 bg-slate-50 ring-2 ring-slate-900/10 shadow-xs'
                      : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">{h.title}</span>
                    <Badge variant="outline" className="text-[10px] border-slate-300 shrink-0">
                      Case
                    </Badge>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">{h.subtitle}</div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
}

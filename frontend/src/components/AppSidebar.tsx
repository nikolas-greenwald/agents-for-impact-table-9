'use client';

import React, { useState } from 'react';
import { ChatMessage, IntakePayload, StructuredBrief } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Archive, ArchiveRestore, Bot, ClipboardPlus, History, Plus, Trash2 } from 'lucide-react';

export interface HistoryEntry {
  id: string;
  title: string;
  subtitle: string;
  timestamp: string;
  kind: 'chat' | 'case';
  archived?: boolean;
  intake?: IntakePayload;
  brief?: StructuredBrief;
  messages: ChatMessage[];
}

export default function AppSidebar({
  mode,
  lang = 'en',
  history,
  activeId,
  onSelectHistory,
  onNewChat,
  onOpenIntake,
  onToggleArchive,
  onDeleteHistory,
}: {
  mode: 'chat' | 'case';
  lang?: 'en' | 'es';
  history: HistoryEntry[];
  activeId?: string;
  onSelectHistory: (entry: HistoryEntry) => void;
  onNewChat: () => void;
  onOpenIntake: () => void;
  onToggleArchive: (id: string) => void;
  onDeleteHistory: (id: string) => void;
}) {
  const [showArchived, setShowArchived] = useState(false);

  const items = history.filter((h) => (mode === 'chat' ? h.kind === 'chat' : h.kind === 'case'));
  const activeItems = items.filter((h) => !h.archived);
  const archivedItems = items.filter((h) => h.archived);

  function renderCard(h: HistoryEntry) {
    const isSel = activeId === h.id;
    return (
      <div
        key={h.id}
        onClick={() => onSelectHistory(h)}
        className={`group w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
          isSel
            ? 'border-slate-900 bg-slate-50 ring-2 ring-slate-900/10 shadow-xs'
            : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/70'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-xs font-bold text-slate-900 truncate">{h.title}</span>
          <div className="flex items-center gap-1 shrink-0">
            {h.kind === 'case' && (
              <Badge variant="outline" className="text-[10px] border-slate-300">
                Case
              </Badge>
            )}
            <button
              type="button"
              title={h.archived ? 'Unarchive' : 'Archive'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleArchive(h.id);
              }}
              className="p-1 rounded-md text-slate-400 hover:text-amber-700 hover:bg-amber-50 transition cursor-pointer"
            >
              {h.archived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              title="Delete"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteHistory(h.id);
              }}
              className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="text-[11px] text-slate-500 truncate mt-0.5">{h.subtitle}</div>
      </div>
    );
  }

  return (
    <aside className="w-full lg:w-72 shrink-0 bg-white border-b lg:border-b-0 lg:border-r-2 border-slate-300 shadow-[2px_0_8px_rgba(15,23,42,0.04)] flex flex-col p-4 gap-4 lg:h-[calc(100vh-61px)] overflow-y-auto">
      <div className="space-y-3 flex-1">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
            {mode === 'chat' ? (
              <>
                <Bot className="w-3.5 h-3.5 text-blue-600" /> {lang === 'es' ? 'Asistente IA' : 'AI Assistant'}
              </>
            ) : (
              <>
                <History className="w-3.5 h-3.5 text-emerald-600" /> {lang === 'es' ? 'Triaje de Casos' : 'Case Triage'}
              </>
            )}
          </div>
          {mode === 'chat' ? (
            <Button type="button" size="sm" variant="outline" onClick={onNewChat} className="h-7 text-xs rounded-lg border-slate-300">
              <Plus className="w-3.5 h-3.5 mr-1" /> {lang === 'es' ? 'Nuevo Chat' : 'New Chat'}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onOpenIntake}
              className="h-7 text-xs rounded-lg border-slate-300 text-slate-800 hover:bg-slate-100"
            >
              <ClipboardPlus className="w-3.5 h-3.5 mr-1" /> {lang === 'es' ? 'Nuevo Caso' : 'New Intake'}
            </Button>
          )}
        </div>

        <div className="space-y-2">
          {activeItems.length === 0 ? (
            <div className="text-xs text-slate-400 p-3 rounded-xl border border-dashed border-slate-300 text-center">
              {mode === 'chat' ? 'No AI chats yet' : 'No referral cases yet'}
            </div>
          ) : (
            activeItems.map(renderCard)
          )}
        </div>
      </div>

      {archivedItems.length > 0 && (
        <div className="pt-3 border-t border-slate-200 space-y-2">
          <button
            type="button"
            onClick={() => setShowArchived(!showArchived)}
            className="w-full flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Archive className="w-3.5 h-3.5" /> Archived ({archivedItems.length})
            </span>
            <span>{showArchived ? 'Hide' : 'Show'}</span>
          </button>
          {showArchived && <div className="space-y-2">{archivedItems.map(renderCard)}</div>}
        </div>
      )}
    </aside>
  );
}

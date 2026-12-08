'use client';

import React, { useState } from 'react';
import { ChatMessage, IntakePayload } from '@/lib/types';
import { sendChatToAgent } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import ChatMarkdown from '@/components/ChatMarkdown';
import HopscotchLogo from '@/components/HopscotchLogo';
import { Bot, ClipboardPlus, Send, User } from 'lucide-react';

export default function HomeChat({
  lang = 'en',
  messages,
  onMessagesChange,
  onOpenIntake,
  sessionId,
  defaultIntake,
  apiSource,
  onSourceChange,
}: {
  lang?: 'en' | 'es';
  messages: ChatMessage[];
  onMessagesChange: (msgs: ChatMessage[]) => void;
  onOpenIntake: () => void;
  sessionId: string;
  defaultIntake: IntakePayload;
  apiSource: 'live_adk' | 'mock_fallback';
  onSourceChange: (src: 'live_adk' | 'mock_fallback') => void;
}) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSend(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;
    if (!textOverride) setInput('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      markdown: text,
      timestamp: new Date().toLocaleTimeString(),
    };
    const nextMsgs = [...messages, userMsg];
    onMessagesChange(nextMsgs);
    setLoading(true);

    try {
      const res = await sendChatToAgent(sessionId, text, defaultIntake, text.toLowerCase().includes('simulate'));
      onSourceChange(res.source);

      const agentMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        markdown: res.assistant_markdown,
        timestamp: new Date().toLocaleTimeString(),
      };
      onMessagesChange([...nextMsgs, agentMsg]);
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        markdown: `⚠️ **Unable to reach Google ADK Agent Server.**\n\n\`${err?.message || 'Connection refused or request timed out.'}\`\n\nPlease ensure \`python3 server.py\` is running on \`http://localhost:8080\` (or check your \`NEXT_PUBLIC_API_BASE_URL\` configuration).`,
        timestamp: new Date().toLocaleTimeString(),
      };
      onMessagesChange([...nextMsgs, errorMsg]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-61px)] bg-slate-50/60 overflow-hidden w-full">
      <div className="flex-1 overflow-y-auto px-4 sm:px-10 py-6 space-y-4 max-w-4xl w-full mx-auto">
        {messages.length === 0 ? (
          <div className="py-10 space-y-6">
            <div className="text-center space-y-2">
              <HopscotchLogo className="w-12 h-12 mx-auto shadow-sm" />
              <h2 className="text-2xl font-bold text-slate-900">
                {lang === 'es' ? 'Asistente ADK de Hopscotch Health' : 'Hopscotch Health ADK Assistant'}
              </h2>
              <p className="text-sm text-slate-500 max-w-xl mx-auto">
                {lang === 'es'
                  ? 'Inicie una referencia guiada para un niño hoy o consulte sobre cuellos de botella de IDEA Parte C en Mississippi (MS).'
                  : "Start a guided referral intake for today's child, or ask network-wide questions about Mississippi (MS) IDEA Part C bottlenecks."}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="bg-white border-2 border-blue-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 uppercase tracking-wide mb-1">
                    <ClipboardPlus className="w-4 h-4" /> {lang === 'es' ? 'Triaje de Casos' : 'Case Triage'}
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    {lang === 'es' ? 'Evaluar un Niño (Ingreso ≤45 Días)' : 'Route a Toddler (≤45-Day Intake)'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {lang === 'es'
                      ? 'Ingreso paso a paso: edad, tramo censal, Medicaid, idioma y distancia sin vehículo.'
                      : 'Step-by-step intake for child age, tract, Medicaid, bilingual needs, and zero-vehicle distance checks.'}
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={onOpenIntake}
                  className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                >
                  <ClipboardPlus className="w-4 h-4 mr-1.5" />{' '}
                  {lang === 'es' ? 'Iniciar Ingreso de 4 Pasos →' : 'Start 4-Step Referral Intake →'}
                </Button>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 uppercase tracking-wide">
                  <Bot className="w-4 h-4 text-blue-600" />{' '}
                  {lang === 'es' ? 'Consultas Rápidas de la Red' : 'Quick Network Prompts'}
                </div>
                <div className="flex flex-col gap-2">
                  {[
                    {
                      en: 'Trace the 4-hop MS chains that breached 45 days',
                      es: 'Rastrear las cadenas de 4 saltos en MS que superaron 45 días',
                    },
                    {
                      en: 'Why does Coordinator Hub 012 look healthy in a spreadsheet?',
                      es: '¿Por qué el Centro Coordinador 012 parece saludable en una hoja de cálculo?',
                    },
                    {
                      en: 'Simulate fixing MS-011 & MS-015 paper fax',
                      es: 'Simular la corrección de fax en papel en MS-011 y MS-015',
                    },
                    {
                      en: 'Run Post-Output Equity Audit for MS',
                      es: 'Ejecutar Auditoría de Equidad Post-Resultado para MS',
                    },
                  ].map((q) => {
                    const text = lang === 'es' ? q.es : q.en;
                    return (
                      <button
                        key={q.en}
                        type="button"
                        onClick={() => handleSend(text)}
                        className="text-left text-xs font-medium px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 transition cursor-pointer"
                      >
                        {text}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'assistant' && (
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-xs ${
                  m.role === 'user'
                    ? 'bg-blue-600 text-white rounded-br-sm whitespace-pre-wrap'
                    : 'bg-white text-slate-900 border border-slate-200 rounded-bl-sm'
                }`}
              >
                {m.role === 'assistant' ? <ChatMarkdown text={m.markdown} /> : m.markdown}
              </div>
              {m.role === 'user' && (
                <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))
        )}
        {loading && <div className="text-xs text-slate-400 px-2">{lang === 'es' ? 'Pensando...' : 'Thinking...'}</div>}
      </div>

      {/* Bottom Input */}
      <div className="border-t border-slate-200 bg-white px-4 sm:px-10 py-3.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="max-w-4xl mx-auto flex gap-2.5 items-center"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              lang === 'es'
                ? 'Pregunte al Asistente ADK sobre rutas, demoras o equidad...'
                : 'Ask the ADK Assistant about MS referral paths, bounce hubs, or equity...'
            }
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Badge variant="secondary" className="hidden sm:inline-flex text-[11px]">
            {apiSource === 'live_adk' ? (lang === 'es' ? 'ADK en Vivo' : 'Live ADK') : lang === 'es' ? 'Vista Previa' : 'Mock Preview'}
          </Badge>
          <Button type="submit" disabled={loading} className="rounded-xl px-4 bg-blue-600 hover:bg-blue-700">
            <Send className="w-4 h-4 mr-1.5" /> {lang === 'es' ? 'Enviar' : 'Send'}
          </Button>
        </form>
      </div>
    </div>
  );
}

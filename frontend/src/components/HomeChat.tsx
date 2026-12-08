'use client';

import React, { useState } from 'react';
import { ChatMessage, IntakePayload } from '@/lib/types';
import { sendChatToAgent } from '@/lib/mockApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Bot, ClipboardPlus, Send, User } from 'lucide-react';

export default function HomeChat({
  messages,
  onMessagesChange,
  onOpenIntake,
  sessionId,
  defaultIntake,
  apiSource,
  onSourceChange,
}: {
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

    const res = await sendChatToAgent(sessionId, text, defaultIntake, text.toLowerCase().includes('simulate'));
    onSourceChange(res.source);

    const agentMsg: ChatMessage = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      markdown: res.assistant_markdown,
      timestamp: new Date().toLocaleTimeString(),
    };
    onMessagesChange([...nextMsgs, agentMsg]);
    setLoading(false);
  }

  return (
    <div className="flex flex-col h-[calc(100vh-61px)] bg-slate-50/60 overflow-hidden w-full">
      <div className="flex-1 overflow-y-auto px-4 sm:px-10 py-6 space-y-4 max-w-4xl w-full mx-auto">
        {messages.length === 0 ? (
          <div className="py-10 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto shadow-sm">
                <Bot className="w-6 h-6" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900">Early Intervention ADK Assistant</h2>
              <p className="text-sm text-slate-500 max-w-xl mx-auto">
                Start a guided referral intake for today&apos;s child, or ask network-wide questions about Mississippi
                (MS) IDEA Part C bottlenecks.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="bg-white border-2 border-blue-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 uppercase tracking-wide mb-1">
                    <ClipboardPlus className="w-4 h-4" /> Case Triage
                  </div>
                  <h3 className="text-base font-bold text-slate-900">Route a Toddler (&le;45-Day Intake)</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Step-by-step intake for child age, tract, Medicaid, bilingual needs, and zero-vehicle distance
                    checks.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={onOpenIntake}
                  className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                >
                  <ClipboardPlus className="w-4 h-4 mr-1.5" /> Start 4-Step Referral Intake &rarr;
                </Button>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 uppercase tracking-wide">
                  <Bot className="w-4 h-4 text-blue-600" /> Quick Network Prompts
                </div>
                <div className="flex flex-col gap-2">
                  {[
                    'Trace the 4-hop MS chains that breached 45 days',
                    'Why does Coordinator Hub 012 look healthy in a spreadsheet?',
                    'Simulate fixing MS-011 & MS-015 paper fax',
                    'Run Post-Output Equity Audit for MS',
                  ].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSend(q)}
                      className="text-left text-xs font-medium px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 transition cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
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
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap shadow-xs ${
                  m.role === 'user'
                    ? 'bg-blue-600 text-white rounded-br-sm'
                    : 'bg-white text-slate-900 border border-slate-200 rounded-bl-sm'
                }`}
              >
                {m.markdown}
              </div>
              {m.role === 'user' && (
                <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))
        )}
        {loading && <div className="text-xs text-slate-400 px-2">Thinking...</div>}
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
            placeholder="Ask the ADK Assistant about MS referral paths, bounce hubs, or equity..."
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Badge variant="secondary" className="hidden sm:inline-flex text-[11px]">
            {apiSource === 'live_adk' ? 'Live ADK' : 'Mock Preview'}
          </Badge>
          <Button type="submit" disabled={loading} className="rounded-xl px-4 bg-blue-600 hover:bg-blue-700">
            <Send className="w-4 h-4 mr-1.5" /> Send
          </Button>
        </form>
      </div>
    </div>
  );
}

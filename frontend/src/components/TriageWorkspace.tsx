'use client';

import React, { useEffect, useState } from 'react';
import { ChatMessage, IntakePayload, PathwaySummary, StructuredBrief } from '@/lib/types';
import { buildGoogleMapsTransitUrl, MS_TRACTS, sendChatToAgent } from '@/lib/api';
import VisxGraphDiff from './VisxGraphDiff';
import VisxClockChart from './VisxClockChart';
import ChatMarkdown from './ChatMarkdown';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertTriangle,
  Baby,
  Bot,
  Calendar,
  Car,
  Check,
  Copy,
  ExternalLink,
  Languages,
  MapPin,
  MessageSquare,
  Pencil,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  User,
  X,
} from 'lucide-react';

export default function TriageWorkspace({
  lang = 'en',
  intake,
  onUpdateIntake,
  initialBrief,
  initialMessages,
  sessionId,
  apiSource,
}: {
  lang?: 'en' | 'es';
  intake: IntakePayload;
  onUpdateIntake: (next: IntakePayload) => void;
  initialBrief: StructuredBrief;
  initialMessages: ChatMessage[];
  sessionId: string;
  apiSource: 'live_adk' | 'mock_fallback';
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [brief, setBrief] = useState<StructuredBrief>(initialBrief);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedRouteId, setSelectedRouteId] = useState<string>('r1');
  const [simulateFix, setSimulateFix] = useState(false);
  const [source, setSource] = useState(apiSource);
  const [copied, setCopied] = useState<'en' | 'es' | null>(null);
  const [activeTab, setActiveTab] = useState<'chat' | 'routes' | 'visuals' | 'equity' | 'map'>('chat');
  const [editingProfile, setEditingProfile] = useState(false);
  const [draft, setDraft] = useState<IntakePayload>(intake);

  useEffect(() => {
    setMessages(initialMessages);
    setBrief(initialBrief);
    setDraft(intake);
    setSource(apiSource);
    setSelectedRouteId('r1');
  }, [initialBrief, initialMessages, intake, apiSource]);

  const allRoutes: PathwaySummary[] = [brief.recommended_pathway, ...brief.alternative_pathways];
  const selectedValid = allRoutes.find((r) => r.id === selectedRouteId);
  const daysSaved = brief.avoided_bounce_chain.total_days - brief.recommended_pathway.total_days;
  const tractInfo = MS_TRACTS.find((t) => t.geoid === intake.home_tract_geoid);
  const transitUrl = buildGoogleMapsTransitUrl(intake.home_tract_geoid, intake.home_address);
  const dueDate = (() => {
    const d = new Date(`${intake.referral_date}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '—';
    d.setDate(d.getDate() + 45);
    return d.toISOString().slice(0, 10);
  })();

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
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    const nextSim = text.toLowerCase().includes('simulate') ? true : simulateFix;
    if (nextSim !== simulateFix) setSimulateFix(nextSim);

    try {
      const res = await sendChatToAgent(sessionId, text, intake, nextSim);
      setSource(res.source);
      if (res.structured_brief) {
        setBrief(res.structured_brief);
      }

      const agentMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        markdown: res.assistant_markdown,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, agentMsg]);
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        markdown: `⚠️ **Unable to reach Google ADK Agent Server.**\n\n\`${err?.message || 'Connection refused or request timed out.'}\`\n\nPlease ensure \`python3 server.py\` is running on \`http://localhost:8080\` (or check your \`NEXT_PUBLIC_API_BASE_URL\` configuration).`,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  }

  function copyNote(lang: 'en' | 'es', text: string) {
    navigator.clipboard?.writeText(text);
    setCopied(lang);
    setTimeout(() => setCopied(null), 1600);
  }

  async function saveProfileEdits() {
    setLoading(true);
    onUpdateIntake(draft);
    const prompt = `Updated MS referral: tract ${draft.home_tract_geoid}, age ${draft.child_age_months}m, concern "${draft.concern_domain}", ${
      draft.requires_medicaid ? 'Medicaid' : 'Non-Medicaid'
    }, ${draft.requires_bilingual ? 'Spanish bilingual needed' : 'English'}, ${
      draft.has_vehicle ? 'has vehicle' : 'zero-vehicle household'
    }. Re-calculate <=45-day pathway.`;
    try {
      const res = await sendChatToAgent(sessionId, prompt, draft, simulateFix);
      setSource(res.source);
      if (res.structured_brief) {
        setBrief(res.structured_brief);
      }
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', markdown: prompt, timestamp: new Date().toLocaleTimeString() },
        { id: `a-${Date.now()}`, role: 'assistant', markdown: res.assistant_markdown, timestamp: new Date().toLocaleTimeString() },
      ]);
      setEditingProfile(false);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', markdown: prompt, timestamp: new Date().toLocaleTimeString() },
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          markdown: `⚠️ **Unable to recalculate pathway via ADK:** ${err?.message || 'Connection failed'}`,
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function formatChatText(text: string) {
    return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={idx}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code key={idx} className="px-1 py-0.5 rounded bg-slate-200/70 text-[12px] font-mono">
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  }

  return (
    <div className="relative w-full">
      {/* FULL-PAGE-WIDE PATIENT PROFILE + TRIAGE WORKSPACE */}
      <main className="w-full px-2.5 py-2.5 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
        {/* LEFT: PATIENT PROFILE SIDEBAR */}
        <aside className="lg:col-span-3 lg:sticky lg:top-20 space-y-2.5">
          <Card className="shadow-sm rounded-2xl border-2 border-slate-300 overflow-hidden bg-white">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
                  <Baby className="w-5 h-5 text-white" />
                </div>
                <div>
                  <div className="text-sm font-bold">{lang === 'es' ? 'Niño(a) Referido(a)' : 'Referred Child'}</div>
                  <div className="text-xs text-slate-300">
                    {intake.child_age_months} {lang === 'es' ? 'meses · Mississippi (MS)' : 'months old · Mississippi (MS)'}
                  </div>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraft(intake);
                  setEditingProfile(!editingProfile);
                }}
                className="h-7 px-2 text-xs text-slate-200 hover:text-white hover:bg-white/10"
              >
                <Pencil className="w-3.5 h-3.5 mr-1" />{' '}
                {editingProfile ? (lang === 'es' ? 'Cancelar' : 'Cancel') : lang === 'es' ? 'Editar' : 'Edit'}
              </Button>
            </div>

            <CardContent className="p-4 space-y-3.5 text-xs">
              {editingProfile ? (
                <div className="space-y-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Age (Months)</label>
                    <input
                      type="number"
                      min={0}
                      max={35}
                      value={draft.child_age_months}
                      onChange={(e) => setDraft({ ...draft, child_age_months: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Concern</label>
                    <select
                      value={draft.concern_domain}
                      onChange={(e) => setDraft({ ...draft, concern_domain: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option>Social-Communication / Autism Screen</option>
                      <option>Expressive Speech/Language</option>
                      <option>Motor Milestone Delay</option>
                      <option>Feeding &amp; Sensory</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Home Address (Optional)</label>
                    <input
                      type="text"
                      value={draft.home_address}
                      onChange={(e) => setDraft({ ...draft, home_address: e.target.value })}
                      placeholder="e.g., 400 W Park Ave, Greenwood, MS"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Neighborhood Tract</label>
                    <select
                      value={draft.home_tract_geoid}
                      onChange={(e) => {
                        const tract = MS_TRACTS.find((t) => t.geoid === e.target.value);
                        setDraft({
                          ...draft,
                          home_tract_geoid: e.target.value,
                          home_address: tract?.defaultAddress ?? draft.home_address,
                        });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      {MS_TRACTS.map((t) => (
                        <option key={t.geoid} value={t.geoid}>
                          {t.geoid} — {t.county}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.requires_bilingual}
                        onChange={(e) => setDraft({ ...draft, requires_bilingual: e.target.checked })}
                      />
                      Spanish Bilingual Needed
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.requires_medicaid}
                        onChange={(e) => setDraft({ ...draft, requires_medicaid: e.target.checked })}
                      />
                      Medicaid Coverage
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!draft.has_vehicle}
                        onChange={(e) => setDraft({ ...draft, has_vehicle: !e.target.checked })}
                      />
                      No Private Car
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.public_transit_ok}
                        onChange={(e) => setDraft({ ...draft, public_transit_ok: e.target.checked })}
                      />
                      Comfortable with Public Transit
                    </label>
                  </div>
                  <Button
                    type="button"
                    disabled={loading}
                    onClick={saveProfileEdits}
                    className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    {loading
                      ? lang === 'es'
                        ? 'Actualizando...'
                        : 'Updating...'
                      : lang === 'es'
                      ? 'Guardar y Recalcular Ruta'
                      : 'Save & Re-Route'}
                  </Button>
                </div>
              ) : (
                <>
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-blue-900">
                      <Calendar className="w-3.5 h-3.5 text-blue-600" />{' '}
                      {lang === 'es' ? `Plazo 45 Días: ${dueDate}` : `45-Day Deadline: ${dueDate}`}
                    </div>
                    <div className="text-blue-700">
                      {lang === 'es'
                        ? `Faltan ${36 - intake.child_age_months} meses antes de que termine Parte C (36m)`
                        : `${36 - intake.child_age_months} months left before Part C ends at 36m`}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-start gap-2">
                      <Stethoscope className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-slate-500">{lang === 'es' ? 'Motivo Principal' : 'Primary Concern'}</div>
                        <div className="font-semibold text-slate-900">{intake.concern_domain}</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-slate-500">
                          {lang === 'es' ? 'Ubicación y Tramo' : 'Location & Tract'}
                        </div>
                        <div className="font-semibold text-slate-900">
                          {intake.home_address?.trim() ? `${intake.home_address.trim()} · ` : ''}
                          {intake.home_tract_geoid} {tractInfo ? `(${tractInfo.county})` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <Languages className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-slate-500">
                          {lang === 'es' ? 'Idioma e Ingresos' : 'Language & Income'}
                        </div>
                        <div className="font-semibold text-slate-900">
                          {intake.requires_bilingual
                            ? lang === 'es'
                              ? 'Español (Bilingüe)'
                              : 'Spanish (Bilingual)'
                            : lang === 'es'
                            ? 'Inglés'
                            : 'English'}{' '}
                          · {intake.income_fpl_band}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-slate-500">
                          {lang === 'es' ? 'Cobertura y Origen' : 'Coverage & Source'}
                        </div>
                        <div className="font-semibold text-slate-900">
                          {intake.requires_medicaid
                            ? 'Medicaid'
                            : lang === 'es'
                            ? 'Sin Medicaid'
                            : 'Non-Medicaid'}{' '}
                          · {intake.source_provider_id}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <Car className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-slate-500">{lang === 'es' ? 'Transporte' : 'Transportation'}</div>
                        <div className="font-semibold text-slate-900">
                          {intake.has_vehicle
                            ? lang === 'es'
                              ? 'Auto Propio'
                              : 'Private Car'
                            : lang === 'es'
                            ? 'Sin Auto'
                            : 'No Private Car'}{' '}
                          ·{' '}
                          {intake.public_transit_ok
                            ? lang === 'es'
                              ? 'Tránsito OK'
                              : 'Transit OK'
                            : lang === 'es'
                            ? 'Sin Tránsito'
                            : 'No Transit'}
                          {intake.tele_eval_ok ? ' · Tele-Eval OK' : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* RECOMMENDED PATHWAY SUMMARY BELOW CHILD PROFILE */}
          <Card className="border-2 border-slate-300 border-l-4 border-l-emerald-600 bg-white shadow-sm rounded-2xl">
            <CardContent className="p-4 space-y-2">
              <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
                {lang === 'es' ? 'Ruta Recomendada' : 'Recommended Pathway'}
              </div>
              <div className="text-2xl font-bold text-slate-900 leading-tight">
                {brief.recommended_pathway.total_days} {lang === 'es' ? 'Días Total' : 'Days Total'}
              </div>
              <div className="text-xs font-medium text-slate-600">
                {lang === 'es'
                  ? `Ahorra ${daysSaved} días vs. ${brief.avoided_bounce_chain.total_days}d por fax`
                  : `Saves ${daysSaved} days vs. ${brief.avoided_bounce_chain.total_days}d fax bounce`}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {brief.recommended_pathway.total_days <= 45 ? (
                  <Badge className="bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-50 text-[11px]">
                    {lang === 'es'
                      ? `${brief.recommended_pathway.margin_days}d bajo el límite de 45d`
                      : `${brief.recommended_pathway.margin_days}d under 45d limit`}
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="text-[11px]">
                    {lang === 'es'
                      ? `+${brief.recommended_pathway.total_days - 45}d sobre el límite de 45d`
                      : `+${brief.recommended_pathway.total_days - 45}d over 45d limit`}
                  </Badge>
                )}
                <Badge variant="outline" className="bg-slate-50 border-slate-200 text-[11px]">
                  {brief.recommended_pathway.distance_km} {lang === 'es' ? 'km de distancia' : 'km away'}
                </Badge>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('routes')}
                className="text-xs font-semibold text-slate-800 hover:text-blue-600 pt-1 cursor-pointer"
              >
                {lang === 'es' ? 'Inspeccionar pasos →' : 'Inspect steps →'}
              </button>
            </CardContent>
          </Card>
        </aside>

        {/* RIGHT: TABS LOCKED AT THE TOP */}
        <section className="lg:col-span-9 space-y-2.5">
        {/* 5 Spacious Full-Width Tabs (unified crisp slate-900 active pill) */}
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="gap-2">
          <TabsList className="!grid !w-full !h-auto grid-cols-2 sm:grid-cols-5 bg-white border-2 border-slate-300 p-1 rounded-2xl gap-1.5 shadow-xs">
            <TabsTrigger
              value="chat"
              className={`!h-auto w-full rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                activeTab === 'chat'
                  ? '!bg-slate-900 !text-white border-slate-900 shadow-sm'
                  : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {lang === 'es' ? '1. Asistente ADK' : '1. ADK Assistant'}
            </TabsTrigger>
            <TabsTrigger
              value="routes"
              className={`!h-auto w-full rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                activeTab === 'routes'
                  ? '!bg-slate-900 !text-white border-slate-900 shadow-sm'
                  : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {lang === 'es' ? '2. Mejores Rutas' : '2. Best Routes & Steps'}
            </TabsTrigger>
            <TabsTrigger
              value="visuals"
              className={`!h-auto w-full rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                activeTab === 'visuals'
                  ? '!bg-slate-900 !text-white border-slate-900 shadow-sm'
                  : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {lang === 'es' ? '3. Gráfico y Reloj 45d' : '3. Graph & 45-Day Clock'}
            </TabsTrigger>
            <TabsTrigger
              value="equity"
              className={`!h-auto w-full rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                activeTab === 'equity'
                  ? '!bg-slate-900 !text-white border-slate-900 shadow-sm'
                  : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {lang === 'es' ? '4. Equidad y Nota' : '4. Equity & Family Note'}
            </TabsTrigger>
            <TabsTrigger
              value="map"
              className={`!h-auto w-full rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                activeTab === 'map'
                  ? '!bg-slate-900 !text-white border-slate-900 shadow-sm'
                  : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {lang === 'es' ? '5. Mapa y Tránsito' : '5. Map & Transit'}
            </TabsTrigger>
          </TabsList>

          {/* TAB 2: ROUTES + VISUAL TIMELINE */}
          <TabsContent value="routes" className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <Card className="lg:col-span-5 border-2 border-slate-300 shadow-xs rounded-2xl">
              <CardHeader className="pb-3 border-b border-slate-100">
                <CardTitle className="text-base font-bold">Compare Route Options</CardTitle>
                <CardDescription className="text-xs">
                  Click any route to inspect its cumulative 45-day timeline on the right.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                {allRoutes.map((r) => {
                  const pct = Math.min(100, Math.round((r.total_days / 45) * 100));
                  const isSel = selectedRouteId === r.id;
                  return (
                    <div
                      key={r.id}
                      onClick={() => setSelectedRouteId(r.id)}
                      className={`p-3.5 rounded-xl border-2 cursor-pointer transition ${
                        isSel
                          ? 'border-emerald-600 bg-emerald-50/60 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {r.rank_label} · {r.title}
                        </span>
                        <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 shrink-0">
                          {r.total_days}d / 45d
                        </Badge>
                      </div>
                      <div className="mt-2.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500 mt-1.5">
                        <span>{r.distance_km} km away · Electronic Portal</span>
                        <span className="font-semibold text-emerald-700">{r.margin_days}d buffer</span>
                      </div>
                    </div>
                  );
                })}

                <div
                  onClick={() => setSelectedRouteId('avoided')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition ${
                    selectedRouteId === 'avoided'
                      ? 'border-red-600 bg-red-50 shadow-xs'
                      : 'border-red-200 bg-red-50/40 hover:border-red-300'
                  }`}
                >
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-sm font-bold text-red-900">
                      Avoided · Paper-Fax Bounce ({brief.avoided_bounce_chain.case_chain_id})
                    </span>
                    <Badge variant="destructive" className="shrink-0">
                      {brief.avoided_bounce_chain.total_days}d · BREACH
                    </Badge>
                  </div>
                  <div className="mt-2.5 h-2 w-full rounded-full bg-red-100 overflow-hidden">
                    <div className="h-full rounded-full bg-red-500 w-full" />
                  </div>
                  <div className="text-[11px] text-red-700 mt-1.5">
                    Exceeds 45-day federal limit by +{brief.avoided_bounce_chain.total_days - 45} days
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7 border-2 border-slate-300 shadow-xs rounded-2xl">
              <CardHeader className="pb-3 border-b border-slate-100">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <CardTitle className="text-base font-bold">
                      {selectedValid
                        ? `Visual Hop Timeline (${selectedValid.total_days} Days Total)`
                        : `Avoided Fax Bounce Timeline (${brief.avoided_bounce_chain.total_days} Days Total)`}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Cumulative days across each clinic handoff vs. the 45-day IDEA Part C limit.
                    </CardDescription>
                  </div>
                  <Badge variant={selectedValid ? 'secondary' : 'destructive'}>
                    {selectedValid ? `${selectedValid.edges.length} Hops · On Time` : '4 Hops · Statutory Breach'}
                  </Badge>
                </div>

                {/* Stacked Hop Duration Bar vs 45d Limit */}
                {(() => {
                  const edges = selectedValid ? selectedValid.edges : brief.avoided_bounce_chain.edges;
                  const total = selectedValid ? selectedValid.total_days : brief.avoided_bounce_chain.total_days;
                  const scaleMax = Math.max(45, total);
                  const limitLeft = Math.round((45 / scaleMax) * 100);
                  const colors = selectedValid
                    ? ['bg-emerald-400', 'bg-emerald-500', 'bg-emerald-600', 'bg-emerald-700']
                    : ['bg-amber-400', 'bg-orange-500', 'bg-red-600', 'bg-rose-400'];
                  return (
                    <div className="mt-3 pt-1">
                      <div className="relative h-5 w-full rounded-lg bg-slate-100 overflow-hidden flex border border-slate-200">
                        {edges.map((h, i) => (
                          <div
                            key={h.hop}
                            style={{ width: `${(h.wait_days / scaleMax) * 100}%` }}
                            className={`${colors[i % colors.length]} h-full flex items-center justify-center text-[10px] font-bold text-white border-r border-white/40`}
                            title={`Step ${h.hop}: ${h.wait_days} days`}
                          >
                            {h.wait_days}d
                          </div>
                        ))}
                        <div
                          style={{ left: `${limitLeft}%` }}
                          className="absolute top-0 bottom-0 w-0.5 bg-slate-900"
                          title="45-Day Limit"
                        />
                      </div>
                      <div className="flex justify-between text-[10.5px] text-slate-500 mt-1">
                        <span>Day 0</span>
                        <span className="font-semibold text-slate-800">45-Day Federal Limit</span>
                        <span>Day {scaleMax}</span>
                      </div>
                    </div>
                  );
                })()}
              </CardHeader>

              <CardContent className="pt-4">
                {(() => {
                  const edges = selectedValid ? selectedValid.edges : brief.avoided_bounce_chain.edges;
                  let runningDays = 0;
                  return (
                    <div className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-[11px] before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                      {edges.map((h) => {
                        const startDay = runningDays;
                        runningDays += h.wait_days;
                        const breachedHere = runningDays > 45;
                        return (
                          <div key={h.hop} className="relative">
                            <div
                              className={`absolute -left-6 top-3 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold border-2 ${
                                h.is_bounce || breachedHere
                                  ? 'bg-red-600 border-red-200 text-white'
                                  : 'bg-emerald-600 border-emerald-200 text-white'
                              }`}
                            >
                              {h.hop}
                            </div>
                            <div
                              className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                                h.is_bounce
                                  ? 'bg-red-50 border-red-300'
                                  : breachedHere
                                  ? 'bg-red-50/50 border-red-200'
                                  : 'bg-white border-slate-200'
                              }`}
                            >
                              <div className="space-y-0.5">
                                <div className="font-bold text-sm text-slate-900">
                                  {h.source_label || h.source_id} &rarr; {h.target_label || h.target_id}
                                </div>
                                <div className="text-slate-600">{h.reason}</div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                {selectedValid && h.hop === 2 && !intake.has_vehicle && intake.public_transit_ok && (
                                  <a
                                    href={transitUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-[11px]"
                                  >
                                    Google Maps Transit <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                                <span
                                  className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                                    breachedHere ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  Day {startDay} &rarr; {runningDays} (+{h.wait_days}d)
                                </span>
                                <Badge variant={h.channel === 'paper_fax' ? 'destructive' : 'secondary'}>
                                  {h.channel === 'paper_fax' ? 'Paper Fax' : 'Electronic'}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 3: FULL-WIDTH VISUAL GRAPH & CLOCK */}
          <TabsContent value="visuals" className="space-y-3">
            <Card className="border-2 border-slate-300 shadow-xs rounded-2xl">
              <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-bold">Why the Old Route Fails vs. The New Route</CardTitle>
                  <CardDescription className="text-xs">
                    Electronic routing avoids the Hop-3 bilingual bounce and cuts wait time from 73 days to 26 days.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={simulateFix ? 'default' : 'secondary'}
                  onClick={() => {
                    const next = !simulateFix;
                    setSimulateFix(next);
                    setBrief((b) => ({
                      ...b,
                      bounce_hub_diagnosis: {
                        ...b.bounce_hub_diagnosis,
                        counterfactual: next
                          ? {
                              intervention: 'Upgrade MS-011 & MS-015 fax -> EHR',
                              cases_brought_under_45d: 18,
                              total_breached_chains: 26,
                              total_child_days_saved: 612,
                            }
                          : undefined,
                      },
                    }));
                  }}
                  className="h-9 text-xs rounded-xl"
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" /> {simulateFix ? 'Reset Baseline' : 'Simulate Hub Fix'}
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                <VisxGraphDiff diff={brief.visual_graph_diff} simulateFix={simulateFix} />
                {brief.bounce_hub_diagnosis.counterfactual && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <strong>Simulated Fix Impact:</strong> Upgrading MS-011 &amp; MS-015 from paper fax to electronic
                    routing brings{' '}
                    <strong>
                      {brief.bounce_hub_diagnosis.counterfactual.cases_brought_under_45d} of{' '}
                      {brief.bounce_hub_diagnosis.counterfactual.total_breached_chains}
                    </strong>{' '}
                    delayed Mississippi cases under 45 days ({brief.bounce_hub_diagnosis.counterfactual.total_child_days_saved}{' '}
                    child-days saved).
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="shadow-xs rounded-2xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold">Total Wait Days vs. 45-Day Federal Limit</CardTitle>
              </CardHeader>
              <CardContent>
                <VisxClockChart
                  avoidedDays={brief.avoided_bounce_chain.total_days}
                  recommendedDays={brief.recommended_pathway.total_days}
                  fastTrackDays={brief.alternative_pathways[0]?.total_days ?? 21}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 3: EQUITY & FAMILY NOTE */}
          <TabsContent value="equity" className="space-y-5">
            <Card className="shadow-xs rounded-2xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" /> Post-Output Equity Audit
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-700 leading-relaxed">
                {brief.equity_audit.audit_summary}
              </CardContent>
            </Card>

            <Card className="shadow-xs rounded-2xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold">Caregiver Action Note (Ready to Share)</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-xs text-blue-700 uppercase">English</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => copyNote('en', brief.caregiver_note.en)}
                      className="h-7 px-2 text-xs"
                    >
                      {copied === 'en' ? <Check className="w-3.5 h-3.5 mr-1" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                      {copied === 'en' ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <p className="leading-relaxed text-slate-700">{brief.caregiver_note.en}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-xs text-blue-700 uppercase">Español</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => copyNote('es', brief.caregiver_note.es)}
                      className="h-7 px-2 text-xs"
                    >
                      {copied === 'es' ? <Check className="w-3.5 h-3.5 mr-1" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                      {copied === 'es' ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <p className="leading-relaxed text-slate-700">{brief.caregiver_note.es}</p>
                </div>
                <div className="sm:col-span-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  {brief.caregiver_note.synthetic_disclosure}
                </div>
              </CardContent>
            </Card>

            <Card className="border-2 border-slate-300 shadow-xs rounded-2xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold">What Requires External Data (Scope &amp; Next Extensions)</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-600 space-y-1.5">
                <div>
                  <strong>• Live Public Bus Schedules:</strong> Checked via external Google Maps Transit / GTFS feeds (not stored in BigQuery).
                </div>
                <div>
                  <strong>• Head Start &amp; WIC Screening Sites:</strong> Requires federal Head Start / state WIC directories (BYOD license-verified).
                </div>
                <div>
                  <strong>• Real-Time Slot Reservation:</strong> Preventing double-booking across coordinators requires transactional state in Firestore, AlloyDB, or Cloud SQL.
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 4: ADK ASSISTANT CHAT */}
          <TabsContent value="chat">
            <Card className="border-2 border-slate-300 shadow-xs rounded-2xl flex flex-col h-[calc(100vh-195px)] min-h-[480px]">
              <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between space-y-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-bold">
                      {lang === 'es' ? 'Asistente de Triaje ADK' : 'ADK Triage Assistant'}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {lang === 'es'
                        ? 'Consulte sobre rebotes multi-salto, mejoras de centros, auditorías de equidad o notas familiares.'
                        : 'Ask about multi-hop bounces, counterfactual hub fixes, equity audits, or caregiver notes.'}
                    </CardDescription>
                  </div>
                </div>
                <Badge variant={source === 'live_adk' ? 'default' : 'secondary'}>
                  {source === 'live_adk' ? (lang === 'es' ? 'ADK en Vivo' : 'Live ADK') : lang === 'es' ? 'Vista Previa' : 'Mock Preview'}
                </Badge>
              </CardHeader>

              <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                {messages.map((m) => (
                  <div key={m.id} className={`flex gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {m.role === 'assistant' && (
                      <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                        <Bot className="w-3.5 h-3.5" />
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-blue-600 text-white rounded-br-sm whitespace-pre-wrap'
                          : 'bg-slate-100 text-slate-900 border border-slate-200 rounded-bl-sm'
                      }`}
                    >
                      {m.role === 'assistant' ? <ChatMarkdown text={m.markdown} /> : m.markdown}
                    </div>
                    {m.role === 'user' && (
                      <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                        <User className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>
                ))}
                {loading && (
                  <div className="text-xs text-slate-400 px-2">
                    {lang === 'es' ? 'Consultando ReferralGraph...' : 'Querying ReferralGraph...'}
                  </div>
                )}
              </div>

              <div className="px-4 pt-2.5 flex flex-wrap gap-1.5 border-t border-slate-100">
                {[
                  {
                    en: 'Why did CHAIN-MS-003 breach 45 days?',
                    es: '¿Por qué CHAIN-MS-003 superó 45 días?',
                  },
                  {
                    en: 'Simulate fixing MS-011 & MS-015 paper fax',
                    es: 'Simular corrección de fax en MS-011 y MS-015',
                  },
                  {
                    en: 'Show Post-Output Equity Audit',
                    es: 'Mostrar Auditoría de Equidad',
                  },
                  {
                    en: 'Write EN / ES Caregiver Action Note',
                    es: 'Escribir Nota de Acción EN / ES',
                  },
                ].map((prompt) => {
                  const text = lang === 'es' ? prompt.es : prompt.en;
                  return (
                    <Button
                      key={prompt.en}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleSend(text)}
                      className="h-7 rounded-full text-[11px] px-3 bg-slate-50 hover:bg-blue-50 hover:text-blue-700"
                    >
                      {text}
                    </Button>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="p-4 flex gap-2"
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    lang === 'es'
                      ? 'Pregunte sobre rutas, centros, equidad o notas familiares...'
                      : 'Ask about routes, hubs, equity, or family notes...'
                  }
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <Button type="submit" disabled={loading} className="rounded-xl px-4 bg-blue-600 hover:bg-blue-700">
                  <Send className="w-4 h-4 mr-1.5" /> {lang === 'es' ? 'Enviar' : 'Send'}
                </Button>
              </form>
            </Card>
          </TabsContent>

          {/* TAB 5: GOOGLE MAPS & TRANSIT INTEGRATION */}
          <TabsContent value="map" className="space-y-3">
            {(brief.recommended_pathway.aging_out_critical ||
              brief.recommended_pathway.transport_status === 'TRANSPORT_BARRIER_EXPANDED_SEARCH' ||
              (!intake.has_vehicle && !intake.public_transit_ok)) && (
              <Alert className="border-2 border-amber-300 bg-amber-50 text-amber-900 rounded-xl">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                <AlertTitle>{lang === 'es' ? 'Aviso Importante de Triaje' : 'Important Triage Notice'}</AlertTitle>
                <AlertDescription className="space-y-1 text-xs">
                  {brief.recommended_pathway.aging_out_critical && (
                    <div>
                      <strong>Urgent Age-Out:</strong> Child is {intake.child_age_months}m (
                      {brief.recommended_pathway.days_until_age_out} days until Part C ends at 36m).
                    </div>
                  )}
                  {(brief.recommended_pathway.transport_status === 'TRANSPORT_BARRIER_EXPANDED_SEARCH' ||
                    (!intake.has_vehicle && !intake.public_transit_ok)) && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{brief.recommended_pathway.mitigation_recommendation}</span>
                      {!intake.has_vehicle && intake.public_transit_ok && (
                        <a
                          href={transitUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-amber-950 underline hover:text-blue-700 shrink-0"
                        >
                          {lang === 'es' ? 'Ver Tránsito en Google Maps' : 'Check Transit in Google Maps'} <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <Card className="lg:col-span-5 border-2 border-slate-300 shadow-xs rounded-2xl">
              <CardHeader className="pb-3 border-b border-slate-100">
                <CardTitle className="text-base font-bold">
                  {lang === 'es' ? 'Mejor Ruta y Acceso de Tránsito' : 'Best Path & Transit Access'}
                </CardTitle>
                <CardDescription className="text-xs">
                  {lang === 'es'
                    ? `Resumen de viaje desde el Tramo ${intake.home_tract_geoid} ${tractInfo ? `(${tractInfo.county})` : ''} al centro recomendado.`
                    : `Travel summary from Tract ${intake.home_tract_geoid} ${tractInfo ? `(${tractInfo.county})` : ''} to the recommended evaluation hub.`}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                  <div className="font-bold text-emerald-900 text-sm">
                    {brief.recommended_pathway.rank_label}: {brief.recommended_pathway.total_days} Days Total
                  </div>
                  <div className="text-emerald-800">
                    Distance: <strong>{brief.recommended_pathway.distance_km} km</strong> ·{' '}
                    {intake.has_vehicle
                      ? 'Private Car'
                      : intake.public_transit_ok
                      ? 'No Car (Public Transit OK)'
                      : 'No Car (Prefers Tele-Eval / NEMT)'}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-bold text-slate-700 uppercase text-[11px]">
                    {lang === 'es' ? 'Paradas de la Ruta' : 'Route Stops'}
                  </div>
                  {brief.recommended_pathway.edges.map((h, idx) => {
                    const oLat = tractInfo?.lat ?? 33.516;
                    const oLon = tractInfo?.lon ?? -90.179;
                    const sLat = h.target_lat ?? oLat - 0.02 * (idx + 1);
                    const sLon = h.target_lon ?? oLon - 0.012 * (idx + 1);
                    const originParam = intake.home_address?.trim()
                      ? encodeURIComponent(intake.home_address.trim())
                      : `${oLat},${oLon}`;
                    const stopMode = !intake.has_vehicle && intake.public_transit_ok ? 'transit' : 'driving';
                    const stopDirUrl = `https://www.google.com/maps/dir/?api=1&origin=${originParam}&destination=${sLat},${sLon}&travelmode=${stopMode}`;
                    const distLabel =
                      h.distance_km != null
                        ? `${h.distance_km} km`
                        : `${(brief.recommended_pathway.distance_km / Math.max(1, brief.recommended_pathway.edges.length - idx)).toFixed(1)} km`;
                    return (
                      <div key={h.hop} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <div className="font-bold text-slate-900">
                              {h.hop}. {h.target_label}
                            </div>
                            <div className="text-slate-600">{h.reason}</div>
                          </div>
                          <Badge variant="secondary" className="shrink-0">
                            {h.wait_days}d
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[11px] font-medium text-slate-600 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-blue-600" />
                            {lang === 'es' ? `A ${distLabel} del hogar` : `${distLabel} from home`}
                          </span>
                          <a
                            href={stopDirUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 font-semibold text-[11px] transition shrink-0"
                          >
                            {lang === 'es' ? 'Cómo Llegar' : 'Directions'} <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <a
                    href={transitUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs"
                  >
                    {lang === 'es' ? 'Abrir Tránsito en Google Maps' : 'Open Google Maps Transit'} <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={transitUrl.replace('travelmode=transit', 'travelmode=driving')}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-xs"
                  >
                    {lang === 'es' ? 'Cómo Llegar en Auto' : 'Driving Directions'} <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7 border-2 border-slate-300 shadow-xs rounded-2xl overflow-hidden">
              <CardHeader className="pb-2 border-b border-slate-100">
                <CardTitle className="text-base font-bold">
                  Google Maps Route &amp; Transit · {tractInfo ? tractInfo.county : 'Mississippi'} ({intake.home_tract_geoid})
                </CardTitle>
                <CardDescription className="text-xs">
                  {lang === 'es'
                    ? 'Direcciones en vivo desde el domicilio familiar pasando por todas las paradas de la ruta.'
                    : 'Live directions from the family home address through all route stops.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <iframe
                  title="Mississippi Census Tract Map"
                  src={(() => {
                    const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
                    const oLat = tractInfo?.lat ?? 33.516;
                    const oLon = tractInfo?.lon ?? -90.179;
                    const stopCoords = brief.recommended_pathway.edges.map((h, idx) => ({
                      lat: h.target_lat ?? oLat - 0.02 * (idx + 1),
                      lon: h.target_lon ?? oLon - 0.012 * (idx + 1),
                    }));
                    const finalStop = stopCoords[stopCoords.length - 1] ?? { lat: oLat - 0.031, lon: oLon - 0.013 };
                    if (key) {
                      const origin = intake.home_address?.trim()
                        ? encodeURIComponent(intake.home_address.trim())
                        : `${oLat},${oLon}`;
                      const waypoints =
                        stopCoords.length > 1
                          ? `&waypoints=${encodeURIComponent(
                              stopCoords
                                .slice(0, -1)
                                .map((c) => `${c.lat},${c.lon}`)
                                .join('|')
                            )}`
                          : '';
                      const mode = stopCoords.length > 1 ? 'driving' : !intake.has_vehicle && intake.public_transit_ok ? 'transit' : 'driving';
                      return `https://www.google.com/maps/embed/v1/directions?key=${key}&origin=${origin}&destination=${finalStop.lat},${finalStop.lon}${waypoints}&mode=${mode}`;
                    }
                    return `https://maps.google.com/maps?q=${oLat},${oLon}&z=12&output=embed`;
                  })()}
                  className="w-full h-[450px] border-0"
                  loading="lazy"
                />
              </CardContent>
            </Card>
            </div>
          </TabsContent>
        </Tabs>
        </section>
      </main>
    </div>
  );
}

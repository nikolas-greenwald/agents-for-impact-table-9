'use client';

import React, { useState } from 'react';
import { IntakePayload } from '@/lib/types';
import { MS_TRACTS } from '@/lib/mockApi';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Baby,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Languages,
  MapPin,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';

const CONCERNS = [
  { label: 'Social-Communication / Autism Screen', desc: 'Joint attention, social smile, autism screen' },
  { label: 'Expressive Speech/Language', desc: 'First words, babbling, comprehension' },
  { label: 'Motor Milestone Delay', desc: 'Sitting, crawling, walking, fine motor' },
  { label: 'Feeding & Sensory', desc: 'Swallowing, oral motor, sensory processing' },
];

export default function MultiStepIntake({
  initialValue,
  onSubmit,
}: {
  initialValue: IntakePayload;
  onSubmit: (payload: IntakePayload) => void;
}) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<IntakePayload>(initialValue);

  const dueDate = (() => {
    const d = new Date(`${form.referral_date}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '—';
    d.setDate(d.getDate() + 45);
    return d.toISOString().slice(0, 10);
  })();

  const monthsLeft = Math.max(0, 36 - form.child_age_months);
  const agingOutUrgent = form.child_age_months >= 33;

  const steps = [
    { num: 1, title: 'Child & Clock', icon: Baby },
    { num: 2, title: 'Neighborhood', icon: MapPin },
    { num: 3, title: 'Eligibility', icon: Stethoscope },
    { num: 4, title: 'Review', icon: ShieldCheck },
  ];

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 space-y-6">
      {/* Header + Progress */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">New Early Intervention Referral</h2>
            <p className="text-sm text-slate-500">
              Complete the 4-step intake to find a &le;45-day pathway and avoid multi-hop fax bounces.
            </p>
          </div>
          <Badge variant="outline" className="w-fit bg-white shadow-xs px-3 py-1 text-xs">
            Step {step} of 4
          </Badge>
        </div>
        <Progress value={(step / 4) * 100} className="h-2 bg-slate-200" />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          {steps.map((s) => {
            const Icon = s.icon;
            const active = step === s.num;
            const done = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => s.num <= step && setStep(s.num)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-left transition cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-white shadow-sm ring-2 ring-blue-600/15 text-blue-700'
                    : done
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                    : 'border-slate-200 bg-white/60 text-slate-400 cursor-default'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    active
                      ? 'bg-blue-600 text-white'
                      : done
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {done ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                </div>
                <div className="text-xs font-semibold">{s.title}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Wizard Card */}
      <Card className="border-slate-200/80 shadow-lg shadow-slate-200/50 rounded-2xl overflow-hidden bg-white">
        {step === 1 && (
          <>
            <CardHeader className="border-b border-slate-100 bg-slate-50/50 pb-4">
              <CardTitle className="text-lg">Child Profile &amp; 45-Day Statutory Clock</CardTitle>
              <CardDescription>Set the referral date, child&apos;s age in months, and developmental concern.</CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">State</label>
                  <input
                    value="Mississippi (MS)"
                    disabled
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Referral Date</label>
                  <input
                    type="date"
                    value={form.referral_date}
                    onChange={(e) => setForm({ ...form, referral_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Child Age (0–35 Months)</label>
                  <input
                    type="number"
                    min={0}
                    max={35}
                    value={form.child_age_months}
                    onChange={(e) => setForm({ ...form, child_age_months: Number(e.target.value) || 0 })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">Primary Developmental Concern</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CONCERNS.map((c) => {
                    const selected = form.concern_domain === c.label;
                    return (
                      <button
                        key={c.label}
                        type="button"
                        onClick={() => setForm({ ...form, concern_domain: c.label })}
                        className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                          selected
                            ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="text-sm font-semibold text-slate-900">{c.label}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{c.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Alert variant={agingOutUrgent ? 'destructive' : 'default'} className="rounded-xl">
                {agingOutUrgent ? <AlertTriangle className="h-4 w-4" /> : <Clock className="h-4 w-4 text-blue-600" />}
                <AlertTitle>45-Day IDEA Part C Deadline: {dueDate}</AlertTitle>
                <AlertDescription>
                  Child is <strong>{form.child_age_months} months</strong> ({monthsLeft} months before Part C ends at
                  36m).{agingOutUrgent && ' URGENT: Aging-out priority triggered.'}
                </AlertDescription>
              </Alert>
            </CardContent>
          </>
        )}

        {step === 2 && (
          <>
            <CardHeader className="border-b border-slate-100 bg-slate-50/50 pb-4">
              <CardTitle className="text-lg">Neighborhood &amp; Household Access</CardTitle>
              <CardDescription>Select the family&apos;s home tract and transportation availability.</CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Home Neighborhood / Tract</label>
                  <select
                    value={form.home_tract_geoid}
                    onChange={(e) => setForm({ ...form, home_tract_geoid: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {MS_TRACTS.map((t) => (
                      <option key={t.geoid} value={t.geoid}>
                        {t.geoid} — {t.county}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Household Income Band</label>
                  <select
                    value={form.income_fpl_band}
                    onChange={(e) => setForm({ ...form, income_fpl_band: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="<100% FPL">&lt;100% FPL</option>
                    <option value="100-199% FPL">100–199% FPL</option>
                    <option value="200-399% FPL">200–399% FPL</option>
                    <option value=">=400% FPL">&ge;400% FPL</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, has_vehicle: !form.has_vehicle })}
                  className={`p-4 rounded-xl border text-left flex items-start gap-3 transition cursor-pointer ${
                    !form.has_vehicle
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <Car className={`w-5 h-5 mt-0.5 shrink-0 ${!form.has_vehicle ? 'text-blue-600' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">No Private Car</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Prioritize hubs within 5.0 km.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setForm({ ...form, public_transit_ok: !form.public_transit_ok })}
                  className={`p-4 rounded-xl border text-left flex items-start gap-3 transition cursor-pointer ${
                    form.public_transit_ok
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <CheckCircle2 className={`w-5 h-5 mt-0.5 shrink-0 ${form.public_transit_ok ? 'text-blue-600' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Public Transit OK</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Caregiver is comfortable taking bus/transit.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setForm({ ...form, tele_eval_ok: !form.tele_eval_ok })}
                  className={`p-4 rounded-xl border text-left flex items-start gap-3 transition cursor-pointer ${
                    form.tele_eval_ok
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <CheckCircle2 className={`w-5 h-5 mt-0.5 shrink-0 ${form.tele_eval_ok ? 'text-blue-600' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Tele-Eval OK</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Allow remote evaluation if hubs are far.
                    </div>
                  </div>
                </button>
              </div>
            </CardContent>
          </>
        )}

        {step === 3 && (
          <>
            <CardHeader className="border-b border-slate-100 bg-slate-50/50 pb-4">
              <CardTitle className="text-lg">Language, Insurance &amp; Referral Method</CardTitle>
              <CardDescription>Ensure bilingual, Medicaid, and electronic portal compatibility.</CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Primary Home Language</label>
                  <select
                    value={form.requires_bilingual ? 'spanish' : 'english'}
                    onChange={(e) => setForm({ ...form, requires_bilingual: e.target.value === 'spanish' })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="spanish">Spanish (Bilingual Evaluator Needed)</option>
                    <option value="english">English</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Referring Clinic</label>
                  <select
                    value={form.source_provider_id}
                    onChange={(e) => setForm({ ...form, source_provider_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="SYN-PROV-MS-003">SYN-PROV-MS-003 (Screening Clinic)</option>
                    <option value="SYN-PROV-MS-001">SYN-PROV-MS-001 (Screening Clinic)</option>
                    <option value="DIRECT">Direct Family / Self-Referral</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">Referral Transmission Method</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { id: 'ehr_electronic_portal', title: 'Electronic Portal', sub: 'Fastest · Recommended' },
                    { id: 'paper_fax', title: 'Paper Fax', sub: 'High bounce risk' },
                    { id: 'phone_voicemail', title: 'Phone / Voicemail', sub: 'Manual follow-up' },
                  ].map((ch) => {
                    const selected = form.transmission_channel === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() =>
                          setForm({ ...form, transmission_channel: ch.id as IntakePayload['transmission_channel'] })
                        }
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          selected
                            ? ch.id === 'paper_fax'
                              ? 'border-red-500 bg-red-50 ring-2 ring-red-500/15'
                              : 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="text-sm font-semibold text-slate-900">{ch.title}</div>
                        <div className="text-xs text-slate-500">{ch.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, requires_medicaid: !form.requires_medicaid })}
                  className={`p-3.5 rounded-xl border text-left flex items-center gap-3 transition cursor-pointer ${
                    form.requires_medicaid
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <ShieldCheck className={`w-5 h-5 ${form.requires_medicaid ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span className="text-sm font-semibold text-slate-900">Medicaid Coverage Required</span>
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, part_c_only: !form.part_c_only })}
                  className={`p-3.5 rounded-xl border text-left flex items-center gap-3 transition cursor-pointer ${
                    form.part_c_only
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <Languages className={`w-5 h-5 ${form.part_c_only ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span className="text-sm font-semibold text-slate-900">Part C Enrolled Providers Only</span>
                </button>
              </div>

              {form.transmission_channel === 'paper_fax' && (
                <Alert variant="destructive" className="rounded-xl">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>High Bounce Risk</AlertTitle>
                  <AlertDescription>
                    Paper fax historically triggers 100% of 4-hop breaches in MS (72.8d avg). Our assistant will
                    recommend an electronic pathway instead.
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </>
        )}

        {step === 4 && (
          <>
            <CardHeader className="border-b border-slate-100 bg-slate-50/50 pb-4">
              <CardTitle className="text-lg">Review &amp; Find Best &le;45-Day Route</CardTitle>
              <CardDescription>Confirm the referral details below to launch the triage workspace.</CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-5 text-sm">
                <div><span className="text-slate-500">State:</span> <strong>Mississippi (MS)</strong></div>
                <div><span className="text-slate-500">Referral Date:</span> <strong>{form.referral_date}</strong></div>
                <div><span className="text-slate-500">Child Age:</span> <strong>{form.child_age_months} months</strong></div>
                <div><span className="text-slate-500">Concern:</span> <strong>{form.concern_domain}</strong></div>
                <div><span className="text-slate-500">Neighborhood Tract:</span> <strong>{form.home_tract_geoid}</strong></div>
                <div><span className="text-slate-500">Income Band:</span> <strong>{form.income_fpl_band}</strong></div>
                <div><span className="text-slate-500">Language:</span> <strong>{form.requires_bilingual ? 'Spanish (Bilingual)' : 'English'}</strong></div>
                <div><span className="text-slate-500">Referring Clinic:</span> <strong>{form.source_provider_id}</strong></div>
                <div><span className="text-slate-500">Medicaid:</span> <strong>{form.requires_medicaid ? 'Yes' : 'No'}</strong></div>
                <div><span className="text-slate-500">Zero-Vehicle:</span> <strong>{!form.has_vehicle ? 'Yes' : 'No'}</strong></div>
                <div><span className="text-slate-500">Public Transit OK:</span> <strong>{form.public_transit_ok ? 'Yes' : 'No'}</strong></div>
              </div>
            </CardContent>
          </>
        )}

        {/* Footer Nav */}
        <div className="flex justify-between items-center px-6 py-4 bg-slate-50/70 border-t border-slate-100">
          {step > 1 ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(step - 1)}
              className="h-10 px-5 rounded-xl border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold shadow-xs cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" /> Back
            </Button>
          ) : (
            <span />
          )}

          {step < 4 ? (
            <Button
              type="button"
              onClick={() => setStep(step + 1)}
              className="h-10 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm cursor-pointer"
            >
              Next Step <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => onSubmit(form)}
              className="h-10 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 mr-1.5" /> Submit &amp; Find &le;45-Day Route
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

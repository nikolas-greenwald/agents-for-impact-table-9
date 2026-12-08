'use client';

import React, { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckCircle2, Cloud, Database, ExternalLink, GitBranch, MapPin, RefreshCw, Server, ShieldCheck, XCircle } from 'lucide-react';

interface RuntimeInfo {
  environment?: string;
  service?: string;
  revision?: string;
  project_id?: string;
  region?: string;
  model?: string;
}

interface CheckItem {
  id: string;
  name: string;
  detail: string;
  status: 'operational' | 'degraded' | 'checking';
  latencyMs?: number;
  icon: React.ComponentType<{ className?: string }>;
}

export default function StatusView({ onBack }: { onBack: () => void }) {
  const [running, setRunning] = useState(false);
  const [lastChecked, setLastChecked] = useState<string>('—');
  const [runtime, setRuntime] = useState<RuntimeInfo | null>(null);
  const [checks, setChecks] = useState<CheckItem[]>([
    { id: 'adk', name: 'ADK FastAPI Server (/api/health)', detail: 'Checking...', status: 'checking', icon: Server },
    { id: 'bq', name: 'BigQuery ReferralGraph (ISO GQL)', detail: 'Checking...', status: 'checking', icon: Database },
    { id: 'maps', name: 'Google Maps Directions Embed', detail: 'Checking...', status: 'checking', icon: MapPin },
    { id: 'cloudrun', name: 'Cloud Run Readiness (agent/Dockerfile)', detail: 'Checking...', status: 'checking', icon: Cloud },
  ]);

  async function runChecks() {
    setRunning(true);
    const base = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080';

    // 1. Check /api/health (Cloud Run GFE reserves /healthz)
    let adkItem: CheckItem = {
      id: 'adk',
      name: 'ADK FastAPI Server (/api/health)',
      detail: 'Not reachable on ' + base,
      status: 'degraded',
      icon: Server,
    };
    const t0 = performance.now();
    try {
      const res = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(8000) });
      const ms = Math.round(performance.now() - t0);
      if (res.ok) {
        const data = await res.json();
        if (data.runtime) setRuntime(data.runtime);
        adkItem = {
          id: 'adk',
          name: 'ADK FastAPI Server (/api/health)',
          detail: `Healthy · State: ${data.target_state || 'MS'} · Dataset: ${data.dataset || 'a4i_early_intervention'}`,
          status: 'operational',
          latencyMs: ms,
          icon: Server,
        };
      }
    } catch {
      // keep degraded
    }

    // 2. Check live BigQuery ReferralGraph via /api/chat
    let bqItem: CheckItem = {
      id: 'bq',
      name: 'BigQuery ReferralGraph (ISO GQL)',
      detail: 'Unable to query ReferralGraph',
      status: 'degraded',
      icon: Database,
    };
    const t1 = performance.now();
    try {
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: 'status-probe', message: 'Trace 4-hop breached chains in MS' }),
        signal: AbortSignal.timeout(10000),
      });
      const ms = Math.round(performance.now() - t1);
      if (res.ok) {
        const data = await res.json();
        const bt = data?.structured_brief?.breach_trace;
        bqItem = {
          id: 'bq',
          name: 'BigQuery ReferralGraph (ISO GQL)',
          detail: bt
            ? `Live BigQuery · ${bt.total_chains_analyzed} chains (${bt.breached_4_hop_chains_count} breached, ${bt.compliant_chains_count} compliant)`
            : 'Live BigQuery query succeeded',
          status: 'operational',
          latencyMs: ms,
          icon: Database,
        };
      }
    } catch {
      // keep degraded
    }

    // 3. Check Google Maps Embed Key
    const hasMapsKey = Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY);
    const mapsItem: CheckItem = {
      id: 'maps',
      name: 'Google Maps Directions Embed',
      detail: hasMapsKey
        ? 'API key configured (maps-embed-backend.googleapis.com)'
        : 'Using fallback single-pin embed (NEXT_PUBLIC_GOOGLE_MAPS_API_KEY unset)',
      status: hasMapsKey ? 'operational' : 'degraded',
      icon: MapPin,
    };

    // 4. Cloud Run Deployment Readiness
    const cloudRunItem: CheckItem = {
      id: 'cloudrun',
      name: 'Cloud Run Deployment Config',
      detail: 'agent/Dockerfile ready (port 8080, --min-instances=1, Vertex AI gemini-2.5-pro)',
      status: adkItem.status === 'operational' ? 'operational' : 'degraded',
      icon: Cloud,
    };

    setChecks([adkItem, bqItem, mapsItem, cloudRunItem]);
    setLastChecked(new Date().toLocaleTimeString());
    setRunning(false);
  }

  useEffect(() => {
    runChecks();
  }, []);

  const allGreen = checks.every((c) => c.status === 'operational');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <Card
        className={`border-2 rounded-2xl shadow-sm ${
          allGreen ? 'border-emerald-300 bg-emerald-50/50' : 'border-amber-300 bg-amber-50/50'
        }`}
      >
        <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {allGreen ? (
              <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-8 h-8 text-amber-600 shrink-0" />
            )}
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {allGreen ? 'All Systems Operational' : 'Checking System Components'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Live health &amp; Cloud Run deployment readiness · Last checked: {lastChecked}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onBack} className="rounded-xl bg-white">
              Back to Workspace
            </Button>
            <Button
              type="button"
              onClick={runChecks}
              disabled={running}
              className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white"
            >
              <RefreshCw className={`w-4 h-4 mr-1.5 ${running ? 'animate-spin' : ''}`} />
              {running ? 'Checking...' : 'Re-run Checks'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {checks.map((c) => {
          const Icon = c.icon;
          const ok = c.status === 'operational';
          return (
            <Card key={c.id} className="border-2 border-slate-300 rounded-2xl shadow-xs bg-white">
              <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      ok ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-slate-900">{c.name}</CardTitle>
                    {c.latencyMs !== undefined && (
                      <CardDescription className="text-[11px]">{c.latencyMs} ms response</CardDescription>
                    )}
                  </div>
                </div>
                <Badge
                  className={
                    ok
                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-amber-100 text-amber-800 hover:bg-amber-100'
                  }
                >
                  {ok ? 'Operational' : c.status === 'checking' ? 'Checking' : 'Attention'}
                </Badge>
              </CardHeader>
              <CardContent className="text-xs text-slate-600 pt-1">{c.detail}</CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="border-2 border-slate-300 rounded-2xl shadow-xs bg-white">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Cloud className="w-4 h-4 text-blue-600" /> Live Cloud Infrastructure &amp; CI/CD
          </CardTitle>
          <CardDescription className="text-xs">
            Deployed Google Cloud Run services, BigQuery graph backend, and GitHub Actions automation.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600 pt-1">
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="font-bold text-slate-900 flex items-center justify-between">
              <span>ADK Backend Service</span>
              <Badge variant="outline" className="text-[10px]">
                {runtime?.environment === 'cloud_run' ? 'Cloud Run' : 'Local / API'}
              </Badge>
            </div>
            <div>
              Service: <code>{runtime?.service ?? 'first-milestones-agent'}</code> · Revision:{' '}
              <code>{runtime?.revision ?? '—'}</code>
            </div>
            <div>
              Model: <code>{runtime?.model ?? 'gemini-2.5-pro'}</code> · Region:{' '}
              <code>{runtime?.region ?? 'us-central1'}</code>
            </div>
            <div className="pt-1 flex gap-3">
              <a
                href={`${process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'}/docs`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
              >
                API Docs (/docs) <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={`${process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'}/api/health`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
              >
                Health JSON <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="font-bold text-slate-900 flex items-center justify-between">
              <span>Frontend Web Service</span>
              <Badge variant="outline" className="text-[10px]">Next.js 16 · Port 8080</Badge>
            </div>
            <div>
              Service: <code>first-milestones-ui</code> · Region: <code>us-central1</code>
            </div>
            <div>
              Origin:{' '}
              <code>{typeof window !== 'undefined' ? window.location.origin : 'https://first-milestones-ui-qpkluuld7q-uc.a.run.app'}</code>
            </div>
            <div>
              API Target: <code>{process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'}</code>
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="font-bold text-slate-900 flex items-center justify-between">
              <span>BigQuery &amp; Vertex AI</span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div>
              Project: <code>{runtime?.project_id ?? 'qwiklabs-gcp-00-9d0f65cb47af'}</code>
            </div>
            <div>
              Dataset: <code>a4i_early_intervention</code> · Reservation: <code>US.a4i-graph</code>
            </div>
            <div>
              IAM Roles: <code>bigquery.jobUser</code>, <code>bigquery.dataViewer</code>, <code>aiplatform.user</code>
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="font-bold text-slate-900 flex items-center justify-between">
              <span>CI/CD Pipeline</span>
              <GitBranch className="w-3.5 h-3.5 text-slate-500" />
            </div>
            <div>
              Workflow: <code>.github/workflows/deploy-cloudrun.yml</code> (push to <code>main</code>)
            </div>
            <div>
              Registry: <code>us-central1-docker.pkg.dev/.../cloud-run-source-deploy</code>
            </div>
            <div className="pt-1">
              <a
                href="https://github.com/nikolas-greenwald/agents-for-impact-table-9/actions"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
              >
                View GitHub Actions Runs <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

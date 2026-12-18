import type { Metadata } from "next";
import { headers } from "next/headers";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { listApiRequests } from "@/lib/api";
import { resetDemoDataAction } from "@/lib/actions";
import { ApiLogTable } from "@/components/ApiLogTable";
import { AutoRefresh } from "@/components/AutoRefresh";
import { PageHeader, Pill, SectionHeader } from "@/components/ui";
import { ResetDemoButton } from "@/components/ResetDemoButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Integrations" };

const ENDPOINTS: { method: string; path: string; purpose: string; who: string }[] = [
  { method: "GET", path: "/patients/lookup?phone=…", purpose: "Match caller ID (or MRN, or last name + DOB) to a chart. Identity fields only.", who: "ZCC flow · ZVA" },
  { method: "POST", path: "/patients/verify", purpose: "Confirm a spoken/keyed DOB without exposing the DOB to the bot.", who: "ZVA · IVR" },
  { method: "GET", path: "/patients/{id}", purpose: "Full chart: demographics, current Rx, open cases, upcoming visits.", who: "ZVA · agent tools" },
  { method: "GET", path: "/patients/{id}/prescriptions", purpose: "Rx + shipping status with a ready-to-read summary sentence.", who: "ZVA" },
  { method: "GET", path: "/cases?patientId=…", purpose: "Open cases for a patient, phone number or engagement.", who: "ZCC flow · ZVA" },
  { method: "POST", path: "/cases", purpose: "Open a case (routes to a queue by category) and return a read-back message.", who: "ZVA · ZCC flow" },
  { method: "GET", path: "/cases/{caseNumber}", purpose: "Case detail and notes timeline.", who: "ZVA" },
  { method: "PATCH", path: "/cases/{caseNumber}", purpose: "Change status, priority, queue or assignee; add a note.", who: "ZCC flow" },
  { method: "POST", path: "/cases/{caseNumber}/notes", purpose: "Append a note, e.g. a virtual agent transcript summary.", who: "ZVA" },
];

export default async function IntegrationsPage() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const origin = `${proto}://${h.get("host")}`;
  const base = `${origin}/api/v1`;
  const configured = Boolean(getCloudflareContext().env.EHR_API_KEY);
  const log = await listApiRequests(40);

  const examples = [
    {
      title: "1 · Look up the caller (ZCC flow, on inbound)",
      body: `curl -s "${base}/patients/lookup?phone=%2B15125550134" \\\n  -H "x-api-key: $EHR_API_KEY"`,
    },
    {
      title: "2 · Verify identity (shared household phone → DOB disambiguates)",
      body: `curl -s -X POST "${base}/patients/verify" \\\n  -H "x-api-key: $EHR_API_KEY" -H "content-type: application/json" \\\n  -d '{"phone":"+15125550134","dateOfBirth":"11/02/1981"}'`,
    },
    {
      title: "3 · Read back prescription status (ZVA)",
      body: `curl -s "${base}/patients/pt_1003/prescriptions" -H "x-api-key: $EHR_API_KEY"`,
    },
    {
      title: "4 · Open a case before transferring to a live agent",
      body: `curl -s -X POST "${base}/cases" \\\n  -H "x-api-key: $EHR_API_KEY" -H "x-client-name: Zoom Virtual Agent" \\\n  -H "content-type: application/json" \\\n  -d '{"patientId":"pt_1005","category":"order-shipping","rxNumber":"RX-4410611",\n       "subject":"Where is my tretinoin order?","channel":"virtual-agent",\n       "engagementId":"<zoom engagement id>",\n       "note":"Caller verified. Tracking shows delay; caller wants a reship."}'`,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <AutoRefresh seconds={5} />
      <PageHeader
        title="Integrations"
        subtitle="How Zoom Contact Center and Zoom Virtual Agent connect to the EHR."
        actions={
          <a href="/api/v1/openapi.json" className="btn-secondary" target="_blank" rel="noreferrer">
            OpenAPI spec ↗
          </a>
        }
      />

      <section className="mb-8 grid grid-cols-3 gap-4">
        <IntegrationCard
          title="Smart Embed"
          status={<Pill tone="green">Embedded</Pill>}
          body="Zoom agent call bar docked in the console. Screen pop by caller ID (multi-match for shared phones), click-to-dial, and call-log write-back linked to cases by engagement ID."
        />
        <IntegrationCard
          title="REST API · /api/v1"
          status={configured ? <Pill tone="green">API key set</Pill> : <Pill tone="rose">EHR_API_KEY missing</Pill>}
          body="Patient lookup, DOB verification, Rx status and case create/update for ZCC flow HTTP calls and Zoom Virtual Agent tools. Authenticated with an x-api-key header."
        />
        <IntegrationCard
          title="MCP server · /mcp"
          status={<Pill tone="slate">OAuth 2.1</Pill>}
          body="The same patient and case tools exposed over Model Context Protocol for Zoom AI Companion and other MCP clients."
        />
      </section>

      <section className="mb-8">
        <SectionHeader
          title="Live request log"
          action={<span className="text-[11px] text-muted">Auto-refreshes every 5s</span>}
        />
        <ApiLogTable entries={log} />
      </section>

      <section className="mb-8">
        <SectionHeader title="Endpoints" action={<span className="font-mono text-[11px] text-muted">{base}</span>} />
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <tbody>
              {ENDPOINTS.map((e) => (
                <tr key={e.method + e.path} className="border-t border-border first:border-t-0 align-top">
                  <td className="w-16 px-4 py-2.5">
                    <span className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${METHOD_STYLE[e.method]}`}>{e.method}</span>
                  </td>
                  <td className="px-2 py-2.5 font-mono text-xs">{e.path}</td>
                  <td className="px-4 py-2.5 text-xs">{e.purpose}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right text-[11px] text-muted">{e.who}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mb-8">
        <SectionHeader title="Try it" />
        <div className="grid grid-cols-2 gap-4">
          {examples.map((ex) => (
            <div key={ex.title} className="card overflow-hidden">
              <div className="border-b border-border px-4 py-2 text-xs font-medium">{ex.title}</div>
              <pre className="overflow-x-auto bg-brand-dark px-4 py-3 font-mono text-[11px] leading-relaxed text-emerald-50">{ex.body}</pre>
            </div>
          ))}
        </div>
      </section>

      <section className="card flex items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-sm font-semibold">Reset demo data</h2>
          <p className="text-xs text-muted">
            Restores the 16 fictional patients, cases and calls, with timestamps relative to now, and clears the request log. Do this before each
            customer session.
          </p>
        </div>
        <ResetDemoButton action={resetDemoDataAction} />
      </section>
    </div>
  );
}

const METHOD_STYLE: Record<string, string> = {
  GET: "bg-sky-50 text-sky-700",
  POST: "bg-brand-tint text-accent",
  PATCH: "bg-amber-50 text-amber-800",
};

function IntegrationCard({ title, status, body }: { title: string; status: React.ReactNode; body: string }) {
  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {status}
      </div>
      <p className="text-xs leading-relaxed text-muted">{body}</p>
    </div>
  );
}

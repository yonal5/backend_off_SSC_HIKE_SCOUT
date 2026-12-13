import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, RefreshCw, Download, Search, AlertTriangle, ShieldCheck } from "lucide-react";
import Shell from "../components/Shell";
import api from "../api";

const labels = { all: "All activity", admin: "Administrative changes", scan: "Checkpoint scans", qr: "QR pass history" };
const time = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString("en-LK", { timeZone: "Asia/Colombo" }) : "—";
const inputClass = "w-full rounded-xl border border-scout-border bg-white px-3 py-2.5 text-sm text-scout-primary outline-none focus:ring-2 focus:ring-scout-accent/50";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-xl border border-scout-border bg-white px-4 py-2.5 text-sm font-semibold text-scout-primary hover:bg-scout-surface disabled:opacity-50";

export default function ActivityCentre() {
  const [source, setSource] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [auto, setAuto] = useState(true);
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    pending.current = false;
    setData(null);
    setLoading(true);
    setError("");
    async function load() {
      if (!active || pending.current) return;
      if (!navigator.onLine) { setError("Offline. Reconnect to retrieve activity records."); setLoading(false); return; }
      pending.current = true;
      setLoading(true);
      try {
        const response = await api.get("/activity-centre", { params: { source, ...(from ? { from } : {}), ...(to ? { to } : {}) }, signal: controller.signal, timeout: 15000 });
        if (!Array.isArray(response.data?.records)) throw new Error("Invalid activity response");
        if (active) { setData(response.data); setError(""); }
      } catch (e) {
        if (active) {
          if ([401, 403].includes(e.response?.status)) setData(null);
          setError(e.response?.data?.message || e.message || "Could not retrieve activity.");
        }
      } finally { if (active) { pending.current = false; setLoading(false); } }
    }
    load();
    const timer = auto ? setInterval(() => { if (!document.hidden) load(); }, 20000) : null;
    const disconnected = () => setError("Connection unavailable. Displayed records may be outdated.");
    window.addEventListener("online", load);
    window.addEventListener("offline", disconnected);
    return () => { active = false; controller.abort(); if (timer !== null) clearInterval(timer); window.removeEventListener("online", load); window.removeEventListener("offline", disconnected); };
  }, [source, from, to, refresh, auto]);

  const rows = useMemo(() => {
    const search = query.trim().toLowerCase();
    return (data?.records || []).filter(r => !search || [r.action, r.actor, r.entity, r.reference, r.detail].some(v => String(v || "").toLowerCase().includes(search)));
  }, [data, query]);

  function download() {
    if (!data || error || loading) return;
    const blob = new Blob([JSON.stringify({ generatedAt: data.generatedAt, source, from, to, search: query, truncated: data.truncated, records: rows }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `GLGMCT-activity-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <Shell admin>
      <main className="mx-auto w-full max-w-[1600px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <header className="rounded-3xl bg-scout-primary p-6 text-white sm:p-8">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-scout-accent"><Activity size={20}/> GLGMCT · Audit Centre</div>
          <h1 className="text-3xl font-bold sm:text-4xl">Advanced Activity Logs</h1>
          <p className="mt-2 max-w-3xl text-sm text-white/70">Review recorded staff actions, checkpoint check-ins and retained QR pass history.</p>
        </header>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[["Loaded records", data?.records.length], ["Admin actions", data?.records.filter(r => r.source === "admin").length], ["Hike scans", data?.records.filter(r => r.source === "scan").length], ["QR events", data?.records.filter(r => r.source === "qr").length]].map(([label, value]) => <div key={label} className="rounded-2xl border border-scout-border bg-white p-4"><p className="text-xs font-semibold text-scout-muted">{label}</p><p className="mt-2 text-3xl font-bold text-scout-primary">{value ?? "—"}</p></div>)}
        </div>
        <section className="space-y-4 rounded-2xl border border-scout-border bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-bold text-scout-primary">Activity filters</h2><p className="text-xs text-scout-muted">Dates and times use Sri Lanka time.</p></div>
            <div className="flex flex-wrap gap-2"><button type="button" className={buttonClass} onClick={() => setRefresh(v => v + 1)} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""}/> Refresh</button><button type="button" className={buttonClass} disabled={!data || !!error || loading || !rows.length} onClick={download}><Download size={16}/> Export filtered JSON</button></div>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <label className="space-y-1 text-xs font-semibold text-scout-muted">Source<select className={inputClass} value={source} onChange={e => setSource(e.target.value)}>{Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            <label className="space-y-1 text-xs font-semibold text-scout-muted">From<input type="date" className={inputClass} value={from} onChange={e => setFrom(e.target.value)}/></label>
            <label className="space-y-1 text-xs font-semibold text-scout-muted">To<input type="date" className={inputClass} value={to} onChange={e => setTo(e.target.value)}/></label>
            <label className="space-y-1 text-xs font-semibold text-scout-muted">Search loaded records<div className="relative"><Search size={16} className="pointer-events-none absolute left-3 top-3 text-scout-muted"/><input className={`${inputClass} pl-9`} value={query} onChange={e => setQuery(e.target.value)} placeholder="Action, staff, school…"/></div></label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-scout-muted"><label className="flex items-center gap-2"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} className="accent-scout-accent"/> Auto-refresh every 20 seconds</label><span>{data ? `Retrieved: ${time(data.generatedAt)}` : loading ? "Loading…" : "No data retrieved"}</span></div>
        </section>
        {error && <div role="alert" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle size={18} className="shrink-0"/><span>{error}{data ? " Last successful results shown." : ""}</span></div>}
        {data?.truncated && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Showing the latest {data.limit} records for these filters. Narrow the date range or select a source to inspect older activity. Search and export apply to loaded records only.</p>}
        <section className="overflow-hidden rounded-2xl border border-scout-border bg-white">
          <div className="flex items-center justify-between gap-2 border-b border-scout-border p-4"><h2 className="font-bold text-scout-primary">Activity timeline</h2><span className="text-xs text-scout-muted">{rows.length} shown</span></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-scout-surface text-xs uppercase tracking-wide text-scout-muted"><tr>{["Time (SL)", "Action", "Administrator", "Record", "Details"].map(t => <th key={t} className="px-4 py-3">{t}</th>)}</tr></thead><tbody className="divide-y divide-scout-border/60">{rows.map(r => <tr key={r.id} className="hover:bg-scout-surface/50"><td className="whitespace-nowrap px-4 py-3 text-xs text-scout-muted">{time(r.time)}</td><td className="px-4 py-3 font-semibold text-scout-primary">{r.action}<span className="mt-1 block text-xs font-normal text-scout-muted">{labels[r.source]}</span></td><td className="px-4 py-3">{r.actor}</td><td className="px-4 py-3 text-xs">{r.entity}<span className="mt-1 block max-w-[220px] break-all text-scout-muted">{r.reference}</span></td><td className="px-4 py-3 text-xs text-scout-secondary">{r.detail}{r.source === "scan" && <span className="mt-1 block text-scout-muted">Scan time: {time(r.scannedAt)} ({r.timeSource === "device" ? "device — unverified" : r.timeSource})</span>}</td></tr>)}</tbody></table></div>
          {!rows.length && <p className="p-8 text-center text-sm text-scout-muted">{loading ? "Loading activity…" : error && !data ? "Activity unavailable." : "No matching records in the loaded results."}</p>}
        </section>
        <div className="flex items-start gap-3 rounded-xl border border-scout-border bg-scout-surface p-4 text-xs text-scout-secondary"><ShieldCheck size={20} className="shrink-0"/><p>Read-only history from existing records, not a tamper-proof audit trail. QR revocation operators were not stored by the original system. Earlier reissued or deleted passes and unlogged changes cannot be reconstructed. Sensitive log details and QR credentials are excluded. Exported activity contains internal staff and school information; store securely.</p></div>
      </main>
    </Shell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { getReal } from "@/lib/returns";
import { FACTS, SITE_URL } from "@/lib/seo";

export const revalidate = 300;

const NAMES: Record<string, string> = {
  kitchen: "Kitchen Money AI", gold: "Gold AI", crypto: "Crypto AI", ecom: "Ecom AI", sat: "Satellite AI", prompt: "Prompts AI",
};
const name = (slug: string) => NAMES[slug] ?? slug;
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const pct = (r: number) => `${r > 0 ? "+" : ""}${Number(r.toFixed(2))}%`;

export const metadata: Metadata = {
  title: "Monthly records · Capital 50 AI",
  description: "Every published monthly result for each Capital 50 AI strategy, losing months included, in one table: Kitchen Money AI, Gold AI, Crypto AI, Ecom AI, Satellite AI and Prompts AI.",
  alternates: { canonical: `${SITE_URL}/records` },
  openGraph: { title: "Monthly records · Capital 50 AI", url: `${SITE_URL}/records`, siteName: "Capital 50 AI", images: [`${SITE_URL}/og.png`], type: "website" },
};

export default async function Records() {
  const real = await getReal();
  const slugs = Object.keys(real.records);
  const months = [...new Set(slugs.flatMap((s) => real.records[s].map((x) => x.ym)))].sort().reverse();
  const at = (s: string, ym: string) => real.records[s].find((x) => x.ym === ym)?.r;
  const stats = slugs.map((s) => {
    const rs = real.records[s].map((x) => x.r);
    return { s, n: rs.length, losing: rs.filter((r) => r < 0).length, best: Math.max(...rs), worst: Math.min(...rs),
      avg: rs.reduce((a, r) => a + r, 0) / (rs.length || 1), from: real.records[s][0]?.ym };
  });
  const latest = months[0];
  const mtd = real.mtd;

  const dataset = {
    "@context": "https://schema.org", "@type": "Dataset",
    name: "Capital 50 AI monthly strategy results",
    description: "Monthly percentage result of each Capital 50 AI strategy, as published by Capital 50 AI, including losing months.",
    url: `${SITE_URL}/records`, creator: { "@type": "Organization", name: "Capital 50 AI", url: `${SITE_URL}/` },
    temporalCoverage: months.length ? `${months.at(-1)}/${latest}` : undefined,
    variableMeasured: slugs.map((s) => `${name(s)} monthly return (%)`),
    isAccessibleForFree: true,
  };

  return (
    <main className="post" style={{ maxWidth: 1100, margin: "0 auto", padding: "0 16px" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dataset).replace(/</g, "\\u003c") }} />
      <h1>Monthly records</h1>
      <p className="meta" style={{ maxWidth: 760 }}>
        Every published monthly result for each strategy, as reported by Capital 50 AI, including losing months.
        {latest ? ` Latest published month: ${monthLabel(latest)}.` : ""} The fee (2.5% of a month&apos;s positive profit) is taken after these results.
        Independent audit: not yet published.
      </p>

      <h2 id="summary">Summary by strategy</h2>
      <div className="tbl">
        <table>
          <thead><tr><th>Strategy</th><th>Since</th><th>Months</th><th>Losing months</th><th>Best month</th><th>Worst month</th><th>Average month</th></tr></thead>
          <tbody>
            {stats.map((x) => (
              <tr key={x.s}>
                <td><b>{name(x.s)}</b></td><td>{x.from ? monthLabel(x.from) : "—"}</td><td>{x.n}</td><td>{x.losing}</td>
                <td>{x.n ? pct(x.best) : "—"}</td><td>{x.n ? pct(x.worst) : "—"}</td><td>{x.n ? pct(x.avg) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {mtd && (
        <>
          <h2 id="this-month">{monthLabel(String(mtd.ym))} so far (estimate)</h2>
          <p className="meta">Month-to-date figures change until the month ends and is published.</p>
          <div className="tbl"><table>
            <thead><tr>{slugs.map((s) => <th key={s}>{name(s)}</th>)}</tr></thead>
            <tbody><tr>{slugs.map((s) => <td key={s}>{typeof mtd[s] === "number" ? pct(mtd[s] as number) : "—"}</td>)}</tr></tbody>
          </table></div>
        </>
      )}

      <h2 id="monthly">Month by month</h2>
      <div className="tbl">
        <table>
          <thead><tr><th>Month</th>{slugs.map((s) => <th key={s}>{name(s)}</th>)}</tr></thead>
          <tbody>
            {months.map((ym) => (
              <tr key={ym}>
                <td><b>{monthLabel(ym)}</b></td>
                {slugs.map((s) => {
                  const r = at(s, ym);
                  return <td key={s} style={{ color: r != null && r < 0 ? "#A3123F" : undefined, whiteSpace: "nowrap" }}>{r == null ? "—" : pct(r)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 id="read-this">How to read this</h2>
      <ul>
        <li>Each figure is that strategy&apos;s result for the month, before the 2.5% fee on positive profit.</li>
        <li>Negative months are shown in red and count towards every average above.</li>
        <li>{FACTS.risk}</li>
        <li>Want the basics first? Read <Link href="/blog/what-is-capital-50-ai">What is Capital 50 AI?</Link></li>
      </ul>
    </main>
  );
}

import Link from "next/link";
import "@/app/blog/blog.css";

// Header and footer for the server-rendered public pages (guides, records), in the public site's look.
export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="c50b">
      <header>
        <div className="bar">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="brand" href="/"><img src="/icon-192.png" alt="" width={30} height={30} />Capital 50 <i>AI</i></a>
          <nav className="nav">
            <Link href="/records" className="hide-sm">Records</Link>
            <Link href="/blog" className="hide-sm">Guides</Link>
            <a href="/auth.html" className="pill">Log in</a>
            <a href="/auth.html#signup" className="pill pri">Sign up</a>
          </nav>
        </div>
      </header>
      {children}
      <footer>
        <div className="wrap">
          <p>Capital 50 AI · Registered in Ecuador, reg. no. 895897786 · <Link href="/records">Monthly records</Link> · <Link href="/blog">Guides</Link></p>
          <p>Investing carries risk. You can lose some or all of the money you invest. Past results do not predict future results. Nothing here is investment advice.</p>
        </div>
      </footer>
    </div>
  );
}

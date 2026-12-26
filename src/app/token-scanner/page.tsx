import type { Metadata } from 'next';
import { ToolPageShell } from '@/components/tools/ToolPageShell';
import { TokenScannerTool } from '@/components/tools/TokenScannerTool';

export const metadata: Metadata = {
  title: 'Free Token Honeypot, Rug Pull & Phishing Address Scanner',
  description:
    'Scan any EVM token contract, recipient address, or dApp URL for honeypots, high sell tax, hidden owners, blacklist functions, and phishing flags powered by GoPlus.',
  alternates: { canonical: '/token-scanner' },
};

export default function TokenScannerPage() {
  return (
    <ToolPageShell
      activePath="/token-scanner"
      eyebrow="Pre-Sign Contract & Phishing Audit"
      title="Free Token & Address Risk Scanner"
      subtitle="Detect honeypots, hidden owners, sell tax traps, sanctioned addresses, and flagged dApp URLs before you ever sign an approval or transfer."
    >
      <TokenScannerTool />

      <section className="neu-card-sm p-6 border border-white/60 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <h2 className="font-black text-slate-900 mb-1">Honeypot & Tax Checks</h2>
          <p className="text-slate-600 leading-relaxed">
            Flags contracts that block sells, enforce &gt;10% sell tax, pause transfers, or allow owners to mutate balances.
          </p>
        </div>
        <div>
          <h2 className="font-black text-slate-900 mb-1">Address Reputation</h2>
          <p className="text-slate-600 leading-relaxed">
            Checks recipient addresses against phishing, drainer, theft, and OFAC/sanction watchlists before transfer.
          </p>
        </div>
        <div>
          <h2 className="font-black text-slate-900 mb-1">SSRF-Protected Proxy</h2>
          <p className="text-slate-600 leading-relaxed">
            Runs server-side via <code className="font-mono">/api/scan</code> to protect client IP metadata while blocking private/internal targets.
          </p>
        </div>
      </section>
    </ToolPageShell>
  );
}

import type { Metadata } from 'next';
import { ToolPageShell } from '@/components/tools/ToolPageShell';
import { ApprovalCheckerTool } from '@/components/tools/ApprovalCheckerTool';

export const metadata: Metadata = {
  title: 'ERC-20 Token Approval & Unlimited Allowance Checker',
  description:
    'Audit active ERC-20 token allowances across Ethereum, Base, Arbitrum, Optimism, and Polygon DEX routers & bridges. Identify unlimited spender exposure quickly.',
  alternates: { canonical: '/approval-checker' },
};

export default function ApprovalCheckerPage() {
  return (
    <ToolPageShell
      activePath="/approval-checker"
      eyebrow="ERC-20 Allowance Hygiene"
      title="ERC-20 Token Approval Checker"
      subtitle="Paste any 0x address to inspect active and unlimited token allowances across Uniswap, LiFi Diamond, 1inch, ParaSwap, 0x, and Across Bridge."
    >
      <ApprovalCheckerTool />

      <section className="neu-card-sm p-6 border border-white/60 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div>
          <h2 className="font-black text-slate-900 mb-1">Why Unlimited Approvals Leak Funds</h2>
          <p className="text-slate-600 leading-relaxed">
            Signing <code className="font-mono">MaxUint256</code> approvals grants a smart contract permission to move your entire token balance indefinitely. If that router is exploited months later, funds remain exposed.
          </p>
        </div>
        <div>
          <h2 className="font-black text-slate-900 mb-1">How Batched Audits Work</h2>
          <p className="text-slate-600 leading-relaxed">
            Queries run directly against on-chain <code className="font-mono">allowance(owner, spender)</code> view methods via batched JSON-RPC calls with zero wallet connection required to read.
          </p>
        </div>
      </section>
    </ToolPageShell>
  );
}

import type { Metadata } from 'next';
import { ToolPageShell } from '@/components/tools/ToolPageShell';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'ABD Wallet privacy policy for abdwallet.com and the ABD Wallet Chrome extension. Zero logs, zero server-side key storage, zero user tracking.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <ToolPageShell
      activePath="/burner-wallet"
      eyebrow="Privacy & Data Handling"
      title="ABD Wallet Privacy Policy"
      subtitle="Applies to https://www.abdwallet.com and the ABD Wallet Manifest V3 browser extension."
    >
      <div className="neu-card p-6 sm:p-8 border border-white/60 space-y-5 text-xs sm:text-sm text-slate-700 leading-relaxed">
        <section className="space-y-1.5">
          <h2 className="text-sm font-black text-slate-950">1. Non-Custodial Client-Side Execution</h2>
          <p>
            ABD Wallet does not create accounts, collect KYC documents, or store private keys, seed phrases, or
            passphrases on any server. Key generation, PBKDF2 key derivation, AES-256-GCM encryption, and transaction
            signing execute strictly inside your local browser or extension storage.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-sm font-black text-slate-950">2. Chrome Extension Data Access</h2>
          <p>
            The ABD Wallet extension stores only your encrypted vault blob inside Chrome local storage and temporary
            unlocked session state inside Chrome session storage (cleared on browser exit or manual wipe). Web page
            injection is limited strictly to exposing the standard EIP-1193 <code className="font-mono">window.ethereum</code>{' '}
            provider so decentralized applications can request explicit user-approved signatures.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-sm font-black text-slate-950">3. Third-Party Blockchain & Security Requests</h2>
          <p>
            When querying balances, gas fees, token prices, swap quotes, or GoPlus security checks, requests containing
            only public blockchain addresses, contract addresses, or transaction calldata are relayed to RPC nodes and
            public APIs (such as Alchemy, Etherscan, CoinGecko, LI.FI, and GoPlus). We do not sell user data or run
            advertising trackers.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-sm font-black text-slate-950">4. Open Source Verification</h2>
          <p>
            Full application and extension source code can be audited publicly at{' '}
            <a
              href="https://github.com/dolphinay1/abdwallet"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-slate-950 underline underline-offset-2"
            >
              github.com/dolphinay1/abdwallet
            </a>
            .
          </p>
        </section>
      </div>
    </ToolPageShell>
  );
}

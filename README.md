![ABD Wallet — Spawn. Use. Burn.](./public/og-image.png)

# ABD Wallet

**Open-source anonymous, burner & disposable multi-chain crypto wallet. No signup. No KYC. Keys stay in your browser.**

🌐 [abdwallet.com](https://www.abdwallet.com) · 𝕏 [@abdwallet](https://x.com/abdwallet) · ✈️ [Telegram](https://t.me/abdwallet) · 📸 [Instagram](https://www.instagram.com/abdwallet/) · 📄 [Apache 2.0](./LICENSE)

---

## What it is

ABD Wallet is a browser wallet for isolated, throwaway addresses. Open the site, spawn a fresh wallet in seconds, interact with an unfamiliar dApp/mint/airdrop, sweep funds back to your main vault, and burn the key.

Nothing is written to disk unless you explicitly save a vault.

---

## Features

- **Instant burner wallet** — fresh disposable address per session, zero signup
- **Import** — restore a 12- or 24-word BIP-39 seed
- **Multi-chain** — Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Chain, Avalanche, zkSync Era, Linea, Scroll, Blast, plus Bitcoin, Solana, TRON, and Sui
- **Pre-sign protection** — Alchemy transaction simulation + GoPlus risk checks for tokens, recipient addresses, and WalletConnect dApp domains
- **Send & receive** — native coin and ERC-20 transfers with live gas estimates (`0%` app fee on standard same-chain sends)
- **Sweep / Bridge & Swap (via LI.FI)** — optional cross-chain routing and token swaps with `toAddress` support (`0.40%` routing fee, transparently disclosed; same-chain + same-token transfers are blocked from routing through LI.FI, and `0%` on zkSync Era)
- **Standalone read-only tools (no wallet required)** — [Approval Checker](https://www.abdwallet.com/approval-checker) · [Token & dApp Scanner](https://www.abdwallet.com/token-scanner) · [Offline BIP-39 Seed Generator](https://www.abdwallet.com/seed-generator)
- **Custom chains, tokens & APIs** — routed through an SSRF-hardened server proxy (`/api/custom-call`: HTTPS:443 only, private IP/DNS blocking, 17-method EVM RPC allowlist, rejects `privateKey`/`mnemonic` payloads)
- **WalletConnect v2 & Ledger** — connect to dApps (including Safe) and sign with hardware wallets over WebHID / WebUSB
- **Liquid staking** — Lido (`stETH`) and Rocket Pool (`rETH`) with live APY
- **Optional Saved & Passphrase Vaults** — keep a wallet encrypted locally in this browser (AES-GCM or PBKDF2 600k + AES-GCM)
- **QR** — receive QR display and recipient QR image decoding
- **Browser extension** — unpacked MV3 build in `extension/`

### Fee policy (transparent)
- **Standard same-chain Send:** `0%` (network gas only)
- **Optional Swap / Sweep & Bridge (LI.FI):** `0.40%` routing fee (`0%` on zkSync Era `324`), disclosed upfront before signing

---

## How it works

1. Open [abdwallet.com](https://www.abdwallet.com) and create or import a wallet.
2. Fund only what you need for that session.
3. Interact, swap, or connect via WalletConnect with pre-sign simulation and GoPlus risk checks.
4. Sweep remaining funds back to your main vault (same-chain `Send` at `0%`, or cross-chain `Sweep / Bridge`) and close the tab to wipe in-memory keys.

Idle sessions wipe after 5 minutes. A session also ends after 30 minutes.

**Write down the seed if you will need the address again.** There is no account recovery.

---

## Security model (honest)

- Seeds and keys are generated in-browser with [ethers.js](https://ethers.org).
- The server never receives your private key or mnemonic.
- In-memory material is encrypted for the session and scattered across memory shards while unlocked.
- Saved Vaults use AES-GCM. The key is derived in this browser — it is not a user passphrase. Treat it as "locked to this device/profile," not as a backup you can move.
- The passphrase vault uses PBKDF2 (600k) + AES-GCM with per-vault random salt and AAD.
- No first-party analytics or accounts.

**What this is not:** public RPCs, explorers, CoinGecko, LI.FI, and WalletConnect can still see your IP and addresses. A malicious dApp signature can still drain funds. XSS in the page can still read in-memory keys. This is a temp wallet, not a custody product.

---

## Tech stack

- [Next.js 14](https://nextjs.org) (App Router) · Cloudflare Workers (`@opennextjs/cloudflare`)
- [ethers.js v6](https://ethers.org)
- [Reown WalletKit](https://reown.com) (WalletConnect v2)
- TypeScript · Tailwind CSS · HeroUI · Framer Motion

---

## Run locally

```bash
git clone https://github.com/dolphinay1/abdwallet.git
cd abdwallet
npm install
npm run dev
```

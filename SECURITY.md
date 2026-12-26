# Security Policy & Architecture Verification (`abdwallet.com`)

## 1. Threat Model & Sovereign Key Boundary

ABD Wallet is a **non-custodial, client-side crypto wallet**. Private keys, BIP-39 mnemonics, and vault passphrases **never leave your browser** and are **never transmitted to any `/api/*` endpoint**.

| Security Layer | Implementation |
|---|---|
| **Key Generation** | `ethers.Wallet.createRandom()` + browser `window.crypto.getRandomValues` CSPRNG (128-bit entropy, fail-closed if Web Crypto CSPRNG is absent). |
| **Mnemonic Modal (`MnemonicGeneratorModal`)** | Direct 128-bit Web Crypto `getRandomValues` -> `bip39.entropyToMnemonic`. Fails closed with error state if CSPRNG is unavailable (no static fallback seeds). |
| **RAM Vault (Ephemeral Mode)** | Private keys are chunked & scattered with decoy entries (`lib/memory-vault.ts`), encrypted in React memory (`AES-256-CBC + HMAC-SHA256`), and rotated every 60s (`lib/crypto.ts`). Automatic inactivity wipe (5 min) and max session lifetime (30 min). |
| **Persistent Vault (IndexedDB)** | Optional opt-in encrypted shards (`lib/persistent-vault.ts`): **PBKDF2-HMAC-SHA256 (600,000 iterations)**, random 16-byte salt per vault, **AES-256-GCM** with shard/vault **AAD**, and exponential brute-force lockout (5 tries -> 10s, 10 -> 5m, 15 -> 30m). Both Persistent Mode and Saved Wallets strictly require a user passphrase; `localStorage` never holds keys or decryption secrets. |
| **Transaction Safety** | Pre-sign `eth_call` dry-run simulation (`/api/simulate`), GoPlus + Honeypot.is risk check (`/api/scan`), Multicall3 ERC-20 approval auditing (`/api/approvals`). |
| **Server Proxy & SSRF Guard** | `/api/proxy` and `/api/scan` strictly block RFC 1918 private IPs, `localhost`, loopback (`127.0.0.0/8`, `::1`), cloud metadata (`169.254.169.254`), non-HTTPS protocols, HTTP redirects, and non-whitelisted RPC domains, enforced with Cloudflare IP rate limiting (`cf-connecting-ip`). |
| **Extension Origin Isolation** | Manifest V3 extension (`extension/`) restricts attach operations to `https://www.abdwallet.com` and `https://abdwallet.com`, requires explicit user approval per dApp origin, and encrypts local storage with PBKDF2 600k + AES-256-GCM. |

## 2. Verifying Independently (Reproducible Checks)

```bash
git clone https://github.com/dolphinay1/abdwallet.git
cd abdwallet
npm ci
npx tsc --noEmit
npm test
```

## 3. Responsible Disclosure

If you discover a security vulnerability (key leakage, weak entropy, XSS, SSRF bypass, origin spoofing, or transaction tampering):

- **Do not** test against user accounts or third-party infrastructure.
- Report reproduction steps privately to **security@abdwallet.com** or open a private GitHub Security Advisory on `dolphinay1/abdwallet`.
- Critical & High valid findings are prioritized immediately for hotfix and acknowledgment.

/**
 * Real EIP-4361 Sign-In With Ethereum (SIWE) + On-Chain ERC-721 balanceOf verification
 * for Musical Bears, Shirleys, and Let Me Out! Company Ownership tokens.
 */

export const MUSICAL_BEARS_CONTRACTS = {
  legacyShared: '0x495f947276749ce646f68ac8c248420045cb7b5e',
  tranquilGarden: '0xA05444c821D00B710fbB1B81aE938b02D36266B7',
  shirley: '0x0e0b2621d7a06fafff7d4c9f426767c6204e6da8',
  lmoOwnership: '0xD3a3405D89f0D8e0521147cF0d5bD64329757336',
} as const;

export interface SiweSession {
  address: string;
  signature: string;
  nonce: string;
  issuedAt: string;
  chainId: number;
  verifiedBearsCount: number;
  verifiedShirleysCount: number;
  verifiedLmoCount: number;
  verifiedAt: number;
}

const SIWE_STORAGE_KEY = 'musical_bears_siwe_session_v1';
const PUBLIC_ETH_RPCS = [
  'https://ethereum-rpc.publicnode.com',
  'https://cloudflare-eth.com',
];

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

function getInjectedProvider(): Eip1193Provider | null {
  const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
  return eth && typeof eth.request === 'function' ? eth : null;
}

export function hasInjectedWallet(): boolean {
  return getInjectedProvider() !== null;
}

function generateNonce(): string {
  const bytes = new Uint8Array(12);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Builds a standards-compliant EIP-4361 SIWE message. */
export function buildSiweMessage(address: string, nonce: string, chainId = 1): { message: string; issuedAt: string } {
  const domain = window.location.host || 'musicalbears.app';
  const uri = window.location.origin || 'https://venomysnicket.github.io/Musical-Bears/';
  const issuedAt = new Date().toISOString();
  const message = [
    `${domain} wants you to sign in with your Ethereum account:`,
    address,
    '',
    'Sign in to Musical Bears to verify ownership of Musical Bears, Shirleys, and LMO Company Ownership tokens, and track seasonal Battle Bear Flag records.',
    '',
    `URI: ${uri}`,
    'Version: 1',
    `Chain ID: ${chainId}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
  ].join('\n');
  return { message, issuedAt };
}

/** Encodes ERC-721 balanceOf(address) call data (`0x70a08231` + 32-byte padded address). */
function encodeBalanceOf(ownerAddress: string): string {
  const clean = ownerAddress.toLowerCase().replace(/^0x/, '').padStart(64, '0');
  return `0x70a08231${clean}`;
}

async function ethCallBalance(contract: string, ownerAddress: string, provider: Eip1193Provider | null): Promise<number> {
  const callObj = { to: contract, data: encodeBalanceOf(ownerAddress) };

  // Prefer user's connected provider when on Ethereum Mainnet (0x1), otherwise public RPC
  if (provider) {
    try {
      const chainHex = (await provider.request({ method: 'eth_chainId' })) as string;
      if (chainHex === '0x1') {
        const res = (await provider.request({ method: 'eth_call', params: [callObj, 'latest'] })) as string;
        if (typeof res === 'string' && res.startsWith('0x') && res.length > 2) {
          return Number(BigInt(res));
        }
      }
    } catch {
      // Fall through to public Ethereum Mainnet RPC
    }
  }

  for (const rpcUrl of PUBLIC_ETH_RPCS) {
    try {
      const resp = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [callObj, 'latest'] }),
      });
      if (!resp.ok) continue;
      const json = (await resp.json()) as { result?: string };
      if (json.result && json.result.startsWith('0x') && json.result.length > 2) {
        return Number(BigInt(json.result));
      }
    } catch {
      // Try next RPC
    }
  }
  return 0;
}

/**
 * Executes a full EIP-4361 SIWE sign-in + on-chain ERC-721 balance verification across
 * Musical Bears, Shirleys, and LMO Company Ownership token contracts.
 */
export async function signInWithEthereum(): Promise<SiweSession> {
  const provider = getInjectedProvider();
  if (!provider) {
    throw new Error('No Ethereum wallet detected. Install MetaMask or Coinbase Wallet to sign in with Ethereum.');
  }

  const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
  const address = accounts?.[0];
  if (!address) {
    throw new Error('Wallet connection was cancelled.');
  }

  let chainId = 1;
  try {
    const chainHex = (await provider.request({ method: 'eth_chainId' })) as string;
    if (chainHex) chainId = parseInt(chainHex, 16) || 1;
  } catch {
    chainId = 1;
  }

  const nonce = generateNonce();
  const { message, issuedAt } = buildSiweMessage(address, nonce, chainId);
  const signature = (await provider.request({
    method: 'personal_sign',
    params: [message, address],
  })) as string;

  if (!signature || typeof signature !== 'string') {
    throw new Error('SIWE signature rejected.');
  }

  const [bearsCount, shirleysCount, lmoCount] = await Promise.all([
    ethCallBalance(MUSICAL_BEARS_CONTRACTS.tranquilGarden, address, provider),
    ethCallBalance(MUSICAL_BEARS_CONTRACTS.shirley, address, provider),
    ethCallBalance(MUSICAL_BEARS_CONTRACTS.lmoOwnership, address, provider),
  ]);

  const session: SiweSession = {
    address,
    signature,
    nonce,
    issuedAt,
    chainId,
    verifiedBearsCount: bearsCount,
    verifiedShirleysCount: shirleysCount,
    verifiedLmoCount: lmoCount,
    verifiedAt: Date.now(),
  };

  saveSiweSession(session);
  return session;
}

export function loadSiweSession(): SiweSession | null {
  try {
    const raw = window.localStorage.getItem(SIWE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SiweSession;
    if (!parsed.address || !parsed.signature) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSiweSession(session: SiweSession | null): void {
  try {
    if (!session) window.localStorage.removeItem(SIWE_STORAGE_KEY);
    else window.localStorage.setItem(SIWE_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

/** Helper to detect Legacy Shirleys when a 0x Ethereum address or .eth wallet address appears in their filename/metadata. */
export function isLegacyShirleyItem(item: {
  imageUrl?: string;
  originalImageUrl?: string;
  name?: string;
  isLegacy?: boolean;
}): boolean {
  if (item.isLegacy) return true;
  const hay = `${item.imageUrl || ''} ${item.originalImageUrl || ''} ${item.name || ''}`;
  return /0x[a-fA-F0-9]{40}/.test(hay) || /(?:^|[\s[\-_])([a-zA-Z0-9-]+\.eth)(?:[\s\]\-_.]|$)/i.test(hay);
}

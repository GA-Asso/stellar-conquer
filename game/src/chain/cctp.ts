// Lo que hace falta para quemar USDC en una red EVM y que Circle lo emita en Stellar (CCTP V2). Solo datos y
// codificación, sin red, para poder probarlo a fondo: un error aquí pierde los fondos y nadie los puede recuperar.
//
// Una dirección de Stellar no cabe tal cual en un mensaje de CCTP (no distingue cuentas de contratos). Por eso el USDC
// se emite siempre a CctpForwarder, un contrato de Circle, y el destinatario real viaja como texto en `hookData`.
export interface Chain {
  id: number;
  domain: number;
  name: string;
  usdc: string;
  gas: string;
  rpc: string;
  explorer: string;
}
/** redes de prueba; los datos son de developers.circle.com/cctp */
export const CHAINS: Chain[] = [
  {
    id: 80002,
    domain: 7,
    name: 'Polygon Amoy',
    gas: 'POL',
    usdc: '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582',
    rpc: 'https://polygon-amoy-bor-rpc.publicnode.com',
    explorer: 'https://amoy.polygonscan.com',
  },
  {
    id: 84532,
    domain: 6,
    name: 'Base Sepolia',
    gas: 'ETH',
    usdc: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    rpc: 'https://sepolia.base.org',
    explorer: 'https://sepolia.basescan.org',
  },
  {
    id: 11155111,
    domain: 0,
    name: 'Ethereum Sepolia',
    gas: 'ETH',
    usdc: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    rpc: 'https://ethereum-sepolia-rpc.publicnode.com',
    explorer: 'https://sepolia.etherscan.io',
  },
  {
    id: 421614,
    domain: 3,
    name: 'Arbitrum Sepolia',
    gas: 'ETH',
    usdc: '0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d',
    rpc: 'https://sepolia-rollup.arbitrum.io/rpc',
    explorer: 'https://sepolia.arbiscan.io',
  },
  {
    id: 11155420,
    domain: 2,
    name: 'OP Sepolia',
    gas: 'ETH',
    usdc: '0x5fd84259d66Cd46123540766Be93DFE6D43130D7',
    rpc: 'https://optimism-sepolia-rpc.publicnode.com',
    explorer: 'https://sepolia-optimism.etherscan.io',
  },
  {
    id: 43113,
    domain: 1,
    name: 'Avalanche Fuji',
    gas: 'AVAX',
    usdc: '0x5425890298aed601595a70AB815c96711a31Bc65',
    rpc: 'https://api.avax-test.network/ext/bc/C/rpc',
    explorer: 'https://testnet.snowtrace.io',
  },
  {
    id: 5042002,
    domain: 26,
    name: 'Arc Testnet',
    gas: 'USDC',
    usdc: '0x3600000000000000000000000000000000000000',
    rpc: 'https://rpc.testnet.arc.io',
    explorer: 'https://explorer.testnet.arc.io',
  },
];
export const STELLAR_DOMAIN = 27;
/** TokenMessengerV2: la misma dirección en todas las redes EVM de prueba */
export const MESSENGER = '0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA';
/** CctpForwarder de Stellar testnet en 32 bytes; una prueba comprueba que coincide con su dirección C… */
export const FORWARDER_HEX = '3de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e';

const word = (hex: string) => hex.replace(/^0x/, '').toLowerCase().padStart(64, '0');
const num = (n: bigint | number) => word(BigInt(n).toString(16));

/** destinatario en Stellar: 24 bytes a cero, versión 0, largo y la dirección como texto */
export function hookData(recipient: string): string {
  if (!/^[CG][A-Z2-7]{55}$/.test(recipient)) throw new Error('dirección de Stellar no válida');
  return (
    '0'.repeat(48) +
    '0'.repeat(8) +
    recipient.length.toString(16).padStart(8, '0') +
    [...recipient].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')
  );
}
export const balanceOf = (who: string) => `0x70a08231${word(who)}`;
export const allowance = (who: string) => `0xdd62ed3e${word(who)}${word(MESSENGER)}`;
export const approve = (amount: bigint) => `0x095ea7b3${word(MESSENGER)}${num(amount)}`;
/** depositForBurnWithHook(uint256,uint32,bytes32,address,bytes32,uint256,uint32,bytes) */
export function burn(chain: Chain, amount: bigint, maxFee: bigint, recipient: string): string {
  const hook = hookData(recipient),
    size = hook.length / 2;
  return (
    `0x779b432d${num(amount)}${num(STELLAR_DOMAIN)}${FORWARDER_HEX}${word(chain.usdc)}${FORWARDER_HEX}${num(maxFee)}${num(1000)}${num(8 * 32)}` +
    num(size) +
    hook.padEnd(Math.ceil(size / 32) * 64, '0')
  );
}
/** «12.5» → 12500000n (el USDC tiene 6 decimales fuera de Stellar); null si no es un monto válido */
export function units(text: string): bigint | null {
  const m = /^(\d{1,9})(?:[.,](\d{1,6}))?$/.exec(text.trim());
  if (!m) return null;
  const n = BigInt(m[1]) * 1_000_000n + BigInt((m[2] ?? '').padEnd(6, '0'));
  return n > 0n ? n : null;
}
/** comisión máxima que se acepta, con margen por si sube entre la consulta y la quema */
export const feeFor = (amount: bigint, bps: number) =>
  bps > 0 ? (amount * BigInt(Math.ceil(bps * 150))) / 1_000_000n + 1n : 0n;

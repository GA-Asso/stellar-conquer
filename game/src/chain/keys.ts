// Llaves y pagos de verdad para aprender, sin wallet: cuentas de prueba que viven lo que dura la visita.
// La llave secreta no sale de este archivo: nadie puede pedirla, ni se guarda, ni se enseña.
import { Asset, BASE_FEE, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk';
import { tr } from '../i18n';
import { busy, ChainError, friendbot, landed, PASSPHRASE, retry, server } from './net';

export interface Pen {
  /** la llave pública, que es también la dirección */ address: string;
  /** firma un mensaje como pide el estándar SEP-53 */ sign(text: string): Uint8Array;
}
const secrets = new WeakMap<Pen, Keypair>();
export function forge(): Pen {
  const k = Keypair.random(),
    pen: Pen = { address: k.publicKey(), sign: text => k.signMessage(text) };
  secrets.set(pen, k);
  return pen;
}
/** ¿esta firma es de esa dirección y para ese texto exacto? */
export const valid = (address: string, text: string, sign: Uint8Array) =>
  Keypair.fromPublicKey(address).verifyMessage(text, sign);

/** abre la cuenta en testnet con los XLM de prueba de Friendbot y devuelve su saldo */
export async function openAccount(address: string): Promise<number> {
  await friendbot(address);
  return Number((await retry(() => server.getAccountEntry(address))).balance) / 1e7;
}

export interface Paid {
  hash: string;
  /** desde que se envió hasta que Stellar la dio por buena */ seconds: number;
  /** XLM que cobró la red */ fee: number;
}
/** un pago clásico de una cuenta de prueba a otra; cada cuenta paga su propia comisión */
export async function pay(from: Pen, to: string, xlm: number, onSent?: (hash: string) => void): Promise<Paid> {
  const key = secrets.get(from)!,
    ready = async () => {
      const tx = new TransactionBuilder(await retry(() => server.getAccount(from.address)), {
        fee: String(Number(BASE_FEE) * 100),
        networkPassphrase: PASSPHRASE,
      })
        .addOperation(Operation.payment({ destination: to, asset: Asset.native(), amount: String(xlm) }))
        .setTimeout(60)
        .build();
      tx.sign(key);
      return tx;
    };
  let at = 0;
  const send = async () => {
    const tx = await ready();
    at = performance.now();
    return server.sendTransaction(tx);
  };
  let sent = await send();
  for (let n = 1; n < 4 && busy(sent); n++) {
    await new Promise(ok => setTimeout(ok, 2000 * n));
    if (await landed(sent.hash)) break;
    sent = await send();
  }
  if ((sent.status === 'ERROR' || sent.status === 'TRY_AGAIN_LATER') && !(await landed(sent.hash)))
    throw new ChainError(tr('Stellar no aceptó la transacción'));
  onSent?.(sent.hash);
  const done = await retry(() => server.pollTransaction(sent.hash, { attempts: 60, sleepStrategy: () => 400 }), 5),
    seconds = (performance.now() - at) / 1000;
  if (done.status !== 'SUCCESS') throw new ChainError(tr('La transacción no se confirmó'));
  return { hash: sent.hash, seconds, fee: Number(done.resultXdr.feeCharged) / 1e7 };
}

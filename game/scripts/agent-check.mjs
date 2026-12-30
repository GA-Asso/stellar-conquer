// Lo que un agente debe comprobar antes de firmar. El servicio prepara la transacción, pero quien la firma responde por ella:
// si el servicio fallara o lo suplantaran, aquí se nota. La red y los contratos están escritos aquí a propósito, no se leen
// de la respuesta.
import { Address, scValToNative, TransactionBuilder } from '@stellar/stellar-sdk';

export const PASSPHRASE = 'Test SDF Network ; September 2015';
export const MARKET = 'CDNDPDCG5D33CINCNE6ALTR6BJKUAGA6UQMKAZMXOGTE6PT6OVR6JJQZ';
export const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const SIDES = ['nova', 'pulsar', 'quasar'];

const need = (ok, why) => {
  if (!ok) throw new Error(`Not signing: ${why}`);
};
const units = s => {
  const [a, b = ''] = String(s).split('.');
  return BigInt(a) * 10_000_000n + BigInt(b.padEnd(7, '0'));
};
/** función del contrato y los argumentos que se pueden saber de antemano; `undefined` se deja pasar */
const wanted = o => {
  const side = SIDES.indexOf(o.side);
  switch (o.action) {
    case 'buy':
      return ['trade', o.market, side, true, units(o.spend), o.maxPrice ?? 99, undefined, o.keepOpen ?? false];
    case 'sell':
      return ['trade', o.market, side, false, units(o.shares), o.minPrice ?? 1, undefined, o.keepOpen ?? false];
    case 'provide':
      return ['provide', o.market, units(o.amount)];
    case 'withdraw':
      return ['withdraw', o.market, units(o.lp)];
    case 'open':
      return ['open', units(o.liquidity), BigInt(o.minutes * 60), o.planet];
    case 'cancel':
      return ['cancel', o.market, side, o.order];
    default:
      return [o.action, o.market];
  }
};
/** lo más que esta orden puede sacar de la cuenta, en unidades mínimas */
const spends = o => units({ buy: o.spend, provide: o.amount, open: o.liquidity }[o.action] ?? '0');

/** devuelve la transacción lista para firmar, o se niega si hace algo distinto de lo que se pidió */
export function check(base64, order, { maxFeeXlm = '5', now = Date.now() / 1000 } = {}) {
  const tx = TransactionBuilder.fromXDR(base64, PASSPHRASE);
  need(!('innerTransaction' in tx), 'it is a fee bump');
  need(tx.source === order.account, 'it uses another account');
  need(tx.signatures.length === 0, 'it already has signatures');
  need(BigInt(tx.fee) <= units(maxFeeXlm), 'the network fee is too high');
  const until = Number(tx.timeBounds?.maxTime ?? 0);
  need(until > now && until <= now + 600, 'it does not expire soon');
  need(tx.operations.length === 1, 'it has more than one operation');
  const [op] = tx.operations;
  need(op.type === 'invokeHostFunction' && !op.source, 'it is not a contract call from this account');
  need(op.func.type === 'hostFunctionTypeInvokeContract', 'it does not call a contract');
  const { contractAddress, functionName, args } = op.func.invokeContract;
  need(Address.fromScAddress(contractAddress).toString() === MARKET, 'it calls another contract');
  const [name, ...rest] = wanted(order),
    got = args.map(a => scValToNative(a));
  need(String(functionName) === name && got[0] === order.account, 'it calls another function');
  rest.forEach((v, i) => need(v === undefined || got[i + 1] === v, `argument ${i + 1} is not what was asked`));
  if (order.action === 'buy' && !order.keepOpen) need(got[6] > 0n, 'it has no price protection');
  // qué autoriza la firma: esa llamada y, dentro, un solo pago en XLM al mercado por lo pedido como mucho
  let out = 0n;
  for (const { credentials, rootInvocation } of op.auth ?? []) {
    need(credentials.type === 'sorobanCredentialsSourceAccount', 'it asks for another signature');
    const root = callIn(rootInvocation);
    need(root.contract === MARKET && root.name === name, 'it authorizes another call');
    for (const inner of rootInvocation.subInvocations) {
      const c = callIn(inner);
      need(c.contract === XLM && c.name === 'transfer' && !inner.subInvocations.length, 'it authorizes something else');
      need(c.args[0] === order.account && c.args[1] === MARKET, 'the payment goes to someone else');
      out += c.args[2];
    }
  }
  need(out <= spends(order), 'it spends more than was asked');
  return tx;
}
function callIn(node) {
  need(node.function.type === 'sorobanAuthorizedFunctionTypeContractFn', 'it authorizes a deployment');
  const f = node.function.contractFn;
  return {
    contract: Address.fromScAddress(f.contractAddress).toString(),
    name: String(f.functionName),
    args: f.args.map(a => scValToNative(a)),
  };
}

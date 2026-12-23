#!/usr/bin/env bash
# Despliega Anchor en testnet y llena su reserva desde la tesorería. No tiene administrador: la reserva solo sale
# operando en los mercados, y los precios quedan fijos. Revisa antes las cantidades.
#
#   infra/deploy-anchor.sh          # enseña lo que haría
#   SEND=1 infra/deploy-anchor.sh   # despliega, transfiere y corrige los precios
#
# Al terminar, copia la dirección a "contracts.anchor" en game/src/chain/deployment.testnet.json. Los precios son los de
# infra/seed-dex.sh y se repiten en game/src/chain/anchor.ts.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; D="$ROOT/game/src/chain/deployment.testnet.json"; net=(--network testnet)
WASM="$ROOT/contracts/target/wasm32v1-none/release/anchor.wasm"
PEG=("STAR 10000000" "LMN 1000000" "MTL 1500000" "NRG 2500000")   # XLM por moneda, 7 decimales
POT=("STAR 50000" "LMN 100000" "MTL 100000" "NRG 100000" "XLM 1500")
xlm=$(jq -r .dex.xlm "$D"); treasury=$(jq -r .treasury "$D")
coins='[]'
for line in "${PEG[@]}"; do
  read -r code price <<<"$line"
  coins=$(jq -c --arg c "$code" --arg p "$price" --argjson l "$coins" '$l + [[.assets[$c], {pair: .dex.pairs[$c], price: $p}]]' "$D")
done
echo "wasm $(shasum -a 256 "$WASM" | cut -c1-64) · mercados $coins"
printf 'reserva: %s\n' "${POT[@]}"
[[ "${SEND:-}" == 1 ]] || exit 0
if [[ "$(jq -r '.contracts.anchor // empty' "$D")" ]]; then echo "Anchor ya está desplegado" >&2; exit 1; fi

anchor=$(stellar contract deploy --wasm "$WASM" --source sc-admin "${net[@]}" -- --xlm "$xlm" --coins "$coins")
[[ $anchor == C* ]]; echo "anchor $anchor"
for line in "${POT[@]}"; do
  read -r code amount <<<"$line"; token=$([[ $code == XLM ]] && echo "$xlm" || jq -r ".assets.$code" "$D")
  stellar contract invoke --id "$token" --source sc-treasury "${net[@]}" -- transfer --from "$treasury" --to "$anchor" --amount "${amount}0000000"
done
for line in "${PEG[@]}"; do
  read -r code _ <<<"$line"
  said=$(stellar contract invoke --id "$anchor" --source sc-admin "${net[@]}" -- settle --coin "$(jq -r ".assets.$code" "$D")" 2>&1) || true
  if [[ $said == *'Error(Contract, #2)'* ]]; then echo "$code ya está en su precio"; else echo "$code $(tail -1 <<<"$said")"; fi
done

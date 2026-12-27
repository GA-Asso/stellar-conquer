#!/usr/bin/env bash
# Despliega Market (mercado de predicciones con libro de órdenes y AMM) en testnet y anota su dirección. No tiene
# administrador: después de esto nadie puede cambiarlo ni mover sus fondos.
#
#   infra/deploy-market.sh          # enseña lo que haría
#   SEND=1 infra/deploy-market.sh   # despliega
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; D="$ROOT/game/src/chain/deployment.testnet.json"; WASM="$ROOT/contracts/target/wasm32v1-none/release/market.wasm"
(cd "$ROOT/contracts/market" && stellar contract build --optimize >/dev/null 2>&1)
galaxy=$(jq -r .contracts.galaxy "$D"); token=$(jq -r .dex.xlm "$D"); treasury=$(jq -r .treasury "$D")
echo "wasm $(shasum -a 256 "$WASM" | cut -c1-64) · $(wc -c <"$WASM") bytes · galaxy $galaxy · moneda XLM $token · tesorería $treasury"
[[ "${SEND:-}" == 1 ]] || exit 0
if [[ "$(jq -r '.contracts.market // empty' "$D")" ]]; then echo "Market ya está desplegado" >&2; exit 1; fi
market=$(stellar contract deploy --wasm "$WASM" --source sc-admin --network testnet -- --galaxy "$galaxy" --token "$token" --treasury "$treasury")
[[ $market == C* ]]
sed -i.bak "s/\"contracts\": { /&\"market\": \"$market\", /" "$D" && rm "$D.bak" && jq -e .contracts.market "$D"

#!/usr/bin/env bash
# Despliega Rewards en testnet y llena su fondo desde la tesorería. El contrato no tiene administrador: lo que entra en
# el fondo solo sale jugando, así que revisa antes las cantidades.
#
#   infra/deploy-rewards.sh          # enseña lo que haría
#   SEND=1 infra/deploy-rewards.sh   # despliega y transfiere
#
# Al terminar, copia la dirección a game/src/chain/deployment.testnet.json. El código caduca si nadie lo alarga:
# infra/keep-alive.mjs extend <hash> <días>.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; D="$ROOT/game/src/chain/deployment.testnet.json"; net=(--network testnet)
WASM="$ROOT/contracts/target/wasm32v1-none/release/rewards.wasm"
POT=("STAR 100000" "LMN 200000" "MTL 200000" "NRG 200000")
galaxy=$(jq -r .contracts.galaxy "$D"); treasury=$(jq -r .treasury "$D")
coins=$(jq -c '[.assets.STAR, .assets.LMN, .assets.MTL, .assets.NRG]' "$D")
echo "Galaxy $galaxy · monedas $coins · wasm $(shasum -a 256 "$WASM" | cut -c1-64)"
printf 'fondo: %s\n' "${POT[@]}"
[[ "${SEND:-}" == 1 ]] || exit 0
if [[ "$(jq -r '.contracts.rewards // empty' "$D")" ]]; then echo "Rewards ya está desplegado" >&2; exit 1; fi

rewards=$(stellar contract deploy --wasm "$WASM" --source sc-admin "${net[@]}" -- --galaxy "$galaxy" --coins "$coins")
[[ $rewards == C* ]]; echo "rewards $rewards"
for line in "${POT[@]}"; do
  read -r code amount <<<"$line"; token=$(jq -r ".assets.$code" "$D")
  stellar contract invoke --id "$token" --source sc-treasury "${net[@]}" -- transfer --from "$treasury" --to "$rewards" --amount "${amount}0000000"
  echo "$code $(stellar contract invoke --send=no --id "$token" --source sc-treasury "${net[@]}" -- balance --id "$rewards" 2>/dev/null)"
done

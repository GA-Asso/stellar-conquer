#!/usr/bin/env bash
# Despliega Mine y sus cuatro recursos en testnet. El orden importa: el emisor solo se bloquea cuando Mine ya manda en
# los cuatro activos; si se bloquea antes, nadie podría emitirlos nunca.
#
#   GALAXY=C... ISSUER=sc-nuevo-emisor infra/deploy-mine.sh
#
# Si la subida falla con «Fee was too large», sube antes el WASM con infra/keep-alive.mjs. El código caduca a los 7 días
# si nadie lo alarga: hazlo con ese mismo script.
set -euo pipefail
: "${GALAXY:?dirección del contrato Galaxy}" "${ISSUER:?identidad nueva para emitir los recursos}"
ADMIN="${ADMIN:-sc-admin}"; net=(--network testnet)
cd "$(dirname "$0")/../contracts"
stellar contract build --package mine
stellar keys generate "$ISSUER" "${net[@]}" --fund
issuer=$(stellar keys address "$ISSUER")

ids=()
for code in LITHIUM HELIUM3 TITANIUM ICE; do
  id=$(stellar contract asset deploy --asset "$code:$issuer" --source "$ISSUER" "${net[@]}")
  [[ $id == C* ]]; ids+=("$id"); echo "$code $id"
done
list=$(printf '"%s",' "${ids[@]}")
mine=$(stellar contract deploy --wasm target/wasm32v1-none/release/mine.wasm --source "$ADMIN" "${net[@]}" -- --galaxy "$GALAXY" --resources "[${list%,}]")
[[ $mine == C* ]]; echo "mine $mine"

for id in "${ids[@]}"; do
  stellar contract invoke --id "$id" --source "$ISSUER" "${net[@]}" -- set_admin --new_admin "$mine"
  [[ $(stellar contract invoke --id "$id" --source "$ADMIN" "${net[@]}" -- admin) == *"$mine"* ]] || { echo "Mine no controla $id: no se bloquea el emisor" >&2; exit 1; }
done
stellar tx new set-options --source "$ISSUER" --master-weight 0 --home-domain stellar-conquer.vercel.app "${net[@]}"
echo "Listo. Copia las direcciones a game/src/chain/deployment.testnet.json y game/public/.well-known/stellar.toml"

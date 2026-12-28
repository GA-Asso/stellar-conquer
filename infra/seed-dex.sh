#!/usr/bin/env bash
# Abre en Soroswap (testnet) los mercados de las monedas del juego contra XLM, y el de STAR contra USDC, con liquidez de la tesorería.
#
#   infra/seed-dex.sh          # simula: no envía nada
#   SEND=1 infra/seed-dex.sh   # crea los mercados que falten
#
# Soroswap es un DEX de terceros que ya existe en la red: aquí no se despliega ningún contrato. El mercado XLM/USDC
# es el suyo, con el USDC de Circle. Un mercado que ya existe no se toca. Imprime el bloque "dex" que va en
# game/src/chain/deployment.testnet.json.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; D="$ROOT/game/src/chain/deployment.testnet.json"
ROUTER=CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD
net=(--network testnet)
call() { local send="$1" id="$2"; shift 2; stellar contract invoke --send="$send" --id "$id" --source sc-treasury "${net[@]}" -- "$@"; }
FACTORY=$(call no $ROUTER get_factory 2>/dev/null | tr -d '"')
XLM=$(stellar contract id asset --asset native "${net[@]}")
USDC=$(jq -r .cctp.usdc "$D"); T=$(jq -r .treasury "$D")
pair() { call no "$FACTORY" get_pair --token_a "${2:-$XLM}" --token_b "$1" 2>/dev/null | tr -d '"'; }

# moneda, cuánto de ella y cuánto XLM (o de la moneda del cuarto y quinto dato): el cociente fija el precio inicial
market() {
  local token other="${4:-$XLM}" name="${5:-XLM}"; token=$(jq -r ".assets.$1" "$D")
  if [[ "$(call no "$FACTORY" pair_exists --token_a "$other" --token_b "$token" 2>/dev/null)" == true ]]; then echo "$1/$name ya tiene mercado" >&2; return; fi
  echo "$1/$name: $2 $1 y $3 $name" >&2
  call "$([[ "${SEND:-}" == 1 ]] && echo yes || echo no)" $ROUTER add_liquidity --token_a "$token" --token_b "$other" \
    --amount_a_desired "$2"0000000 --amount_b_desired "$3"0000000 --amount_a_min 0 --amount_b_min 0 --to "$T" --deadline $(($(date +%s) + 600)) 2>&1 | tail -1 >&2
}
market STAR 2000 2000
market LMN 15000 1500
market MTL 10000 1500
market NRG 6000 1500
# 1 STAR vale 1 XLM, así que en dólares sigue el precio de XLM/USDC en Soroswap del día en que se abre
market STAR "${STARS:-4000}" "${DOLLARS:-1500}" "$USDC" USDC

[[ "${SEND:-}" == 1 ]] || { echo "Solo simulación. Para enviarlo: SEND=1 infra/seed-dex.sh" >&2; exit 0; }
printf '"dex": { "router": "%s", "xlm": "%s", "pairs": { "USDC": "%s"' "$ROUTER" "$XLM" "$(pair "$USDC")"
for a in STAR LMN MTL NRG; do printf ', "%s": "%s"' "$a" "$(pair "$(jq -r ".assets.$a" "$D")")"; done
printf ' }, "usdcPairs": { "STAR": "%s" } }\n' "$(pair "$(jq -r .assets.STAR "$D")" "$USDC")"

// La misma cuenta que hace el contrato Duel, para enseñar cuánto se cobraría. Va aparte para poder probarla.
export interface Pot { stake: number; backed: number; against: number }
const FEE = 0.02;
/** lo que recibe quien puso `win` a favor y `lose` en contra, según cómo termine */
export function payout(p: Pot, bet: { win: number; lose: number }, won: boolean): number {
  const yes = p.stake + p.backed, no = p.against;
  if (!no) return bet.win + bet.lose;
  const [mine, winners, losers] = won ? [bet.win, yes, no] : [bet.lose, no, yes];
  return mine + mine * losers * (1 - FEE) / winners;
}

/** lo que recibe quien puso `bets` (una cantidad por bando) si al llegar la hora el planeta es de `holder`; igual que el contrato Forecast */
export function forecastPayout(pots: number[], prize: number, bets: number[], holder: number): number {
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0), winners = pots[holder] ?? 0;
  if (!winners) return sum(bets);
  return bets[holder] + bets[holder] * ((sum(pots) - winners) * (1 - FEE) + prize) / winners;
}

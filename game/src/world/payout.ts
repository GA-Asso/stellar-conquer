// La misma cuenta que hace el contrato Duel, para enseñar cuánto se cobraría. Va aparte para poder probarla.
export interface Pot {
  stake: number;
  backed: number;
  against: number;
}
const FEE = 0.02;
/** lo que recibe quien puso `win` a favor y `lose` en contra, según cómo termine */
export function payout(p: Pot, bet: { win: number; lose: number }, won: boolean): number {
  const yes = p.stake + p.backed,
    no = p.against;
  if (!no) return bet.win + bet.lose;
  const [mine, winners, losers] = won ? [bet.win, yes, no] : [bet.lose, no, yes];
  return mine + (mine * losers * (1 - FEE)) / winners;
}

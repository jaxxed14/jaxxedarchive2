// Shared by the Sketchbot arena and the live room. Slots stay fixed for the match.
export const modes = {duel:'1v1', teams:'2v2', ffa:'Free-for-all'};
export const teamOf = (mode, slot) => mode === 'teams' ? slot % 2 : slot;
export const spawns = {duel:[260,700], teams:[280,680,100,860], ffa:[100,860,350,610]};

export function botCard(i) {
  return {bot:true, uid:'bot-'+i, name:['Sketch','Scribble','Doodle','Smudge'][i], lv:1,
    look:{color:['black','blue','green','purple'][i],hat:['none','cap','headband','wizard'][i],
      weapon:['fists','bat','nunchucks','katana'][i]}, ab:['none','shield','crossbow','blink'][i]};
}

// At the bell compare remaining health fractions. Teams share a score.
export function leader(values) {
  const best = Math.max(...values);
  return values.filter(x => Math.abs(x-best)<.001).length === 1 ? values.indexOf(best) : -1;
}
export function roundWinner(mode, health, timeout) {
  const totals = Array(mode === 'teams' ? 2 : health.length).fill(0);
  health.forEach((hp,i) => totals[teamOf(mode,i)] += hp);
  if (!timeout && totals.filter(v => v > 0).length > 1) return null;
  return leader(totals);
}
export function scoreRound(scores, winner, n) {
  if (winner >= 0) scores[winner]++;
  // Allow enough rounds for four different winners to reach match point.
  return Math.max(...scores) >= 3 || n >= scores.length * 2 + 1;
}

export const OWNER_UID = 'NuyMrQIZfeMc0x1mk3eY8CwZsHa2';
// accounts that get the Shadow Clone ability (plus the owner). It can't be bought.
const SHADOW_UIDS = ['uTPxF4eKwOPyh5yzDZEbdDs1W2A2', 'MB9zWezmy1ZCrDey1xMoPAhY1c73', 'TV4U8fWqS9P2C12vhUyIjcAyjdt1', 'aiGVlhyzvgNeIQr3V0uRf0IOp6n1'];
export const canClone = uid => uid === OWNER_UID || SHADOW_UIDS.includes(uid);

export const level = (p) => 1 + Math.floor(p.xp / 400);
export function challenge(p, day = Math.floor(Date.now() / 86400000)) {
  if (p.day !== day || !p.cannon) {
    p.day = day;
    p.done = 0;
    p.cannon = true;
  }
  return [
    { key: 'hits', text: 'Land 25 shots', goal: 25 },
    { key: 'k', text: 'Score 6 kills', goal: 6 },
    { key: 'rounds', text: 'Finish 2 rounds', goal: 2 },
  ][day % 3];
}
export function reward(p, me, won) {
  const task = challenge(p),
    prev = p.done;
  p.done = Math.min(task.goal, p.done + (task.key === 'rounds' ? 1 : me[task.key]));
  const bonus = prev < task.goal && p.done === task.goal ? 150 : 0;
  const xp = 80 + me.k * 18 + Math.min(100, me.hits * 2) + (won ? 100 : 0) + bonus;
  p.xp += xp;
  p.wins += Number(won);
  p.kills += me.k;
  p.best = Math.max(me.k, p.best);
  return { xp, bonus };
}

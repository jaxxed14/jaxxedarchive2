// Decisions stay with the owner. No writes or network requests in the classifier.
window.jxBanReview = function ({pairs,created,dismissed}, bans, accounts, ownerId) {
  const names = new Map(accounts.map(a => [a.id,a.name]));
  const born = new Map(created.map(a => [a.uid,a.created]));
  const key = a => [a.original,a.candidate,a.stamp].join(':');
  const ignored = new Set(dismissed.map(key)), alerts = new Map();
  function add(original,candidate,level,evidence,when) {
    const stamp = bans[original];
    const a = {original,candidate,stamp,level,evidence,when};
    if (!stamp || bans[candidate] || candidate === ownerId || ignored.has(key(a))) return;
    if ((alerts.get(key(a))?.level || 0) < level) alerts.set(key(a),a);
  }
  for (const p of pairs) {
    if (bans[p.original] !== p.stamp) continue;
    const recent = born.get(p.candidate) >= p.stamp;
    if (recent) add(p.original,p.candidate,3,'New account used a browser linked to the banned account.',p.seen);
    else if (p.changes >= 2 && p.seen <= p.stamp + 3600000)
      add(p.original,p.candidate,1,'Multiple other accounts used the linked browser within an hour of the ban.',p.seen);
    else add(p.original,p.candidate,2,'Account used a linked browser after the ban. It may be a shared computer.',p.seen);
  }
  function similar(x,y) {
    const clean = n => n.toLowerCase().replace(/_/g,'').replace(/[0-9]+$/,'');
    const a=clean(x), b=clean(y);
    if (Math.min(a.length,b.length)<4) return false;
    if (a===b) return true;
    if (Math.min(a.length,b.length)<5 || Math.abs(a.length-b.length)>1) return false;
    let i=0;
    while (a[i]===b[i]) i++;
    return a.slice(i+Number(a.length>=b.length))===b.slice(i+Number(b.length>=a.length));
  }
  for (const [original,stamp] of Object.entries(bans)) {
    const name=names.get(original);
    if (!name || name.startsWith('(')) continue;
    for (const item of created) {
      const other=names.get(item.uid);
      if (item.created>=stamp && item.created<=stamp+86400000 && other && similar(name,other))
        add(original,item.uid,2,'Similar username created within 24 hours of the ban.',item.created);
    }
  }
  return [...alerts.values()].sort((a,b)=>b.level-a.level || b.when-a.when);
};

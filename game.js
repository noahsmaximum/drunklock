// Drunklock game engine. It runs in whichever browser is hosting the party.
// The rules come straight from the Drunklock sheet.
//   who:  'give' -> the wheel picks a party member (never yourself)
//         'take' -> you drink
//   sips: number of sips, or 'chug' (whole beer / one shot)
//   perCount: amount is multiplied by a count the player enters (crystals)
const ACTIONS = {
  kill:            { label: 'Kill',                     who: 'give', sips: 1 },
  death:           { label: 'Death',                    who: 'take', sips: 1 },
  kill_parried:    { label: 'Kill while parried',       who: 'give', sips: 2 },
  death_parried:   { label: 'Die while parried',        who: 'take', sips: 2 },
  kill_rail:       { label: 'Kill while railstunned',   who: 'give', sips: 'chug' },
  death_rail:      { label: 'Die while railstunned',    who: 'take', sips: 'chug' },
  bridge_buff:     { label: 'Secure bridge buff',       who: 'give', sips: 1 },
  walker_destroy:  { label: 'Destroy a Walker',         who: 'give', sips: 3 },
  walker_lose:     { label: 'Lose a Walker',            who: 'take', sips: 3 },
  urn:             { label: 'Secure Soul Urn',          who: 'give', sips: 2 },
  rift:            { label: 'Secure Rift',              who: 'give', sips: 3 },
  sinners:         { label: "Mess up Sinner's",         who: 'take', sips: 2 },
  bag_lose_small:  { label: 'Lose 500-900 soul bag',    who: 'take', sips: 3 },
  bag_lose_big:    { label: 'Lose 1000+ soul bag',      who: 'take', sips: 'chug' },
  bag_take_big:    { label: 'Take 1000+ soul bag',      who: 'give', sips: 5 },
  midboss_take:    { label: 'Take Midboss',             who: 'give', sips: 2, perCount: 'crystal' },
  midboss_steal:   { label: 'Steal Midboss',            who: 'give', sips: 5, perCount: 'crystal' },
};

const KILL_STAT = { kill: 1, kill_parried: 1, kill_rail: 1 };
const DEATH_STAT = { death: 1, death_parried: 1, death_rail: 1 };
const SPIN_MS = 4500;
const COLORS = ['#e8a33d', '#8b6fd6', '#4fb3a9', '#d9534f', '#6fa8dc', '#c27ba0', '#93c47d', '#f6b26b', '#76a5af', '#e06666', '#ffd966', '#a64d79'];

function randInt(n) {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] % n;
}
function uuid() {
  return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
}
function freshStats() {
  return { kills: 0, deaths: 0, owedSips: 0, owedChugs: 0, drankSips: 0, drankChugs: 0, gaveSips: 0, doubledUps: 0 };
}
function amountText(sips) {
  return sips === 'chug' ? 'a BEER CHUG' : `${sips} sip${sips === 1 ? '' : 's'}`;
}
function owe(p, sips) {
  if (sips === 'chug') p.owedChugs += 1;
  else p.owedSips += sips;
}
function describeOwed(p) {
  const parts = [];
  if (p.owedSips) parts.push(`${p.owedSips} sip${p.owedSips === 1 ? '' : 's'}`);
  if (p.owedChugs) parts.push(`${p.owedChugs} chug${p.owedChugs === 1 ? '' : 's'}`);
  return parts.join(' + ') || 'nothing';
}

// Creates a game. `restore` is a snapshot from a previous host (host migration).
// `onChange` is called after every change. Broadcast the snapshot from there.
function createGame(code, onChange, restore) {
  const s = {
    code,
    players: {},
    log: [],
    spin: null,
    queue: [],
    seq: 0,
  };
  if (restore) {
    for (const p of restore.players || []) s.players[p.id] = { ...p, online: false };
    s.log = restore.log || [];
    s.seq = s.log.length ? s.log[s.log.length - 1].id : 0;
    s.queue = restore.queue || [];
    // Finish a spin that was mid-air when the old host left.
    if (restore.spin && !restore.spin.done) {
      s.spin = restore.spin;
      setTimeout(() => finishSpin(s.spin.id), Math.max(0, s.spin.endsAt - Date.now()));
    } else {
      s.spin = restore.spin || null;
      setTimeout(runQueue, 0);
    }
  }

  function addLog(text, kind = 'info') {
    s.log.push({ id: ++s.seq, t: Date.now(), text, kind });
    if (s.log.length > 150) s.log.shift();
  }

  function snapshot() {
    return {
      code: s.code,
      players: Object.values(s.players),
      log: s.log.slice(-60),
      spin: s.spin,
      queue: s.queue,
      now: Date.now(),
    };
  }

  function join({ playerId, name }) {
    name = String(name || '').trim().slice(0, 20);
    if (!name) throw new Error('Name required');
    // Rejoin by id, or by name, so refreshing or switching devices keeps your stats.
    let p = s.players[playerId] ||
      Object.values(s.players).find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!p) {
      const id = playerId || uuid();
      p = { id, name, color: COLORS[Object.keys(s.players).length % COLORS.length], online: true, ...freshStats() };
      s.players[id] = p;
      addLog(`${name} joined the party`);
    }
    p.online = true;
    onChange();
    return p.id;
  }

  function setOnline(id, online) {
    const p = s.players[id];
    if (p && p.online !== online) { p.online = online; onChange(); }
  }

  function startSpin(me, ruleKey, sips, countTxt) {
    const rule = ACTIONS[ruleKey];
    const candidates = Object.values(s.players).filter((p) => p.id !== me.id);
    if (!candidates.length) return;
    const winner = candidates[randInt(candidates.length)];
    const now = Date.now();
    s.spin = {
      id: uuid(),
      by: me.id, byName: me.name,
      label: rule.label + countTxt,
      sips, amount: amountText(sips),
      slices: candidates.map((p) => ({ id: p.id, name: p.name, color: p.color })),
      winnerId: winner.id, winnerName: winner.name,
      extraTurns: 4 + randInt(3),
      startedAt: now, endsAt: now + SPIN_MS,
      done: false,
    };
    addLog(`${me.name}: ${rule.label}${countTxt} → spinning for ${amountText(sips)}…`, 'give');
    const id = s.spin.id;
    setTimeout(() => finishSpin(id), SPIN_MS);
  }

  function finishSpin(id) {
    const sp = s.spin;
    if (!sp || sp.id !== id || sp.done) return;
    const w = s.players[sp.winnerId];
    const by = s.players[sp.by];
    if (w) {
      owe(w, sp.sips);
      if (by && sp.sips !== 'chug') by.gaveSips += sp.sips;
      addLog(`🎯 The wheel picked ${w.name}! Drink ${sp.amount} NOW (from ${sp.byName})`, 'hit');
    }
    sp.done = true;
    runQueue();
    onChange();
  }

  function runQueue() {
    if (s.spin && !s.spin.done) return;
    while (s.queue.length) {
      const next = s.queue.shift();
      const me = s.players[next.me];
      if (me && Object.keys(s.players).length > 1) {
        startSpin(me, next.rule, next.sips, next.countTxt);
        onChange();
        return;
      }
    }
  }

  function action(body) {
    const me = s.players[body.playerId];
    if (!me) throw new Error('Join the party first');

    switch (body.type) {
      case 'rule': {
        const rule = ACTIONS[body.action];
        if (!rule) throw new Error('Unknown action');
        let sips = rule.sips, countTxt = '';
        if (rule.perCount) {
          const n = Math.max(1, Math.min(10, Math.floor(Number(body.count)) || 1));
          sips *= n;
          countTxt = ` x${n} ${rule.perCount}${n === 1 ? '' : 's'}`;
        }
        if (KILL_STAT[body.action]) me.kills += 1;
        if (DEATH_STAT[body.action]) me.deaths += 1;

        if (rule.who === 'take') {
          owe(me, sips);
          addLog(`${me.name}: ${rule.label}${countTxt} → drinks ${amountText(sips)}`, 'take');
          break;
        }
        if (Object.keys(s.players).length < 2) {
          addLog(`${me.name}: ${rule.label}${countTxt} → no one else to give ${amountText(sips)} to!`);
          break;
        }
        if (s.spin && !s.spin.done) {
          // Queue behind the current spin so nobody's spin is lost.
          s.queue.push({ me: me.id, rule: body.action, sips, countTxt });
          addLog(`${me.name}: ${rule.label}${countTxt} queued for the wheel`);
          break;
        }
        startSpin(me, body.action, sips, countTxt);
        break;
      }

      case 'drank': {
        if (!me.owedSips && !me.owedChugs) return;
        addLog(`${me.name} drank ${describeOwed(me)} 🍺`, 'drank');
        me.drankSips += me.owedSips;
        me.drankChugs += me.owedChugs;
        me.owedSips = 0;
        me.owedChugs = 0;
        break;
      }

      case 'doubleup': {
        // "If you don't drink your sips on the spot you have to Double Up."
        const t = s.players[body.targetId];
        if (!t || (!t.owedSips && !t.owedChugs)) return;
        t.owedSips *= 2;
        t.owedChugs *= 2;
        t.doubledUps += 1;
        addLog(`${me.name} called DOUBLE UP on ${t.name} → now owes ${describeOwed(t)}`, 'double');
        break;
      }

      case 'undo_stat': {
        const stat = body.stat === 'deaths' ? 'deaths' : 'kills';
        if (me[stat] > 0) me[stat] -= 1;
        addLog(`${me.name} corrected ${stat} (−1)`);
        break;
      }

      case 'reset': {
        for (const p of Object.values(s.players)) Object.assign(p, freshStats());
        s.log = [];
        s.spin = null;
        s.queue = [];
        addLog(`${me.name} reset the game. New match!`);
        break;
      }

      case 'kick': {
        const t = s.players[body.targetId];
        if (!t || t.online) return;
        delete s.players[t.id];
        addLog(`${t.name} removed from the party`);
        break;
      }

      default:
        throw new Error('Unknown type');
    }
    onChange();
  }

  return { join, action, setOnline, snapshot };
}

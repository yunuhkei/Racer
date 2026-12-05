'use strict';
/* ===== batch 10: events, records and money =====
   EVENTS start from markers on the map (drive into one and stop: a card offers it) or from a garage (park on your garage's pad: the card lists every event; choosing one takes you to its start).
   TIME TRIALS: a route between two places along the roads, checkpoints every 300 m (gates of light), the route drawn on the road and the minimap, a 3-2-1 start, bronze / silver / gold times,
     the ghost of your best run (the same car only), no police while it runs.
   TAKEDOWN (batch 27, was ROAD RAGE): a pack of racers sets off ahead of you; wreck as many as you can before they get away; +5 s a takedown; no police.
   ESCAPE THE COPS: you start with 2 to 5 stars and a clock; lose them (heat back to 0) before it runs out. Busted, wrecked or out of time: failed.
   MONEY (ECON in 63_safe.js): events pay (a medal pays its full prize the first time it is won, then the difference when you beat it, and a tenth of the prize for a repeat), it buys cars (the car menu) and
   garages (park on a locked garage's pad), and BUSTED costs 8 % of it (at most 10,000). Records (best times, medals, the ghost) are saved in localStorage. */
const EV = {list: [], run: null, card: null, btns: [], dismiss: null, rec: {}, key: 'racer.events', t: 0, res: null, pending: null};
const EV_DEF = [
  {id: 't_ring', diff: 2, type: 'trial', name: 'Ring Sprint', from: ['ring', 0.3], to: ['ring', 0.62]},
  {id: 't_desert', diff: 2, type: 'trial', name: 'Desert Dash', from: ['eh', 0.08], to: ['barp', 0.5]},
  {id: 't_canyon', diff: 3, type: 'trial', name: 'Canyon Climb', from: ['cyr', 0.04], to: ['rim', 0.5]},
  {id: 't_north', diff: 2, type: 'trial', name: 'Northern Line', from: ['nt1', 0.06], to: ['nt2', 0.94]},
  {id: 't_coast', diff: 3, type: 'trial', name: 'Coast Highway', from: ['cr', 0.08], to: ['btp', 0.5]},
  {id: 't_pass', diff: 1, type: 'trial', name: 'Mountain Pass', from: ['nh1', 0.08], to: ['bigp', 0.5]},
  {id: 't_vegas', diff: 1, type: 'trial', name: 'Vegas Run', from: ['sh3', 0.88], to: ['vegm', 0.99]},
  {id: 't_south', diff: 1, type: 'trial', name: 'Southern Cross', from: ['sh', 0.12], to: ['sh', 0.88]},
  /* (batch 27) longer clocks: getting away now means a mile between you and the nearest police car */
  {id: 'e_2', type: 'escape', name: 'Hot Pursuit', stars: 2, secs: 180, from: ['ring', 0.55]},
  {id: 'e_3', type: 'escape', name: 'Roadblocks', stars: 3, secs: 210, from: ['bv', 0.5]},
  {id: 'e_4', type: 'escape', name: 'Eye in the Sky', stars: 4, secs: 240, from: ['eh', 0.55]},
  {id: 'e_5', type: 'escape', name: 'Most Wanted', stars: 5, secs: 280, from: ['sfp', 0.3]},
  /* (batch 27) TAKEDOWN (type 'rage'; it replaced ROAD RAGE, which counted any traffic you wrecked): a pack of 6 AI racers sets off ahead of you along a route; wreck as many as you can
    before they reach the end of it or the clock runs out; every takedown adds 5 s; medals by the number taken down */
  {
    id: 'k_ring',
    diff: 3,
    type: 'rage',
    name: 'Takedown: The Ring',
    secs: 150,
    goals: [2, 4, 6],
    prize: 7000,
    n: 6,
    from: ['ring', 0.2],
    to: ['ring', 0.7]
  },
  {
    id: 'k_coast',
    diff: 2,
    type: 'rage',
    name: 'Takedown: Coast',
    secs: 150,
    goals: [2, 4, 6],
    prize: 7000,
    n: 6,
    from: ['cr', 0.1],
    to: ['btp', 0.5]
  },
  {
    id: 'k_south',
    diff: 1,
    type: 'rage',
    name: 'Takedown: Southern Cross',
    secs: 160,
    goals: [2, 4, 6],
    prize: 8000,
    n: 6,
    from: ['sh', 0.1],
    to: ['sh', 0.88]
  },
  /* batch 12: RACES against 4 AI racers (prizes for 1st / 2nd / 3rd) and DEATH RACES against 5 that ram you (points for every racer you wreck and for your place) */
  {id: 'x_coast', diff: 3, type: 'race', name: 'Coast Race', from: ['cr', 0.15], to: ['btp', 0.5], n: 4, prize: 9000},
  {id: 'x_desert', diff: 2, type: 'race', name: 'Desert Race', from: ['eh', 0.15], to: ['barp', 0.75], n: 4, prize: 8000},
  {id: 'x_north', diff: 1, type: 'race', name: 'Northern Race', from: ['nt1', 0.12], to: ['nt2', 0.94], n: 4, prize: 8000},
  {
    id: 'd_ring',
    diff: 3,
    type: 'death',
    name: 'Death Race: The Ring',
    from: ['ring', 0.36],
    to: ['ring', 0.66],
    n: 5,
    prize: 12000,
    goals: [1000, 2000, 3200]
  },
  {
    id: 'd_south',
    diff: 2,
    type: 'death',
    name: 'Death Race: Southern Cross',
    from: ['sh', 0.18],
    to: ['sh', 0.9],
    n: 5,
    prize: 10000,
    goals: [1000, 2000, 3200]
  }
];
/* (batch 54) MORE EVENTS, in every city and town and all over the east side: each starts in a town (on its main street) and runs to another */
{
  const P = n => (PLACES.find(q => q.name == n) || {}).road,
    UZ = {},
    FR = [0.5, 0.22, 0.78, 0.36, 0.64, 0.1, 0.9],
    E = (id, type, name, diff, a, b, x) => {
      const k = (UZ[a] = (UZ[a] || 0) + 1);
      EV_DEF.push(Object.assign({id, type, name, diff, from: [P(a), FR[(k - 1) % FR.length]], to: b ? [P(b), 0.5] : undefined}, x || {}));
    }; /* several events in one town start at different points along its main street */
  const RC = {n: 4},
    DR = {n: 5, goals: [1000, 2000, 3200]},
    TK = secs => ({secs, goals: [2, 4, 6], n: 6});
  /* races */
  E('x_vegas', 'race', 'Vegas Strip Circuit', 2, 'Las Vegas', 'Barstow', Object.assign({prize: 12000, laps: 4}, RC));
  E('x_mojave', 'race', 'Mojave Run', 1, 'Mojave Works', 'Indio', Object.assign({prize: 6000}, RC));
  E('x_hesp', 'race', 'Hesperia Dash', 2, 'Hesperia', 'Palm Springs', Object.assign({prize: 8500}, RC));
  E('x_bishop', 'race', 'Bishop Descent', 3, 'Bishop', 'Tahoe', Object.assign({prize: 12000}, RC));
  E('x_down', 'race', 'Downtown Grand Prix', 2, 'Downtown', 'San Jose', Object.assign({prize: 13000, laps: 3}, RC));
  E('x_harbor', 'race', 'Harbor Circuit', 1, 'Harbor', 'The Valley', Object.assign({prize: 8000, laps: 5}, RC));
  E('x_fresno', 'race', 'Fresno Express', 1, 'Fresno', 'Big Pines', Object.assign({prize: 6000}, RC));
  E('x_pacif', 'race', 'Pacifica Coast Run', 2, 'Pacifica', 'Gilroy', Object.assign({prize: 8000}, RC));
  E('x_sacra', 'race', 'Sacramento Night Run', 3, 'Sacramento', 'Hesperia', Object.assign({prize: 13000}, RC));
  E('x_palm', 'race', 'Palm Springs Loop', 1, 'Palm Springs', 'Harbor', Object.assign({prize: 8000, laps: 4}, RC));
  /* death races */
  E('d_vegas', 'death', 'Death Race: Vegas', 3, 'Las Vegas', 'Mojave Works', Object.assign({prize: 14000}, DR));
  E('d_barst', 'death', 'Death Race: Barstow', 2, 'Barstow', 'Hesperia', Object.assign({prize: 11000}, DR));
  E('d_down', 'death', 'Death Race: Downtown', 1, 'Downtown', 'Pacifica', Object.assign({prize: 8000}, DR));
  E('d_indio', 'death', 'Death Race: Indio', 2, 'Indio', 'Harbor', Object.assign({prize: 11000}, DR));
  E('d_sanj', 'death', 'Death Race: San Jose', 3, 'San Jose', 'Fresno', Object.assign({prize: 14000}, DR));
  /* takedowns */
  E('k_vegas', 'rage', 'Takedown: Las Vegas', 2, 'Las Vegas', 'Indio', Object.assign({prize: 8000}, TK(150)));
  E('k_barst', 'rage', 'Takedown: Barstow', 1, 'Barstow', 'Mojave Works', Object.assign({prize: 6000}, TK(150)));
  E('k_sanj', 'rage', 'Takedown: San Jose', 2, 'San Jose', 'Sacramento', Object.assign({prize: 8000}, TK(150)));
  E('k_gilroy', 'rage', 'Takedown: Gilroy', 1, 'Gilroy', 'Santa Cruz', Object.assign({prize: 6000}, TK(150)));
  E('k_tahoe', 'rage', 'Takedown: Tahoe', 3, 'Tahoe', 'Bishop', Object.assign({prize: 10000}, TK(160)));
  E('k_valley', 'rage', 'Takedown: The Valley', 2, 'The Valley', 'Palm Springs', Object.assign({prize: 8000}, TK(150)));
  /* time trials */
  E('t_strip', 'trial', 'Desert Loop', 2, 'Barstow', 'Las Vegas');
  E('t_valley', 'trial', 'Valley Sprint', 1, 'The Valley', 'Downtown');
  E('t_scruz', 'trial', 'Santa Cruz Climb', 1, 'Santa Cruz', 'Gilroy');
  E('t_bishop', 'trial', 'Bishop Pass', 3, 'Bishop', 'Sacramento');
  E('t_indio', 'trial', 'Indio Dash', 1, 'Indio', 'Hesperia');
  E('t_hesp', 'trial', 'Hesperia Hills', 2, 'Hesperia', 'Barstow');
  E('t_harbor', 'trial', 'Harbor Line', 2, 'Harbor', 'Mojave Works');
  /* escapes */
  E('e_vegas', 'escape', 'Vegas Heat', 3, 'Las Vegas', null, {stars: 4, secs: 240});
  E('e_barst', 'escape', 'Barstow Bust', 2, 'Barstow', null, {stars: 3, secs: 210});
  E('e_harbor', 'escape', 'Harbor Chase', 1, 'Harbor', null, {stars: 2, secs: 180});
  E('e_fresno', 'escape', 'Fresno Fugitive', 2, 'Fresno', null, {stars: 3, secs: 210});
  E('e_tahoe', 'escape', 'Tahoe Run', 1, 'Tahoe', null, {stars: 2, secs: 180});
  E('e_mojave', 'escape', 'Mojave Manhunt', 3, 'Mojave Works', null, {stars: 5, secs: 280});
}
const EV_FXC = {trial: [1, 0.75, 0.2], rage: [0.7, 0.3, 1], race: [0.2, 0.6, 1], death: [1, 0.3, 0.15], escape: [1, 0.2, 0.2]},
  EV_ESC_PAY = [0, 0, 4000, 8000, 15000, 25000],
  EV_MEDAL = ['', 'BRONZE', 'SILVER', 'GOLD'],
  EV_MCOL = ['#aaa', '#d08a4a', '#cfd6e0', '#ffd23a'];

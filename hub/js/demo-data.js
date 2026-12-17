// Fake data for the demo hub. Every name here is made up; no real Mount Calvary members.
// Seeded random so the demo looks the same on every load.
import { PLACEHOLDER_ROOMS } from './rooms.js';

export function demoSeed(today = new Date()) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const iso = (d) => d.toISOString().slice(0, 10);
  const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
  const T = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));

  const LAST = ['Albrecht', 'Bauer', 'Becker', 'Carlson', 'Dietrich', 'Ellis', 'Fischer', 'Graf', 'Hahn', 'Hartman',
    'Jansen', 'Keller', 'Klein', 'Krause', 'Lange', 'Lindqvist', 'Mahler', 'Meyer', 'Nolte', 'Olsen', 'Pfeiffer', 'Quist',
    'Reinke', 'Sauer', 'Schmidt', 'Seidel', 'Thorne', 'Ulrich', 'Vogel', 'Wagner', 'Weber', 'Winkler', 'Yoder', 'Zimmer',
    'Brandt', 'Engel', 'Frey', 'Gerber', 'Holm', 'Kuhn', 'Lorenz', 'Moser', 'Novak', 'Roth', 'Stark', 'Brooks', 'Coleman',
    'Dalton', 'Foster', 'Grant', 'Hayes', 'Irwin', 'Jenkins', 'Larkin', 'Monroe', 'Price', 'Reed', 'Sutton', 'Tate', 'Walsh'];
  const MEN = ['Aaron', 'Ben', 'Carl', 'Daniel', 'Eric', 'Frank', 'Gary', 'Henry', 'Jacob', 'Karl', 'Luke', 'Mark', 'Nathan', 'Owen', 'Paul', 'Ray', 'Steve', 'Tom', 'Walter', 'Adam'];
  const WOMEN = ['Anna', 'Beth', 'Carol', 'Diane', 'Emma', 'Faith', 'Grace', 'Helen', 'Irene', 'Joy', 'Karen', 'Lydia', 'Mary', 'Nora', 'Ruth', 'Sarah', 'Tina', 'Vera', 'Wendy', 'Lois'];
  const KIDS = ['Ava', 'Caleb', 'Eli', 'Ezra', 'Hannah', 'Isaac', 'Leah', 'Levi', 'Micah', 'Naomi', 'Olivia', 'Silas', 'Zoe', 'Jonah', 'Abby', 'Gabe'];
  const STREETS = ['Old Trail Rd', 'Lower Huntington Rd', 'Bluffton Rd', 'Ardmore Ave', 'Elzey St', 'Reservation Dr', 'Winchester Rd', 'Paulding Rd', 'Lafayette Center Rd', 'Smith Rd'];

  const out = { households: [], members: [], changes: [], visitors: [], visits: [], gifts: [], monthly: [], attendance: [],
    settings: [], workorders: [], rooms: [], bookings: [], users: [] };
  let n = 0; const id = (p) => p + (++n);
  const date = (y0, y1) => iso(new Date(Date.UTC(int(y0, y1), int(0, 11), int(1, 28))));
  const daysAgo = (d) => Math.round((T - d) / 864e5);
  const phone = () => `(260) 555-${String(int(100, 9999)).padStart(4, '0')}`;

  for (let h = 0; h < 58; h++) {
    const last = pick(LAST);
    const hid = id('h');
    const kind = rnd();
    const hh = { id: hid, name: `${last}`, address: `${int(100, 9800)} ${pick(STREETS)}, Fort Wayne, IN`, phone: phone() };
    out.households.push(hh);
    const people = [];
    const adultAge = rnd() < 0.7 ? int(60, 92) : int(28, 59);
    const man = pick(MEN), woman = pick(WOMEN);
    if (kind < 0.62) { people.push([man, adultAge, 'head'], [woman, adultAge - int(0, 4), 'spouse']); }
    else if (kind < 0.85) people.push([rnd() < 0.6 ? woman : man, adultAge, 'head']);
    else people.push([man, int(25, 45), 'head'], [woman, int(25, 45), 'spouse']);
    if (adultAge < 50 && rnd() < 0.55) for (let k = 0, c = int(1, 4); k < c; k++) people.push([pick(KIDS), int(0, 17), 'child']);
    hh.name = `${last}, ${people.filter((p) => p[2] !== 'child').map((p) => p[0]).join(' & ')}`;
    const status0 = rnd() < 0.08 ? 'inactive' : 'communicant';
    const married = people.filter((p) => p[2] !== 'child').length === 2 ? date(1965, 2020) : '';
    for (const [first, age, rel] of people) {
      const by = T.getUTCFullYear() - age;
      const birthday = iso(new Date(Date.UTC(by, int(0, 11), int(1, 28))));
      const status = rel === 'child' && age < 14 ? 'baptized' : status0;
      const roles = [];
      if (rel !== 'child' && status === 'communicant') {
        if (rnd() < 0.05) roles.push('elder'); if (rnd() < 0.05) roles.push('council');
        if (rnd() < 0.1) roles.push('choir'); if (rnd() < 0.08) roles.push('usher'); if (rnd() < 0.05) roles.push('altar guild');
      }
      out.members.push({ id: id('m'), householdId: hid, first, last, rel, status, roles,
        email: rel === 'child' ? '' : `${first}.${last}${int(1, 99)}@example.com`.toLowerCase(),
        phone: rel === 'child' ? '' : phone(), birthday, anniversary: rel === 'child' ? '' : married,
        baptismDate: iso(new Date(Date.UTC(by, int(0, 11), int(1, 28)) + 60 * 864e5)),
        confirmationDate: age >= 14 ? iso(new Date(Date.UTC(by + 14, 4, int(1, 28)))) : '',
        joined: date(1975, 2025) });
    }
  }

  // Membership changes over the last year
  const members = out.members;
  const CH = [['baptism', 1], ['adultBaptism', 1], ['confirmation', 1], ['adultConfirmation', 1], ['transferIn', 3], ['profession', 1],
    ['transferOut', 2], ['death', 4], ['removed', 1], ['released', 0]];
  for (const [type, count] of CH) for (let i = 0; i < count; i++) {
    const kids = ['baptism', 'confirmation'].includes(type);
    const pool = members.filter((x) => kids ? x.rel === 'child' : x.rel !== 'child');
    const m = pick(pool);
    out.changes.push({ id: id('c'), type, memberId: m.id, name: `${m.first} ${m.last}`, date: iso(addDays(T, -int(5, 360))) });
    if (['transferOut', 'death', 'removed', 'released'].includes(type)) m.status = 'former';
  }

  // Attendance: a year of Sundays
  const sunday = addDays(T, -((T.getUTCDay() + 7) % 7));
  for (let w = 52; w >= 0; w--) {
    const d = addDays(sunday, -7 * w);
    const m = d.getUTCMonth();
    let c = 58 + int(-7, 7) + (m === 11 && d.getUTCDate() > 20 ? 22 : 0) + (m >= 5 && m <= 7 ? -8 : 0);
    out.attendance.push({ id: iso(d), date: iso(d), count: c });
  }

  // Giving: weekly gifts from ~65% of households, monthly totals, budget
  const givers = out.households.filter(() => rnd() < 0.65).map((h) => ({ h, amt: pick([20, 25, 40, 50, 60, 75, 100, 125, 150, 200, 250]) }));
  const monthTotals = {};
  for (let w = 52; w >= 0; w--) {
    const d = iso(addDays(sunday, -7 * w));
    for (const { h, amt } of givers) {
      if (rnd() < 0.25) continue;
      const amount = amt + (rnd() < 0.1 ? amt : 0);
      const fund = rnd() < 0.78 ? 'General' : pick(['Building Fund', 'Building Fund', 'Mighty Mites / LWML']);
      out.gifts.push({ id: id('g'), date: d, householdId: h.id, name: h.name, amount, fund });
      monthTotals[d.slice(0, 7)] = (monthTotals[d.slice(0, 7)] || 0) + amount;
    }
  }
  let cash = 210000;
  const commNow = members.filter((m) => m.status === 'communicant').length;
  const bapNow = members.filter((m) => m.status === 'communicant' || m.status === 'baptized').length;
  const keys = Object.keys(monthTotals).sort().slice(-12);
  keys.forEach((k, i) => {
    const giving = Math.round(monthTotals[k]);
    const expenses = Math.round(15200 + int(-1800, 1800));
    cash = Math.round((cash + giving - expenses) / 500) * 500;
    out.monthly.push({ id: k, giving, expenses, cash, communicant: commNow + Math.round((keys.length - 1 - i) / 4), baptized: bapNow + Math.round((keys.length - 1 - i) / 5) });
  });
  out.settings.push({ id: 'church', name: 'Mount Calvary Lutheran Church', budgetYear: T.getUTCFullYear(), givingBudget: 186000 });

  // Visitors pipeline
  const STAGES = ['first', 'first', 'followup', 'followup', 'class', 'joined'];
  for (let i = 0; i < 6; i++) {
    const first = pick([...MEN, ...WOMEN]), last = pick(LAST);
    out.visitors.push({ id: id('v'), name: `${first} ${last}`, phone: phone(), email: `${first}.${last}@example.com`.toLowerCase(),
      firstVisit: iso(addDays(T, -int(3, 120))), stage: STAGES[i % STAGES.length],
      nextStep: pick(['Call this week', 'Drop off welcome bag', 'Invite to member class', 'Lunch after church', '']) });
  }

  // Pastoral visits: recent for many, none in 90+ days for some
  const TYPES = ['home', 'home', 'hospital', 'shutin', 'shutin', 'visitor'];
  const NOTES = ['Good visit. Prayed together; asked about grandchildren.', 'Recovering well after surgery. Brought communion.',
    'Lonely since spouse passed. Elders to call weekly.', 'Wants to talk about baptism for the baby.', 'Brought communion. Hymn sing.',
    'Wants to help with the Wednesday Activity Group.'];
  const adults = members.filter((m) => m.rel !== 'child' && m.status !== 'former');
  for (let i = 0; i < 34; i++) {
    const m = pick(adults); const d = addDays(T, -int(1, 200));
    out.visits.push({ id: id('vi'), memberId: m.id, name: `${m.first} ${m.last}`, type: pick(TYPES), date: iso(d), notes: pick(NOTES),
      nextDate: daysAgo(d) < 50 && rnd() < 0.6 ? iso(addDays(d, int(14, 45))) : '' });
  }
  for (const m of adults.filter(() => rnd() < 0.09)) m.shutIn = true;

  // Rooms, bookings, work orders
  out.rooms = PLACEHOLDER_ROOMS.map((r) => Object.assign({}, r));
  const R = Object.fromEntries(out.rooms.map((r) => [r.name, r.id]));
  const B = [['Sanctuary', 'Divine Service', 0, '09:30', '10:30', 'weekly'], ['Fellowship Hall', 'Fellowship', 0, '10:30', '10:45', 'weekly'],
    ['Bible Study Room', 'Sunday Bible Study', 0, '10:45', '11:45', 'weekly'], ['Craft & Activity Room', 'Wednesday Activity Group', 3, '10:00', '13:00', 'weekly'],
    ['Fellowship Hall', 'Lydia Circle (deaconess gathering)', 5, '10:30', '12:00', ''], ['Bible Study Room', "Women's devotions & prayer", 1, '10:00', '11:00', ''],
    ['Church Office', 'Building purchase team', 2, '18:30', '20:00', ''], ['Fellowship Hall', 'Voters meeting', 0, '11:00', '12:00', ''],
    ['Craft & Activity Room', 'Crafty Saturday', 6, '13:00', '15:00', ''], ['Fellowship Hall', 'The Advent Table soup supper', 3, '16:30', '17:45', '']];
  for (const [room, title, dow, start, end, repeat] of B) {
    const d = addDays(T, (dow - T.getUTCDay() + 7) % 7);
    out.bookings.push({ id: id('b'), roomId: R[room], title, date: iso(d), start, end, repeat });
  }
  const WO = [['Thermostat in sanctuary reads 5° low', 'Sanctuary', 'normal', 'open', 'Landlord', 0, ''], ['Replace HVAC filters', 'Storage / Mechanical', 'normal', 'open', 'Property team', 80, 'quarterly'],
    ['Water stain on Fellowship Hall ceiling tile', 'Fellowship Hall', 'urgent', 'in progress', 'Landlord', 0, ''], ['Narthex door closer slams', 'Narthex', 'normal', 'open', 'Property team', 60, ''],
    ['Kitchen fridge not holding temp', 'Kitchen', 'normal', 'open', 'Dianne', 0, ''], ['Projector bulb dim (livestream)', 'Sanctuary', 'low', 'open', 'AV volunteer', 140, ''],
    ['Test fire extinguishers', 'Storage / Mechanical', 'normal', 'done', 'Fire Safety Co', 90, 'yearly'], ['Keyboard/organ service', 'Sanctuary', 'normal', 'open', 'Organ tech', 250, 'yearly'],
    ['Parking lot light out by suite entrance', 'Parking Lot (shared)', 'low', 'open', 'Landlord', 0, ''], ['Take down Christmas trees (Jan 16)', 'Sanctuary', 'low', 'open', 'Volunteers', 0, 'yearly']];
  for (const [title, room, priority, status, who, cost, recurring] of WO) {
    out.workorders.push({ id: id('w'), title, roomId: R[room] || '', priority, status, who, cost, recurring,
      due: iso(addDays(T, int(-10, 40))), created: iso(addDays(T, -int(2, 60))), notes: '' });
  }
  out.workorders.forEach((w) => { if (w.status === 'done') w.doneAt = iso(addDays(T, -int(5, 40))); });
  for (const [title, room, cost, ago] of [['Set up sanctuary after move-in', 'Sanctuary', 4800, 330], ['Hung signage at suite entrance', 'Narthex', 650, 300],
    ['Bought folding tables for Fellowship Hall', 'Fellowship Hall', 720, 220], ['Installed livestream camera', 'Sanctuary', 1150, 160], ['New shelving in storage', 'Storage / Mechanical', 310, 90],
    ['Fixed kitchen sink drain', 'Kitchen', 120, 40]]) {
    const d = iso(addDays(T, -ago));
    out.workorders.push({ id: id('w'), title, roomId: R[room] || '', priority: 'normal', status: 'done', who: 'Property team', cost, recurring: '', due: d, created: d, doneAt: d, notes: '' });
  }
  out.users = [
    { id: 'bookkeeper@example.org', name: 'Dianne Clark · bookkeeper (sample login)', role: 'staff', finance: true },
    { id: 'office@example.org', name: 'Jordan Croucher · church office (sample login)', role: 'staff', finance: false },
    { id: 'deaconess@example.org', name: 'Deaconess Jeana Moe · care (sample login)', role: 'elder', finance: false },
    { id: 'buildingteam@example.org', name: 'Susan Mittelstaedt · purchase team (sample login)', role: 'board', finance: true },
    { id: 'council@example.org', name: 'Council member (sample)', role: 'board', finance: false },
    { id: 'volunteer@example.org', name: 'Wednesday group volunteer (sample)', role: 'volunteer', finance: false },
  ];
  return out;
}

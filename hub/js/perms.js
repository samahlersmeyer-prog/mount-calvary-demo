// Who can see and change what. firestore.rules enforces the same table; change both together.
// Pastor and admin are fixed emails (not assignable). Everyone else gets a role from users/{email}.
export const PASTORS = ['tom.ahlersmeyer@gmail.com', 'pastora@mtcfw.org'];
export const ADMINS = ['sam.ahlersmeyer@gmail.com']; // builder: sets up people and data, never sees visit notes or individual giving

export const ROLES = {
  pastor: 'Pastor', admin: 'Admin', staff: 'Staff', board: 'Board / Council', elder: 'Elder', volunteer: 'Volunteer',
};
export const ASSIGNABLE = ['staff', 'board', 'elder', 'volunteer'];

const ROSTER = ['pastor', 'admin', 'staff', 'elder'];
const NUMBERS = ['pastor', 'admin', 'staff', 'board', 'elder'];
const EVERYONE = ['pastor', 'admin', 'staff', 'board', 'elder', 'volunteer'];
const OFFICE = ['pastor', 'admin', 'staff'];

// 'finance' means: pastor, or a user with finance: true (any role).
export const READ = {
  households: ROSTER, members: ROSTER, changes: ROSTER,
  visitors: ['pastor', 'admin', 'staff', 'elder'],
  visits: ['pastor'],
  gifts: ['finance'],
  monthly: NUMBERS, attendance: NUMBERS,
  settings: EVERYONE, workorders: EVERYONE, rooms: EVERYONE, bookings: EVERYONE,
  users: ['pastor', 'admin'],
};
export const WRITE = {
  households: OFFICE, members: OFFICE, changes: OFFICE,
  visitors: ['pastor', 'admin', 'staff', 'elder'],
  visits: ['pastor'],
  gifts: ['finance'],
  monthly: [...OFFICE, 'finance'], attendance: OFFICE,
  settings: ['pastor', 'admin'], workorders: OFFICE, rooms: OFFICE, bookings: OFFICE,
  users: ['pastor', 'admin'],
};
// Anyone signed in can report a maintenance problem (create only).
export const CREATE_EXTRA = { workorders: EVERYONE };

export function roleFor(email, profile) {
  const e = (email || '').toLowerCase();
  if (PASTORS.includes(e)) return { role: 'pastor', finance: true };
  if (ADMINS.includes(e)) return { role: 'admin', finance: !!(profile && profile.finance) };
  if (profile && ASSIGNABLE.includes(profile.role)) return { role: profile.role, finance: !!profile.finance };
  return { role: null, finance: false };
}

export function allowed(list, who) {
  if (!who || !who.role) return false;
  return list.includes(who.role) || (list.includes('finance') && who.finance);
}
export const canRead = (col, who) => allowed(READ[col] || [], who);
export const canWrite = (col, who) => allowed(WRITE[col] || [], who);
export const canCreate = (col, who) => canWrite(col, who) || allowed(CREATE_EXTRA[col] || [], who);

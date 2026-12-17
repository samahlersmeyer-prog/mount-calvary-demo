// One data API for both versions.
//  Demo: everything in memory, seeded with fake data, nothing leaves the browser. Role is switchable.
//  Live: Google sign-in + Firestore. Only collections the role may read are subscribed (rules enforce it too).
import { roleFor, canRead, canWrite, canCreate } from './perms.js';

const COLS = ['households', 'members', 'changes', 'visitors', 'visits', 'gifts', 'monthly', 'attendance',
  'settings', 'workorders', 'rooms', 'bookings', 'users'];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function base() {
  const data = Object.fromEntries(COLS.map((c) => [c, new Map()]));
  const subs = new Set();
  let t = 0;
  const emit = () => { cancelAnimationFrame(t); t = requestAnimationFrame(() => subs.forEach((f) => f())); };
  return {
    data, emit,
    on(f) { subs.add(f); return () => subs.delete(f); },
    list(col) { return [...data[col].values()]; },
    get(col, id) { return data[col].get(id); },
    canRead(col) { return canRead(col, this.who); },
    canWrite(col) { return canWrite(col, this.who); },
    canCreate(col) { return canCreate(col, this.who); },
  };
}

export function DemoStore(seed) {
  const s = base();
  for (const [col, rows] of Object.entries(seed)) for (const r of rows) s.data[col].set(r.id, r);
  const photos = new Map();
  return Object.assign(s, {
    mode: 'demo',
    user: { email: 'demo@example.org', name: 'Demo' },
    who: { role: 'pastor', finance: true },
    setRole(role) { this.who = { role, finance: role === 'pastor' }; this.emit(); },
    list(col) { return this.canRead(col) ? [...s.data[col].values()] : []; },
    get(col, id) { return this.canRead(col) ? s.data[col].get(id) : undefined; },
    async add(col, d) { const id = d.id || uid(); return this.set(col, id, d).then(() => id); },
    async set(col, id, d) {
      if (!this.canCreate(col)) throw new Error('Not allowed');
      s.data[col].set(id, Object.assign({}, d, { id, updatedAt: new Date().toISOString() })); this.emit();
    },
    async update(col, id, patch) { if (!this.canWrite(col)) throw new Error('Not allowed'); return this.set(col, id, Object.assign({}, s.data[col].get(id), patch)); },
    async remove(col, id) { if (!this.canWrite(col)) throw new Error('Not allowed'); s.data[col].delete(id); this.emit(); },
    async photos(woId) { return photos.get(woId) || []; },
    async addPhoto(woId, url) { const l = photos.get(woId) || []; l.push({ id: uid(), url }); photos.set(woId, l); this.emit(); },
    async removePhoto(woId, pid) { photos.set(woId, (photos.get(woId) || []).filter((p) => p.id !== pid)); this.emit(); },
    async signIn() {}, async signOut() {},
  });
}

export async function LiveStore(cfg, onState) {
  const v = '10.12.2';
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${v}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${v}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${v}/firebase-firestore.js`),
  ]);
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const s = base();
  let unsubs = [];
  const clean = (d) => JSON.parse(JSON.stringify(d)); // drops undefined

  const store = Object.assign(s, {
    mode: 'live', user: null, who: null, error: null,
    async add(col, d) { const ref = F.doc(F.collection(db, col)); await this.set(col, ref.id, d); return ref.id; },
    async set(col, id, d) {
      const row = Object.assign(clean(d), { updatedAt: new Date().toISOString(), updatedBy: this.user.email });
      delete row.id;
      s.data[col].set(id, Object.assign({ id }, row)); s.emit(); // optimistic
      await F.setDoc(F.doc(db, col, id), row);
    },
    async update(col, id, patch) { return this.set(col, id, Object.assign({}, s.data[col].get(id), patch)); },
    async remove(col, id) { s.data[col].delete(id); s.emit(); await F.deleteDoc(F.doc(db, col, id)); },
    async photos(woId) {
      const q = await F.getDocs(F.collection(db, 'workorders', woId, 'photos'));
      return q.docs.map((d) => ({ id: d.id, url: d.data().url }));
    },
    async addPhoto(woId, url) { await F.addDoc(F.collection(db, 'workorders', woId, 'photos'), { url, at: new Date().toISOString() }); s.emit(); },
    async removePhoto(woId, pid) { await F.deleteDoc(F.doc(db, 'workorders', woId, 'photos', pid)); s.emit(); },
    async signIn() { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); },
    async signOut() { await A.signOut(auth); },
  });

  A.onAuthStateChanged(auth, async (u) => {
    unsubs.forEach((f) => f()); unsubs = [];
    COLS.forEach((c) => s.data[c].clear());
    store.user = u ? { email: (u.email || '').toLowerCase(), name: u.displayName || u.email } : null;
    store.who = null; store.error = null;
    if (u) {
      let profile = null;
      try { const p = await F.getDoc(F.doc(db, 'users', store.user.email)); profile = p.exists() ? p.data() : null; }
      catch (e) { /* no profile access yet = no role */ }
      store.who = roleFor(store.user.email, profile);
      if (store.who.role) {
        for (const col of COLS) {
          if (!store.canRead(col)) continue;
          unsubs.push(F.onSnapshot(F.collection(db, col),
            (q) => { s.data[col] = new Map(q.docs.map((d) => [d.id, Object.assign({ id: d.id }, d.data())])); s.emit(); },
            (e) => { store.error = `Couldn't load ${col}: ${e.code || e.message}`; s.emit(); }));
        }
      }
    }
    onState();
  });
  return store;
}

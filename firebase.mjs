import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getDatabase, get, onValue, ref, serverTimestamp, set, update,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';

const app = initializeApp({
  apiKey: 'AIzaSyDWKNR8csE7u9PynbeQSiBFuz65zng5iyI',
  authDomain: 'nam-d-91220.firebaseapp.com',
  databaseURL: 'https://nam-d-91220-default-rtdb.firebaseio.com/',
  projectId: 'nam-d-91220',
  messagingSenderId: '987948742814',
  appId: '1:987948742814:web:be8d51007721b1661e238f',
});
const auth = getAuth(app);
const database = getDatabase(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });
const path = suffix => ref(database, 'named_v3/' + suffix);
const groupPath = id => 'groups/' + id;
const read = async suffix => (await get(path(suffix))).val();

export function observeUser(callback) {
  return onAuthStateChanged(auth, callback);
}

export function googleSignIn() {
  return signInWithPopup(auth, provider);
}

export function googleSignOut() {
  return signOut(auth);
}

export function observeConnection(callback) {
  return onValue(ref(database, '.info/connected'), snapshot => callback(snapshot.val() === true));
}

let base = Date.now() - performance.now();
onValue(ref(database, '.info/serverTimeOffset'), snapshot => {
  base = Date.now() + snapshot.val() - performance.now();
});
export const now = () => Math.floor(base + performance.now());

export const account = uid => read('accounts/' + uid);
export const readInvite = id => read(groupPath(id) + '/invite');

export function watchGroup(id, callback, error) {
  return onValue(path(groupPath(id)), snapshot => callback(snapshot.val()), error);
}

export async function createGroup(uid, form) {
  await update(path(''), {
    ['accounts/' + uid]: uid,
    [groupPath(uid) + '/owner']: { ...form, uid, at: serverTimestamp() },
  });
}

export async function acceptInvite(uid, id, form, proof) {
  await update(path(''), {
    ['accounts/' + uid]: id,
    [groupPath(id) + '/partner']: { ...form, uid, proof, at: serverTimestamp() },
  });
}

export const writeInvite = (id, invitation) => set(path(groupPath(id) + '/invite'), invitation);
export const append = (group, id, event) => set(path(groupPath(group) + '/events/' + id), {
  ...event, at: serverTimestamp(),
});

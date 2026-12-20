import * as config from './firebase-config.js';
const firebaseConfig=config.firebaseConfig;
export const googleEnabled=config.googleEnabled===true;
export const creatorsEnabled=config.creatorsEnabled===true;
export const withdrawalsEnabled=config.withdrawalsEnabled===true;
export const MAX_COINS=config.withdrawalsEnabled===true?1000000000000:1000000000;
export const configured=!!(firebaseConfig?.apiKey&&firebaseConfig?.projectId&&firebaseConfig?.appId);
export const goods={ice:{name:'Skin Glace',price:45},neon:{name:'Skin Néon',price:65},flame:{name:'Skin Flamme',price:90},royal:{name:'Skin Or royal',price:150},obsidian:{name:'Skin Obsidienne',price:110},grenades:{name:'Grenade arcade',price:25},wood:{name:'Bois ×8',price:10}};
export const quickMessages=['Salut !','On joue ?','Bien joué !','Merci !','Viens en survie !','À plus !'];
let sdkPromise;
async function sdk(){
 if(!configured)throw new Error('Firebase n’est pas encore configuré.');
 if(!sdkPromise)sdkPromise=(async()=>{const root='https://www.gstatic.com/firebasejs/11.10.0/';
 const [app,auth,db]=await Promise.all([import(root+'firebase-app.js'),import(root+'firebase-auth.js'),import(root+'firebase-firestore.js')]);
 const instance=app.initializeApp(firebaseConfig);return {...auth,...db,auth:auth.getAuth(instance),db:db.getFirestore(instance)}})();
 return sdkPromise;
}
const codeAlphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(10)),b=>codeAlphabet[b%codeAlphabet.length]).join('');
const cleanCode=c=>String(c).trim().toUpperCase().replace(/\s/g,'');
const validCode=c=>/^[A-Z2-9]{10}$/.test(c);
const integer=(n,max=1000000,min=0)=>{if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Quantité invalide.');return n};
const requireUser=s=>{const user=s.auth.currentUser;if(!user)throw Error('Connecte-toi d’abord.');return user.uid};
const walletRef=(s,uid)=>s.doc(s.db,'wallets',uid);
const codeRef=(s,code)=>s.doc(s.db,'codes',code);
async function ensureWallet(s,uid){
 const own=walletRef(s,uid);if((await s.getDoc(own)).exists())return;
 // One code and one wallet created atomically. No balance from localStorage is imported.
 for(let tries=0;tries<4;tries++){
  const code=newCode();try{await s.runTransaction(s.db,async tx=>{let old=await tx.get(own);if(old.exists())return;const c=codeRef(s,code);if((await tx.get(c)).exists())throw Error('collision');tx.set(own,{coins:0,grenades:0,wood:0,skins:['standard'],code,last:''});tx.set(c,{uid})});return}catch(e){if(e.message!=='collision')throw e}
 }
 throw Error('Impossible de créer le code. Réessaie.');
}
export async function loginGoogle(){if(!googleEnabled)throw Error('Connexion Google non activée.');const s=await sdk();await s.signInWithPopup(s.auth,new s.GoogleAuthProvider())}
export async function register(email,password){const s=await sdk();await s.createUserWithEmailAndPassword(s.auth,email,password)}
export async function login(email,password){const s=await sdk();await s.signInWithEmailAndPassword(s.auth,email,password)}
export async function logout(){const s=await sdk();await s.signOut(s.auth)}
export async function resetPassword(email){const s=await sdk();await s.sendPasswordResetEmail(s.auth,email)}
export async function watchAccount(onState,onError=()=>{}){
 if(!configured){onState(null);return()=>{}}
 const s=await sdk();let generation=0,stops=[],state=null;
 function clear(){stops.forEach(f=>f());stops=[]}
 const emit=()=>{if(state)onState({...state})};
 const unsubscribe=s.onAuthStateChanged(s.auth,async user=>{
  clear();const g=++generation;if(!user){state=null;onState(null);return}
  try{
   await ensureWallet(s,user.uid);if(g!==generation)return;
   const admin=(await s.getDoc(s.doc(s.db,'admins',user.uid))).exists();if(g!==generation)return;
   state={uid:user.uid,admin,wallet:null,prices:{},friends:[]};emit();
   stops.push(s.onSnapshot(walletRef(s,user.uid),snap=>{if(g===generation){state.wallet=snap.data();emit()}},onError));
   stops.push(s.onSnapshot(s.collection(s.db,'prices'),snap=>{if(g===generation){state.prices=Object.fromEntries(snap.docs.map(d=>[d.id,d.data().price]));emit()}},onError));
   const q=s.query(s.collection(s.db,'friends'),s.where('members','array-contains',user.uid));
   stops.push(s.onSnapshot(q,snap=>{if(g===generation){state.friends=snap.docs.map(d=>({id:d.id,...d.data()}));emit()}},onError));
  }catch(e){if(g===generation)onError(e)}
 });
 return()=>{generation++;clear();unsubscribe()}
}
async function resolveUid(s,code){code=cleanCode(code);if(!validCode(code))throw Error('Code de joueur invalide.');let snap=await s.getDoc(codeRef(s,code));if(!snap.exists())throw Error('Joueur introuvable.');return snap.data().uid}
export async function invite(code){
 const s=await sdk(),uid=requireUser(s),to=await resolveUid(s,code);if(uid===to)throw Error('C’est ton propre code.');
 const id=[uid,to].sort().join('_'),ref=s.doc(s.db,'friends',id);
 // Do not probe a missing friendship doc: rules only allow existing participants to read.
 await s.setDoc(ref,{from:uid,to,members:[uid,to],status:'pending',message:'',sender:'',updatedAt:s.serverTimestamp(),code:cleanCode(code)});
}
export async function respond(friend,status){if(!['accepted','declined'].includes(status))throw Error('Action invalide.');const s=await sdk();requireUser(s);await s.updateDoc(s.doc(s.db,'friends',friend),{status,updatedAt:s.serverTimestamp()})}
export async function say(friend,message){if(!quickMessages.includes(message))throw Error('Message non autorisé.');const s=await sdk(),uid=requireUser(s);await s.updateDoc(s.doc(s.db,'friends',friend),{message,sender:uid,updatedAt:s.serverTimestamp()})}
export async function transfer(friend,amount){
 integer(amount,withdrawalsEnabled?MAX_COINS:1000000,1);const s=await sdk(),uid=requireUser(s),f=(await s.getDoc(s.doc(s.db,'friends',friend))).data();
 if(!f||f.status!=='accepted'||!f.members.includes(uid))throw Error('Cette amitié n’est pas acceptée.');
 const to=f.members.find(x=>x!==uid);if(!to)throw Error('Ami introuvable.');
 const ref=s.doc(s.collection(s.db,'ledger')),batch=s.writeBatch(s.db);
 batch.update(walletRef(s,uid),{coins:s.increment(-amount),last:ref.id});
 batch.update(walletRef(s,to),{coins:s.increment(amount),last:ref.id});
 batch.set(ref,{kind:'transfer',from:uid,to,friend,amount,at:s.serverTimestamp()});
 await batch.commit();
}
export async function purchase(item){
 if(!Object.hasOwn(goods,item))throw Error('Objet inconnu.');const s=await sdk(),uid=requireUser(s),ref=s.doc(s.collection(s.db,'ledger'));
 await s.runTransaction(s.db,async tx=>{
  const w=(await tx.get(walletRef(s,uid))).data(),p=await tx.get(s.doc(s.db,'prices',item)),amount=p.exists()?p.data().price:goods[item].price;integer(amount);
  if(w.coins<amount)throw Error('Pas assez de pièces de banque.');
  let patch={coins:w.coins-amount,last:ref.id};
  if(item==='grenades')patch.grenades=w.grenades+1;else if(item==='wood')patch.wood=w.wood+8;else{if(w.skins.includes(item))throw Error('Tu possèdes déjà ce skin.');patch.skins=[...w.skins,item]}
  tx.update(walletRef(s,uid),patch);tx.set(ref,{kind:'purchase',from:uid,to:uid,item,amount,at:s.serverTimestamp()})
 });
}
export async function claim(item,amount){
 if(!['grenades','wood'].includes(item))throw Error('Réserve inconnue.');integer(amount,item==='wood'?250:100,1);
 const s=await sdk(),uid=requireUser(s),ref=s.doc(s.collection(s.db,'ledger'));
 await s.runTransaction(s.db,async tx=>{const w=(await tx.get(walletRef(s,uid))).data();if(w[item]<amount)throw Error('Stock insuffisant.');tx.update(walletRef(s,uid),{[item]:w[item]-amount,last:ref.id});tx.set(ref,{kind:'claim',from:uid,to:uid,item,amount,at:s.serverTimestamp()})});
}
async function requireAdmin(s){const uid=requireUser(s);if(!(await s.getDoc(s.doc(s.db,'admins',uid))).exists())throw Error('Réservé au compte administrateur.');return uid}
export async function adminGrant(code,item,amount){
 const s=await sdk(),uid=await requireAdmin(s),to=cleanCode(code)?await resolveUid(s,code):uid;
 if(['coins','wood','grenades'].includes(item)){const max=item==='coins'?MAX_COINS:item==='wood'?1000000:100000;integer(amount,max,1);return s.runTransaction(s.db,async tx=>{const ref=walletRef(s,to),snap=await tx.get(ref);if(!snap.exists())throw Error('Ce joueur doit d’abord créer son compte de banque.');const old=snap.data()[item];if(old+amount>max)throw Error('Maximum de '+max.toLocaleString('fr-FR')+' atteint.');const total=old+amount;tx.update(ref,{[item]:total});return {total,own:to===uid}})}
 else if(Object.hasOwn(goods,item)&&!['wood','grenades'].includes(item)){await s.updateDoc(walletRef(s,to),{skins:s.arrayUnion(item)})}
 else if(item==='allSkins'){await s.updateDoc(walletRef(s,to),{skins:s.arrayUnion('ice','neon','flame','royal','obsidian')})}
 else throw Error('Objet inconnu.');
}
export async function adminPrice(item,price){if(!Object.hasOwn(goods,item))throw Error('Objet inconnu.');integer(price);const s=await sdk();await requireAdmin(s);await s.setDoc(s.doc(s.db,'prices',item),{price})}
export function friendlyError(e){const code=e?.code||'';if(code==='permission-denied')return 'Action refusée : droits, solde ou règles Firebase. Vérifie ton compte et réessaie.';if(code.startsWith('auth/'))return 'Connexion impossible. Vérifie tes identifiants ou demande un nouveau mot de passe.';if(code==='unavailable')return 'Service indisponible. Réessaie plus tard.';return e?.message||'Une erreur est survenue.'}

// Administrative deduction of virtual game coins (never real money).
export async function adminRemoveCoins(code,amount){
 integer(amount,MAX_COINS,1);const s=await sdk(),uid=await requireAdmin(s),to=cleanCode(code)?await resolveUid(s,code):uid;
 return s.runTransaction(s.db,async tx=>{const ref=walletRef(s,to),snap=await tx.get(ref);if(!snap.exists())throw Error('Portefeuille introuvable.');const before=snap.data().coins;if(before<amount)throw Error('Solde insuffisant : '+before.toLocaleString('fr-FR')+' pièces.');const total=before-amount;tx.update(ref,{coins:total});return {total,own:to===uid}})
}
// Retry-safe withdrawal from online wallet to a local game profile.
export async function withdrawCoins(amount,id){
 if(!withdrawalsEnabled)throw Error('Les retraits sont en préparation.');integer(amount,MAX_COINS,1);if(typeof id!=='string'||!/^[A-Za-z0-9]{20}$/.test(id))throw Error('Identifiant de retrait invalide.');
 const s=await sdk(),uid=requireUser(s),ref=s.doc(s.db,'ledger',id);
 const receipt=async()=>{try{const doc=await s.getDocFromServer(ref);if(!doc.exists())return false;const v=doc.data();if(v.kind==='claim'&&v.from===uid&&v.to===uid&&v.item==='coins'&&v.amount===amount)return true;throw Error('Identifiant déjà utilisé.')}catch(e){if(e.code==='permission-denied')return false;throw e}};
 if(await receipt())return;
 try{await s.runTransaction(s.db,async tx=>{const w=walletRef(s,uid),snap=await tx.get(w);if(!snap.exists())throw Error('Portefeuille introuvable.');const n=snap.data().coins;if(n<amount)throw Error('Solde de banque insuffisant.');tx.update(w,{coins:n-amount,last:id});tx.set(ref,{kind:'claim',from:uid,to:uid,item:'coins',amount,at:s.serverTimestamp()})})}catch(e){if(await receipt())return;throw e}
}
// Private, structured creator data. Images, email addresses and private names are not published.
const designId=id=>typeof id==='string'&&/^[a-f0-9]{16}$/.test(id);
function publicDesign(d){if(!d||!['top','bottom','shoes','hat','accessory'].includes(d.category)||typeof d.template!=='string'||!/^[a-z0-9]+$/.test(d.template)||typeof d.pattern!=='string'||!/^[a-z]+$/.test(d.pattern))throw Error('Modèle invalide.');integer(d.base,0xffffff);integer(d.accent,0xffffff);return {category:d.category,template:d.template,base:d.base,accent:d.accent,pattern:d.pattern}}
function needCreators(){if(!creatorsEnabled)throw Error('Catalogue en préparation.')}
export async function saveDesign(d){needCreators();if(!designId(d.id))throw Error('Identifiant invalide.');const s=await sdk(),uid=requireUser(s);const value={...publicDesign(d),name:String(d.name||'Ma création').trim().slice(0,32)};await s.setDoc(s.doc(s.db,'creators',uid,'designs',d.id),value)}
export async function loadDesigns(){needCreators();const s=await sdk(),uid=requireUser(s);const snap=await s.getDocs(s.query(s.collection(s.db,'creators',uid,'designs'),s.limit(16)));return snap.docs.map(x=>({id:x.id,...x.data()}))}
export async function submitDesign(d){needCreators();if(!designId(d.id))throw Error('Identifiant invalide.');const s=await sdk(),uid=requireUser(s);await s.setDoc(s.doc(s.db,'submissions',d.id),{...publicDesign(d),owner:uid,status:'pending',createdAt:s.serverTimestamp()})}
export async function listCommunity(){needCreators();const s=await sdk();requireUser(s);const snap=await s.getDocs(s.query(s.collection(s.db,'community'),s.limit(40)));return snap.docs.map(x=>({id:x.id,...x.data()}))}
export async function listSubmissions(){needCreators();const s=await sdk();await requireAdmin(s);const snap=await s.getDocs(s.query(s.collection(s.db,'submissions'),s.where('status','==','pending'),s.limit(30)));return snap.docs.map(x=>({id:x.id,...x.data()}))}
export async function moderateDesign(id,approve){needCreators();if(!designId(id))throw Error('Identifiant invalide.');const s=await sdk();await requireAdmin(s);const ref=s.doc(s.db,'submissions',id);await s.runTransaction(s.db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||snap.data().status!=='pending')throw Error('Proposition déjà traitée.');const data=snap.data();if(approve)tx.set(s.doc(s.db,'community',id),{...publicDesign(data),approvedAt:s.serverTimestamp()});tx.update(ref,{status:approve?'approved':'rejected',reviewedAt:s.serverTimestamp()})})}
export async function unpublishDesign(id){needCreators();if(!designId(id))throw Error('Identifiant invalide.');const s=await sdk();await requireAdmin(s);await s.deleteDoc(s.doc(s.db,'community',id))}

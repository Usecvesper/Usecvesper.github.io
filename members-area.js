import {firebaseConfig} from './firebase-config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,reload,getIdToken} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore,doc,collection,getDoc,getDocs,setDoc,addDoc,updateDoc,query,where,Timestamp,onSnapshot,runTransaction,serverTimestamp,writeBatch} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
const en=new URLSearchParams(location.search).get('lang')==='en';
const t=(pt,english)=>en?english:pt, $=s=>document.querySelector(s), view=$('#view'), notice=$('#notice');
document.documentElement.lang=en?'en':'pt-PT';
document.title=t('Área de membros','Members area')+' — USEC Vesper';
$('#page-title').replaceChildren(document.createTextNode(t('ÁREA DE ','MEMBERS ')),el('span',t('MEMBROS','AREA')));
$('#subtitle').textContent=t('Eventos e presenças da equipa.','Team events and attendance.');
$('#home-link').href=en?'index.en.html':'index.html';
$('#language').href=en?'?lang=pt':'?lang=en';$('#language').textContent=en?'PT ↗':'ENG ↗';
$('#logout').textContent=t('Terminar sessão','Sign out');
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
function msg(text,error=false){notice.textContent=text;notice.classList.toggle('error',error)}
function errorMessage(e){const code=e?.code||'';return ({'auth/weak-password':t('Usa uma palavra-passe com pelo menos oito caracteres.','Use a password of at least eight characters.'),'auth/password-does-not-meet-requirements':t('Usa uma palavra-passe com pelo menos oito caracteres.','Use a password of at least eight characters.'),'auth/invalid-credential':t('Email ou palavra-passe inválidos.','Invalid email or password.'),'auth/email-already-in-use':t('Este email já está registado.','This email is already registered.'),'auth/too-many-requests':t('Demasiadas tentativas. Tenta mais tarde.','Too many attempts. Try later.'),'permission-denied':t('Acesso não autorizado ou prazo terminado.','Access denied or deadline passed.'),'unavailable':t('Serviço temporariamente indisponível.','Service temporarily unavailable.')})[code]||t('Não foi possível concluir o pedido.','Could not complete the request.');}
function button(label,fn,cls='secondary'){const b=el('button',label,cls);b.type='button';b.addEventListener('click',()=>busy(b,fn));return b;}
async function busy(b,fn){if(b.disabled)return;b.disabled=true;msg('');try{await fn();}catch(e){console.error(e.code||e.message);msg(errorMessage(e),true)}finally{b.disabled=false;}}
function panel(title,description,wide=false){const n=el('article',null,'portal-panel'+(wide?' wide':''));n.append(el('h2',title));if(description)n.append(el('p',description));return n}
function field(name,type,label,value='',required=true,limit){const wrap=el('label',label);const input=el(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.name=name;input.value=value;input.required=required;if(limit)input.maxLength=limit;wrap.append(input);return wrap;}
function submit(form,label,fn){const b=el('button',label,'button');b.type='submit';form.append(b);form.addEventListener('submit',e=>{e.preventDefault();busy(b,()=>fn(new FormData(form)));});}
function empty(text){return el('div',text,'empty')}
let auth,db,current=null,profile=null,stopProfile=null,epoch=0,tab='upcoming';
const profileRef=uid=>doc(db,'members',uid),privateRef=uid=>doc(db,'memberDetails',uid),eventsRef=()=>collection(db,'events'),birthdayRef=uid=>doc(db,'birthdayShares',uid),changesRef=uid=>collection(db,'memberDetails',uid,'changes'),recapRef=()=>doc(db,'annualRecaps','current');
const signedIn=()=>auth?.currentUser;
// Initial team numbers match the official public roster; admin overrides are persisted in Firestore.
const initialMemberNumbers=Object.freeze({"DOC":1,"WINNIE":2,"ARAB":3,"CRUZ":4,"FRUTAS":5,"NOMAD":6,"BERNAS":7,"ALPHA":8,"BLITZ":9});
function memberNumber(member){if(member?.status!=='approved')return null;if(Object.hasOwn(member,'memberNumber'))return Number.isInteger(member.memberNumber)&&member.memberNumber>=1&&member.memberNumber<=99?member.memberNumber:null;return initialMemberNumbers[String(member.callsign||'').trim().toUpperCase()]??null;}
function compareMembers(a,b){return (memberNumber(a)??Infinity)-(memberNumber(b)??Infinity)||a.callsign.localeCompare(b.callsign);}
function numberLabel(value){return 'N.º '+String(value).padStart(2,'0');}
const isGame=e=>e.kind==='game';
const gameLabel=()=>t('Jogos regulares','Regular games');
const displayEventDate=e=>isGame(e)?new Intl.DateTimeFormat(en?'en-GB':'pt-PT',{dateStyle:'medium',timeZone:'Europe/Lisbon'}).format(e.start.toDate()):formatDate(e.start.toDate());
const formatDate=d=>new Intl.DateTimeFormat(en?'en-GB':'pt-PT',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Lisbon'}).format(d);
function renderAuth(mode='login'){
 const register=mode==='register',reset=mode==='reset';
 const p=panel(reset?t('Recuperar palavra-passe','Reset password'):register?t('Pedir acesso','Request access'):t('Entrar','Sign in'),t('Apenas membros autorizados da USEC Vesper têm acesso aos eventos.','Only approved USEC Vesper members can access events.'));
 const form=el('form');const email=field('email','email','Email');email.lastChild.autocomplete='email';form.append(email);
 if(!reset){const pass=field('password','password',t('Palavra-passe','Password'));pass.lastChild.minLength=register?8:1;pass.lastChild.autocomplete=register?'new-password':'current-password';form.append(pass);}
 submit(form,reset?t('Enviar email','Send email'):register?t('Criar conta','Create account'):t('Entrar','Sign in'),async data=>{
  const email=String(data.get('email')).trim();if(reset){await sendPasswordResetEmail(auth,email);renderAuth();msg(t('Se existir uma conta, receberás um email de recuperação.','If the account exists, you will receive a reset email.'));return;}
  if(register){const credential=await createUserWithEmailAndPassword(auth,email,String(data.get('password')));await sendEmailVerification(credential.user);msg(t('Confirma o teu email para continuares.','Confirm your email to continue.'));}
  else await signInWithEmailAndPassword(auth,email,String(data.get('password')));
 });
 const actions=el('div',null,'portal-actions');if(mode!=='login')actions.append(button(t('Voltar a entrar','Back to sign in'),()=>renderAuth(),'text-action'));else actions.append(button(t('Pedir acesso','Request access'),()=>renderAuth('register'),'text-action'),button(t('Esqueci a palavra-passe','Forgot password'),()=>renderAuth('reset'),'text-action'));
 p.append(form,actions);view.replaceChildren(p);
}
function verification(user){const p=panel(t('Confirma o teu email','Verify your email'),t('Abre o email de confirmação e regressa a esta página.','Open the verification email and return to this page.'));const a=el('div',null,'portal-actions');a.append(button(t('Já confirmei','I have verified'),async()=>{await reload(user);await getIdToken(user,true);await route(user)}),button(t('Reenviar email','Resend email'),async()=>{await sendEmailVerification(user);msg(t('Email enviado.','Email sent.'))}));p.append(a);view.replaceChildren(p)}
function requestAccess(user){const p=panel(t('Identifica-te','Identify yourself'),t('O teu pedido será analisado pela administração da equipa.','Your request will be reviewed by the team administrator.'));const form=el('form');form.append(field('callsign','text',t('Callsign','Callsign'),'',true,35));form.querySelector('input').minLength=2;submit(form,t('Enviar pedido','Send request'),async data=>{const callsign=String(data.get('callsign')).trim();if(callsign.length<2){msg(t('Indica um callsign válido.','Enter a valid callsign.'),true);return;}await setDoc(profileRef(user.uid),{callsign,status:'pending',role:'member'});});p.append(form);view.replaceChildren(p);}
function waiting(pf){const rejected=pf.status==='rejected';const p=panel(rejected?t('Acesso indisponível','Access unavailable'):t('Pedido pendente','Request pending'),rejected?t('Contacta a administração da equipa.','Contact the team administrator.'):t('O teu pedido está registado. Aguarda a aprovação da administração.','Your request has been registered. Wait for administrator approval.'));p.append(button(t('Atualizar','Refresh'),()=>route(signedIn())));view.replaceChildren(p)}
async function route(user){
 const ticket=++epoch;if(stopProfile){stopProfile();stopProfile=null;}if(current?.uid!==user?.uid){tab=restorePortalTab(user);birthdayCache=null;}current=user;profile=null;$('#logout').hidden=!user;view.replaceChildren(empty(t('A carregar…','Loading…')));
 if(!user){renderAuth();return;}
 if(!user.emailVerified){verification(user);return;}
 stopProfile=onSnapshot(profileRef(user.uid),snap=>{
  if(ticket!==epoch)return;
  profile=snap.exists()?snap.data():null;
  if(!profile){birthdayCache=null;requestAccess(user);return;}
  if(profile.status!=='approved'){birthdayCache=null;waiting(profile);return;}
  renderDashboard().catch(e=>{if(ticket===epoch)msg(errorMessage(e),true)});
 },e=>{if(ticket===epoch){view.replaceChildren(empty(t('Não foi possível verificar o acesso.','Could not verify access.')));msg(errorMessage(e),true)}});
}
const responses={'going-registered':t('Vou e já me inscrevi','Going and already registered'),'going':t('Vou','Going'),'maybe':t('Talvez','Maybe'),'not-going':t('Não vou','Not going')};
function localDateKey(date=new Date()){return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);}
function validBirthday(value){if(value==='')return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||value>localDateKey())return false;const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;}
function displayBirthday(value){return validBirthday(value||'')&&value?displayDay(value):'';}
function displayDay(value){return value&&validDateKey(value)?new Intl.DateTimeFormat(en?'en-GB':'pt-PT',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')):'';}
function validDateKey(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01'||v>'2099-12-31')return false;let d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;}
function lisbonDay(date=new Date()){const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date),v=k=>p.find(x=>x.type===k).value;return v('year')+'-'+v('month')+'-'+v('day');}
function expiryDays(v,today=lisbonDay()){return validDateKey(v)?Math.round((Date.parse(v+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000):null;}
function expiryState(v){const n=expiryDays(v);return n===null?'':n<=0?'expired':n<=30?'soon':'valid';}
const toLocalInput=date=>{const d=new Date(date.getTime()-date.getTimezoneOffset()*60000);return d.toISOString().slice(0,16)};
let dashboardRun=0,birthdayCache=null;
function readPortalPreference(user,key){
 if(!user?.uid)return null;
 try{return sessionStorage.getItem('usec-vesper:portal:'+user.uid+':'+key);}catch{return null;}
}
function writePortalPreference(user,key,value){
 if(!user?.uid)return;
 try{sessionStorage.setItem('usec-vesper:portal:'+user.uid+':'+key,value);}catch{}
}
function restorePortalTab(user){
 const value=readPortalPreference(user,'tab');
 return ['upcoming','past','games','games-past','stats','birthdays','profile','admin','recap'].includes(value)?value:'upcoming';
}
function restoreStatsPreferences(user){
 try{return JSON.parse(readPortalPreference(user,'stats')||'{}')||{};}catch{return {};}
}
// In-memory, per-account and per-roster cache: retain the visible birthday during tab changes.
function birthdayState(user,roster,today,force=false){
 const key=JSON.stringify([user.uid,today,roster.map(m=>[m.id,m.callsign]).sort((a,b)=>a[0].localeCompare(b[0]))]);
 if(birthdayCache?.key!==key)birthdayCache={key,list:null,expires:0,pending:null};
 const cache=birthdayCache;
 if(!cache.pending&&(force||cache.list===null||Date.now()>=cache.expires)){
  cache.pending=birthdayEntries(roster,today).then(list=>{cache.list=list;cache.expires=Date.now()+60000;return list;}).catch(err=>{if(cache.list!==null)return cache.list;throw err;}).finally(()=>{cache.pending=null;});
 }
 return {list:cache.list,promise:cache.pending||Promise.resolve(cache.list)};
}
function paintBirthdayCard(list,today,dateEl,captionEl){
 const next=list?.[0];
 dateEl.textContent=next?(next.day===today?t('Hoje','Today'):new Intl.DateTimeFormat(en?'en-GB':'pt-PT',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(next.day+'T00:00:00Z'))):'—';
 captionEl.textContent=t('Aniversários','Birthdays')+(next?' · '+next.name:'');
}
function activitySection(key){
 if(key==='upcoming'||key==='past')return 'upcoming';
 if(key==='games'||key==='games-past')return 'games';
 return '';
}
function activityHistory(key){return key==='past'||key==='games-past';}
function activityNavigation(key){
 const section=activitySection(key),history=activityHistory(key),nav=el('div',null,'activity-tabs');
 nav.setAttribute('role','group');nav.setAttribute('aria-label',section==='games'?gameLabel():t('Eventos','Events'));
 for(const [k,label,active] of [[section,section==='games'?t('Próximos jogos','Upcoming games'):t('Próximos eventos','Upcoming events'),!history],[section==='games'?'games-past':'past',t('Histórico / cancelados','History / cancelled'),history]]){
  const b=button(label,async()=>{tab=k;await renderDashboard()});b.setAttribute('aria-pressed',String(active));nav.append(b);
 }
 return nav;
}
async function renderDashboard({savedProfileUid=null}={}){
 const run=++dashboardRun,user=current,pf=profile,admin=pf?.role==='admin';if(!user||pf?.status!=='approved')return;if(tab==='admin'&&!admin)tab='upcoming';writePortalPreference(user,'tab',tab);
 const [eventSnap,rosterSnap,privateSnap,alertsSnap]=await Promise.all([getDocs(eventsRef()),getDocs(query(collection(db,'members'),where('status','==','approved'))),getDoc(privateRef(user.uid)),getDocs(query(changesRef(user.uid),where('seen','==',false)))]);
 const personal=privateSnap.exists()?privateSnap.data():{},today=lisbonDay(),december=today.slice(5,7)==='12',year=Number(today.slice(0,4));let recap=null;
 if(december){try{const s=await getDoc(recapRef());if(s.exists()&&s.data().year===year&&(admin||s.data().published))recap=s.data();}catch(e){if(e.code!=='permission-denied')throw e;}}
 const events=eventSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.start.toMillis()-b.start.toMillis());
 const roster=rosterSnap.docs.map(d=>({id:d.id,...d.data()})).sort(compareMembers);
 const official=events.filter(e=>!isGame(e)),games=events.filter(isGame),upcoming=official.filter(e=>e.start.toMillis()>=Date.now()&&e.status==='active'),upcomingGames=games.filter(e=>e.start.toMillis()>=Date.now()&&e.status==='active');
 if((tab==='recap'&&(!december||(!admin&&!recap?.published)))||(tab==='admin'&&!admin)){tab='upcoming';writePortalPreference(user,'tab',tab);}
 const section=activitySection(tab),history=activityHistory(tab),now=Date.now();
 const chosen=!section?[]:history?(section==='games'?games:official).filter(e=>e.start.toMillis()<now||e.status==='cancelled').reverse():section==='games'?upcomingGames:upcoming;
 const attendance=await Promise.all(chosen.map(e=>getDocs(collection(db,'events',e.id,'attendance'))));
 if(run!==dashboardRun||current!==user||profile?.status!=='approved')return;
 const wrap=el('div');const welcome=el('div',null,'welcome');const greeting=el('div');const nameHeading=el('h2',pf.callsign,'member-greeting');const ownNumber=memberNumber(pf);if(ownNumber!==null)nameHeading.append(el('span',numberLabel(ownNumber),'member-number'));greeting.append(nameHeading,el('p',admin?t('Administrador','Administrator'):t('Membro','Member')));const account=el('div',null,'account-actions');for(const [key,label] of [['profile',t('Os meus dados','My details')],...(admin?[['admin',t('Administração','Administration')]]:[])]){const b=button(label,async()=>{tab=key;await renderDashboard()});b.setAttribute('aria-pressed',String(tab===key));account.append(b);}welcome.append(greeting,account);wrap.append(welcome);const renewal=apdNotice(personal.apdExpiry);if(renewal)wrap.append(renewal);for(const d of alertsSnap.docs.sort((a,b)=>(b.data().changedAt?.toMillis()||0)-(a.data().changedAt?.toMillis()||0))){wrap.append(changeNotice(d,user));}
 const stats=el('div',null,'portal-summary');for(const [number,label] of [[upcoming.length,t('Próximos eventos','Upcoming events')],[roster.length,t('Membros ativos','Active members')],[official.filter(e=>e.start.toMillis()<Date.now()&&e.status==='active').length,t('Eventos passados','Past events')],[upcomingGames.length,t('Próximos jogos','Upcoming games')],[games.filter(e=>e.start.toMillis()<Date.now()&&e.status==='active').length,t('Jogos passados','Past games')]]){const c=el('div',null,'summary-card');c.append(el('strong',String(number)),el('small',label));stats.append(c);}const birthdayCard=button(null,async()=>{tab='birthdays';await renderDashboard()},'summary-card birthday-summary'),birthdayDate=el('strong','—'),birthdayCaption=el('small',t('Aniversários','Birthdays'));birthdayCard.append(birthdayDate,birthdayCaption);birthdayCard.setAttribute('aria-pressed',String(tab==='birthdays'));stats.append(birthdayCard);wrap.append(stats);
 const birthdayData=birthdayState(user,roster,today,tab==='birthdays');paintBirthdayCard(birthdayData.list,today,birthdayDate,birthdayCaption);const birthdays=birthdayData.promise;birthdays.then(list=>{if(run!==dashboardRun||current!==user||profile?.status!=='approved')return;paintBirthdayCard(list,today,birthdayDate,birthdayCaption);}).catch(()=>{});
 const tabs=el('div',null,'tabs main-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label',t('Secções','Sections'));for(const [key,label] of [['upcoming',t('Eventos','Events')],['games',gameLabel()],['stats',t('Estatísticas','Statistics')],...(december&&(admin||recap?.published)?[['recap',t('Resumo anual','Annual recap')]]:[])]){const b=button(label,async()=>{tab=key;await renderDashboard()});b.setAttribute('aria-pressed',String(tab===key||section===key));tabs.append(b);}const navigation=el('div',null,'dashboard-navigation');navigation.append(tabs);if(section)navigation.append(activityNavigation(tab));wrap.append(navigation);
 if(tab==='admin'&&admin){wrap.append(await adminPanel(events));}
 else if(tab==='profile'){wrap.append(await memberProfile(user,personal,savedProfileUid===user.uid));}
 else if(tab==='stats'){wrap.append(await statsPanel(events,user,year,roster,admin));}
 else if(tab==='birthdays'){wrap.append(await birthdaysPanel(roster,await birthdays));}
 else if(tab==='recap'&&december&&(admin||recap?.published)){wrap.append(await recapPanel(events,year,recap,admin));}
 else if(section){
  if(section==='games'&&!history){const add=el('details',null,'game-add-disclosure'),toggle=el('summary',t('Adicionar jogo','Add game'),'game-add-toggle'),content=el('div',null,'portal-panel wide game-add-content');content.append(gameForm());add.append(toggle,content);wrap.append(add);}
  const list=el('div',null,'event-list');if(!chosen.length)list.append(empty(section==='games'?t('Não há jogos nesta lista.','No games in this list.'):t('Não há eventos nesta lista.','No events in this list.')));
  chosen.forEach((event,i)=>list.append(eventCard(event,roster,attendance[i],user,admin)));wrap.append(list);
 }
 if(run===dashboardRun&&current===user&&profile?.status==='approved')view.replaceChildren(wrap);
}
function eventCard(event,roster,snap,user,admin){
 const card=el('article',null,'event-card'),date=event.start.toDate(),dateBox=el('div',null,'date-box');
 dateBox.append(el('strong',new Intl.DateTimeFormat('pt-PT',{day:'numeric',timeZone:'Europe/Lisbon'}).format(date)),el('span',new Intl.DateTimeFormat(en?'en-GB':'pt-PT',{month:'short',timeZone:'Europe/Lisbon'}).format(date).toUpperCase()));card.append(dateBox);
 const intro=el('div',null,'event-intro'),info=el('div',null,'event-body'),heading=el('div',null,'event-heading');heading.append(el('h3',event.title));if(event.status==='cancelled')heading.append(el('span',t('Cancelado','Cancelled'),'status cancelled'));intro.append(heading,el('p',[displayEventDate(event),event.venue,event.cost].filter(Boolean).join(' · '),'meta'));card.append(intro);if(event.description)info.append(el('p',event.description));
 const signup=safeExternalURL(event.signupUrl);if(signup&&event.status==='active'&&event.start.toMillis()>=Date.now()){const link=el('a',t('Inscrição oficial ↗','Official registration ↗'),'button signup-link');link.href=signup;link.target='_blank';link.rel='noopener noreferrer';info.append(link,el('p',t('Inscreve-te no site oficial e confirma aqui quando estiver feito.','Register on the official site, then confirm here once registered.'),'muted'));}
 const people=new Map(snap.docs.map(d=>[d.id,d.data().status]));const count=key=>roster.filter(m=>people.get(m.id)===key).length,registered=count('going-registered'),going=count('going')+registered;info.append(el('p',going+' '+responses.going+((signup||registered)?' ('+registered+' '+t('já inscritos','already registered')+')':'')+' · '+count('maybe')+' '+responses.maybe+' · '+count('not-going')+' '+responses['not-going']+' · '+roster.filter(m=>!Object.hasOwn(responses,people.get(m.id))).length+' '+t('Sem resposta','No response'),'status'));
 const open=event.status==='active'&&event.deadline.toMillis()>=Date.now()&&event.start.toMillis()>=Date.now();info.append(el('p',(isGame(event)?t('Respostas até ao final do dia','RSVPs open until the end of the day'):event.deadline.toMillis()===event.start.toMillis()?t('Inscrições até ao início do evento','RSVPs open until the event starts'):t('Prazo: ','Deadline: ')+formatDate(event.deadline.toDate()))+(open?'':t(' · Encerrado',' · Closed')),'meta'));
 const controls=el('div',null,'response-row');for(const [key,label] of Object.entries(responses)){if(key==='going-registered'&&!signup&&people.get(user.uid)!==key)continue;const b=button(label,async()=>{await setDoc(doc(db,'events',event.id,'attendance',user.uid),{status:key});await renderDashboard();msg(t('Presença atualizada.','Attendance updated.'));},'response'+(key==='going-registered'?' response-registered':''));b.disabled=!open||(key==='going-registered'&&!signup);b.setAttribute('aria-pressed',String(people.get(user.uid)===key));controls.append(b);}info.append(controls);
 const details=el('details');details.append(el('summary',t('Ver presenças','View attendance')),attendanceOverview(roster,people,Boolean(signup)||registered>0));info.append(details);if(event.status==='active'&&event.start.toMillis()<Date.now())info.append(verifiedAttendancePanel(event,roster,people,user,admin));card.append(info);return card;
}
const actualLabels={unverified:t('Por confirmar','Unverified'),present:t('Presente','Present'),absent:t('Ausente','Absent')};
const actualRef=id=>collection(db,'events',id,'verifiedAttendance');
function verifiedAttendancePanel(event,roster,people,user,admin){
 const details=el('details',null,'verified-attendance'),summary=el('summary',t('Presença real','Actual attendance')),body=el('div',null,'verified-body');details.append(summary,body);
 let loaded=false,loading=false;
 details.addEventListener('toggle',async()=>{
  if(!details.open||loaded||loading)return;
  loading=true;body.replaceChildren(el('p',t('A carregar…','Loading…'),'muted'));
  try{
   const snap=await getDocs(actualRef(event.id)),records=new Map(snap.docs.map(d=>[d.id,d.data().status]));
   if(current!==user||profile?.status!=='approved')return;
   const counts=el('p',null,'status'),rows=el('div',null,'verified-rows');
   const refresh=()=>{const present=roster.filter(m=>records.get(m.id)==='present').length,absent=roster.filter(m=>records.get(m.id)==='absent').length;counts.textContent=present+' '+t('Presentes','Present')+' · '+absent+' '+t('Ausentes','Absent')+' · '+(roster.length-present-absent)+' '+t('Por confirmar','Unverified');};
   body.replaceChildren(el('p',admin?t('Regista quem esteve efetivamente presente, independentemente da resposta. As alterações são guardadas automaticamente.','Record who actually attended, regardless of their response. Changes save automatically.'):t('Presenças registadas pela administração.','Attendance recorded by administrators.'),'muted'),counts,rows);
   for(const member of roster){
    const row=el('div',null,'verified-row'),who=el('div'),state=records.get(member.id)||'unverified';
    who.append(el('strong',member.callsign),el('small',t('Resposta: ','RSVP: ')+(responses[people.get(member.id)]||t('Sem resposta','No response')),'muted'));
    row.append(who);
    if(admin){
     const group=el('div',null,'verified-actions'),buttons=new Map();let saving=false;
     group.setAttribute('role','group');group.setAttribute('aria-label',t('Presença real de ','Actual attendance for ')+member.callsign);row.classList.add('verified-editable');
     const paint=()=>{const selected=records.get(member.id)||'unverified';for(const [key,b] of buttons){b.setAttribute('aria-pressed',String(key===selected));b.disabled=saving;}group.setAttribute('aria-busy',String(saving));};
     for(const key of ['present','absent','unverified']){
      const b=el('button',actualLabels[key],'verified-choice');b.type='button';b.dataset.choice=key;
      b.addEventListener('click',async()=>{
       if(saving||key===(records.get(member.id)||'unverified'))return;
       saving=true;paint();
       try{
        if(current!==user||profile?.role!=='admin'||profile?.status!=='approved')throw Error('not authorized');
        await setDoc(doc(actualRef(event.id),member.id),{status:key,reviewedBy:user.uid,reviewedAt:serverTimestamp()});
        records.set(member.id,key);refresh();msg(t('Presença real guardada.','Actual attendance saved.'));
       }catch(e){msg(errorMessage(e),true);}finally{saving=false;paint();}
      });buttons.set(key,b);group.append(b);
     }
     paint();row.append(group);
    }else{const badge=el('span',actualLabels[state]||actualLabels.unverified,'verified-state');badge.dataset.actual=state;row.append(badge);}
    rows.append(row);
   }
   refresh();loaded=true;
  }catch(e){body.replaceChildren(el('p',errorMessage(e),'muted'));}finally{loading=false;}
 });
 return details;
}
function attendanceOverview(roster,people,externalRegistration){
 const definitions=[
  ...(externalRegistration?[['going-registered',t('Já inscrito','Already registered'),'registered','✓']]:[]),
  ['going',t('Vou','Going'),'going','✓'],
  ['maybe',t('Talvez','Maybe'),'maybe','?'],
  ['not-going',t('Não vou','Not going'),'no','×'],
  ['unanswered',t('Sem resposta','No response'),'unanswered','–']
 ];
 const groups=definitions.map(([key,label,style,symbol])=>({key,label,style,symbol,members:[]}));
 for(const m of roster){const status=people.get(m.id),group=groups.find(g=>g.key===status)||groups.find(g=>g.key==='unanswered');group.members.push(m);}
 const total=roster.length,unanswered=groups.find(g=>g.key==='unanswered').members.length,answered=total-unanswered,percent=total?Math.round(answered/total*100):0;
 const root=el('div',null,'attendance-overview'),progress=el('div',null,'attendance-progress');
 progress.setAttribute('role','img');progress.setAttribute('aria-label',groups.map(g=>g.label+': '+g.members.length).join(', '));
 for(const g of groups){if(!g.members.length)continue;const segment=el('span',null,'attendance-segment attendance-'+g.style);segment.style.flexGrow=String(g.members.length);segment.title=g.label+': '+g.members.length;progress.append(segment);}
 const caption=el('div',null,'attendance-progress-caption');caption.append(el('span',answered+' '+t('de','of')+' '+total+' '+t('membros responderam','members responded')),el('strong',percent+'%'));root.append(progress,caption);
 const cards=el('div',null,'attendance-groups');
 for(const g of groups){const group=el('section',null,'attendance-group attendance-'+g.style),heading=el('h4',null,'attendance-group-heading'),icon=el('span',g.symbol,'attendance-icon');icon.setAttribute('aria-hidden','true');heading.append(icon,el('span',g.label),el('strong',String(g.members.length),'attendance-count'));group.append(heading);if(g.members.length){const names=el('ul',null,'attendance-names');for(const m of g.members)names.append(el('li',m.callsign));group.append(names);}else group.append(el('p',t('Nenhum membro','No members'),'attendance-empty'));cards.append(group);}
 root.append(cards);return root;
}
function safeExternalURL(value){if(typeof value!=='string'||!value.trim())return '';try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&u.hostname&&!u.username&&!u.password&&u.href.length<=2048?u.href:'';}catch{return '';}}

const profileFields=['realName','birthday','apdName','apdNumber','apdExpiry','nif'];
const fieldNames={realName:t('Nome completo','Full name'),birthday:t('Data de nascimento','Date of birth'),apdName:t('Nome da APD','APD name'),apdNumber:t('Número da APD','APD number'),apdExpiry:t('Data de validade da APD','APD expiry date'),nif:'NIF'};
function apdNotice(value){
 const days=expiryDays(value),state=expiryState(value);if(!['soon','expired'].includes(state))return null;
 const n=el('section',null,'hub-alert '+state);n.setAttribute('role','status');
 const info=el('div');info.append(el('strong',state==='expired'?t('Renova a tua APD','Renew your APD'):t('A tua APD está a expirar','Your APD is expiring')),el('p',state==='expired'?t('A validade da tua APD terminou ou termina hoje. Renova-a e atualiza os teus dados.','Your APD has expired or expires today. Renew it and update your details.'):t('Faltam '+days+' dias para o fim da validade da tua APD.','Your APD expires in '+days+' days.')));
 const a=el('a',t('Renova através da ADAM ↗','Renew through ADAM ↗'),'hub-link');a.href='https://airsoftmondego.pt';a.target='_blank';a.rel='noopener noreferrer';info.append(a);n.append(info,button(t('Os meus dados','My details'),async()=>{tab='profile';await renderDashboard()}));return n;
}
function changeNotice(s,user){const d=s.data(),n=el('section',null,'hub-alert data-change');n.setAttribute('role','status');const info=el('div');info.append(el('strong',t('Os teus dados foram alterados','Your details were updated')),el('p',d.adminCallsign+' '+t('alterou os seguintes dados: ','changed the following details: ')+(d.fields||[]).map(x=>fieldNames[x]||x).join(', ')+(d.changedAt?' · '+formatDate(d.changedAt.toDate()):'')));n.append(info,button(t('Tomei conhecimento','Acknowledge'),async()=>{await updateDoc(doc(changesRef(user.uid),s.id),{seen:true});await renderDashboard()}));return n;}
function profileForm(d,save,onValidationError=message=>msg(message,true)){
 const form=el('form');const real=field('realName','text',fieldNames.realName,d.realName||'',true,120);real.lastChild.minLength=2;real.lastChild.autocomplete='name';
 const birthday=field('birthday','date',fieldNames.birthday,d.birthday||'',false);birthday.lastChild.min='1900-01-01';birthday.lastChild.max=lisbonDay();birthday.lastChild.autocomplete='bday';
 const apd=field('apdName','text',fieldNames.apdName,d.apdName||'',false,120),number=field('apdNumber','text',fieldNames.apdNumber,d.apdNumber||'',false,60);
 const expiry=field('apdExpiry','date',fieldNames.apdExpiry,d.apdExpiry||'',false);expiry.lastChild.min='1900-01-01';expiry.lastChild.max='2099-12-31';
 const paint=()=>{expiry.lastChild.classList.remove('expiry-soon','expiry-expired');const s=expiryState(expiry.lastChild.value);if(s==='soon'||s==='expired')expiry.lastChild.classList.add('expiry-'+s);};expiry.lastChild.addEventListener('change',paint);paint();
 const nif=field('nif','text','NIF',d.nif||'',false,9);nif.lastChild.inputMode='numeric';nif.lastChild.pattern='[0-9]{9}';nif.lastChild.autocomplete='off';form.append(real,birthday,apd,number,expiry,nif);
 submit(form,t('Guardar dados','Save details'),async data=>{
  const record=Object.fromEntries(profileFields.map(k=>[k,String(data.get(k)||'').trim()]));
  if(!validBirthday(record.birthday)||record.birthday>lisbonDay()||(record.apdExpiry&&!validDateKey(record.apdExpiry))){onValidationError(t('Verifica as datas introduzidas.','Check the dates entered.'));return;}
  if(record.realName.length<2||(record.nif&&!/^[0-9]{9}$/.test(record.nif))){onValidationError(t('Indica um nome completo e, se preenchido, um NIF de 9 algarismos.','Enter a full name and, if supplied, a nine-digit NIF.'));return;}
  await save(record);
 });return form;
}
function showProfileSaveStatus(status,state,message){
 const icon=el('span',state==='success'?'✓':state==='error'?'!':'…','profile-save-icon');icon.setAttribute('aria-hidden','true');
 status.dataset.state=state;status.hidden=false;status.replaceChildren(icon,el('strong',message));
}
async function memberProfile(user,d,saved=false){
 const p=panel(t('Os meus dados','My details'),t('Dados privados para gestão de inscrições em eventos. Apenas tu e os administradores podem consultar os dados completos. O dia e mês do teu aniversário ficam visíveis aos membros.','Private details for event administration. Only you and administrators can view the full details. Your birthday day and month are visible to members.'),true);
 const status=el('div',null,'profile-save-status');status.hidden=true;status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');
 const success=()=>showProfileSaveStatus(status,'success',t('Dados guardados com sucesso.','Details saved successfully.'));
 const failure=message=>showProfileSaveStatus(status,'error',message);
 const form=profileForm(d,async record=>{
  showProfileSaveStatus(status,'saving',t('A guardar dados…','Saving details…'));
  try{await runTransaction(db,async tx=>{tx.set(privateRef(user.uid),record,{merge:true});tx.set(birthdayRef(user.uid),{monthDay:record.birthday.slice(5)});});}
  catch(e){console.error(e.code||e.message);failure(errorMessage(e));return;}
  success();
  if(current!==user||profile?.status!=='approved')return;
  birthdayCache=null;
  try{await renderDashboard({savedProfileUid:user.uid});}catch(e){console.error(e.code||e.message);}
  if(current===user&&tab==='profile'&&profile?.status==='approved')view.querySelector('.profile-save-status:not([hidden])')?.scrollIntoView?.({block:'nearest'});
 },failure);
 form.append(status);form.addEventListener('input',()=>{if(status.dataset.state!=='saving'){status.hidden=true;status.replaceChildren();}});p.append(form);if(saved)success();return p;
}
async function memberPrivateDetails(member,row){
 const existing=row.querySelector('.member-private');if(existing){existing.remove();return;}
 const snap=await getDoc(privateRef(member.id)),d=snap.exists()?snap.data():{},info=el('div',null,'member-private');
 if(!snap.exists())info.append(el('p',t('O membro ainda não preencheu os dados.','This member has not entered their details.'),'muted'));
 else for(const key of profileFields){const item=el('div');const value=key==='birthday'?displayBirthday(d[key]):key==='apdExpiry'?displayDay(d[key]):d[key];item.append(el('span',fieldNames[key],'muted'),el('strong',value||'—'));if(key==='apdExpiry'&&['soon','expired'].includes(expiryState(d[key])))item.classList.add('expiry-'+expiryState(d[key]));info.append(item);}
 if(member.id!==current.uid){const toggle=button(t('Editar dados','Edit details'),()=>{const old=info.querySelector('form');if(old){old.remove();return;}info.append(profileForm(d,async record=>{
  const actor=current,pf=profile;if(!actor||pf?.role!=='admin')return;
  const changeRef=doc(changesRef(member.id));
  const changed=await runTransaction(db,async tx=>{
   const oldSnap=await tx.get(privateRef(member.id)),old=oldSnap.exists()?oldSnap.data():{};
   const fields=profileFields.filter(k=>(old[k]||'')!==record[k]);if(!fields.length)return false;
   // Only existing or nonempty optional fields are written, preserving accurate changed-field logs.
   const patch={};for(const k of fields)patch[k]=record[k];for(const k of ['realName','apdName','apdNumber','nif'])if(!(k in old)&&!(k in patch)){patch[k]=record[k];fields.push(k);}
   tx.set(privateRef(member.id),{...patch,lastAdminEdit:changeRef.id},{merge:true});
   tx.set(changeRef,{adminUid:actor.uid,adminCallsign:pf.callsign,fields,changedAt:serverTimestamp(),seen:false});
   if(fields.includes('birthday'))tx.set(birthdayRef(member.id),{monthDay:''});
   return true;
  });
  if(!changed){msg(t('Não há alterações.','No changes.'));return;}birthdayCache=null;await renderDashboard();msg(t('Dados atualizados. O membro receberá um aviso.','Details updated. The member will receive a notice.'));
 }));});info.append(toggle);}
 if(row.isConnected&&profile?.status==='approved'&&profile?.role==='admin')row.append(info);
}
function statCard(number,label){const n=el('div',null,'summary-card');n.append(el('strong',String(number)),el('small',label));return n;}
function confirmed(s){return s==='going'||s==='going-registered'}
function yearEvents(events,year,scope='past',now=Date.now()){return events.filter(e=>e.status==='active'&&Number(lisbonDay(e.start.toDate()).slice(0,4))===year&&(scope==='all'||(scope==='past'&&e.start.toMillis()<now)||(scope==='upcoming'&&e.start.toMillis()>=now)));}
async function annualMetrics(events,year,uid,scope='past'){
 const list=yearEvents(events,year,scope),snaps=await Promise.all(list.map(e=>getDocs(collection(db,'events',e.id,'attendance'))));let going=0,registered=0,personal=0,personalRegistered=0,maybe=0,no=0,unanswered=0;const members=new Set(),monthly=Array(12).fill(0);
 list.forEach((e,i)=>{monthly[Number(lisbonDay(e.start.toDate()).slice(5,7))-1]++;const docs=snaps[i].docs;for(const d of docs){const s=d.data().status;if(confirmed(s)){going++;members.add(d.id);if(s==='going-registered')registered++;}}const s=docs.find(d=>d.id===uid)?.data().status;if(confirmed(s)){personal++;if(s==='going-registered')personalRegistered++;}else if(s==='maybe')maybe++;else if(s==='not-going')no++;else unanswered++;});
 const past=list.filter(e=>e.start.toMillis()<Date.now()),actual=await Promise.all(past.map(e=>getDocs(actualRef(e.id))));
 let actualPresent=0,actualAbsent=0,ownPresent=0,ownAbsent=0;const actualMembers=new Set();let reviewedEvents=0;
 for(const snap of actual){let reviewed=false;for(const d of snap.docs){const status=d.data().status;if(status==='present'){actualPresent++;actualMembers.add(d.id);reviewed=true;if(d.id===uid)ownPresent++;}else if(status==='absent'){actualAbsent++;reviewed=true;if(d.id===uid)ownAbsent++;}}if(reviewed)reviewedEvents++;}
 return {events:list.length,going,registered,distinctMembers:members.size,personal,personalRegistered,maybe,no,unanswered,monthly,actualPresent,actualAbsent,actualDistinctMembers:actualMembers.size,reviewedEvents,ownPresent,ownAbsent,ownUnverified:past.length-ownPresent-ownAbsent};
}
function teamMetrics(m,scope='past',game=false){const grid=el('div',null,'hub-stats');const label=game?(scope==='all'?t('Total de jogos','Total games'):scope==='upcoming'?t('Próximos jogos','Upcoming games'):t('Jogos passados','Past games')):(scope==='all'?t('Total de eventos','Total events'):scope==='upcoming'?t('Próximos eventos','Upcoming events'):t('Eventos passados','Past events'));grid.append(statCard(m.events,label),statCard(m.going,t('Confirmações de presença','Going responses')));if(!game)grid.append(statCard(m.registered,t('Inscrições oficiais confirmadas','Official registrations confirmed')));grid.append(statCard(m.distinctMembers,t('Membros com presenças confirmadas','Members with going responses')));return grid;}
function actualTeamMetrics(m,game=false){const grid=el('div',null,'hub-stats');if(m.actualPresent===undefined){grid.append(empty(t('Ainda não há dados de presença real neste resumo.','This recap has no actual attendance data yet.')));return grid;}grid.append(statCard(m.actualPresent,t('Presenças reais','Actual attendances')),statCard(m.actualAbsent,t('Ausências registadas','Recorded absences')),statCard(m.actualDistinctMembers,t('Membros que participaram','Members who attended')),statCard(m.reviewedEvents,game?t('Jogos com presença registada','Games with recorded attendance'):t('Eventos com presença registada','Events with recorded attendance')));return grid;}
function actualPersonalMetrics(m){const grid=el('div',null,'hub-stats');grid.append(statCard(m.ownPresent,t('Presente','Present')),statCard(m.ownAbsent,t('Ausente','Absent')),statCard(m.ownUnverified,t('Por confirmar','Unverified')));return grid;}
async function statsPanel(events,user,year,roster=[],admin=false){
 const p=panel(t('Estatísticas','Statistics'),t('As respostas e as presenças reais registadas pela administração são contabilizadas separadamente. Os eventos cancelados não são contabilizados.','RSVPs and actual attendance recorded by administrators are counted separately. Cancelled events are excluded.'),true);
 const options=el('div',null,'hub-year hub-filters'),sel=el('select'),scope=el('select'),kind=el('select'),saved=restoreStatsPreferences(user);
 sel.setAttribute('aria-label',t('Ano','Year'));scope.setAttribute('aria-label',t('Período','Period'));
 const years=[...new Set([year,...events.map(e=>Number(lisbonDay(e.start.toDate()).slice(0,4)))])].sort((a,b)=>b-a);
 for(const y of years){const o=el('option',String(y));o.value=String(y);sel.append(o);}sel.value=years.includes(Number(saved.year))?String(saved.year):String(year);
 for(const [key,label] of [['all',t('Todos','All')],['past',t('Realizados','Past')],['upcoming',t('Próximos','Upcoming')]]){const o=el('option',label);o.value=key;scope.append(o);}scope.value=['all','past','upcoming'].includes(saved.scope)?saved.scope:'all';
 const yearLabel=el('label'),scopeLabel=el('label');yearLabel.append(el('span',t('Ano','Year')),sel);scopeLabel.append(el('span',t('Período','Period')),scope);const kindLabel=el('label');for(const [key,label] of [['event',t('Eventos','Events')],['game',gameLabel()]]){const o=el('option',label);o.value=key;kind.append(o);}kind.value=saved.kind==='game'?'game':'event';kindLabel.append(el('span',t('Tipo','Type')),kind);options.append(yearLabel,kindLabel,scopeLabel);
 const controls=[sel,scope,kind];let memberSelect=null;
 if(admin&&profile?.role==='admin'){memberSelect=el('select');memberSelect.setAttribute('aria-label',t('Membro','Member'));for(const member of roster){const o=el('option',member.callsign+(member.id===user.uid?t(' (eu)',' (me)'):''));o.value=member.id;memberSelect.append(o);}memberSelect.value=roster.some(m=>m.id===saved.member)?saved.member:user.uid;const label=el('label');label.append(el('span',t('Membro','Member')),memberSelect);options.append(label);controls.push(memberSelect);}
 const content=el('div');let revision=0;
 const update=async()=>{const seq=++revision,selectedYear=Number(sel.value),selectedScope=scope.value,selectedMember=admin&&profile?.role==='admin'&&memberSelect?roster.find(m=>m.id===memberSelect.value):null,selectedUid=selectedMember?.id||user.uid,own=selectedUid===user.uid;writePortalPreference(user,'stats',JSON.stringify({year:selectedYear,scope:selectedScope,kind:kind.value,member:memberSelect?selectedUid:undefined}));mLoading(true);try{
 const game=kind.value==='game',m=await annualMetrics(events.filter(e=>isGame(e)===game),selectedYear,selectedUid,selectedScope);if(seq!==revision)return;
 const personal=el('div',null,'hub-stats');personal.append(statCard(m.personal,own?t('Confirmei presença','I confirmed going'):t('Presença confirmada','Confirmed going')),...(game?[]:[statCard(m.personalRegistered,t('Já inscrito','Already registered'))]),statCard(m.maybe,t('Talvez','Maybe')),statCard(m.no,t('Não vou','Not going')),statCard(m.unanswered,t('Sem resposta','No response')));
 const chart=el('div',null,'hub-months');const max=Math.max(1,...m.monthly);m.monthly.forEach((n,i)=>{const a=el('div',null,'hub-month');const label=new Intl.DateTimeFormat(en?'en-GB':'pt-PT',{month:'short',timeZone:'UTC'}).format(new Date(Date.UTC(selectedYear,i,1)));const bar=el('span',null,'hub-bar');bar.style.height=(n/max*65+3)+'px';a.append(el('strong',String(n)),bar,el('small',label));chart.append(a);});
 const canViewTeam=admin&&profile?.role==='admin'&&profile?.status==='approved';content.replaceChildren(el('h3',own?t('As minhas respostas','My responses'):t('Respostas de ','Responses from ')+selectedMember.callsign),personal,...(canViewTeam?[el('h3',t('A equipa','Team')),teamMetrics(m,selectedScope,game)]:[]),el('h3',own?t('As minhas presenças reais','My actual attendance'):t('Presenças reais de ','Actual attendance for ')+selectedMember.callsign),actualPersonalMetrics(m),...(canViewTeam?[el('h3',t('Presenças reais da equipa','Team actual attendance')),actualTeamMetrics(m,game),el('h3',game?t('Jogos por mês','Games by month'):t('Eventos por mês','Events by month')),chart]:[]));
 }finally{if(seq===revision)mLoading(false);}};
 function mLoading(active){content.setAttribute('aria-busy',String(active));if(active)content.replaceChildren(el('p',t('A carregar estatísticas…','Loading statistics…'),'muted'));}
 for(const control of controls)control.addEventListener('change',()=>update().catch(e=>msg(errorMessage(e),true)));p.append(options,content);await update();return p;
}
function nextBirthday(md,today=lisbonDay()){if(!/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(md))return null;let y=Number(today.slice(0,4));for(let i=0;i<5;i++,y++){const d=y+'-'+md;if(validDateKey(d)&&d>=today)return d;}return null;}
async function birthdayEntries(roster,today=lisbonDay()){const shares=await Promise.all(roster.map(m=>getDoc(birthdayRef(m.id))));return roster.map((m,i)=>({name:m.callsign,day:nextBirthday(shares[i].exists()?shares[i].data().monthDay:'',today)})).filter(x=>x.day).sort((a,b)=>a.day.localeCompare(b.day)||a.name.localeCompare(b.name));}
async function birthdaysPanel(roster,list){const p=panel(t('Aniversários','Birthdays'),t('Aniversários dos membros com data de nascimento registada e partilhada.','Birthdays of members with a recorded and shared date of birth.'),true);list=list||await birthdayEntries(roster);const today=lisbonDay();if(!list.length)p.append(empty(t('Ainda não há aniversários partilhados.','No birthdays shared yet.')));for(const item of list){const row=el('div',null,'birthday-row');const days=expiryDays(item.day,today);row.append(el('strong',item.name),el('span',days===0?t('Hoje!','Today!'):new Intl.DateTimeFormat(en?'en-GB':'pt-PT',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(item.day+'T00:00:00Z'))+' · '+days+' '+t('dias','days'),days===0?'status':'muted'));p.append(row);}p.append(button(t('Atualizar os meus dados','Update my details'),async()=>{tab='profile';await renderDashboard()}));return p;}
async function recapPanel(events,year,recap,admin){const p=panel(t('Resumo anual','Annual recap')+' '+year,t('Disponível em dezembro após revisão da administração.','Available in December after administrator review.'),true);
 if(admin){const [m,g]=await Promise.all([annualMetrics(events.filter(e=>!isGame(e)),year,current.uid),annualMetrics(events.filter(isGame),year,current.uid)]);p.append(el('h3',t('Pré-visualização para aprovação','Preview for approval')),teamMetrics(m),el('h3',t('Presenças reais','Actual attendance')),actualTeamMetrics(m),el('h3',gameLabel()),teamMetrics(g,'past',true),actualTeamMetrics(g,true),el('p',t('Revê as respostas e presenças reais dos eventos passados antes de publicar.','Review past event responses and actual attendance before publishing.'),'muted'),button(t(recap?.published?'Atualizar resumo publicado':'Aprovar e publicar resumo',recap?.published?'Update published recap':'Approve and publish recap'),async()=>{if(!confirm(t('Publicar estes valores para os membros?','Publish these totals for members?')))return;await setDoc(recapRef(),{year,events:m.events,going:m.going,registered:m.registered,distinctMembers:m.distinctMembers,actualPresent:m.actualPresent,actualAbsent:m.actualAbsent,actualDistinctMembers:m.actualDistinctMembers,reviewedEvents:m.reviewedEvents,games:{events:g.events,going:g.going,distinctMembers:g.distinctMembers,actualPresent:g.actualPresent,actualAbsent:g.actualAbsent,actualDistinctMembers:g.actualDistinctMembers,reviewedEvents:g.reviewedEvents},published:true,reviewedBy:current.uid,reviewedAt:serverTimestamp()});await renderDashboard();msg(t('Resumo publicado.','Recap published.'));},'button'));if(recap?.published)p.append(button(t('Retirar publicação','Unpublish'),async()=>{await updateDoc(recapRef(),{published:false,reviewedBy:current.uid,reviewedAt:serverTimestamp()});await renderDashboard()}));}
 if(recap?.published)p.append(el('h3',t('Resumo publicado','Published recap')),teamMetrics(recap),el('h3',t('Presenças reais','Actual attendance')),actualTeamMetrics(recap),...(recap.games?[el('h3',gameLabel()),teamMetrics(recap.games,'past',true),actualTeamMetrics(recap.games,true)]:[]));else if(!admin)p.append(empty(t('Ainda não disponível.','Not available yet.')));return p;}
function gameDayEnd(day){
 if(!validDateKey(day))return null;
 const n=Date.parse(day+'T23:59:59.999Z'),offset=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Lisbon',timeZoneName:'shortOffset'}).formatToParts(new Date(n)).find(p=>p.type==='timeZoneName')?.value;
 const match=/^GMT(?:([+-])(\d{1,2})(?::(\d{2}))?)?$/.exec(offset||'');if(!match)return null;
 const minutes=(Number(match[2]||0)*60+Number(match[3]||0))*(match[1]==='-'?-1:1);return new Date(n-minutes*60000);
}
function gameForm(game){
 const form=el('form',null,'admin-form game-form'),fields=el('div',null,'form-grid');
 fields.append(field('title','text',t('Nome do jogo','Game name'),game?.title||'',true,100),field('day','date',t('Data','Date'),game?lisbonDay(game.start.toDate()):lisbonDay()));form.append(fields);
 submit(form,game?t('Guardar alterações','Save changes'):t('Adicionar jogo','Add game'),async data=>{
  const title=String(data.get('title')||'').trim(),date=gameDayEnd(String(data.get('day')||''));
  if(!title||!date){msg(t('Indica o nome e a data do jogo.','Enter the game name and date.'),true);return;}
  if(profile?.status!=='approved'||(game&&profile.role!=='admin'))return;
  const start=Timestamp.fromDate(date),record={title,start,deadline:start,kind:'game',status:game?.status||'active'};
  if(game)await updateDoc(doc(db,'events',game.id),record);else{await addDoc(eventsRef(),record);if(activitySection(tab)==='games')tab=date.getTime()<Date.now()?'games-past':'games';}
  await renderDashboard();msg(t('Jogo guardado.','Game saved.'));
 });return form;
}
function eventForm(event){
 const form=el('form',null,'admin-form');form.append(field('title','text',t('Nome do evento','Event name'),event?.title||'',true,100));const grid=el('div',null,'form-grid');grid.append(field('start','datetime-local',t('Data e hora (hora local)','Start (local time)'),event?toLocalInput(event.start.toDate()):''),field('deadline','datetime-local',t('Prazo de inscrição (opcional, hora local)','RSVP deadline (optional, local time)'),event&&event.deadline.toMillis()!==event.start.toMillis()?toLocalInput(event.deadline.toDate()):'',false));form.append(grid,field('venue','text',t('Local','Location'),event?.venue||'',false,180),field('cost','text',t('Preço','Price'),event?.cost||'',false,40),field('signupUrl','url',t('Link de inscrição (opcional)','Registration link (optional)'),event?.signupUrl||'',false,2048),field('description','textarea',t('Informações','Details'),event?.description||'',false,2000));
 submit(form,event?t('Guardar alterações','Save changes'):t('Criar evento','Create event'),async data=>{
 const start=new Date(String(data.get('start'))),deadlineValue=String(data.get('deadline')||'').trim(),deadline=deadlineValue?new Date(deadlineValue):start,title=String(data.get('title')).trim();if(!title||!Number.isFinite(start.getTime())||!Number.isFinite(deadline.getTime())||deadline>start){msg(t('Verifica as datas e o nome.','Check the title and dates.'),true);return;}
 const signupRaw=String(data.get('signupUrl')||'').trim(),signupUrl=safeExternalURL(signupRaw);if(signupRaw&&!signupUrl){msg(t('Indica um link HTTP ou HTTPS válido.','Enter a valid HTTP or HTTPS link.'),true);return;}
 const record={title,start:Timestamp.fromDate(start),deadline:Timestamp.fromDate(deadline),venue:String(data.get('venue')).trim(),cost:String(data.get('cost')).trim(),description:String(data.get('description')).trim(),signupUrl:signupUrl||'',status:event?.status||'active'};
 if(event)await updateDoc(doc(db,'events',event.id),record);else await addDoc(eventsRef(),record);await renderDashboard();msg(t('Evento guardado.','Event saved.'));
 });return form;
}
function toggleMemberNumber(member,row,all){
 const existing=row.querySelector('.member-number-form');if(existing){existing.remove();return;}
 if(profile?.role!=='admin'||profile?.status!=='approved')return;
 const form=el('form',null,'member-number-form');const currentNumber=memberNumber(member),input=field('memberNumber','number',t('Número de membro (1–99)','Member number (1–99)'),currentNumber===null?'':String(currentNumber),false);input.lastChild.min='1';input.lastChild.max='99';input.lastChild.step='1';input.lastChild.inputMode='numeric';form.append(input);
 submit(form,t('Guardar número','Save number'),async data=>{
  if(profile?.role!=='admin'||profile?.status!=='approved')return;
  const raw=String(data.get('memberNumber')||'').trim(),number=raw===''?null:Number(raw);
  if(number!==null&&(!Number.isInteger(number)||number<1||number>99)){msg(t('Escolhe um número entre 1 e 99.','Choose a number between 1 and 99.'),true);return;}
  if(number!==null&&all.some(m=>m.id!==member.id&&m.status==='approved'&&memberNumber(m)===number)){msg(t('Este número já está atribuído a outro membro.','This number is already assigned to another member.'),true);return;}
  await updateDoc(profileRef(member.id),{memberNumber:number});await renderDashboard();msg(t('Número atualizado.','Member number updated.'));
 });row.append(form);
}
function permanentDeleteControl(event,row){
 const b=button(t('Eliminar definitivamente','Delete permanently'),async()=>{
  if(profile?.role!=='admin'||profile?.status!=='approved')return;
  const old=row.querySelector('.delete-event-confirm');if(old){old.remove();return;}
  const warning=el('div',null,'delete-event-confirm');warning.setAttribute('role','alert');warning.append(el('strong',t('Eliminar este evento definitivamente?','Permanently delete this event?')),el('p',t('O evento e todas as respostas serão eliminados. Esta ação é irreversível.','The event and all responses will be deleted. This cannot be undone.')));
  const actions=el('div',null,'toolbar'),cancel=button(t('Voltar','Go back'),()=>warning.remove()),confirm=button(t('Confirmar eliminação','Confirm deletion'),async()=>{
   if(profile?.role!=='admin'||profile?.status!=='approved')return;
   const ref=doc(db,'events',event.id);
   try{
    // Cancel first to prevent new member responses while collecting the documents to delete.
    await updateDoc(ref,{status:'cancelled'});
    const [snap,actual]=await Promise.all([getDocs(collection(db,'events',event.id,'attendance')),getDocs(actualRef(event.id))]);
    if(snap.size+actual.size>499){msg(t('O evento ficou cancelado, mas tem demasiadas respostas para uma eliminação segura.','The event was cancelled but has too many responses to safely delete in one batch.'),true);return;}
    const batch=writeBatch(db);for(const d of [...snap.docs,...actual.docs])batch.delete(d.ref);batch.delete(ref);await batch.commit();
    await renderDashboard();msg(t('Evento e respostas eliminados definitivamente.','Event and responses permanently deleted.'));
   }catch(e){try{await renderDashboard();}catch{}msg(t('Não foi possível concluir a eliminação. Se o evento ficou cancelado, podes tentar novamente.','Deletion could not be completed. If the event was cancelled, you can retry.'),true);}
  },'secondary delete-event-button');actions.append(cancel,confirm);warning.append(actions);row.append(warning);
 },'secondary delete-event-button');return b;
}
async function adminPanel(events){
 const section=el('section',null,'admin-area'),p=panel(t('Gerir eventos','Manage events'),null,true);p.append(eventForm());const list=el('div');
 for(const e of events.filter(e=>!isGame(e))){const row=el('div',null,'member-row');const name=el('div');name.append(el('strong',e.title),el('div',formatDate(e.start.toDate())+' · '+(e.status==='cancelled'?t('Cancelado','Cancelled'):t('Ativo','Active')),'muted'));const controls=el('div',null,'portal-actions');controls.append(button(t('Editar','Edit'),()=>{const old=row.querySelector('form');if(old)old.remove();else row.append(eventForm(e));}),button(e.status==='cancelled'?t('Reativar','Reactivate'):t('Cancelar evento','Cancel event'),async()=>{if(!confirm(t('Alterar estado deste evento?','Change this event status?')))return;await updateDoc(doc(db,'events',e.id),{status:e.status==='cancelled'?'active':'cancelled'});await renderDashboard()}));controls.append(permanentDeleteControl(e,row));row.append(name,controls);list.append(row);}p.append(list);section.append(p);
 const gp=panel(t('Gerir jogos regulares','Manage regular games'),null,true);for(const g of events.filter(isGame)){const row=el('div',null,'member-row'),name=el('div'),controls=el('div',null,'portal-actions');name.append(el('strong',g.title),el('div',displayEventDate(g)+' · '+(g.status==='cancelled'?t('Cancelado','Cancelled'):t('Ativo','Active')),'muted'));controls.append(button(t('Editar','Edit'),()=>{const old=row.querySelector('form');if(old)old.remove();else row.append(gameForm(g));}),button(g.status==='cancelled'?t('Reativar','Reactivate'):t('Cancelar jogo','Cancel game'),async()=>{if(!confirm(t('Alterar estado deste jogo?','Change this game status?')))return;await updateDoc(doc(db,'events',g.id),{status:g.status==='cancelled'?'active':'cancelled'});await renderDashboard()}),permanentDeleteControl(g,row));row.append(name,controls);gp.append(row);}section.append(gp);
 const m=panel(t('Gerir membros','Manage members'),t('Confirma a identidade da pessoa pelo canal habitual antes de aprovar.','Verify the identity of the applicant via your usual team channel before approving.'),true);const snap=await getDocs(collection(db,'members'));const all=snap.docs.map(d=>({id:d.id,...d.data()})).sort(compareMembers);
 for(const member of all){const row=el('div',null,'member-row'),name=el('div');const states={pending:t('Pendente','Pending'),approved:t('Aprovado','Approved'),rejected:t('Sem acesso','Access revoked')};const memberName=el('div',null,'member-name-line');memberName.append(el('strong',member.callsign));const number=memberNumber(member);if(number!==null)memberName.append(el('span',numberLabel(number),'member-number'));name.append(memberName,el('div',states[member.status]+' · '+(member.role==='admin'?'Admin':t('Membro','Member')),'muted'),el('div',member.id,'muted'));row.append(name);
 const actions=el('div',null,'toolbar');if(member.status==='approved')actions.append(button(t('Editar número','Edit number'),()=>toggleMemberNumber(member,row,all)),button(t('Ver dados','View details'),()=>memberPrivateDetails(member,row)));if(member.role==='member'){for(const [status,label] of [['approved',t('Aprovar','Approve')],['rejected',t('Revogar acesso','Revoke access')]])if(member.status!==status)actions.append(button(label,async()=>{if(!confirm(t('Confirmar alteração de acesso para ','Confirm access change for ')+member.callsign+'?'))return;await updateDoc(profileRef(member.id),{status});await renderDashboard()}));}if(actions.childElementCount)row.append(actions);m.append(row);}
 section.append(m);return section;
}
if(!firebaseConfig){view.replaceChildren(panel(t('Área em preparação','Portal under preparation'),t('O acesso estará disponível quando a configuração de segurança estiver concluída.','Access will be available when secure setup is complete.')));}
else{try{const app=initializeApp(firebaseConfig);auth=getAuth(app);auth.languageCode=t('pt','en');db=getFirestore(app);$('#logout').addEventListener('click',()=>busy($('#logout'),async()=>{await signOut(auth);msg('')}));onAuthStateChanged(auth,user=>route(user).catch(e=>msg(errorMessage(e),true)));}catch(e){view.replaceChildren(empty(t('Serviço indisponível.','Service unavailable.')));msg(errorMessage(e),true);}}


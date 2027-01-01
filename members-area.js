import {firebaseConfig} from './firebase-config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,reload,getIdToken} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore,doc,collection,getDoc,getDocs,setDoc,addDoc,updateDoc,query,where,Timestamp,onSnapshot} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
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
const profileRef=uid=>doc(db,'members',uid),privateRef=uid=>doc(db,'memberDetails',uid),eventsRef=()=>collection(db,'events');
const signedIn=()=>auth?.currentUser;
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
function waiting(pf){const rejected=pf.status==='rejected';const p=panel(rejected?t('Acesso indisponível','Access unavailable'):t('Pedido pendente','Request pending'),rejected?t('Contacta a administração da equipa.','Contact the team administrator.'):t('O teu pedido está registado. Aguarda a aprovação da administração.','Your request has been registered. Wait for administrator approval.'));p.append(el('p',t('Envia este identificador à administração pelo canal habitual: ','Send this identifier to the administrator via your usual team channel: ')+current.uid,'muted'),button(t('Atualizar','Refresh'),()=>route(signedIn())));view.replaceChildren(p)}
async function route(user){
 const ticket=++epoch;if(stopProfile){stopProfile();stopProfile=null;}if(current?.uid!==user?.uid)tab='upcoming';current=user;profile=null;$('#logout').hidden=!user;view.replaceChildren(empty(t('A carregar…','Loading…')));
 if(!user){renderAuth();return;}
 if(!user.emailVerified){verification(user);return;}
 stopProfile=onSnapshot(profileRef(user.uid),snap=>{
  if(ticket!==epoch)return;
  profile=snap.exists()?snap.data():null;
  if(!profile){requestAccess(user);return;}
  if(profile.status!=='approved'){waiting(profile);return;}
  renderDashboard().catch(e=>{if(ticket===epoch)msg(errorMessage(e),true)});
 },e=>{if(ticket===epoch){view.replaceChildren(empty(t('Não foi possível verificar o acesso.','Could not verify access.')));msg(errorMessage(e),true)}});
}
const responses={'going-registered':t('Vou e já me inscrevi','Going and already registered'),'going':t('Vou','Going'),'maybe':t('Talvez','Maybe'),'not-going':t('Não vou','Not going')};
function localDateKey(date=new Date()){return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);}
function validBirthday(value){if(value==='')return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||value>localDateKey())return false;const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;}
function displayBirthday(value){return validBirthday(value||'')&&value?new Intl.DateTimeFormat(en?'en-GB':'pt-PT',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')):'';}
const toLocalInput=date=>{const d=new Date(date.getTime()-date.getTimezoneOffset()*60000);return d.toISOString().slice(0,16)};
let dashboardRun=0;
async function renderDashboard(){
 const run=++dashboardRun,user=current,pf=profile,admin=pf?.role==='admin';if(!user||pf?.status!=='approved')return;
 const [eventSnap,rosterSnap]=await Promise.all([getDocs(eventsRef()),getDocs(query(collection(db,'members'),where('status','==','approved')))]);
 const events=eventSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.start.toMillis()-b.start.toMillis());
 const roster=rosterSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.callsign.localeCompare(b.callsign));
 const upcoming=events.filter(e=>e.start.toMillis()>=Date.now()&&e.status==='active');
 const chosen=tab==='past'?events.filter(e=>e.start.toMillis()<Date.now()||e.status==='cancelled').reverse():upcoming;
 const attendance=(tab==='upcoming'||tab==='past')?await Promise.all(chosen.map(e=>getDocs(collection(db,'events',e.id,'attendance')))):[];
 if(run!==dashboardRun||current!==user||profile?.status!=='approved')return;
 const wrap=el('div');const welcome=el('div',null,'welcome');const greeting=el('div');greeting.append(el('h2',pf.callsign),el('p',admin?t('Administrador','Administrator'):t('Membro','Member')));welcome.append(greeting,button(t('Atualizar','Refresh'),renderDashboard));wrap.append(welcome);
 const stats=el('div',null,'portal-summary');for(const [number,label] of [[upcoming.length,t('Próximos eventos','Upcoming events')],[roster.length,t('Membros ativos','Active members')],[events.filter(e=>e.start.toMillis()<Date.now()&&e.status==='active').length,t('Eventos passados','Past events')]]){const c=el('div',null,'summary-card');c.append(el('strong',String(number)),el('small',label));stats.append(c);}wrap.append(stats);
 const tabs=el('div',null,'tabs');for(const [key,label] of [['upcoming',t('Próximos eventos','Upcoming events')],['past',t('Histórico / cancelados','History / cancelled')],['profile',t('Os meus dados','My details')],...(admin?[['admin',t('Administração','Administration')]]:[])]){const b=button(label,async()=>{tab=key;await renderDashboard()});b.setAttribute('aria-pressed',String(tab===key));tabs.append(b);}wrap.append(tabs);
 if(tab==='admin'&&admin){wrap.append(await adminPanel(events));}
 else if(tab==='profile'){wrap.append(await memberProfile(user));}
 else{const list=el('div',null,'event-list');if(!chosen.length)list.append(empty(t('Não há eventos nesta lista.','No events in this list.')));chosen.forEach((event,i)=>list.append(eventCard(event,roster,attendance[i],user,admin)));wrap.append(list);}
 if(run===dashboardRun&&current===user&&profile?.status==='approved')view.replaceChildren(wrap);
}
function eventCard(event,roster,snap,user,admin){
 const card=el('article',null,'event-card'),date=event.start.toDate(),dateBox=el('div',null,'date-box');
 dateBox.append(el('strong',new Intl.DateTimeFormat('pt-PT',{day:'numeric',timeZone:'Europe/Lisbon'}).format(date)),el('span',new Intl.DateTimeFormat(en?'en-GB':'pt-PT',{month:'short',timeZone:'Europe/Lisbon'}).format(date).toUpperCase()));card.append(dateBox);
 const intro=el('div',null,'event-intro'),info=el('div',null,'event-body'),heading=el('div',null,'event-heading');heading.append(el('h3',event.title));if(event.status==='cancelled')heading.append(el('span',t('Cancelado','Cancelled'),'status cancelled'));intro.append(heading,el('p',[formatDate(date),event.venue,event.cost].filter(Boolean).join(' · '),'meta'));card.append(intro);if(event.description)info.append(el('p',event.description));
 const signup=safeExternalURL(event.signupUrl);if(signup&&event.status==='active'&&event.start.toMillis()>=Date.now()){const link=el('a',t('Inscrição oficial ↗','Official registration ↗'),'button signup-link');link.href=signup;link.target='_blank';link.rel='noopener noreferrer';info.append(link,el('p',t('Inscreve-te no site oficial e confirma aqui quando estiver feito.','Register on the official site, then confirm here once registered.'),'muted'));}
 const people=new Map(snap.docs.map(d=>[d.id,d.data().status]));const count=key=>roster.filter(m=>people.get(m.id)===key).length,registered=count('going-registered'),going=count('going')+registered;info.append(el('p',going+' '+responses.going+((signup||registered)?' ('+registered+' '+t('já inscritos','already registered')+')':'')+' · '+count('maybe')+' '+responses.maybe+' · '+count('not-going')+' '+responses['not-going'],'status'));
 const open=event.status==='active'&&event.deadline.toMillis()>=Date.now()&&event.start.toMillis()>=Date.now();info.append(el('p',(event.deadline.toMillis()===event.start.toMillis()?t('Inscrições até ao início do evento','RSVPs open until the event starts'):t('Prazo: ','Deadline: ')+formatDate(event.deadline.toDate()))+(open?'':t(' · Encerrado',' · Closed')),'meta'));
 const controls=el('div',null,'response-row');for(const [key,label] of Object.entries(responses)){if(key==='going-registered'&&!signup&&people.get(user.uid)!==key)continue;const b=button(label,async()=>{await setDoc(doc(db,'events',event.id,'attendance',user.uid),{status:key});await renderDashboard();msg(t('Presença atualizada.','Attendance updated.'));},'response'+(key==='going-registered'?' response-registered':''));b.disabled=!open||(key==='going-registered'&&!signup);b.setAttribute('aria-pressed',String(people.get(user.uid)===key));controls.append(b);}info.append(controls);
 const details=el('details');details.append(el('summary',t('Ver presenças','View attendance')));const names=el('div',null,'attendance');roster.forEach(m=>{const row=el('div');row.append(el('strong',m.callsign),el('div',responses[people.get(m.id)]||t('Sem resposta','No response'),'muted'));names.append(row)});details.append(names);info.append(details);card.append(info);return card;
}
function safeExternalURL(value){if(typeof value!=='string'||!value.trim())return '';try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&u.hostname&&!u.username&&!u.password&&u.href.length<=2048?u.href:'';}catch{return '';}}
async function memberProfile(user){
 const snapshot=await getDoc(privateRef(user.uid)),d=snapshot.exists()?snapshot.data():{};
 const p=panel(t('Os meus dados','My details'),t('Dados privados para gestão de inscrições em eventos. Apenas tu e os administradores da equipa os podem consultar.','Private details for event administration. Only you and team administrators can view them.'),true);
 const form=el('form');const real=field('realName','text',t('Nome completo','Full name'),d.realName||'',true,120);real.lastChild.minLength=2;real.lastChild.autocomplete='name';
 const apd=field('apdName','text',t('Nome da APD','APD name'),d.apdName||'',false,120);
 const number=field('apdNumber','text',t('Número da APD','APD number'),d.apdNumber||'',false,60);
 const nif=field('nif','text','NIF',d.nif||'',false,9);nif.lastChild.inputMode='numeric';nif.lastChild.pattern='[0-9]{9}';nif.lastChild.autocomplete='off';
 const birthday=field('birthday','date',t('Data de nascimento','Date of birth'),d.birthday||'',false);birthday.lastChild.min='1900-01-01';birthday.lastChild.max=localDateKey();birthday.lastChild.autocomplete='bday';
 form.append(real,birthday,apd,number,nif);
 submit(form,t('Guardar dados','Save details'),async data=>{
  const record={realName:String(data.get('realName')||'').trim(),apdName:String(data.get('apdName')||'').trim(),apdNumber:String(data.get('apdNumber')||'').trim(),nif:String(data.get('nif')||'').trim(),birthday:String(data.get('birthday')||'').trim()};
  if(!validBirthday(record.birthday)){msg(t('Indica uma data de nascimento válida.','Enter a valid date of birth.'),true);return;}
  if(record.realName.length<2||(record.nif&&!/^[0-9]{9}$/.test(record.nif))){msg(t('Indica um nome completo e, se preenchido, um NIF de 9 algarismos.','Enter a full name and, if supplied, a nine-digit NIF.'),true);return;}
  await setDoc(privateRef(user.uid),record);msg(t('Dados guardados.','Details saved.'));
 });
 p.append(form);return p;
}
async function memberPrivateDetails(member,row){
 const existing=row.querySelector('.member-private');if(existing){existing.remove();return;}
 const snap=await getDoc(privateRef(member.id));const info=el('div',null,'member-private');
 if(!snap.exists()){info.append(el('p',t('O membro ainda não preencheu os dados.','This member has not entered their details.'),'muted'));}
 else{const d=snap.data();for(const [label,value]of[[t('Nome completo','Full name'),d.realName],[t('Data de nascimento','Date of birth'),displayBirthday(d.birthday)],[t('Nome da APD','APD name'),d.apdName],[t('Número da APD','APD number'),d.apdNumber],['NIF',d.nif]]){const item=el('div');item.append(el('span',label,'muted'),el('strong',value||'—'));info.append(item);}}
 if(row.isConnected&&profile?.status==='approved'&&profile?.role==='admin')row.append(info);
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
async function adminPanel(events){
 const section=el('section',null,'admin-area'),p=panel(t('Gerir eventos','Manage events'),null,true);p.append(eventForm());const list=el('div');
 for(const e of events){const row=el('div',null,'member-row');const name=el('div');name.append(el('strong',e.title),el('div',formatDate(e.start.toDate())+' · '+(e.status==='cancelled'?t('Cancelado','Cancelled'):t('Ativo','Active')),'muted'));const controls=el('div',null,'portal-actions');controls.append(button(t('Editar','Edit'),()=>{const old=row.querySelector('form');if(old)old.remove();else row.append(eventForm(e));}),button(e.status==='cancelled'?t('Reativar','Reactivate'):t('Cancelar evento','Cancel event'),async()=>{if(!confirm(t('Alterar estado deste evento?','Change this event status?')))return;await updateDoc(doc(db,'events',e.id),{status:e.status==='cancelled'?'active':'cancelled'});await renderDashboard()}));row.append(name,controls);list.append(row);}p.append(list);section.append(p);
 const m=panel(t('Gerir membros','Manage members'),t('Confirma o identificador do pedido com a pessoa pelo canal habitual antes de aprovar.','Verify the request identifier with the person via your usual team channel before approving.'),true);const snap=await getDocs(collection(db,'members'));const all=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.callsign.localeCompare(b.callsign));
 for(const member of all){const row=el('div',null,'member-row'),name=el('div');const states={pending:t('Pendente','Pending'),approved:t('Aprovado','Approved'),rejected:t('Sem acesso','Access revoked')};name.append(el('strong',member.callsign),el('div',states[member.status]+' · '+(member.role==='admin'?'Admin':t('Membro','Member')),'muted'),el('div',member.id,'muted'));row.append(name);
 const actions=el('div',null,'toolbar');if(member.status==='approved')actions.append(button(t('Ver dados','View details'),()=>memberPrivateDetails(member,row)));if(member.role==='member'){for(const [status,label] of [['approved',t('Aprovar','Approve')],['rejected',t('Revogar acesso','Revoke access')]])if(member.status!==status)actions.append(button(label,async()=>{if(!confirm(t('Confirmar alteração de acesso para ','Confirm access change for ')+member.callsign+'?'))return;await updateDoc(profileRef(member.id),{status});await renderDashboard()}));}if(actions.childElementCount)row.append(actions);m.append(row);}
 section.append(m);return section;
}
if(!firebaseConfig){view.replaceChildren(panel(t('Área em preparação','Portal under preparation'),t('O acesso estará disponível quando a configuração de segurança estiver concluída.','Access will be available when secure setup is complete.')));}
else{try{const app=initializeApp(firebaseConfig);auth=getAuth(app);auth.languageCode=t('pt','en');db=getFirestore(app);$('#logout').addEventListener('click',()=>busy($('#logout'),async()=>{await signOut(auth);msg('')}));onAuthStateChanged(auth,user=>route(user).catch(e=>msg(errorMessage(e),true)));}catch(e){view.replaceChildren(empty(t('Serviço indisponível.','Service unavailable.')));msg(errorMessage(e),true);}}

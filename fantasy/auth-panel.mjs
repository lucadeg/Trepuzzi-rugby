export function renderAuthPanel(root,{client,acquireProof,signal,onAuthenticated,locks=globalThis.navigator?.locks}){
 const section=document.createElement('section');section.setAttribute('aria-label','Accesso account');
 const heading=document.createElement('h3');heading.textContent='Accedi al Game Center';
 const status=document.createElement('p');status.setAttribute('role','status');
 const button=document.createElement('button');button.type='button';button.textContent='Accedi con il servizio di identità';
 const configured=typeof acquireProof==='function'&&typeof locks?.request==='function'&&typeof globalThis.crypto?.randomUUID==='function';button.disabled=!configured||!!signal?.aborted;
 status.textContent=configured?'Autenticazione tramite il servizio di identità autorizzato.':'Servizio di identità non ancora configurato.';
 section.append(heading,status,button);root.append(section);
 let busy=false;
 signal?.addEventListener('abort',()=>{button.disabled=true},{once:true});
 button.addEventListener('click',async()=>{
 if(busy||button.disabled||signal?.aborted||!section.isConnected)return;
 busy=true;button.disabled=true;status.textContent='Autenticazione in corso…';
 try{
 await locks.request('trepuzzi-fantasy-auth-v1',{mode:'exclusive',ifAvailable:true},async lock=>{
 if(!lock)throw Error('Accesso già in corso in un’altra scheda');
 if(signal?.aborted||!section.isConnected)return;
 const existing=await client.status(signal);
 if(signal?.aborted||!section.isConnected)return;
 if(existing){status.textContent='Sessione già attiva.';await onAuthenticated(existing);return}
 const loginAttemptId=globalThis.crypto.randomUUID();
 const proof=await acquireProof({signal});
 if(signal?.aborted||!section.isConnected)return;
 try{await client.login(proof,loginAttemptId)}catch(error){
 if(signal?.aborted||!section.isConnected)return;
 const recovered=await client.status(signal);
 if(signal?.aborted||!section.isConnected)return;
 if(!recovered)throw error;
 if(recovered.loginAttemptId!==loginAttemptId){status.textContent='Sessione attiva rilevata, ma identità del nuovo accesso non confermata. Ricarica per verificare la sessione corrente.';return}
 status.textContent='Accesso recuperato e verificato.';await onAuthenticated(recovered);return
 }
 if(signal?.aborted||!section.isConnected)return;
 const session=await client.status(signal);
 if(signal?.aborted||!section.isConnected)return;
 if(!session||session.loginAttemptId!==loginAttemptId)throw Error('Sessione non correlata alla richiesta');
 status.textContent='Accesso confermato.';
 await onAuthenticated(session);
 });
 }catch{if(!signal?.aborted&&section.isConnected)status.textContent='Accesso non confermato. Verifica la sessione prima di riprovare.'}
 finally{busy=false;if(!signal?.aborted&&section.isConnected)button.disabled=!configured}
 });
 return section;
}

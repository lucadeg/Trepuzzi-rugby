const policy=Object.freeze({
 cancelled:['Operazione annullata.','none'],
 timeout:['Il servizio non ha risposto entro il limite previsto.','retry-read'],
 network:['Connessione al servizio non disponibile.','retry-read'],
 authentication:['Sessione scaduta o non verificata.','reauthenticate'],
 authorization:['Operazione non autorizzata.','none'],
 validation:['I dati inviati non sono validi.','correct-input'],
 conflict:['I dati sono cambiati. Aggiorna lo stato.','refresh'],
 missing:['Risorsa non disponibile.','refresh'],
 rate_limit:['Troppe richieste. Attendi prima di riprovare.','retry-read'],
 unavailable:['Servizio temporaneamente non disponibile.','retry-read'],
 protocol:['Risposta del servizio non valida.','retry-read'],
 unknown:['Si è verificato un errore inatteso.','none']
});
const operations=new Set(['read','mutation','authentication','reconciliation']);
function classify(status,code,error){
 if(status!==null){
 if(status===401)return 'authentication';
 if(status===403)return 'authorization';
 if(status===404)return 'missing';
 if(status===409||status===412)return 'conflict';
 if(status===429)return 'rate_limit';
 if([400,405,413,415,422].includes(status))return 'validation';
 if(code==='INVALID_RECEIPT'&&status===502)return 'protocol';
 if(status>=500)return 'unavailable';
 return 'protocol';
 }
 if(error?.name==='AbortError')return 'cancelled';
 if(error?.name==='TimeoutError')return 'timeout';
 if(error instanceof TypeError)return 'network';
 if(error instanceof SyntaxError)return 'protocol';
 return 'unknown';
}
export function normalizeApplicationError({status=null,code=null,error=null,operation='read',dispatched=false}={}){
 if(!operations.has(operation)||typeof dispatched!=='boolean'||(status!==null&&(!Number.isInteger(status)||status<100||status>599)))throw Error('Contesto errore non valido');
 const category=classify(status,code,error);
 const [message,defaultRecovery]=policy[category];
 // Once a mutation was dispatched, an error alone cannot establish its outcome.
 // Never retry with a new idempotency key before reconciliation.
 const uncertain=operation==='mutation'&&dispatched;
 const authUncertain=operation==='authentication'&&dispatched;
 const recovery=uncertain?'reconcile':authUncertain?'verify-session':operation==='reconciliation'?'reconcile':defaultRecovery;
 return Object.freeze({category,status,operation,uncertain:uncertain||authUncertain,
 message:uncertain?'Esito operazione non confermato. Verifica la transazione prima di riprovare.':authUncertain?'Accesso non confermato. Verifica la sessione corrente.':message,
 recovery,automaticRetry:operation==='read'&&defaultRecovery==='retry-read'});
}

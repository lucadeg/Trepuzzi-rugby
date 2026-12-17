import {digestState,replayJournal} from './journal.mjs';
export function createSnapshot(baseline,entries=[],revision=entries.length){
 if(!Number.isSafeInteger(revision)||revision<0)throw Error('INVALID_REVISION');
 const b=structuredClone(baseline),j=structuredClone(entries),state=replayJournal(b,j);
 const body={version:2,revision,baseline:b,entries:j,stateDigest:digestState(state)};
 return {...body,checksum:digestState(body)};
}
export function restoreSnapshot(snapshot){
 const {checksum,...body}=snapshot;
 if(![1,2].includes(body.version)||!Number.isSafeInteger(body.revision)||body.revision<0||(body.version===1&&body.revision!==body.entries.length)||digestState(body)!==checksum)throw Error('SNAPSHOT_INTEGRITY');
 const state=replayJournal(body.baseline,body.entries);
 if(digestState(state)!==body.stateDigest)throw Error('STATE_INTEGRITY');
 return state;
}
export function appendSnapshot(snapshot,expectedRevision,entry){
 restoreSnapshot(snapshot);
 if(expectedRevision!==snapshot.revision)throw Error('REVISION_CONFLICT');
 const existing=snapshot.entries.find(e=>e.id===entry.id);
 if(existing){if(digestState(existing)!==digestState(entry))throw Error('JOURNAL_CONFLICT');return snapshot;}
 return createSnapshot(snapshot.baseline,[...snapshot.entries,entry],snapshot.revision+1);
}

// Editorial candidate only: not imported by the active catalogue.
export const REVISION='wr-xv-editorial-v14-7';
export const PATCHES=Object.freeze({
'WR1-06':{question:'In una gara senior a XV senza riduzioni autorizzate, quanto durano complessivamente i due tempi, escluso il recupero?',options:['70 minuti','80 minuti','90 minuti','100 minuti'],correct:1,explanation:'La durata ordinaria massima è 80 minuti, suddivisi in due tempi da 40, oltre al tempo perso. Sono possibili variazioni autorizzate.',source:'https://passport.world.rugby/laws-of-the-game/laws-by-number/5-time/',clause:'5.1'},
'WR1-07':{question:'Un giocatore passa il pallone con le mani. Quale direzione del gesto di lancio è vietata?',options:['Verso la propria meta','Parallelamente alla linea di meta','Verso la meta avversaria','Diagonalmente verso la propria meta'],correct:2,explanation:'Il lancio in avanti è vietato. Si valuta la direzione del gesto di lancio, non soltanto la traiettoria rispetto al terreno.',source:'https://passport.world.rugby/laws-of-the-game/laws-by-number/11-knock-forward-or-throw-forward/',clause:'11'},
'WR1-16':{question:'Quale situazione descrive la formazione di una ruck?',options:['Due pacchetti legati prima dell’introduzione','Un portatore trattenuto in piedi da avversari e compagni','Due giocatori in attesa di una rimessa','Almeno un giocatore per squadra, in piedi e a contatto, sopra il pallone a terra'],correct:3,explanation:'La ruck si forma quando almeno un giocatore di ciascuna squadra è a contatto con un avversario sopra il pallone a terra, restando in piedi.',source:'https://passport.world.rugby/laws-of-the-game/laws-by-number/15-ruck/',clause:'15.2'},
'WR1-17':{question:'Quale gruppo minimo di giocatori forma una maul?',options:['Il portatore, un compagno e un avversario, legati e in piedi','Il portatore e un avversario soltanto','Un compagno e un avversario sopra un pallone a terra','Il portatore e due compagni senza avversari'],correct:0,explanation:'Una maul comprende il portatore e almeno un giocatore di ciascuna squadra, legati e in piedi.',source:'https://passport.world.rugby/laws-of-the-game/laws-by-number/16-maul/',clause:'16.2'},
'WR1-20':{question:'Dopo un in-avanti accidentale, la squadra avversaria recupera il pallone e ottiene un vantaggio concreto. Cosa può fare l’arbitro?',options:['Assegnare sempre una mischia immediata','Lasciare proseguire applicando il vantaggio','Assegnare automaticamente una punizione','Interrompere e ordinare una rimessa laterale'],correct:1,explanation:'Il vantaggio permette alla squadra non colpevole di beneficiare della prosecuzione quando il beneficio è reale.',source:'https://passport.world.rugby/laws-of-the-game/laws-by-number/7-advantage/',clause:'7.1'}
});
export function buildEditorialCandidate(questions){
 const seen=new Set();
 const result=questions.map(q=>{
 if(seen.has(q.id))throw new Error('duplicate question id');
 seen.add(q.id);
 const patch=PATCHES[q.id];
 const {clause,...fields}=patch??{};
 return Object.freeze({...q,...fields,options:Object.freeze([...(fields.options??q.options)]),editorialStatus:patch?'draft-rewritten':'pending',...(clause?{editorialClause:clause}:{})});
 });
 for(const id of Object.keys(PATCHES))if(!seen.has(id))throw new Error('missing patch target: '+id);
 return Object.freeze(result);
}

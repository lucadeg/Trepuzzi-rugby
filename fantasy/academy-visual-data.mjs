// Schemi didattici originali, non in scala. Coordinate normalizzate 0..100.
export const VISUAL_VERSION='academy-visual-2026-12-17-v1';
const source='https://passport.world.rugby/laws-of-the-game/laws-by-number/';
const P=(x,y,team,label='')=>({x,y,team,label});
const L=(x1,y1,x2,y2,kind='line')=>({x1,y1,x2,y2,kind});
const stage=(title,description,players=[],ball=null,lines=[])=>({title,description,players,ball,lines});
export const LESSONS=[
{id:'field',title:'Il terreno di gioco',law:1,source,stages:[
stage('Linee principali','Le due linee di meta delimitano il campo di gioco. Le linee laterali sono in touche.',[],null,[L(10,5,10,95,'goal'),L(90,5,90,95,'goal'),L(50,5,50,95,'half')]),
stage('Zona dei 22','Le linee dei 22 delimitano le zone difensive; le aree di meta sono oltre le rispettive linee di meta.',[],null,[L(10,5,10,95,'goal'),L(90,5,90,95,'goal'),L(27.6,5,27.6,95,'mark'),L(72.4,5,72.4,95,'mark')])]},
{id:'pass',title:'Passaggio e in-avanti',law:11,source:source+'11-knock-forward-or-throw-forward/',stages:[
stage('Direzione di gioco','La squadra A attacca verso destra. Il portatore A1 passa a un compagno arretrato.',[P(50,50,'A','1'),P(31,72,'A','2')],{x:50,y:50},[L(50,50,31,72,'arrow')]),
stage('Passaggio vietato','Il portatore lancia volontariamente con le mani verso la meta avversaria: il passaggio in avanti è vietato. Non basta osservare la traiettoria rispetto al terreno per giudicare un passaggio in corsa.',[P(50,50,'A','1'),P(72,28,'A','2')],{x:50,y:50},[L(50,50,72,28,'arrow')])]},
{id:'offside',title:'Fuorigioco in gioco aperto',law:10,source:source+'10-offside-and-onside-in-open-play/',stages:[
stage('Posizione irregolare','A1 ha il pallone, A2 è davanti a lui verso la meta avversaria. A2 è in posizione di fuorigioco e non può interferire.',[P(42,50,'A','1'),P(65,30,'A','2'),P(30,75,'A','3'),P(75,50,'B','1')],{x:42,y:50},[L(42,5,42,95,'mark')]),
stage('Rientro in gioco','A2 arretra dietro il compagno in possesso senza interferire, tornando in posizione regolare.',[P(42,50,'A','1'),P(28,30,'A','2'),P(30,75,'A','3'),P(75,50,'B','1')],{x:42,y:50},[L(65,30,28,30,'arrow')])]},
{id:'tackle',title:'Placcaggio e rilascio',law:14,source:source+'14-tackle/',stages:[
stage('Portatore a terra','A1 è stato portato a terra e trattenuto da B1. Il diagramma mostra il punto di placcaggio, non una tecnica fisica.',[P(49,52,'A','1'),P(55,52,'B','1')],{x:45,y:52}),
stage('Pallone disponibile','B1 libera il portatore e si allontana o si rialza; A1 rende subito disponibile il pallone. I nuovi partecipanti arrivano in piedi dal proprio lato.',[P(49,52,'A','1'),P(65,52,'B','1'),P(28,52,'A','2'),P(78,52,'B','2')],{x:43,y:52},[L(28,52,40,52,'arrow'),L(78,52,65,52,'arrow')])]},
{id:'ruck',title:'Ruck e linee di fuorigioco',law:15,source:source+'15-ruck/',stages:[
stage('Formazione','Un giocatore per squadra, in piedi e a contatto, si trova sopra il pallone a terra. Si forma una ruck.',[P(47,50,'A','1'),P(53,50,'B','1')],{x:50,y:50}),
stage('Ingresso regolare','Le linee di fuorigioco passano per il punto più arretrato dei rispettivi partecipanti; chi entra deve farlo da dietro la propria linea, restando in piedi.',[P(47,50,'A','1'),P(53,50,'B','1'),P(26,50,'A','2'),P(76,50,'B','2')],{x:50,y:50},[L(43,5,43,95,'mark'),L(57,5,57,95,'mark'),L(26,50,40,50,'arrow'),L(76,50,60,50,'arrow')])]},
{id:'maul',title:'Maul e legatura',law:16,source:source+'16-maul/',stages:[
stage('Formazione','A1 porta il pallone ed è legato al compagno A2 e all’avversario B1; tutti sono in piedi.',[P(50,50,'A','1'),P(43,50,'A','2'),P(57,50,'B','1')],{x:50,y:50},[L(43,50,57,50,'bind')]),
stage('Partecipante non legato','A3 si trova sul fianco senza legatura e non fa parte della maul. Deve rispettare la propria linea di fuorigioco.',[P(50,50,'A','1'),P(43,50,'A','2'),P(57,50,'B','1'),P(50,25,'A','3')],{x:50,y:50},[L(43,50,57,50,'bind'),L(39,5,39,95,'mark'),L(50,25,30,25,'arrow')])]},
{id:'lineout',title:'Rimessa laterale',law:18,source:source+'18-touch-quick-throw-and-lineout/',stages:[
stage('Schieramento','Vista semplificata: le file si dispongono tra le linee dei 5 e dei 15 metri dalla touche. Il lanciatore è fuori dal campo.',[P(50,0,'A','L'),P(46,15,'A','1'),P(46,22,'A','2'),P(54,15,'B','1'),P(54,22,'B','2')],{x:50,y:2},[L(10,12,90,12,'mark'),L(10,26,90,26,'mark')]),
stage('Lancio','Il pallone deve raggiungere la distanza minima di 5 metri prima di essere giocato. La contesa inizia secondo le condizioni della legge 18.',[P(50,0,'A','L'),P(46,15,'A','1'),P(46,22,'A','2'),P(54,15,'B','1'),P(54,22,'B','2')],{x:50,y:22},[L(50,2,50,22,'arrow'),L(10,12,90,12,'mark')])]},
{id:'scrum',title:'Mischia ordinata',law:19,source:source+'19-scrum/',stages:[
stage('Pacchetti contrapposti','Una mischia completa senior a XV comprende otto giocatori per squadra. Le prime linee si fronteggiano.',[...([[-4,-9],[-4,0],[-4,9],[-12,-4],[-12,4],[-12,-13],[-12,13],[-20,0]].map(([x,y],i)=>P(50+x,50+y,'A',String(i+1)))),...([[4,-9],[4,0],[4,9],[12,-4],[12,4],[12,-13],[12,13],[20,0]].map(([x,y],i)=>P(50+x,50+y,'B',String(i+1))))],null,[L(50,25,50,75,'mark')]),
stage('Introduzione','Il mediano introduce il pallone nel tunnel secondo la procedura arbitrale. Lo schema non è una guida alla tecnica di mischia.',[P(46,41,'A','1'),P(46,50,'A','2'),P(46,59,'A','3'),P(54,41,'B','1'),P(54,50,'B','2'),P(54,59,'B','3'),P(50,18,'A','9')],{x:50,y:50},[L(50,18,50,50,'arrow')])]},
{id:'scoring',title:'Meta e trasformazione',law:8,source:source+'8-scoring/',stages:[
stage('Meta','A1 appoggia legalmente il pallone nell’area di meta avversaria: cinque punti.',[P(94,35,'A','1')],{x:94,y:35},[L(90,5,90,95,'goal')]),
stage('Trasformazione','Il calcio di trasformazione si effettua lungo una linea passante per il punto della meta e parallela alle touche. Se riesce vale due punti.',[P(64,35,'A','K')],{x:64,y:35},[L(10,35,94,35,'mark'),L(64,35,90,50,'arrow')])]}
];
const scenario=(id,lesson,step,prompt,options,correct,explanation)=>({id,lesson,step,prompt,options,correct,explanation});
export const SCENARIOS=[
scenario('AR01','field',0,'Il portatore con il pallone mette un piede sulla linea di touche. Quale decisione?', ['Gioco continua','Touche','Meta','Mark'],1,'Il contatto del portatore con la linea laterale rende il pallone in touche.'),
scenario('AR02','pass',0,'A1 passa all’indietro a un compagno regolare. Nessun altro fallo. Come decidi?', ['Gioco continua','Mischia per in-avanti','Punizione per passaggio in avanti','Calcio libero'],0,'Un passaggio all’indietro è consentito.'),
scenario('AR03','pass',1,'A1 lancia deliberatamente la palla con le mani in avanti. Non c’è vantaggio. Quale sanzione?', ['Mischia','Rimessa laterale','Punizione','Calcio libero'],2,'Il passaggio volontariamente in avanti comporta una punizione.'),
scenario('AR04','offside',0,'A2 è in fuorigioco e avanza per ostacolare un avversario. Quale decisione?', ['Vantaggio alla squadra colpevole','Nessun fallo','Mark','Punizione per fuorigioco (salva eventuale opzione prevista)'],3,'Interferire o avanzare illegalmente da una posizione di fuorigioco è sanzionabile.'),
scenario('AR05','offside',1,'A2 arretra dietro il portatore senza interferire. Quale decisione sulla sua posizione?', ['È tornato in gioco','Resta in fuorigioco fino al prossimo calcio','Deve uscire dal campo','È sempre punito'],0,'Arretrare dietro il compagno in possesso lo rimette in gioco in questo caso.'),
scenario('AR06','tackle',0,'B1 trattiene A1 a terra impedendogli di liberare il pallone. Non c’è vantaggio. Quale sanzione?', ['Mischia automatica','Punizione contro B1','Calcio libero','Touche'],1,'Il placcatore deve liberare immediatamente il portatore.'),
scenario('AR07','tackle',1,'Il pallone viene reso disponibile e A2 arriva in piedi dal proprio lato prima della ruck. Può giocarlo?', ['No, deve attendere la ruck','No, serve il fischio','Sì, se rispetta le altre condizioni','Solo con il piede'],2,'Un giocatore regolare in piedi può giocare il pallone prima che si formi la ruck.'),
scenario('AR08','ruck',1,'Un nuovo partecipante entra da dietro la propria linea e resta in piedi. L’ingresso è regolare?', ['No, tutti devono entrare di lato','Sì, se rispetta anche gli altri obblighi','No, può entrare solo il capitano','No, deve attendere la fine'],1,'L’ingresso deve avvenire da dietro la propria linea di fuorigioco.'),
scenario('AR09','ruck',0,'Un giocatore appena arrivato afferra con le mani il pallone in una ruck già formata. Quale sanzione?', ['Punizione','Meta','Calcio libero automatico','Gioco continua'],0,'Non è permesso iniziare a giocare con le mani il pallone in una ruck formata.'),
scenario('AR10','maul',0,'Il portatore, un compagno e un avversario sono legati e in piedi. Quale fase si è formata?', ['Ruck','Mischia','Maul','Mark'],2,'Il pallone resta in possesso del portatore in piedi: è una maul.'),
scenario('AR11','maul',1,'A3 si stacca dalla maul e resta sul lato avversario ostacolando il gioco. Quale sanzione ordinaria?', ['Meta tecnica automatica','Rimessa rapida','Gioco continua','Punizione'],3,'Chi si stacca deve ritirarsi in posizione regolare e non interferire.'),
scenario('AR12','lineout',1,'Un partecipante alla rimessa blocca intenzionalmente il lancio prima che il pallone percorra cinque metri. Quale sanzione tecnica prevede la legge 18.25?', ['Punizione','Calcio libero','Meta tecnica','Trasformazione'],1,'Impedire al pallone di percorrere cinque metri durante una rimessa comporta un calcio libero. Un lancio corto che cade a terra è un caso distinto.'),
scenario('AR13','scrum',0,'Un pilone fa crollare volontariamente la mischia. Quale decisione di base?', ['Punizione','Calcio libero','Mischia sempre senza sanzione','Touche'],0,'Il crollo deliberato è un’infrazione pericolosa. La sicurezza richiede l’interruzione.'),
scenario('AR14','scoring',0,'A1 appoggia validamente il pallone oltre la linea di meta. Quanti punti assegni per la meta?', ['2','3','5','7'],2,'Una meta ordinaria vale cinque punti.'),
scenario('AR15','scoring',1,'A1 ha segnato a lato dei pali; il calciatore sceglie un punto sulla linea parallela alle touche passante per la meta. È corretto?', ['No, deve calciare sotto i pali','Sì','No, deve calciare dalla metà campo','No, deve stare sulla touche'],1,'La trasformazione si effettua lungo la linea del punto della meta.')
];

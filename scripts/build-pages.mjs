import {execFileSync} from 'node:child_process';
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import path from 'node:path';
const files=execFileSync('git',['ls-files'],{encoding:'utf8'}).trim().split(/\r?\n/);
const roots=new Set(['.nojekyll','index.html','404.html','site.webmanifest','accessibility.css','v2.css','data.json','fixtures-2026-27.json','notizie.csv','risultati.csv','robots.txt','sitemap.xml','fantasy/index.html','fantasy/game.css','fantasy/game.js','fantasy/turbo.html','fantasy/turbo-ui.mjs','fantasy/account.html','fantasy/public-account.mjs']);
const dirs=new Set(['admin','area-riservata','argomenti','assets','blog','cerca','data','eventi','live','newsletter','contatti','termini','press','privacy','referral','servizi','shop','social','squadre','treputium','academy']);
for(const f of files)if(f!=='data/academy-2026.json'&&f!=='area-riservata/academy/practice.js'&&f!=='area-riservata/badge-studio/studio.js'&&dirs.has(f.split('/')[0])&&/\.(html|css|js|mjs|json|png|jpg|jpeg|webp|svg|ico|woff2?|csv|xml)$/i.test(f)&&!/(^|\/)(server|tests?|private)(\/|$)|\.test\./i.test(f))roots.add(f);
const seen=new Set();
function visit(f){if(seen.has(f))return;if(!files.includes(f))throw Error('Missing tracked dependency '+f);if(/^(backend|engine|turbo|docs|tests)\/|^fantasy\/server\/|academy-editorial|academy-bank|academy-catalog|academy-engine|academy-achievements|academy-practice|academy-visual|^fantasy\/academy\.mjs$|^data\/academy-2026\.json$|\.test\./i.test(f))throw Error('Forbidden '+f);seen.add(f);if(/\.(m?js)$/.test(f)){for(const m of readFileSync(f,'utf8').matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]/g))visit(path.posix.normalize(path.posix.join(path.posix.dirname(f),m[1])));}}
for(const f of roots)visit(f);
const out=path.resolve(process.argv[2]||'pages-dist');if(existsSync(out))throw Error('Output already exists: '+out);mkdirSync(out,{recursive:true});for(const f of [...seen].sort()){const dest=path.join(out,f);mkdirSync(path.dirname(dest),{recursive:true});writeFileSync(dest,readFileSync(f));}console.log(JSON.stringify({files:seen.size,output:out,modules:[...seen].filter(f=>f.startsWith('fantasy/')).length}));

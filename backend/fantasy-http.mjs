import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {readFile,realpath} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg'};
export function createFantasyServer({origin,handle,root,publicAuthSiteKey,features}){
 const canonical=new URL(origin);if(canonical.origin!==origin||typeof handle!=='function'||typeof root!=='string')throw Error('Invalid runtime configuration');
 return createServer(async(req,res)=>{
 const send=(status,body,type='text/plain; charset=utf-8',captcha=false)=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self'"+(captcha?" https://challenges.cloudflare.com":"")+"; style-src 'self'; img-src 'self'; connect-src 'self'; frame-src "+(captcha?"https://challenges.cloudflare.com":"'none'")+"; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});res.end(req.method==='HEAD'?undefined:body)};
 try{
 if(req.headers.host!==canonical.host||!req.url?.startsWith('/')||req.url.startsWith('//'))return send(400,'Invalid request');
 const url=new URL(req.url,origin);
 if(url.origin!==origin)return send(400,'Invalid origin');
 if(url.pathname.startsWith('/api/fantasy/')){
 const headers=new Headers();for(let i=0;i<req.rawHeaders.length;i+=2)headers.append(req.rawHeaders[i],req.rawHeaders[i+1]);
 const method=req.method;const request=new Request(url,{method,headers,...(['GET','HEAD'].includes(method)?{}:{body:Readable.toWeb(req),duplex:'half'})});
 const response=await handle(request);const out=Object.fromEntries(response.headers);delete out['set-cookie'];const cookies=response.headers.getSetCookie();if(cookies.length)out['set-cookie']=cookies;
 res.writeHead(response.status,{...out,'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'same-origin','x-frame-options':'DENY'});res.end(Buffer.from(await response.arrayBuffer()));return;
 }
 if(!['GET','HEAD'].includes(req.method))return send(405,'Method not allowed');
 const pathname=decodeURIComponent(url.pathname);
 const redirect=location=>{res.writeHead(302,{location,'cache-control':'no-store'});res.end()};
 const academyPage=['/area-riservata/academy/','/area-riservata/academy/index.html','/fantasy/academy-account.html'].includes(pathname);
 if(features && academyPage && !features.academy)return redirect('/academy/');
 if(features && pathname==='/fantasy/turbo.html' && !features.turbo)return redirect('/arcade/turbo/');
 const relative=features && academyPage?'fantasy/academy-account.html':pathname==='/fantasy/'?'fantasy/index.html':pathname==='/area-riservata/academy/'?'area-riservata/academy/index.html':pathname.slice(1);
 const privateAcademy=relative==='area-riservata/academy/index.html'||relative==='area-riservata/academy/personal.mjs';
 if(!privateAcademy&&!/^(fantasy|assets)\/[A-Za-z0-9_./-]+$/.test(relative)||relative.split('/').some(x=>x==='..'||x.startsWith('.'))||relative.startsWith('fantasy/server/')||relative.endsWith('.test.mjs')||/^fantasy\/academy-(bank|catalog|editorial|engine|achievements|practice|visual)|^fantasy\/academy\.mjs$/.test(relative))return send(404,'Not found');
 const type=mime[extname(relative)];if(!type)return send(404,'Not found');
 const base=await realpath(root);const file=await realpath(resolve(base,relative));if(!file.startsWith(base+sep))return send(404,'Not found');
 const canonicalRelative=file.slice(base.length+1).split(sep).join('/');
 if(!['area-riservata/academy/index.html','area-riservata/academy/personal.mjs'].includes(canonicalRelative)&&!/^(fantasy|assets)\/[A-Za-z0-9_./-]+$/.test(canonicalRelative)||canonicalRelative.startsWith('fantasy/server/')||canonicalRelative.split('/').some(x=>x.startsWith('.'))||canonicalRelative.endsWith('.test.mjs')||/^fantasy\/academy-(bank|catalog|editorial|engine|achievements|practice|visual)|^fantasy\/academy\.mjs$/.test(canonicalRelative))return send(404,'Not found');
 const body=await readFile(file);
 if(!academyPage && !['fantasy/account.html','fantasy/index.html','fantasy/turbo.html'].includes(relative))return send(200,body,type);
 let html=body.toString('utf8');
 if(!html.includes('</head>')||/<meta\s+[^>]*name=["']fantasy-api["']/i.test(html))return send(500,'Invalid game configuration');
 const captcha=relative==='fantasy/account.html'&&typeof publicAuthSiteKey==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(publicAuthSiteKey);
 let config='<meta name="fantasy-api" content="/api/fantasy">';
 if(captcha)config+='<meta name="treputium-turnstile" content="'+publicAuthSiteKey+'">';
 if(features){
  const enabled=['academy','turbo','ranking','badges'].filter(key=>features[key]===true).join(' ');
  config+='<meta name="treputium-services" content="'+enabled+'">';
  config+='<link id="crumbs-css" rel="stylesheet" href="/fantasy/service.css">';
  // Keep the club site's visitor analytics and its separate consent UI off game sessions.
  html=html.replace(/<script src="\.\.\/assets\/(?:analytics|consent)\.js" defer><\/script>/g,'');
 }
 return send(200,html.replace('</head>',config+'</head>'),type,captcha);
 }catch(e){if(!res.headersSent)send(e?.code==='ENOENT'?404:500,'Request failed');else res.destroy()}
 });
}

import {createRuntime} from './runtime.mjs';
const port=Number(process.env.TURBO_PORT??3000);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('INVALID_PORT');
const runtime=createRuntime({database:process.env.TURBO_DATABASE,sportsDatabase:process.env.TURBO_SPORTS_DATABASE});
const shutdown=()=>runtime.close().catch(()=>{process.exitCode=1;});
process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
runtime.server.once('error',()=>{process.exitCode=1;shutdown();});
runtime.server.listen(port,'127.0.0.1',()=>console.log('Turbo Rugby listening on loopback:'+port));

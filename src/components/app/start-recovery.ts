import { RELOAD_QUERY_PARAM, RELOAD_STATE_KEY, RESET_AFTER_MS } from '@/lib/chunk-recovery'

/**
 * For a page that misses one of the files it starts with: the browser then never runs the start script, and the page
 * stays as the server wrote it. `chunk-recovery.ts` is itself one of those files, so this is written into the document,
 * before the start script, and hears that script fail. Only the site's own module scripts count, those of its own
 * address under `/assets/`: without any other the page is whole.
 *
 * It opens the same address once more, under the limit it shares with `chunk-recovery.ts`: one reload in five minutes,
 * marked in the address too, for a browser without session storage. That is all it does: a page that misses a file
 * again, or is offline, stays as the server wrote it. The address is opened, never sent again: nothing a form sent is
 * repeated.
 */
export const START_RECOVERY_SCRIPT = `addEventListener('error',e=>{
const s=e.target;if(!(s instanceof HTMLScriptElement&&s.type==='module'&&s.src.startsWith(location.origin+'/assets/')))return;
const url=new URL(location.href),now=Date.now();let last=0;
try{last=JSON.parse(sessionStorage.getItem('${RELOAD_STATE_KEY}')).lastAttempt}catch{}
if(navigator.onLine&&!url.searchParams.has('${RELOAD_QUERY_PARAM}')&&now-last>${RESET_AFTER_MS}){
try{sessionStorage.setItem('${RELOAD_STATE_KEY}',JSON.stringify({count:1,lastAttempt:now}))}catch{}
url.searchParams.set('${RELOAD_QUERY_PARAM}',now);location.replace(url.href)}
},true)`

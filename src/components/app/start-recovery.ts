import { RELOAD_QUERY_PARAM, RELOAD_STATE_KEY, RESET_AFTER_MS } from '@/lib/chunk-recovery'
import { serializeForInlineScript } from '@/lib/inline-script-json'

/**
 * For a page that misses one of the files it starts with: the browser then never runs the start script, and the page
 * stays as the server wrote it. `chunk-recovery.ts` is itself one of those files, so this is written into the document,
 * before the start script, and hears that script fail. Only the site's own module scripts count, those under `/assets/`:
 * without any other the page is whole.
 *
 * It opens the same address once more, under the limit it shares with `chunk-recovery.ts`: one reload in five minutes,
 * marked in the address too, for a browser without session storage. A page that misses a file again, or is offline,
 * says so and leaves the reload to the reader. The address is opened, never sent again: nothing a form sent is repeated.
 */
export function startRecoveryScript(text: { readonly message: string; readonly reload: string }): string {
  return `addEventListener('error',e=>{
const s=e.target;if(!(s instanceof HTMLScriptElement&&s.type==='module'&&s.src.startsWith(location.origin+'/assets/')))return;
const url=new URL(location.href),now=Date.now();let last=0;
try{last=JSON.parse(sessionStorage.getItem('${RELOAD_STATE_KEY}')).lastAttempt}catch{}
if(navigator.onLine&&!url.searchParams.has('${RELOAD_QUERY_PARAM}')&&now-last>${RESET_AFTER_MS}){
try{sessionStorage.setItem('${RELOAD_STATE_KEY}',JSON.stringify({count:1,lastAttempt:now}))}catch{}
url.searchParams.set('${RELOAD_QUERY_PARAM}',now);location.replace(url.href);return}
const text=${serializeForInlineScript(text)},box=document.createElement('div'),button=document.createElement('button');
box.role='alert';box.className='fixed inset-x-0 top-0 z-50 border-b bg-background px-4 py-3 text-center text-sm text-foreground';
button.type='button';button.className='font-medium underline underline-offset-4';button.textContent=text.reload;button.onclick=()=>location.reload();
box.append(text.message,' ',button);document.body.append(box)
},true)`
}

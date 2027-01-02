/**
 * The count-up before a page's code runs: a few lines ahead of the figures that
 * start each one counting in the first frame that shows it. Every page whose
 * figures count sends it (`SmearFilters` in `count-up.tsx`).
 *
 * Started by the page's code alone (`count-up.tsx`, from the reveal), a figure
 * on the first screen was drawn true, stood there until the page had hydrated,
 * then fell to zero and climbed back: half a second later on a fast line,
 * seven seconds later on a slow phone. Here the same count is the first thing
 * it does, so no reader sees a right number turn into a wrong one.
 *
 * - It looks in `requestAnimationFrame`, which runs before the frame is drawn:
 *   whenever more of a figure has come with the document, once more when all of
 *   it has, and after that when the reader scrolls, until the page's code takes
 *   over (`retireEarlyCount`). Measuring as each figure comes instead made the
 *   browser lay out half a page, and the page was ready 0.2 s later; asking for
 *   every frame meanwhile made it lay the page out four times before the first
 *   picture, 20 to 50 ms later.
 * - A figure is taken only once all its digits are there: the slots then read as
 *   the copy for screen readers just before them, which is never touched.
 * - What it has started it marks done, as `count-up.tsx` does, and the page's
 *   code leaves it alone. A small label that scrambles (`scramble-text.tsx`)
 *   and is already being read is marked too: it stays as it is.
 * - Nothing is rewritten before a frame runs. Without scripts, under reduced
 *   motion, or where no frame is ever drawn, the figure is the server's.
 * - A digit not reached yet is hidden, not removed, so a figure keeps its width
 *   whichever typeface it is drawn in.
 *
 * It draws what `count-up.tsx` draws; a test holds the two equal.
 *
 * Plain ES5 text, not compiled: it runs before any of the page's code.
 */
declare global {
  interface Window {
    /** Ends the early script's watch for figures; set once per document, by that script or by the page. */
    __earlyCount?: () => void
  }
}

/** The page's code has the figures now. What is counting goes on; a later visit in this document starts nothing here. */
export function retireEarlyCount() {
  window.__earlyCount?.()
  window.__earlyCount = () => undefined
}

export const EARLY_COUNT_SCRIPT = [
  '(function(w,d){',
  "if(w.__earlyCount||w.matchMedia('(prefers-reduced-motion: reduce)').matches)return;",
  'var jobs=[],asked=0,look=0,last=0,parts=0,late=0,watch=new w.MutationObserver(came);',
  'function ask(){if(!asked){asked=1;w.requestAnimationFrame(tick)}}',
  'function again(){look=1;ask()}',
  "function came(){var n=d.querySelectorAll('[data-slot],[data-scramble]').length;if(n!==parts||late){parts=n;again()}}",
  // The number format is made with the first step of the count: making one takes some 10 ms, and the first frame waits for none.
  "function text(b,v){b.f=b.f||new Intl.NumberFormat(b.en?'en-GB':'ro-RO',{minimumFractionDigits:b.g,maximumFractionDigits:b.g});return b.f.format(v)}",
  // The figure at `p` of its way: digits from the right, each smeared by its own speed.
  'function draw(b,p){',
  'var end=p>=1,u=1-p,t=p?text(b,b.v*(1-u*u*u)):b.z,rate=p?b.v*3*u*u/1.1:0,n=b.s.length,digits=0,k,q,c,on,o,l;',
  'for(k=0;k<n;k++){',
  'q=b.s[n-1-k];c=end?b.t[n-1-k]:t.charAt(t.length-1-k);on=!!c;',
  'o=rate/Math.pow(10,Math.max(0,digits-b.g));if(/\\d/.test(c))digits++;',
  'l=end||!on||o<=3?0:Math.round(Math.min(1,Math.log(o/3)/Math.log(1000))*5);',
  'if(!on)c=b.t[n-1-k];if(q.textContent!==c)q.textContent=c;',
  "q.style.visibility=on?'':'hidden';q.style.filter=l?'url(#tpz-smear-'+l+')':''",
  '}}',
  // All is measured before anything is written, so the page is laid out once.
  'function find(now){',
  "var all=d.querySelectorAll('[data-count]:not([data-count-done]),[data-scramble]:not([data-scramble-done])'),h=d.documentElement.clientHeight,found=[],labels=[],i,j,e,r,g,b;late=0;",
  'for(i=0;i<all.length;i++){',
  'e=all[i];r=e.getBoundingClientRect();if(r.bottom<=0||r.top>=h)continue;',
  "if(!e.hasAttribute('data-count')){labels.push(e);continue}",
  "b={e:e,s:e.querySelectorAll('[data-slot]'),t:[]};for(j=0;j<b.s.length;j++)b.t.push(b.s[j].textContent);",
  "if(b.t.join('')===e.previousElementSibling.textContent)found.push(b);else late=1",
  '}',
  "for(i=0;i<labels.length;i++)labels[i].setAttribute('data-scramble-done','true');",
  'for(i=0;i<found.length;i++){',
  "b=found[i];e=b.e;b.v=+e.getAttribute('data-count-value');b.g=g=+e.getAttribute('data-count-digits');b.en=e.getAttribute('data-count-locale')==='en';b.at=now+70*i;",
  "b.z='0'+(g?(b.en?'.':',')+new Array(g+1).join('0'):'');",
  "e.setAttribute('data-count-done','true');draw(b,0);jobs.push(b)",
  '}}',
  'function tick(now){',
  'asked=0;var k,p;',
  'if(look){look=0;find(now)}',
  'if(now-last>=40){last=now;for(k=jobs.length-1;k>=0;k--){p=(now-jobs[k].at)/1100;if(p>0)draw(jobs[k],p);if(p>=1)jobs.splice(k,1)}}',
  'if(jobs.length)ask()',
  '}',
  "w.__earlyCount=function(){w.removeEventListener('scroll',again)};",
  "w.addEventListener('scroll',again,{passive:true});",
  "d.addEventListener('DOMContentLoaded',function(){watch.disconnect();again()});",
  'watch.observe(d,{childList:true,subtree:true});came()',
  '})(window,document)',
].join('')

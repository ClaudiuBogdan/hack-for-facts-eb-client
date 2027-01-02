/**
 * The landing's count-up before its code runs: a few lines in the head that
 * start each figure counting in the first frame that shows it.
 *
 * Started by the page's code alone (`count-up.tsx`, from the reveal), a figure
 * on the first screen was drawn true, stood there until the page had hydrated,
 * then fell to zero and climbed back: half a second later on a fast line,
 * seven seconds later on a slow phone. Here the same count is the first thing
 * it does, so no reader sees a right number turn into a wrong one.
 *
 * - It looks in `requestAnimationFrame`, which runs before the frame is drawn:
 *   while the document is still arriving, once more when it has, and after that
 *   when the reader scrolls, until the page's code takes over
 *   (`retireEarlyCount`). Measuring from a script beside the figures instead
 *   made the browser lay out half a page, and the page was ready 0.2 s later.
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
 * It draws what `count-up.tsx` draws; a test holds the two equal. One thing
 * differs on purpose: a figure waiting its turn stands at zero, not at its
 * value, which would be the flicker again.
 *
 * Plain ES5 text, not compiled: it runs before any of the page's code.
 */
declare global {
  interface Window {
    /** Ends the head script's watch for figures; set once per document, by that script or by the page. */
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
  'var jobs=[],asked=0,arrived=0,look=0,last=0;',
  'function ask(){if(!asked){asked=1;w.requestAnimationFrame(tick)}}',
  'function scrolled(){look=1;ask()}',
  // The figure at `p` of its way: digits from the right, each smeared by its own speed.
  'function draw(b,p){',
  'var end=p>=1,u=1-p,t=b.f.format(b.v*(1-u*u*u)),rate=b.v*3*u*u/1.1,n=b.s.length,digits=0,k,q,c,on,o,l;',
  'for(k=0;k<n;k++){',
  'q=b.s[n-1-k];c=end?b.t[n-1-k]:t.charAt(t.length-1-k);on=!!c;',
  'o=rate/Math.pow(10,Math.max(0,digits-b.g));if(/\\d/.test(c))digits++;',
  'l=end||!on||o<=3?0:Math.round(Math.min(1,Math.log(o/3)/Math.log(1000))*5);',
  'if(!on)c=b.t[n-1-k];if(q.textContent!==c)q.textContent=c;',
  "q.style.visibility=on?'':'hidden';q.style.filter=l?'url(#tpz-smear-'+l+')':''",
  '}}',
  // All is measured before anything is written, so the page is laid out once.
  'function find(now){',
  "var all=d.querySelectorAll('[data-count]:not([data-count-done]),[data-scramble]:not([data-scramble-done])'),h=d.documentElement.clientHeight,found=[],labels=[],i,j,e,r,g,b;",
  'for(i=0;i<all.length;i++){',
  'e=all[i];r=e.getBoundingClientRect();if(r.bottom<=0||r.top>=h)continue;',
  "if(!e.hasAttribute('data-count')){labels.push(e);continue}",
  "b={e:e,s:e.querySelectorAll('[data-slot]'),t:[]};for(j=0;j<b.s.length;j++)b.t.push(b.s[j].textContent);",
  "if(b.t.join('')===e.previousElementSibling.textContent)found.push(b)",
  '}',
  "for(i=0;i<labels.length;i++)labels[i].setAttribute('data-scramble-done','true');",
  'for(i=0;i<found.length;i++){',
  "b=found[i];e=b.e;b.v=+e.getAttribute('data-count-value');b.g=g=+e.getAttribute('data-count-digits');b.at=now+70*i;",
  "b.f=new Intl.NumberFormat(e.getAttribute('data-count-locale')==='en'?'en-GB':'ro-RO',{minimumFractionDigits:g,maximumFractionDigits:g});",
  "e.setAttribute('data-count-done','true');draw(b,0);jobs.push(b)",
  '}}',
  'function tick(now){',
  'asked=0;var k,p;',
  "if(look||!arrived){look=0;arrived=d.readyState!=='loading';find(now)}",
  'if(now-last>=40){last=now;for(k=jobs.length-1;k>=0;k--){p=(now-jobs[k].at)/1100;if(p>0)draw(jobs[k],p);if(p>=1)jobs.splice(k,1)}}',
  'if(!arrived||jobs.length)ask()',
  '}',
  "w.__earlyCount=function(){w.removeEventListener('scroll',scrolled)};",
  "w.addEventListener('scroll',scrolled,{passive:true});ask()",
  '})(window,document)',
].join('')

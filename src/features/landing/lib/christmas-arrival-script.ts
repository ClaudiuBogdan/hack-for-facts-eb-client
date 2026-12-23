/**
 * Lets the Christmas pictures in together: a few lines in the head that show
 * each group (`data-xmas`) once every picture it displays has arrived.
 *
 * They are lazy and of low priority, so on a slow line they come one by one,
 * and a scarf that turns up without its ends, or lamps before their garland, is
 * worse than a moment without either. It waits for no page code: on a phone the
 * header is dressed long before the page has hydrated. Without scripts the
 * groups simply show (`scripting: none` in `christmas-scenery.tsx`).
 *
 * `load` and `error` do not bubble, so they are caught on their way down; one
 * listener serves every visit to the landing in this document. A picture that
 * failed counts as arrived.
 *
 * Plain ES5 text, not compiled, like `search-shortcut-script.ts`.
 */
export const CHRISTMAS_ARRIVAL_SCRIPT = [
  '(function(w,d){',
  'if(w.__christmasArrival)return;w.__christmasArrival=1;',
  'function seen(e){',
  "var t=e.target,g=t&&t.tagName==='IMG'&&t.closest('[data-xmas]'),a,i;",
  "if(!g||g.getAttribute('data-xmas')==='in')return;",
  "a=g.getElementsByTagName('img');",
  'for(i=0;i<a.length;i++)if(!a[i].complete&&a[i].getClientRects().length)return;',
  "g.setAttribute('data-xmas','in')",
  '}',
  "d.addEventListener('load',seen,true);d.addEventListener('error',seen,true)",
  '})(window,document)',
].join('')

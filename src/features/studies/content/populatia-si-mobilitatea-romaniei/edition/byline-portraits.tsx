import { useEffect, useId, useRef } from 'react'
import portrait from '@/assets/images/people/gh-claudiubogdan.webp'
import { STUDY } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import type { StudyAuthorId } from '@/features/studies/registry/study-authors'

type Bot = Extract<StudyAuthorId, 'claude' | 'codex' | 'gemini'>

// The cover's three avatars share a shell. Only the small parts inside the
// circles move, so the stack and the text beside it stay in place.
function BotPortrait({ id }: { readonly id: Bot }) {
  const ref = useGreeting({ claude: 0, codex: 340, gemini: 680 }[id])
  const gradient = useId()
  const terminal = id === 'codex'
  const claude = id === 'claude'
  const pivot = 'origin-center [transform-box:fill-box]'
  return (
    <svg viewBox="0 0 40 40" className="size-full" fill="white" focusable="false">
      {id === 'gemini' && (
        <defs>
          <linearGradient id={gradient} x1="0" y1="1" x2="1" y2="0">
            <stop stopColor="#3B7CF0" />
            <stop offset="1" stopColor="#9A6BDB" />
          </linearGradient>
        </defs>
      )}
      <circle cx="20" cy="20" r="20" fill={claude ? '#D97757' : terminal ? '#2B2B2B' : `url(#${gradient})`} />
      <g transform="translate(1 0)">
        <g ref={ref} data-bot={id}>
          <path d="M19 11h2v10h-2z" />
          <g data-antenna="" className={pivot}>
            {claude ? (
              <path
                d="M20 5v12M14 11h12M14.8 8l10.4 6M14.8 14l10.4-6M17 5.8l6 10.4M23 5.8l-6 10.4"
                stroke="white"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            ) : terminal ? (
              <>
                <rect x="13" y="8" width="14" height="6" rx="3" />
                <rect x="13" y="8" width="14" height="6" rx="3" transform="rotate(60 20 11)" />
                <rect x="13" y="8" width="14" height="6" rx="3" transform="rotate(120 20 11)" />
                <path d="M20 8l2.6 1.5v3L20 14l-2.6-1.5v-3z" fill="#2B2B2B" />
                <path d="M20 8l4 2.3M22.6 9.5V14M22.6 12.5l-4 2.3M20 14l-4-2.3M17.4 12.5V8M17.4 9.5l4-2.3" stroke="#2B2B2B" fill="none" />
              </>
            ) : (
              <path d="M20 4Q21 10 27 11Q21 12 20 18Q19 12 13 11Q19 10 20 4Z" />
            )}
          </g>
          <rect x="5" y="24" width="30" height="7" rx="2" opacity=".72" />
          <rect x="8" y="19" width="24" height="16" rx="6" />
          <rect x="11" y="22" width="18" height="10" rx="4" fill={claude ? '#2B2420' : terminal ? '#111' : '#1B1E3F'} />
          {terminal ? (
            <g stroke="white" strokeWidth="2" strokeLinecap="round" fill="none">
              <path d="M14.5 24.5l3 2.5-3 2.5" strokeLinejoin="round" />
              <path data-cursor="" d="M21 29.5h4" />
            </g>
          ) : (
            <g data-eyes="" className={pivot}>
              <circle cx="16" cy="27" r="2.3" fill={claude ? '#F39975' : '#8AB4F8'} />
              <circle cx="24" cy="27" r="2.3" fill={claude ? '#F39975' : '#C3A5F5'} />
            </g>
          )}
        </g>
      </g>
    </svg>
  )
}

function greet(bot: SVGGElement) {
  if (bot.getAnimations().length) return
  const timing = { duration: 600, easing: 'ease-in-out' }
  const turn = bot.dataset.bot === 'gemini' ? 90 : 60
  bot.animate({ transform: ['translateY(0)', 'translateY(-2px)', 'translateY(0)'] }, timing)
  bot.querySelector('[data-antenna]')?.animate({ transform: ['rotate(0)', `rotate(${turn}deg)`] }, timing)
  bot.querySelector('[data-eyes]')?.animate({ transform: ['scaleY(1)', 'scaleY(0.12)', 'scaleY(1)'] }, { delay: 220, duration: 170 })
  bot.querySelector('[data-cursor]')?.animate({ opacity: [1, 0, 1] }, { duration: 280, iterations: 2, easing: 'steps(2)' })
}

function useGreeting(delay: number) {
  const ref = useRef<SVGGElement>(null)
  useEffect(() => {
    const bot = ref.current
    const portrait = bot?.ownerSVGElement
    if (!bot || !portrait || !bot.animate) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer: number | undefined

    const schedule = () => {
      // The header can mount after load. Count that time toward the delay.
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      const elapsed = navigation?.loadEventStart ? performance.now() - navigation.loadEventStart : 0
      timer = window.setTimeout(
        () => {
          if (document.hidden) return
          const rect = bot.getBoundingClientRect()
          if (rect.bottom > 0 && rect.top < window.innerHeight) greet(bot)
        },
        Math.max(0, 800 - elapsed) + delay,
      )
    }

    const cancelIntro = () => {
      window.removeEventListener('load', schedule)
      window.clearTimeout(timer)
    }
    const hover = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || reduced.matches) return
      cancelIntro()
      greet(bot)
    }
    const stop = () => {
      cancelIntro()
      bot.getAnimations({ subtree: true }).forEach((animation) => animation.cancel())
    }

    if (!reduced.matches) {
      if (document.readyState === 'complete') schedule()
      else window.addEventListener('load', schedule, { once: true })
    }
    reduced.addEventListener('change', stop)
    portrait.addEventListener('pointerenter', hover)
    return () => {
      stop()
      reduced.removeEventListener('change', stop)
      portrait.removeEventListener('pointerenter', hover)
    }
  }, [delay])
  return ref
}

export function BylinePortraits() {
  return (
    <div aria-hidden="true" className="isolate flex shrink-0 items-center -space-x-1.5 @lg/byline:-space-x-2">
      {STUDY.authors.map(({ id, name }, index) => (
        <span
          key={id}
          style={{ zIndex: STUDY.authors.length - index }}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-muted ring-2 ring-background @lg/byline:size-10"
        >
          {id === 'claudiu-bogdan' ? (
            <img src={portrait} width={40} height={40} alt="" decoding="async" className="size-full rounded-full object-cover" />
          ) : id === 'claude' || id === 'codex' || id === 'gemini' ? (
            <BotPortrait id={id} />
          ) : (
            name.charAt(0)
          )}
        </span>
      ))}
    </div>
  )
}

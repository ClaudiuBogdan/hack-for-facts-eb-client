import { createLazyFileRoute } from '@tanstack/react-router'
import { LandingPage } from '@/features/landing/components/landing-page'
import { preloadCombobox } from '@/features/landing/components/search/deferred-landing-search'

export const Route = createLazyFileRoute('/')({
  component: Landing,
})

function Landing() {
  return <LandingPage christmas={Route.useLoaderData().christmas} />
}

// The search's combobox, asked for as the landing's code arrives rather than at the field's first focus once the page
// has hydrated: it is ready about 0.3 s sooner on a slow desktop. Only in a document on the landing: a link to it
// hovered on another page preloads this code too, and fetches nothing more; other pages keep the field's own timing.
if (typeof window !== 'undefined' && window.location.pathname === '/') preloadCombobox()

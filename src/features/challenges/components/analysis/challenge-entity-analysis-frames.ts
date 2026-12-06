/**
 * Frame classes shared by the entity analysis page and its loading shell.
 * The shell mirrors the page block for block; reading the frames from one
 * place keeps the skeleton's geometry equal to the content's by construction,
 * so a later tweak to a card cannot reopen the gap between the two.
 *
 * Kept free of component imports on purpose: the shell is part of the
 * `/entities/$cui` route's eager module, so this file must not pull the
 * page's dependencies into the critical path.
 */

export const CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME =
  'space-y-4 sm:space-y-6 pb-10'

export const CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME =
  'rounded-[32px] border border-border/50 bg-linear-to-br from-background via-background to-primary/[0.04] px-5 py-5 shadow-sm sm:px-6 sm:py-7 md:px-8'

/**
 * The entity page's hero, hung from the top of the page (owner, 6 Dec 2026): it cancels the content frame's top
 * padding (`ChallengesContentFrame`: py-5, sm:py-8, lg:py-10) and has no top corners or top border, so it reads as
 * part of the top. The rest of the frame is the shared hero's.
 */
export const CHALLENGE_ENTITY_HERO_ATTACHED_CLASS_NAME =
  '-mt-5 rounded-t-none rounded-b-[32px] border-t-0 bg-linear-to-br from-background via-background to-primary/[0.04] border-x border-b border-border/50 px-5 pb-5 pt-6 shadow-sm sm:-mt-8 sm:px-6 sm:pb-7 sm:pt-8 md:px-8 lg:-mt-10'

export const CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME = 'space-y-4 sm:space-y-5'

export const CHALLENGE_ENTITY_HERO_CONTROLS_CLASS_NAME =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex'

export const CHALLENGE_ENTITY_EXPLAINER_CARD_CLASS_NAME =
  'rounded-[28px] border-border/50 shadow-sm'

export const CHALLENGE_ENTITY_EXPLAINER_CONTENT_CLASS_NAME =
  'px-4 py-4 sm:px-6 sm:py-5 md:px-7'

export const CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME =
  'flex flex-col gap-2 sm:flex-row sm:flex-wrap'

export const CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME =
  'rounded-[28px] border-border/50'

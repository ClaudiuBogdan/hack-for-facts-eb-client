import { maskValidCnps } from '@/lib/privacy/cnp'

/** For a text that may hold what was typed or pasted: a personal code in it is never printed back, nor read out. */
export const withoutPersonalCodes = (text: string) => maskValidCnps(text, '•••')

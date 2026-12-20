import { STUDY } from '..'

export const editionDate = new Intl.DateTimeFormat('ro-RO', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(STUDY.revisedAt))

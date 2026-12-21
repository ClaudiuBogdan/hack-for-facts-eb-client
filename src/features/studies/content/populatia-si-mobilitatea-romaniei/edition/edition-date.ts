import { STUDY } from '..'

export const formatEditionDate = (date: string) =>
  new Intl.DateTimeFormat('ro-RO', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date))

export const editionDate = formatEditionDate(STUDY.revisedAt)

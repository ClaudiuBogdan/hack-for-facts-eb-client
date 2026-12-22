import statement from '../ai.ro.md?raw'

const parts = statement.trim().split(/\r?\n\r?\n/)
if (parts.length !== 2) throw new Error('Expected the AI disclosure and contributor credit')
export const [notice, contribution] = parts

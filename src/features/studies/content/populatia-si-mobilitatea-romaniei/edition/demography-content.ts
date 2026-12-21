import { readSection } from './markdown'
import snapshot from './reviewed-values.json'
import raw from './demography.ro.md?raw'
const values = new Map(Object.entries(snapshot))
const ids = ['concentrare', 'varste', 'domiciliu', 'generatii']
export const sections = raw.trim().split(/\n\n(?=# )/).map((text, index) => readSection(text, ids[index], values))

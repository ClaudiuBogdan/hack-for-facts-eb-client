import { expect, it } from 'vitest'
import { reasonText } from './analytics-view'

it.each([
  ['absent_endpoint_item', 'rândul lipsește din datele noastre'],
  ['absent_predecessor_item', 'rândul lipsește din datele noastre pentru buletinul dinainte'],
  ['blank_endpoint_value', 'gol în buletin'],
  ['blank_predecessor_value', 'gol în buletinul dinainte'],
  ['unresolved_endpoint_value', 'valoare neclară în buletin'],
  ['unresolved_predecessor_value', 'valoare neclară în buletinul dinainte'],
  ['definition_change', 'buletinul definește altfel acest rând'],
  ['incompatible_operand_qualifiers', 'cele două buletine nu se pot compara'],
  ['a_code_of_tomorrow', 'fără valoare'],
  [null, 'fără valoare'],
])('says in words why a period has no value: %s', (code, words) => {
  expect(reasonText(code)).toBe(words)
})

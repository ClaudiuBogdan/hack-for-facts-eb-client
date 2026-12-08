import { describe, expect, it } from 'vitest'
import type { ParliamentVoteDetail } from '@/schemas/parliament'
import { exportVoteDetailAsCsv } from './parliament-api-sync'

/** The vote's file, one ballot: only `memberVotes` is read. */
function ballotLine(memberName: string, groupName = 'Grupul Exemplu'): string | undefined {
  const detail = {
    memberVotes: [{ ballotKey: 'vote-1#0', memberId: 'member-1', memberName, groupId: 'group-1', groupName, choice: 'pentru' }],
  } as unknown as ParliamentVoteDetail
  return exportVoteDetailAsCsv(detail).split('\n')[1]
}

describe('exportVoteDetailAsCsv', () => {
  it.each(['=1+1', '+1+1', '-1+1', '@SUM(A1)', '\t=1+1', '\r=1+1'])('guards a name a spreadsheet would read as a formula: %j', (name) => {
    expect(ballotLine(name)).toBe(`member-1,"'${name}","Grupul Exemplu",pentru`)
    expect(ballotLine('Ana Exemplu', name)).toBe(`member-1,"Ana Exemplu","'${name}",pentru`)
  })

  it('writes an ordinary name and group as they are', () => {
    expect(ballotLine('Ana Exemplu')).toBe('member-1,"Ana Exemplu","Grupul Exemplu",pentru')
  })
})

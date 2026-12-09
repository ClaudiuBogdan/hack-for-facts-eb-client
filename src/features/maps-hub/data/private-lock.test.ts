import { act, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { clearPrivateLocks, markPrivateRefused, usePrivateLocked } from './private-lock';

function LockProbe({ datasetId }: Readonly<{ datasetId: string }>) {
  return createElement('span', null, String(usePrivateLocked(datasetId)));
}

describe('private lock', () => {
  it('locks Privată once refused, this visit only, for that series alone', () => {
    const locked = renderHook(({ id }: { id: string | null }) => usePrivateLocked(id), { initialProps: { id: 'lock-d1' } });
    const other = renderHook(() => usePrivateLocked('lock-d2'));
    const none = renderHook(() => usePrivateLocked(null));
    expect(locked.result.current).toBe(false);

    act(() => markPrivateRefused('lock-d1'));

    expect(locked.result.current).toBe(true);
    expect(other.result.current).toBe(false);
    expect(none.result.current).toBe(false);
    locked.rerender({ id: 'lock-d2' });
    expect(locked.result.current).toBe(false);
  });

  it('unlocks every series once the locks are cleared', () => {
    const locked = renderHook(() => usePrivateLocked('lock-d4'));
    act(() => markPrivateRefused('lock-d4'));
    expect(locked.result.current).toBe(true);

    act(() => clearPrivateLocks());

    expect(locked.result.current).toBe(false);
  });

  it('renders unlocked on the server', () => {
    markPrivateRefused('lock-d3');
    expect(renderToString(createElement(LockProbe, { datasetId: 'lock-d3' }))).toBe('<span>false</span>');
  });
});

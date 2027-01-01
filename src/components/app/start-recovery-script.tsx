import { ScriptOnce } from '@tanstack/react-router'
import { START_RECOVERY_SCRIPT } from './start-recovery'

/** Written by the server before the start script (`start-recovery.ts`): no part of the browser's code. Not in development, where a failed file is an error to read. */
export function StartRecoveryScript() {
  if (!import.meta.env.SSR || import.meta.env.DEV) return null
  return <ScriptOnce>{START_RECOVERY_SCRIPT}</ScriptOnce>
}

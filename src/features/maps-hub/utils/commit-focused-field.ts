/**
 * Lets the field that has the focus commit what is typed in it (a field that commits on blur), then waits a task, so
 * the state read next holds it. The series page and the map editor call it before a save or a leave.
 */
export function commitFocusedField(): Promise<void> {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  return new Promise((resolve) => {
    setTimeout(resolve, 0)
  })
}

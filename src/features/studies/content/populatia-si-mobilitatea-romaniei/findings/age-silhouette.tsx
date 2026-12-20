export function Silhouette({ age }: { readonly age: 'children' | 'middle' | 'older' }) {
  if (age === 'middle') {
    return (
      <g fill="currentColor">
        <circle cx="10" cy="3.5" r="3" />
        <path d="M7 7.5h6q2 0 2.5 2l1 5a1.35 1.35 0 0 1-2.65.55L13 11.5v10a1.5 1.5 0 0 1-3 0V16H9v5.5a1.5 1.5 0 0 1-3 0v-10l-.85 3.55A1.35 1.35 0 0 1 2.5 14.5l1-5q.5-2 3.5-2Z" />
      </g>
    )
  }
  return age === 'children' ? (
    <g fill="currentColor">
      <circle cx="10" cy="5.7" r="3.1" />
      <path d="M7.6 9.7Q10 9 12.4 9.7L16 6.1A1.35 1.35 0 0 1 18 8L13.1 13.4V16L14.9 20.1A1.65 1.65 0 0 1 11.9 21.5L10 17.4L8.1 21.5A1.65 1.65 0 0 1 5.1 20.1L6.9 16V13.4L2 8A1.35 1.35 0 0 1 4 6.1Z" />
    </g>
  ) : (
    <g fill="currentColor">
      <circle cx="11" cy="4" r="2.9" />
      <path d="M10 7.6Q7 6.1 5.3 9.1L3.7 14.6Q3.4 16.1 5.1 16.4L4.1 20.8A1.55 1.55 0 0 0 7.1 21.5L8.5 16.4H9L10.3 21.5A1.55 1.55 0 0 0 13.3 20.7L11.5 14.2L11.8 12.1L13.6 13.5H16A1.35 1.35 0 0 0 16 10.8H14.6Z" />
      <path d="M14.4 14Q14.4 11.9 16 11.9Q17.6 11.9 17.6 14V22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </g>
  )
}

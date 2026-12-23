import { createMotion, type MotionMessage } from './christmas-frames'

/** The header's motion on a thread of its own, where neither the page's work nor its scrolling is in its way. */
const tell = createMotion((what) => self.postMessage(what))
self.addEventListener('message', (event: MessageEvent<MotionMessage>) => tell(event.data))

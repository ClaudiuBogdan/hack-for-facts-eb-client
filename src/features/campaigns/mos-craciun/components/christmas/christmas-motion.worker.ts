import { createMotion, type MotionMessage } from './christmas-frames'

/** The snow on a thread of its own, where neither the page's work nor its scrolling is in its way. */
const tell = createMotion()
self.addEventListener('message', (event: MessageEvent<MotionMessage>) => tell(event.data))

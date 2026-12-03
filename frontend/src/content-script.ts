// content-script.ts
//
// Shows a translation of YouTube's captions using YouTube's own auto-translate
// (`tlang`), so translating costs nothing. When the viewer turns on CC, the
// player requests the caption track; we reuse that signed request with `tlang`
// to fetch the whole translated track once, then show the line matching the
// video's current time.

import {
  findActiveCue,
  parseCaptionRequest,
  parseJson3,
  translatedTrackUrl,
  type CaptionRequest,
  type Cue,
} from './youtube/timedtext'
import { TranslatedTracks } from './youtube/translated-tracks'

const TARGET_LANG = 'fr' // hardcoded for now; later, pull from user settings
const OVERLAY_ID = 'translated-captions'

const tracks = new TranslatedTracks()

function currentVideoId(): string | null {
  if (location.pathname !== '/watch') return null
  return new URLSearchParams(location.search).get('v')
}

async function loadTranslatedTrack(request: CaptionRequest) {
  if (!tracks.begin(request)) return

  let cues: Cue[] = []
  try {
    const response = await fetch(translatedTrackUrl(request.url, TARGET_LANG))
    // An expired or unsigned URL comes back as 200 with an empty body.
    const body = await response.text()
    cues = body ? parseJson3(JSON.parse(body)) : []
  } catch (err) {
    console.error('[Subway] Failed to load translated captions:', err)
  }
  if (cues.length === 0) {
    console.warn('[Subway] No translated captions for', request.lang)
  }

  tracks.complete(request, cues)
  render()
}

/**
 * Watches the page's network activity for the player's caption requests.
 * YouTube clears the timing list periodically, so this relies on running at
 * document_start rather than on reading earlier (buffered) entries.
 */
function watchCaptionRequests() {
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const request = parseCaptionRequest(entry.name)
      if (request) void loadTranslatedTrack(request)
    }
  })
  observer.observe({ type: 'resource', buffered: true })
}

function ensureOverlay(): HTMLElement | null {
  const existing = document.getElementById(OVERLAY_ID)
  if (existing) return existing

  const captionContainer = document.querySelector(
    '.ytp-caption-window-container',
  )
  if (!captionContainer) return null

  const overlay = document.createElement('div')
  overlay.id = OVERLAY_ID
  overlay.style.position = 'absolute'
  overlay.style.bottom = '10%'
  overlay.style.left = '50%'
  overlay.style.transform = 'translateX(-50%)'
  overlay.style.fontSize = '16px'
  overlay.style.color = '#aaf'
  overlay.style.textShadow = '1px 1px 2px black'
  overlay.style.zIndex = '9999'
  overlay.style.pointerEvents = 'none'
  captionContainer.appendChild(overlay)
  return overlay
}

function captionsTurnedOff(): boolean {
  return (
    document
      .querySelector('.ytp-subtitles-button')
      ?.getAttribute('aria-pressed') === 'false'
  )
}

function render() {
  const player = document.getElementById('movie_player')
  const video = player?.querySelector('video')
  const videoId = currentVideoId()

  let text = ''
  if (
    video &&
    videoId &&
    !player?.classList.contains('ad-showing') &&
    !captionsTurnedOff()
  ) {
    const cues = tracks.cuesFor(videoId)
    text = findActiveCue(cues, video.currentTime * 1000)?.text ?? ''
  }

  const overlay = ensureOverlay()
  if (overlay && overlay.textContent !== text) overlay.textContent = text
}

function init() {
  console.log('[Subway] Content script initialized.')
  watchCaptionRequests()

  // Media events don't bubble, but a capture listener on the document sees
  // them for whichever <video> the player is currently using.
  const onMediaEvent = (event: Event) => {
    if (event.target instanceof HTMLVideoElement) render()
  }
  document.addEventListener('timeupdate', onMediaEvent, true)
  document.addEventListener('seeked', onMediaEvent, true)

  // YouTube navigates between videos without reloading the page.
  document.addEventListener('yt-navigate-finish', render)
}

init()

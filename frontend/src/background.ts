// background.ts
//
// YouTube captions are translated in the content script via YouTube's own
// `tlang`, so the service worker has nothing to do yet. Paid translation
// through the Go backend will come back here for sites without `tlang`.

console.log('[Service Worker] Background service worker initialized.')

chrome.runtime.onInstalled.addListener(() => {
  console.log('[Service Worker] Background script installed.')
})

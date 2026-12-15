import * as React from "react"

const MOBILE_BREAKPOINT = 768
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

/**
 * Ekranın mobil genişlikte olup olmadığını döndürür.
 * useSyncExternalStore, tarayıcı API'sine (matchMedia) abone olmanın React 19'daki doğru yoludur;
 * effect içinde setState çağırmaktan kaynaklanan gereksiz yeniden render'ları önler.
 */
export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false, // sunucuda masaüstü varsayılır
  )
}

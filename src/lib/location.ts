import { isNative } from './platform'

export class LocationError extends Error {
  readonly denied: boolean
  constructor(message: string, denied = false) {
    super(message)
    this.denied = denied
  }
}

/**
 * Approximate position (about 1 km is plenty for prayer times).
 * The app asks Android for coarse location only; browsers use the Geolocation API.
 */
export async function getApproxPosition(): Promise<{ lat: number; lng: number }> {
  if (isNative) {
    const { Geolocation } = await import('@capacitor/geolocation')
    let perm = await Geolocation.checkPermissions().catch(() => null)
    if (perm?.coarseLocation !== 'granted') {
      perm = await Geolocation.requestPermissions({ permissions: ['coarseLocation'] })
    }
    if (perm.coarseLocation !== 'granted') throw new LocationError('Location permission was denied.', true)
    const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15000, maximumAge: 6 * 3600 * 1000 })
    return { lat: pos.coords.latitude, lng: pos.coords.longitude }
  }

  if (!('geolocation' in navigator)) throw new LocationError('Location is not available in this browser.')
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) =>
        reject(
          err.code === err.PERMISSION_DENIED
            ? new LocationError('Location permission was denied.', true)
            : new LocationError('Could not get your location.'),
        ),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 6 * 3600 * 1000 },
    ),
  )
}

import { useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import { circle, ZONE } from '../lib/utils'

// Free vector tiles from OpenFreeMap (OpenStreetMap data, no key, no usage limits)
const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}

/**
 * markers: [{ id, lat, lon, html, className, popup, z }]
 * lines:   [{ id, coords: [[lat, lon]...], color, width, opacity, dash }]
 * zones:   geo-fence circles [{ id, lat, lng, radiusM, type, name }]
 * fit:     [[lat, lon]...]; change fitKey to re-fit
 * onClick: (lat, lng) => void
 */
export default function MapView({ theme = 'dark', center = [17.385, 78.4867], zoom = 12, markers = [], lines = [], zones = [], fit = [], fitKey, onClick, className, style, cursor }) {
  const box = useRef(null)
  const map = useRef(null)
  const pins = useRef([])
  const clickRef = useRef(onClick)
  const [ready, setReady] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => { clickRef.current = onClick })

  useEffect(() => {
    let m
    try {
      m = new maplibregl.Map({
        container: box.current, style: STYLES[theme] || STYLES.dark, center: [center[1], center[0]], zoom,
        attributionControl: { compact: true }, fadeDuration: 150,
      })
    } catch {
      setFailed(true)
      return undefined
    }
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    m.on('load', () => {
      if (theme === 'dark') {
        for (const l of m.getStyle().layers) {
          if (l.type !== 'symbol') continue
          try {
            m.setPaintProperty(l.id, 'text-color', l.id.includes('place') || l.id.includes('poi') ? '#d9d9d9' : '#a8a8a8')
            m.setPaintProperty(l.id, 'text-halo-color', '#0a0a0a')
            m.setPaintProperty(l.id, 'text-halo-width', 1.4)
          } catch { /* layer without text */ }
        }
      }
      setReady((r) => r + 1)
    })
    m.on('click', (e) => { if (clickRef.current) clickRef.current(e.lngLat.lat, e.lngLat.lng) })
    map.current = m
    return () => {
      pins.current.forEach((p) => p.remove())
      pins.current = []
      m.remove()
      map.current = null
    }
  }, [theme]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current
    if (m) m.getCanvas().style.cursor = cursor || ''
  }, [cursor, ready])

  // geo-fence zones
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const fc = {
      type: 'FeatureCollection',
      features: zones.map((z) => ({
        type: 'Feature',
        properties: { color: ZONE[z.type]?.hex || '#999', name: z.name, type: z.type },
        geometry: { type: 'Polygon', coordinates: [circle(z.lat, z.lng, z.radiusM)] },
      })),
    }
    if (m.getSource('zones')) m.getSource('zones').setData(fc)
    else {
      m.addSource('zones', { type: 'geojson', data: fc })
      m.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.16 } })
      m.addLayer({ id: 'zones-line', type: 'line', source: 'zones', paint: { 'line-color': ['get', 'color'], 'line-width': 1.6, 'line-dasharray': [3, 2], 'line-opacity': 0.9 } })
    }
  }, [ready, zones])

  // lines
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const ids = new Set(lines.map((l) => l.id))
    for (const layer of m.getStyle().layers) {
      if (layer.id.startsWith('mv-') && !ids.has(layer.id.slice(3))) m.removeLayer(layer.id)
    }
    for (const id of Object.keys(m.getStyle().sources)) {
      if (id.startsWith('mv-') && !ids.has(id.slice(3))) m.removeSource(id)
    }
    for (const l of lines) {
      const data = { type: 'Feature', geometry: { type: 'LineString', coordinates: l.coords.map(([a, b]) => [b, a]) } }
      const id = `mv-${l.id}`
      if (m.getSource(id)) m.getSource(id).setData(data)
      else {
        m.addSource(id, { type: 'geojson', data })
        m.addLayer({
          id, type: 'line', source: id, layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': l.color, 'line-width': l.width || 3, 'line-opacity': l.opacity ?? 1, ...(l.dash ? { 'line-dasharray': l.dash } : {}) },
        })
      }
    }
  }, [ready, lines])

  // markers
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    pins.current.forEach((p) => p.remove())
    pins.current = markers.map((k) => {
      const el = document.createElement('div')
      el.style.zIndex = String(k.z || 1)
      el.innerHTML = `<div class="${k.className || ''}" ${k.style ? `style="${k.style}"` : ''}>${k.html || ''}</div>`
      if (k.onClick) el.addEventListener('click', (e) => { e.stopPropagation(); k.onClick() })
      const mk = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([k.lon, k.lat])
      if (k.popup) mk.setPopup(new maplibregl.Popup({ offset: 16, closeButton: false, maxWidth: '280px' }).setHTML(k.popup))
      return mk.addTo(m)
    })
  }, [ready, markers])

  // fit
  useEffect(() => {
    const m = map.current
    if (!m || !ready || !fit.length) return
    if (fit.length === 1) {
      m.flyTo({ center: [fit[0][1], fit[0][0]], zoom: Math.max(m.getZoom(), 14), duration: 800 })
      return
    }
    const b = new maplibregl.LngLatBounds()
    fit.forEach(([a, c]) => b.extend([c, a]))
    m.fitBounds(b, { padding: 56, maxZoom: 15, duration: 800 })
  }, [ready, fitKey]) // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) {
    return <div className={className} style={{ ...style, display: 'grid', placeItems: 'center', color: 'var(--fg-muted)', fontSize: 13 }}>The map needs WebGL, which this browser has turned off.</div>
  }
  return <div ref={box} className={className} style={{ height: '100%', width: '100%', ...style }} />
}

export const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

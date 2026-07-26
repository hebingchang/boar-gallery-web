import { useCallback, useEffect, useRef, useState } from "react";
import { Country, Prefecture, Response } from "../models/gallery.ts";
import axios from "axios";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import GeoJSON from 'ol/format/GeoJSON';
import { fromLonLat, transformExtent } from "ol/proj";
import { View } from "ol";
import Map from 'ol/Map.js';
import { Fill, Stroke, Style, Text } from 'ol/style.js';
import { defaults as defaultInteractions } from 'ol/interaction/defaults';
import { easeOut } from 'ol/easing';
import { getArea } from 'ol/sphere';
import { MultiPolygon, Polygon } from "ol/geom";
import Feature, { FeatureLike } from "ol/Feature";
import { useTranslation } from "react-i18next";
import { Select, SelectItem, Spinner } from "@heroui/react";
import { TbPhoto } from "react-icons/tb";
import { useNavigate, useOutlet } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import useDarkMode from "../hooks/useDarkMode.ts";
import './map_openlayers.css';

// ---------------------------------------------------------------------------
// timings and tuning

const EASE_MS = 180          // hover / spotlight easing
const REVEAL_MS = 480        // per-region reveal fade
const REVEAL_SPAN_MS = 360   // west-to-east stagger across the country
const STAMP_MS = 340         // click "seal press" pulse
const ENTRY_MS = 900         // initial push-in
const FIT_MS = 460           // click focus animation
const NAV_DELAY_MS = 430     // click-to-navigation delay (lets the focus play)
const CLOSE_GRACE_MS = 420   // post-close click blackout while the veil fades
const HOVER_GRACE_MS = 110   // hit-test miss tolerance while crossing borders

const RECEDE = 0.15          // how far non-hovered regions fade toward the page
const LABEL_FADE = 0.4       // how much their labels fade at the same time

// ---------------------------------------------------------------------------
// small color helpers

type Rgba = [number, number, number, number]

function parseColor(value: string): Rgba | null {
  const s = value.trim()
  if (!s) return null
  if (s.startsWith('#')) {
    const hex = s.slice(1)
    if (hex.length === 3 || hex.length === 4) {
      const [r, g, b, a] = [...hex].map((c) => parseInt(c + c, 16))
      return [r, g, b, hex.length === 4 ? a / 255 : 1]
    }
    if (hex.length === 6 || hex.length === 8) {
      const n = (i: number) => parseInt(hex.slice(i, i + 2), 16)
      return [n(0), n(2), n(4), hex.length === 8 ? n(6) / 255 : 1]
    }
    return null
  }
  const match = s.match(/rgba?\(([^)]+)\)/)
  if (!match) return null
  const parts = match[1].split(/[\s,/]+/).filter(Boolean)
  if (parts.length < 3) return null
  const channel = (p: string) => p.endsWith('%') ? parseFloat(p) * 2.55 : parseFloat(p)
  const alpha = parts.length > 3 ? (parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3])) : 1
  return [channel(parts[0]), channel(parts[1]), channel(parts[2]), alpha]
}

const mix = (a: Rgba, b: Rgba, t: number): Rgba => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
  a[3] + (b[3] - a[3]) * t,
]

const rgba = (c: Rgba, alpha = 1) =>
  `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${+(c[3] * alpha).toFixed(3)})`

/** Move `value` toward `target` by at most `step`. */
const approach = (value: number, target: number, step: number) =>
  Math.abs(target - value) <= step ? target : value + Math.sign(target - value) * step

// ---------------------------------------------------------------------------
// palette, resolved from the page's CSS custom properties

interface MapPalette {
  land: Rgba
  line: Rgba
  ink: Rgba
  inkSoft: Rgba
  sakuraWeak: Rgba
  sakuraDeep: Rgba
  accent: Rgba
}

const FALLBACK_PALETTE: MapPalette = {
  land: [221, 221, 221, 1],
  line: [255, 255, 255, 1],
  ink: [39, 39, 42, 1],
  inkSoft: [131, 129, 138, 1],
  sakuraWeak: [251, 227, 231, 1],
  sakuraDeep: [224, 118, 137, 1],
  accent: [193, 78, 99, 1],
}

// ---------------------------------------------------------------------------
// per-feature caches (WeakMaps, so switching countries frees them)

// a region's largest closed polygon: labels sit on it, and the click focus
// fits it instead of the full extent, so far-flung islands don't zoom the
// view way out
const largestPartCache = new WeakMap<MultiPolygon, MultiPolygon>()

function largestPart(geometry: MultiPolygon): MultiPolygon {
  const cached = largestPartCache.get(geometry)
  if (cached) return cached
  let largest: Polygon | null = null
  let maxArea = 0
  for (const polygon of geometry.getPolygons()) {
    const area = getArea(polygon)
    if (area > maxArea) {
      maxArea = area
      largest = polygon
    }
  }
  const part = new MultiPolygon([(largest ?? geometry.getPolygon(0)).getCoordinates()])
  largestPartCache.set(geometry, part)
  return part
}

// canvas text does not inherit <html lang>, so the glyph forms of Han-unified
// kanji must be picked by the font stack itself; latin stays on SF Pro. The
// prefecture names are Japanese, hence the ja stack for non-Chinese UIs too.
const LABEL_FONT_STACKS = {
  zh: '"SF Pro SC","SF Pro Display","SF Pro Icons","PingFang SC","Helvetica Neue","Helvetica","Arial",sans-serif',
  ja: '"SF Pro Display","SF Pro Icons","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Meiryo","Helvetica Neue","Helvetica","Arial",sans-serif',
}

// reusable style objects per feature: animation frames only mutate colors and
// the label font instead of allocating new Style/Fill/Stroke/Text objects for
// every feature on every frame
interface StyleShell {
  fill: Fill
  stroke: Stroke
  contourStroke: Stroke
  labelText: Text
  labelFill: Fill
  labelStroke: Stroke
  resting: Style[]
  overlay: Style[]
}

const styleShells = new WeakMap<object, StyleShell>()

function shellFor(feature: FeatureLike, geometry: MultiPolygon): StyleShell {
  let shell = styleShells.get(feature)
  if (shell) return shell
  const fill = new Fill({ color: 'transparent' })
  const stroke = new Stroke({ color: 'transparent', width: 1.1 })
  const contourStroke = new Stroke({ color: 'transparent', width: 1.2 })
  const labelFill = new Fill({ color: 'transparent' })
  const labelStroke = new Stroke({ color: 'transparent', width: 3 })
  const labelText = new Text({
    overflow: true,
    text: feature.get('name') as string,
    fill: labelFill,
    stroke: labelStroke,
  })
  const base = new Style({ fill, stroke, zIndex: 1 })
  const contour = new Style({ stroke: contourStroke, zIndex: 3 })
  const label = new Style({ geometry: largestPart(geometry), text: labelText, zIndex: 4 })
  shell = {
    fill, stroke, contourStroke, labelText, labelFill, labelStroke,
    resting: [base, label],
    // the overlay draws its own label copy: its opaque fill sits above the
    // base layer's (decluttered) labels, so without one the hovered region
    // would lose its name
    overlay: [base, contour, label],
  }
  styleShells.set(feature, shell)
  return shell
}

// ---------------------------------------------------------------------------

interface TicketInfo {
  id: number
  name: string
  count: number
  color: string
}

// handed to the nested photo-list route as outlet context, so it knows it is
// riding on top of the living map (and keeps its navigation under /map)
const OVERLAY_CONTEXT = { inMap: true }

export default function MapPage() {
  const darkmode = useDarkMode()
  const pageRef = useRef<HTMLDivElement>(null)
  const mapElement = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const [country, setCountry] = useState<Country>()
  const [countries, setCountries] = useState<Country[]>([])
  const [prefectures, setPrefectures] = useState<Prefecture[]>([])
  const [ticket, setTicket] = useState<TicketInfo | null>(null)
  const lastTicket = useRef<TicketInfo | null>(null)
  const theme = useRef<{ palette: MapPalette, dark: boolean }>({ palette: FALLBACK_PALETTE, dark: false })
  const repaint = useRef<(() => void) | null>(null)
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()

  // the nested photo-list route renders on top of the map; while it is open
  // the map stays mounted underneath as a dimmed, frozen background
  const outlet = useOutlet(OVERLAY_CONTEXT)
  const overlayActive = outlet !== null
  // the page is absolute (document-flow) so it follows macOS rubber-band
  // overscroll, but must be fixed while the photo list scrolls the document
  // above it; pinning outlives overlayActive until the exit animation ends,
  // when the collapsing document has clamped the scroll back to 0 — switching
  // earlier would yank the map off-screen at any scrolled position
  const [mapPinned, setMapPinned] = useState(overlayActive)
  const mapApi = useRef<{ clearHover: () => void, cancelNav: () => void } | null>(null)
  // mirror of the overlay state for the map-effect closures: they must ignore
  // clicks while the list is up and briefly after it closes (veil still fading)
  const overlayState = useRef({ active: overlayActive, closedAt: 0 })
  // navigate loses referential identity on every route change; depending on it
  // in the map effect would tear the map down the moment the overlay opens
  const navigateRef = useRef(navigate)
  useEffect(() => {
    navigateRef.current = navigate
  })

  // resolve the page's theme-dependent CSS custom properties into concrete
  // colors; a theme flip only repaints the canvas instead of rebuilding the map
  const resolveTheme = useCallback((isDark: boolean) => {
    const el = pageRef.current
    if (!el) return
    const cssStyles = getComputedStyle(el)
    const cssColor = (name: string, fallback: Rgba): Rgba =>
      parseColor(cssStyles.getPropertyValue(name)) ?? fallback
    theme.current = {
      palette: {
        land: cssColor('--map-land', FALLBACK_PALETTE.land),
        line: cssColor('--map-line', FALLBACK_PALETTE.line),
        ink: cssColor('--map-ink', FALLBACK_PALETTE.ink),
        inkSoft: cssColor('--map-ink-soft', FALLBACK_PALETTE.inkSoft),
        sakuraWeak: cssColor('--sakura-weak', FALLBACK_PALETTE.sakuraWeak),
        sakuraDeep: cssColor('--sakura-deep', FALLBACK_PALETTE.sakuraDeep),
        accent: cssColor('--accent', FALLBACK_PALETTE.accent),
      },
      dark: isDark,
    }
  }, [])

  useEffect(() => {
    resolveTheme(darkmode.value)
    repaint.current?.()
    // the tip swatch color was mixed under the previous palette — hide the
    // tip rather than showing a stale tone; the next hover recolors it
    setTicket(null)
  }, [darkmode.value, resolveTheme])

  // a language switch only swaps the label font stack (glyph forms) and
  // repaints the canvas instead of rebuilding the map
  const mapLang = i18n.resolvedLanguage ?? i18n.language
  const langRef = useRef(mapLang)
  useEffect(() => {
    langRef.current = mapLang
    repaint.current?.()
  }, [mapLang])

  useEffect(() => {
    if (ticket) lastTicket.current = ticket
  }, [ticket])

  useEffect(() => {
    let cancelled = false
    axios.get<Response<Country[]>>('https://api.gallery.boar.ac.cn/geo/countries').then((res) => {
      if (cancelled) return
      setCountries(res.data.payload)
      setCountry(res.data.payload[0])
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!country) return
    let cancelled = false
    axios.get<Response<Prefecture[]>>('https://api.gallery.boar.ac.cn/geo/prefectures', {
      params: {
        country_id: country.id,
        with_photos_count: true
      }
    }).then((res) => {
      if (!cancelled) setPrefectures(res.data.payload)
    })
    return () => {
      cancelled = true
    }
  }, [country])

  useEffect(() => {
      if (!country || !prefectures.length) return
      if (!mapElement.current || !pageRef.current) return
      const targetEl = mapElement.current
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

      // ---- data ----------------------------------------------------------

      const prefById: Record<number, Prefecture> = {}
      let maxPhotos = 0
      for (const p of prefectures) {
        prefById[p.id] = p
        maxPhotos = Math.max(maxPhotos, p.photos_count ?? 0)
      }

      // the more photos a region holds, the deeper its sakura tint
      // (log scale, so a runaway region does not wash out all the others)
      const baseFill = (count: number): Rgba => {
        const { palette } = theme.current
        if (count <= 0) return palette.land
        const depth = Math.log1p(count) / Math.log1p(Math.max(maxPhotos, 1))
        return mix(palette.sakuraWeak, palette.sakuraDeep, depth)
      }

      // ---- animation state -----------------------------------------------
      // one rAF loop drives everything and stops when nothing is in motion

      const hover: Record<number, { value: number, target: number }> = {}
      // the spotlight (how far non-hovered regions recede) is a single global
      // value: it holds at 1 while any region is hovered — however fast the
      // pointer sweeps between regions — and only fades when it leaves them all
      let spotValue = 0
      let stamp: { id: number, start: number } | null = null
      const revealDelays: Record<number, number> = {}
      let revealStart = 0
      let revealUntil = 0
      let revealDone = reduceMotion
      let restingResolution = 1
      let navTimer = 0
      let raf = 0
      let disposed = false
      let lastFrame = 0

      const revealAlpha = (id: number, now: number) => {
        if (revealDone) return 1
        if (!revealStart) return 0
        const progress = (now - revealStart - (revealDelays[id] ?? 0)) / REVEAL_MS
        if (progress <= 0) return 0
        if (progress >= 1) return 1
        return progress * (2 - progress)
      }

      // labels grow gently as the view zooms in; the font string is rebuilt
      // only when the rounded size or the label language actually changes (it
      // is asked for by every feature on every animation frame)
      let labelFontSize = ''
      let labelFontLang = ''
      let labelFontValue = ''
      const labelFont = (resolution: number) => {
        const size = Math.min(16, Math.max(12.5, 13 * Math.pow(restingResolution / resolution, 0.12))).toFixed(1)
        if (size !== labelFontSize || langRef.current !== labelFontLang) {
          labelFontSize = size
          labelFontLang = langRef.current
          labelFontValue = `${size}px ${LABEL_FONT_STACKS[langRef.current.startsWith('zh') ? 'zh' : 'ja']}`
        }
        return labelFontValue
      }

      // ---- styling -------------------------------------------------------
      // shared core: updates the feature's cached style shell (fill, halo,
      // label) and returns it with the values the overlay needs for its
      // contour. The BASE layer must never render hover-dependent shapes
      // (contour), or the hover would enlarge its own hit area and flicker
      // along shared borders — the contour lives on the hover overlay, which
      // is excluded from hit-testing.

      const styleCore = (feature: FeatureLike, resolution: number) => {
        const geometry = feature.getGeometry()
        if (geometry?.getType() !== 'MultiPolygon') return
        const { palette, dark } = theme.current
        const id = feature.get('id') as number
        const now = performance.now()
        const alpha = revealAlpha(id, now)
        if (alpha <= 0) return
        const count = prefById[id]?.photos_count ?? 0
        const hoverValue = hover[id]?.value ?? 0

        // hover lifts the region within its own hue — deepen in light mode,
        // brighten in dark — while the rest recede toward the page; both
        // terms blend continuously so a region morphs straight from lifted
        // to receded without passing through its resting style
        let fillColor = baseFill(count)
        const recede = RECEDE * spotValue * (1 - hoverValue)
        if (recede > 0.001) {
          fillColor = mix(fillColor, palette.line, recede)
        }
        if (hoverValue > 0) {
          if (dark) {
            fillColor = mix(fillColor, [255, 255, 255, 1], 0.16 * hoverValue)
          } else if (count > 0) {
            fillColor = mix(mix(fillColor, palette.sakuraDeep, 0.38 * hoverValue), palette.ink, 0.06 * hoverValue)
          } else {
            fillColor = mix(fillColor, palette.ink, 0.12 * hoverValue)
          }
        }
        if (stamp?.id === id) {
          const pulse = Math.sin(Math.min(1, (now - stamp.start) / STAMP_MS) * Math.PI)
          fillColor = mix(fillColor, palette.accent, 0.4 * pulse)
        }

        const shell = shellFor(feature, geometry as MultiPolygon)
        shell.fill.setColor(rgba(fillColor, alpha))
        shell.stroke.setColor(rgba(palette.line, 0.92 * alpha))

        // labels: everything but the hovered region's falls quiet while a
        // region is lifted, and they grow gently as the view zooms in
        // (continuously — this style runs again on every animation frame)
        const labelAlpha = alpha * (1 - LABEL_FADE * spotValue * (1 - hoverValue))
        shell.labelText.setFont(labelFont(resolution))
        shell.labelFill.setColor(rgba(palette.ink, labelAlpha))
        shell.labelStroke.setColor(rgba(palette.line, labelAlpha))

        return { shell, fillColor, hoverValue, alpha, dark }
      }

      const baseStyle = (feature: FeatureLike, resolution: number) =>
        styleCore(feature, resolution)?.shell.resting

      const overlayStyle = (feature: FeatureLike, resolution: number) => {
        const core = styleCore(feature, resolution)
        if (!core) return
        // tone-on-tone contour: the region's own color pulled toward ink;
        // the overlay's layer opacity already follows the hover value
        const { palette } = theme.current
        core.shell.contourStroke.setColor(rgba(mix(core.fillColor, palette.ink, core.dark ? 0.35 : 0.45), 0.8 * core.alpha))
        core.shell.contourStroke.setWidth(1.2 + core.hoverValue * 0.8)
        return core.shell.overlay
      }

      // ---- layers --------------------------------------------------------

      const source = new VectorSource({
        url: `/geojson/${country.code}.json`,
        format: new GeoJSON(),
      })
      const featureById: Record<number, Feature> = {}

      const layerOptions = {
        renderBuffer: Math.max(window.outerWidth, window.outerHeight),
        // keep loading and restyling during view animations (entry push-in,
        // click fit) and wheel/drag interactions
        updateWhileAnimating: true,
        updateWhileInteracting: true,
      }

      const vectorLayer = new VectorLayer({
        ...layerOptions,
        source,
        className: 'map-land',
        declutter: true,
        style: baseStyle,
      })

      // hover lift overlays: TWO one-feature layers ("slots"), each carrying
      // a region whose opacity follows that region's own hover value. During
      // a handoff the outgoing region's fill/contour/label/drop-shadow fade
      // out in one slot while the incoming region fades in on the other —
      // everything stays continuous, nothing jumps between silhouettes.
      const makeHoverSlot = () => {
        const slotSource = new VectorSource()
        const layer = new VectorLayer({
          ...layerOptions,
          source: slotSource,
          className: 'map-hover-land',
          style: overlayStyle,
        })
        layer.setOpacity(0)
        return { layer, source: slotSource, id: null as number | null }
      }
      const hoverSlots = [makeHoverSlot(), makeHoverSlot()]

      const repaintAll = () => {
        vectorLayer.changed()
        for (const slot of hoverSlots) slot.layer.changed()
      }

      const syncOverlay = () => {
        // free slots whose region is no longer animating at all
        for (const slot of hoverSlots) {
          if (slot.id !== null && !(slot.id in hover)) {
            slot.id = null
            slot.source.clear(true)
            slot.layer.setOpacity(0)
          }
        }
        // the two most relevant regions (rising ones first) each get a slot
        const ids = Object.keys(hover).map(Number)
          .sort((a, b) => (hover[b].value + hover[b].target) - (hover[a].value + hover[a].target))
          .slice(0, hoverSlots.length)
        for (const id of ids) {
          if (hoverSlots.some((slot) => slot.id === id)) continue
          const slot = hoverSlots.find((s) => s.id === null)
            ?? hoverSlots.reduce((weakest, s) =>
              (hover[s.id!]?.value ?? 0) < (hover[weakest.id!]?.value ?? 0) ? s : weakest)
          slot.id = id
          slot.source.clear(true)
          if (featureById[id]) slot.source.addFeature(featureById[id])
        }
        for (const slot of hoverSlots) {
          const value = slot.id !== null ? hover[slot.id]?.value ?? 0 : 0
          if (slot.layer.getOpacity() !== value) slot.layer.setOpacity(value)
        }
      }

      // ---- animation loop ------------------------------------------------

      const tick = (now: number) => {
        raf = 0
        if (disposed) return
        const step = Math.min(64, now - lastFrame) / EASE_MS
        lastFrame = now
        let active = false
        let anyHover = false

        for (const key of Object.keys(hover)) {
          const id = Number(key)
          const h = hover[id]
          if (h.target === 1) anyHover = true
          h.value = approach(h.value, h.target, step)
          if (h.value !== h.target) active = true
          else if (h.target === 0) delete hover[id]
        }

        const spotTarget = anyHover ? 1 : 0
        spotValue = approach(spotValue, spotTarget, step)
        if (spotValue !== spotTarget) active = true

        syncOverlay()

        if (!revealDone && revealStart) {
          if (now >= revealUntil) revealDone = true
          else active = true
        }

        if (stamp && now - stamp.start >= STAMP_MS) stamp = null
        if (stamp) active = true

        repaintAll()
        if (active) raf = requestAnimationFrame(tick)
      }

      const kick = () => {
        if (disposed || raf) return
        lastFrame = performance.now()
        raf = requestAnimationFrame(tick)
      }

      // once the geometry arrives, unveil the regions west to east, like ink
      // washing across the sheet
      source.on('featuresloadend', () => {
        if (disposed) return
        let minX = Infinity
        let maxX = -Infinity
        const centers: [number, number][] = []
        for (const feature of source.getFeatures()) {
          const id = feature.get('id') as number
          // the id index is needed regardless of the reveal (the hover
          // overlay relies on it, also under prefers-reduced-motion)
          featureById[id] = feature
          if (revealDone) continue
          const extent = feature.getGeometry()?.getExtent()
          if (!extent) continue
          const cx = (extent[0] + extent[2]) / 2
          centers.push([id, cx])
          minX = Math.min(minX, cx)
          maxX = Math.max(maxX, cx)
        }
        if (revealDone) return
        if (!centers.length) {
          revealDone = true
          return
        }
        const span = maxX - minX || 1
        for (const [id, cx] of centers) {
          revealDelays[id] = ((cx - minX) / span) * REVEAL_SPAN_MS
        }
        revealStart = performance.now()
        revealUntil = revealStart + REVEAL_SPAN_MS + REVEAL_MS + 40
        kick()
      })

      // if the geojson fails to load there is nothing to reveal; make sure
      // whatever renders later is not stuck at zero opacity
      source.on('featuresloaderror', () => {
        revealDone = true
        vectorLayer.changed()
      })

      // ---- map and view --------------------------------------------------

      const view = new View({
        center: fromLonLat(country.center),
        zoom: country.zoom[0] - 0.5,
        minZoom: country.zoom[1],
        maxZoom: country.zoom[2],
        extent: transformExtent(country.extent, 'EPSG:4326', 'EPSG:3857'),
        // without this, the extent constraint silently swallows wheel
        // zoom-out as soon as the view already covers most of the country
        showFullExtent: true,
      })
      restingResolution = view.getResolution() ?? 1

      const olMap = new Map({
        target: targetEl,
        view,
        layers: [vectorLayer, hoverSlots[0].layer, hoverSlots[1].layer],
        controls: [],
        // no double-click zoom: the second click of an impatient double-click
        // would cancel the click-focus fit mid-flight and strand the view at
        // a random close-up (onFocusOnly matches OL's own default)
        interactions: defaultInteractions({ onFocusOnly: true, doubleClickZoom: false }),
      })
      repaint.current = repaintAll
      if (import.meta.env.DEV) {
        // exposed for e2e checks only
        (window as unknown as { __boarMap?: Map }).__boarMap = olMap
      }

      // the entry push-in must wait for the first rendered frame: only then
      // is the real viewport size known and the view hard-resolved to the
      // LEGAL resting resolution (the configured zoom may violate the extent
      // constraint for this viewport — animating toward an illegal target
      // would leave the view out of bounds, and the first interaction would
      // visibly snap it). The resolved resting view is also the label-size
      // baseline. The push-in starts 0.3 levels out via a zero-duration
      // animation part (out-of-bounds is allowed while animating) and eases
      // back exactly onto the legal resting view.
      olMap.once('postrender', () => {
        if (disposed) return
        restingResolution = view.getResolution() ?? restingResolution
        vectorLayer.changed()
        const restingZoom = view.getZoom()
        if (!reduceMotion && restingZoom !== undefined) {
          view.animate(
            { zoom: restingZoom - 0.3, duration: 0 },
            { zoom: restingZoom, duration: ENTRY_MS, easing: easeOut },
          )
        }
      })

      // ---- pointer and hover ---------------------------------------------

      const setCursor = (cursor: string) => {
        targetEl.style.cursor = cursor
      }

      // hit-test the base layer only: the hover overlay duplicates the
      // hovered region (including its label box, un-decluttered) on top, and
      // letting it intercept hit-tests made the hover stick to the previous
      // region and flicker along shared borders
      const featureAt = (pixel: number[]) =>
        olMap.forEachFeatureAtPixel(pixel, (f) => f, { layerFilter: (layer) => layer === vectorLayer })

      const setHoverTargets = (id: number | null) => {
        let changed = false
        for (const key of Object.keys(hover)) {
          const hid = Number(key)
          if (hid !== id && hover[hid].target !== 0) {
            hover[hid].target = 0
            changed = true
          }
        }
        if (id !== null) {
          const h = hover[id] ?? (hover[id] = { value: 0, target: 0 })
          if (h.target !== 1) {
            h.target = 1
            changed = true
          }
        }
        if (!changed) return
        if (reduceMotion) {
          for (const key of Object.keys(hover)) {
            const h = hover[Number(key)]
            h.value = h.target
          }
          spotValue = id !== null ? 1 : 0
          syncOverlay()
          repaintAll()
        } else {
          kick()
        }
      }

      // the tip hides whenever the view is in motion — dragging, kinetic
      // glide after release, wheel/fit animations — and settles again at rest
      let mapMoving = false
      let lastPixel: number[] | null = null
      let hoverClearTimer = 0

      const cancelHoverClear = () => {
        if (hoverClearTimer) {
          window.clearTimeout(hoverClearTimer)
          hoverClearTimer = 0
        }
      }

      const clearHover = () => {
        cancelHoverClear()
        setHoverTargets(null)
        setTicket(null)
        setCursor('')
      }
      mapApi.current = {
        clearHover,
        cancelNav: () => {
          if (navTimer) {
            window.clearTimeout(navTimer)
            navTimer = 0
          }
        },
      }

      const showAt = (pixel: number[]) => {
        const feature = featureAt(pixel)
        const id = feature ? feature.get('id') as number : null
        if (feature && id !== null) {
          cancelHoverClear()
          setHoverTargets(id)
          const count = prefById[id]?.photos_count ?? 0
          setTicket((prev) => prev?.id === id ? prev : {
            id,
            name: (feature.get('name') as string) ?? '',
            count,
            color: rgba(baseFill(count)),
          })
          setCursor('pointer')
        } else if (!hoverClearTimer) {
          // a fast pointer skims the hairline gaps between regions, where the
          // hit-test momentarily comes up empty — only clear the hover if the
          // pointer is still off-region a beat later, so the spotlight and
          // tip don't stutter at every border crossing
          hoverClearTimer = window.setTimeout(() => {
            hoverClearTimer = 0
            clearHover()
          }, HOVER_GRACE_MS)
        }
      }

      // keep the tip anchored to the pointer even while hidden, so it
      // reappears in place without jumping
      const positionTip = (pixel: number[]) => {
        const tip = tipRef.current
        if (!tip) return
        const [px, py] = pixel
        const width = tip.offsetWidth || 160
        const height = tip.offsetHeight || 40
        const flip = px + 18 + width > targetEl.clientWidth - 12
        const tx = flip ? px - width - 16 : px + 18
        let ty = py - height - 14
        if (ty < 12) ty = py + 22
        tip.style.transform = `translate(${Math.round(tx)}px, ${Math.round(ty)}px)`
      }

      olMap.on('pointermove', (e) => {
        // no hover concept under a finger: skip tip/highlight for touch
        if ((e.originalEvent as PointerEvent).pointerType === 'touch') return
        lastPixel = e.pixel
        positionTip(e.pixel)

        if (e.dragging || mapMoving) {
          if (e.dragging) setCursor('grabbing')
          setTicket(null)
          // a missed hit-test while the map moves is transient — keep the
          // current highlight instead of flickering
          const id = featureAt(e.pixel)?.get('id') as number | undefined
          if (id !== undefined) setHoverTargets(id)
          return
        }
        showAt(e.pixel)
      })

      olMap.on('movestart', () => {
        mapMoving = true
        setTicket(null)
      })
      olMap.on('moveend', () => {
        mapMoving = false
        // the click-focus fit outlives the navigation delay — without the
        // overlay guard this would re-lift the region and re-show the tip at
        // the stale pointer pixel, ghosting through the veil
        if (lastPixel && !overlayState.current.active) showAt(lastPixel)
      })

      const viewport = olMap.getViewport()
      const onPointerLeave = () => {
        lastPixel = null
        clearHover()
      }
      viewport.addEventListener('pointerleave', onPointerLeave)

      olMap.on('click', (e) => {
        // pointer-events CSS already shields the canvas while the list is up,
        // but the shield lifts with the route — not with the fading veil — so
        // the second click of a double-click on the veil must die here
        const overlay = overlayState.current
        if (overlay.active || performance.now() - overlay.closedAt < CLOSE_GRACE_MS) return
        const feature = featureAt(e.pixel)
        if (!feature || navTimer) return
        const id = feature.get('id') as number
        if (reduceMotion) {
          navigateRef.current(`/map/prefecture/${id}`)
          return
        }
        // press the seal, lean in, then let the photo list rise on top; focus
        // on the region's main landmass only, ignoring far-flung islands
        stamp = { id, start: performance.now() }
        kick()
        const geometry = feature.getGeometry()
        if (geometry?.getType() === 'MultiPolygon') {
          view.cancelAnimations()
          view.fit(largestPart(geometry as MultiPolygon).getExtent(), {
            duration: FIT_MS,
            easing: easeOut,
            padding: [96, 96, 96, 96],
            maxZoom: (view.getZoom() ?? country.zoom[0]) + 1.3,
          })
        }
        navTimer = window.setTimeout(() => {
          // the map outlives the navigation now — a stale timer id would
          // swallow every later click
          navTimer = 0
          // the page-fade exit delays teardown past the URL change; an armed
          // click must not override wherever the user just navigated
          if (!/^\/map(\/|$)/.test(window.location.pathname)) return
          navigateRef.current(`/map/prefecture/${id}`)
        }, NAV_DELAY_MS)
      })

      const resizeObserver = new ResizeObserver(() => olMap.updateSize())
      resizeObserver.observe(targetEl)

      // ---- teardown ------------------------------------------------------

      return () => {
        disposed = true
        if (raf) cancelAnimationFrame(raf)
        if (navTimer) window.clearTimeout(navTimer)
        if (hoverClearTimer) window.clearTimeout(hoverClearTimer)
        viewport.removeEventListener('pointerleave', onPointerLeave)
        resizeObserver.disconnect()
        olMap.setTarget(undefined)
        repaint.current = null
        mapApi.current = null
      }
    }, [country, prefectures]
  )

  // when the photo list opens on top, the map lets go of its hover state and
  // drops any still-armed click navigation (the overlay may have opened via
  // browser Back — a stale timer would navigate on top of it); on close it
  // simply stays where the click focus left it
  useEffect(() => {
    const state = overlayState.current
    if (overlayActive) {
      state.active = true
      setMapPinned(true)
      mapApi.current?.cancelNav()
      mapApi.current?.clearHover()
    } else {
      if (state.active) state.closedAt = performance.now()
      state.active = false
    }
  }, [overlayActive])

  useEffect(() => {
    if (!overlayActive) return
    const onKeyDown = (e: KeyboardEvent) => {
      // dialogs and popovers prevent-default the Escapes they consume
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // the page-fade exit keeps this listener alive briefly after leaving /map
      if (!/^\/map(\/|$)/.test(window.location.pathname)) return
      navigateRef.current('/map')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [overlayActive])

  // the map's dark palette is driven by our own is-dark class (not the global
  // .dark class): the <html> class is only updated in a parent effect, so it is
  // still stale when this component resolves its palette on a theme switch
  const pageClass = `map-page${darkmode.value ? ' is-dark' : ''}${overlayActive ? ' has-overlay' : ''}${mapPinned ? ' is-pinned' : ''}`
  const loading = !country || !prefectures.length
  const shownTicket = ticket ?? lastTicket.current

  return <>
    <div className={pageClass} ref={pageRef}>
      {
        country && <>
          <div className='map-canvas' ref={mapElement}/>

          <div
            className={`pointer-events-none absolute inset-x-0 top-20 mx-auto w-full max-w-5xl pl-4 md:pl-68 transition-opacity duration-300 ${overlayActive ? 'opacity-0' : 'opacity-100'}`}>
            <Select
              items={countries}
              label={t('map.countries')}
              placeholder={t('map.select_country')}
              selectedKeys={[country.id.toString()]}
              onChange={(e) => {
                const next = countries.find((c) => c.id.toString() === e.target.value)
                if (next && next.id !== country.id) {
                  setPrefectures([])
                  setTicket(null)
                  setCountry(next)
                }
              }}
              className={`${overlayActive ? 'pointer-events-none' : 'pointer-events-auto'} w-[20rem]`}
              isDisabled={overlayActive}
            >
              {(c) => <SelectItem key={c.id}>{c.name}</SelectItem>}
            </Select>
          </div>

          <div className={`map-tip${ticket ? ' is-visible' : ''}`} ref={tipRef} aria-hidden='true'>
            <div className='map-tip-card'>
              <i className='map-tip-swatch' style={shownTicket ? { background: shownTicket.color } : undefined}/>
              <span className='map-tip-name'>{shownTicket?.name ?? ''}</span>
              <span className={`map-tip-count${(shownTicket?.count ?? 0) > 0 ? '' : ' is-zero'}`}>
                <TbPhoto size={13}/>
                {shownTicket?.count ?? 0}
              </span>
            </div>
          </div>
        </>
      }

      {
        loading &&
        <div className='map-loading'>
          <Spinner/>
        </div>
      }

      {/* the veil that turns the map into a background; clicking it goes back */}
      <div className='map-scrim' aria-hidden='true' onClick={() => navigateRef.current('/map')}/>
    </div>

    <MotionConfig reducedMotion='user'>
      <AnimatePresence onExitComplete={() => setMapPinned(false)}>
        {
          outlet &&
          <motion.div
            key='map-overlay'
            className='relative z-10 md:pl-4'
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] } }}
            exit={{ opacity: 0, pointerEvents: 'none', transition: { duration: 0.2, ease: 'easeIn' } }}
          >
            {outlet}
          </motion.div>
        }
      </AnimatePresence>
    </MotionConfig>
  </>
}

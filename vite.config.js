import { existsSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const BASE = "/crt-portfolio/"
const ROOM_MODULE = "/src/components/ThreeCRTStage.tsx"
// The first models the room loads, under public/: the sets, their table and the garage. Keep them in step with src/three.
const ROOM_MODELS = [
  "models/tv-main/tv-main.glb", "models/tv-profile/tv-profile.glb", "models/tv-contact/tv-contact.glb",
  "models/console-table/console-table.glb", "models/garage/garage.glb",
]
const ROOM_MARK = /<!-- room-preload.*?-->/

/** A chunk's file and every file it imports up front. */
function withImports(bundle, fileName, found = new Set()) {
  const chunk = bundle[fileName]
  if (chunk?.type !== "chunk" || found.has(fileName)) return found
  found.add(fileName)
  chunk.imports.forEach((name) => withImports(bundle, name, found))
  return found
}

/**
 * Runs in the page, so it is plain old JavaScript. Only the front page opens on the room: a link
 * to any other page downloads none of this early. Everything is low priority, behind the photo,
 * the fonts and the app itself, and the models wait until the first of the room's scripts is in.
 */
function startRoom(scripts, styles, models) {
  if (!/^(#\/?)?$/.test(location.hash)) return
  function preload(href, as) {
    var link = document.createElement("link")
    link.rel = as ? "preload" : "modulepreload"
    if (as) link.as = as
    link.crossOrigin = ""
    link.fetchPriority = "low"
    link.href = href
    document.head.appendChild(link)
    return link
  }
  function startModels() {
    models.splice(0).forEach(function (href) { preload(href, "fetch") })
  }
  styles.forEach(function (href) { preload(href, "style") })
  scripts.forEach(function (href) { preload(href).onload = startModels })
}

/** Writes the lazy 3D chunks into index.html, so they download beside the app and not after it. */
function preloadRoom() {
  return {
    name: "preload-room",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle, chunk: entry }) {
        const room = Object.values(bundle ?? {}).find((file) => file.type === "chunk" && file.facadeModuleId?.endsWith(ROOM_MODULE))
        if (!room || !entry || !ROOM_MARK.test(html)) throw new Error("preload-room: no room chunk, entry chunk or room-preload mark in index.html")
        const missing = ROOM_MODELS.filter((path) => !existsSync(new URL(`./public/${path}`, import.meta.url)))
        if (missing.length > 0) throw new Error(`preload-room: ROOM_MODELS lists missing files: ${missing.join(", ")}`)

        const loaded = withImports(bundle, entry.fileName)
        const scripts = [...withImports(bundle, room.fileName)].filter((name) => !loaded.has(name))
        const styles = new Set(scripts.flatMap((name) => [...(bundle[name].viteMetadata?.importedCss ?? [])]))
        const lists = [scripts, [...styles], ROOM_MODELS].map((names) => JSON.stringify([...names].map((name) => BASE + name)))
        return html.replace(ROOM_MARK, () => `<script>(${startRoom})(${lists.join(", ")})</script>`)
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), preloadRoom()],
  base: BASE,
  test: {
    environment: "jsdom",
    globals: true,
  },
})

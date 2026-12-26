import fs from 'node:fs'
import path from 'node:path'

// Recordings too heavy for a shared copy, and the short clip that stands in for each.
const LIGHTER = {
  'projects/heros-quest/gameplay.mp4': 'heros-quest',
  'projects/physics-grab/demo.webm': 'physics-grab',
  'projects/dont_get_caught_demo.mp4': 'dont-get-caught',
  'projects/grow-your-plant-demo.mp4': 'grow-your-plant',
  'projects/btb-tour-v2.webm': 'btb-creative-vision',
  'projects/luis-rosa-tour.webm': 'luis-rosa',
  'videos/maze-generator-demo.mp4': 'maze-generator',
  'videos/zombies-game-demo.mp4': 'zombies-game',
  'videos/project-manager-pro-demo.mp4': 'project-manager-pro',
}

/**
 * Prototype only. `vite build --base=./` makes a copy that runs from any folder: site paths become
 * relative and the heavy recordings are left out. Any other base leaves the build alone.
 */
export default function portableBuild() {
  let outDir = ''
  let portable = false
  return {
    name: 'portable-build',
    enforce: 'pre',
    apply: 'build',
    configResolved(config) {
      portable = config.base === './'
      outDir = path.resolve(config.root, config.build.outDir)
    },
    transform(code, id) {
      if (!portable || !/[\\/]src[\\/].*\.tsx?$/.test(id) || !/["'`]\/crt-portfolio\//.test(code)) return null
      let next = code
      for (const [heavy, clip] of Object.entries(LIGHTER)) next = next.replaceAll(`/crt-portfolio/${heavy}`, `/crt-portfolio/projects/full/${clip}.mp4`)
      return { code: next.replace(/(["'`])\/crt-portfolio\//g, '$1./'), map: null }
    },
    // After Vite's own pass, which would otherwise try to bundle the relative pictures.
    transformIndexHtml: {
      order: 'post',
      handler: (html) => (portable ? html.replace(/="\/crt-portfolio\//g, '="./') : html),
    },
    closeBundle() {
      if (!portable) return
      for (const heavy of Object.keys(LIGHTER)) fs.rmSync(path.join(outDir, heavy), { force: true })
    },
  }
}

/** Jump links glide, except for people who ask for less motion. CSS can't switch off a scripted glide. */
export function scrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

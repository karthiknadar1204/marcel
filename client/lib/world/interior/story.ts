import type { Furniture, Studio } from "../types"
import { categoryName, domain } from "../weekly"

export const screenLimit = 3

type Slide = { title: string; text: string }

export function studioStory(studio: Studio) {
  const guide = studio.guide
  const category = categoryName(studio.category)
  const host = domain(studio.url)
  const maker = guide?.maker?.trim()
  const tags = guide?.tags?.filter(Boolean).join("   ·   ")
  const update = guide?.update?.trim()
  const pitch = studio.description.trim() || update || guide?.canHelp?.trim() || host
  const slides: Slide[] = []
  if (update && pitch !== update) slides.push({ title: "Latest update", text: update })
  if (guide?.lookingFor) slides.push({ title: "Looking for", text: guide.lookingFor })
  if (guide?.canHelp && pitch !== guide.canHelp) slides.push({ title: "I can help with", text: guide.canHelp })
  if (maker) slides.push({ title: "Made by", text: maker })
  if (tags) slides.push({ title: "Topics", text: tags })
  slides.push(
    { title: "Website", text: host },
    { title: category, text: pitch },
    { title: "Studio " + (studio.slot + 1), text: studio.name },
  )
  return {
    maker, host, pitch, category, tags,
    footer: update && pitch !== update ? "Latest   " + update : host,
    slides,
  }
}

export function screenSlides(story: ReturnType<typeof studioStory>, items: Furniture[]) {
  let index = 0
  return items.filter(item => item.kind === "screen" && !item.image).slice(0, screenLimit).map(item => {
    if (item.note || item.url) {
      return {
        title: item.url ? domain(item.url) : "On display",
        text: item.note || item.url!,
      }
    }
    return story.slides[index++]
  })
}

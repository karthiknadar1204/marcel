import { Color } from "three"

export const ink = "#273a41"
export const oak = "#c98354"
export const walnut = "#865040"
export const brass = "#e8ac55"
export const linen = "#fff2d6"
export const sage = "#78ac7c"
export const blue = "#3a737b"

export function blend(color: string, target: string, t: number) {
  return "#" + new Color(color).lerp(new Color(target), t).getHexString()
}

// Keep a low lip on the shorter bodies and a raised wing on the track coupes and rally car.
export function raceSpoiler(variant: string): "lip" | "wing" {
  return ["hatch", "coupe", "supercar", "rally", "tuner"].includes(variant) ? "wing" : "lip";
}

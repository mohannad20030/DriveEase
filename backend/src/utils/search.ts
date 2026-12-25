export function toSearchPattern(text: string): string {
  const escapedText = text.replace(/[\\%_]/g, (character) => `\\${character}`)
  return `%${escapedText}%`
}

// Prepares the search text for SQL, so it finds the words anywhere in the text.
export function toSearchPattern(text: string): string {
  const escapedText = text.replace(/[\\%_]/g, (character) => `\\${character}`)
  return `%${escapedText}%`
}

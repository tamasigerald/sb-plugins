/** An ID, as a number or as an item that has nothing else. */
const ID = String.raw`(?:\d+|\{\n\s+"id": \d+\n\s+\})`

/** No text has a new line in JSON, so what is found is never a part of one. */
const LIST_OF_IDS = new RegExp(
  String.raw`\[\n\s+${ID}(?:,\n\s+${ID})*\n\s+\]`,
  'g',
)

/** The data of a plugin as the READMEs write it: each list of IDs in one line. */
export const writeData = (value: unknown) =>
  JSON.stringify(value, null, 2).replace(LIST_OF_IDS, (list) =>
    list.replace(/\s+/g, ' ').replace(/^\[ | \]$/g, (end) => end.trim()),
  )

export type Kind = 'indent' | 'key' | 'string' | 'other'

/** A line of the JSON, in parts. Together they are the line, with its end. */
export type Line = {
  /** How many letters its indent has, which each row of a long line keeps. */
  indent: number
  /** What has no kind is a bracket, a comma or a space. */
  parts: { text: string; kind?: Kind }[]
}

/** A text of JSON, which is a key before a colon, or a number, true, false or null. */
const VALUE = /("(?:[^"\\]|\\.)*")(?=(:)?)|-?\d[\d.eE+-]*|true|false|null/g

const lineOf = (line: string): Line => {
  const indent = line.search(/\S/)
  const parts: Line['parts'] = [{ text: line.slice(0, indent), kind: 'indent' }]
  let end = indent
  for (const { 0: text, 1: quoted, 2: colon, index } of line.matchAll(VALUE)) {
    if (index > end) parts.push({ text: line.slice(end, index) })
    const kind = !quoted ? 'other' : colon ? 'key' : 'string'
    parts.push({ text, kind })
    end = index + text.length
  }
  parts.push({ text: line.slice(end) })
  return { indent, parts }
}

/** The same text, with what the page needs to colour it and to wrap it. */
export const linesOf = (data: string): Line[] =>
  data.split(/(?<=\n)/).map(lineOf)

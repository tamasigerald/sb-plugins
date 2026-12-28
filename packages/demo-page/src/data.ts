/** An ID, as a number or as an item that has nothing else. */
const ID = String.raw`(?:\d+|\{\n\s+"id": \d+\n\s+\})`

/** No text has a new line in JSON, so what is found is never a part of one. */
const LIST_OF_IDS = new RegExp(
  String.raw`\[\n\s+${ID}(?:,\n\s+${ID})*\n\s+\]`,
  'g',
)

/** The data of a plugin as the READMEs write it: each list of IDs in one line. */
export const writeData = (value: unknown) =>
  (JSON.stringify(value, null, 2) ?? '').replace(LIST_OF_IDS, (list) =>
    list.replace(/\s+/g, ' ').replace(/^\[ | \]$/g, (end) => end.trim()),
  )

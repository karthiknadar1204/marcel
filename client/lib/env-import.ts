export const variableName = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function parseEnv(source: string): Map<string, string> {
  const lines = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const variables = new Map<string, string>();
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trimStart();
    if (!line || line.startsWith("#")) continue;
    const start = index + 1;
    const assignment = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!assignment) throw new Error(`Line ${start} needs a variable name followed by =.`);
    const [, key, raw] = assignment;
    const quote = raw[0];
    if (quote !== '"' && quote !== "'" && quote !== "`") {
      variables.set(key, raw.split("#", 1)[0].trim());
      continue;
    }

    let value = "";
    let part = raw.slice(1);
    while (true) {
      const end = quote === '"' ? /^(?:[^"\\]|\\.)*"/.exec(part) : null;
      const close = quote === '"' ? (end ? end[0].length - 1 : -1) : part.indexOf(quote);
      if (close >= 0) {
        if (!/^\s*(?:#.*)?$/.test(part.slice(close + 1))) throw new Error(`Unexpected text after the value on line ${index + 1}.`);
        value += part.slice(0, close);
        break;
      }
      if (++index >= lines.length) throw new Error(`Close the quoted value that starts on line ${start}.`);
      value += part + "\n";
      part = lines[index];
    }
    variables.set(key, quote === '"' ? value.replace(/\\([nr"\\])/g, (_, ch: string) => ch === "n" ? "\n" : ch === "r" ? "\r" : ch) : value);
  }
  if (!variables.size) throw new Error("Add at least one KEY=value pair to import.");
  return variables;
}

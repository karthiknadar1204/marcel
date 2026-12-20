import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const schema = JSON.parse(execFileSync("marcel", ["schema"], { encoding: "utf8" }));
if (schema.schemaVersion !== 1) throw new Error("Unsupported Marcel CLI schema");

function option({ flags, description, required, choices, default: value, negated, repeatable }) {
  const notes = [description, required && "Required", repeatable && "Repeatable",
    choices && `Choices: ${choices.join(", ")}`, !negated && value !== undefined && `Default: ${value}`];
  return { flags, description: notes.filter(Boolean).join(". ") };
}

const commands = schema.commands.map(command => {
  const args = command.arguments.map(({ name, required, variadic }) => {
    const label = name + (variadic ? "..." : "");
    return required ? `<${label}>` : `[${label}]`;
  });
  const options = command.options.map(option);
  const usage = ["marcel", command.path, ...args, ...command.options.filter(o => o.required).map(o => o.flags)];
  return { path: command.path, description: command.description, usage: usage.join(" "),
    aliases: command.aliases, options };
});

const reference = { version: schema.version, globalOptions: schema.globalOptions.map(option), commands };
writeFileSync(new URL("../lib/docs/commands.json", import.meta.url), JSON.stringify(reference, null, 2) + "\n");

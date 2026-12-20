import Link from "next/link";
import { IconChevronRight } from "@tabler/icons-react";
import { Snippet } from "@/components/docs/snippet";
import schema from "./commands.json";
import { examples, exampleNote } from "./examples";
import type { Guide, Section } from "./guide";

type Command = (typeof schema.commands)[number];
const groups = [
  { id: "access", title: "Accounts and access", roots: ["login", "logout", "whoami", "switch", "doctor", "tokens"], guide: "projects" },
  { id: "projects", title: "Projects", roots: ["project", "projects", "link"], guide: "projects" },
  { id: "builds", title: "Deployments", roots: ["deploy", "redeploy", "inspect", "cancel", "deployments"], guide: "deployments" },
  { id: "production", title: "Production", roots: ["production", "promote", "rollback", "resume"], guide: "production" },
  { id: "variables", title: "Environment variables", roots: ["env"], guide: "environment-variables" },
  { id: "domains", title: "Domains", roots: ["domains"], guide: "domains" },
  { id: "monitoring", title: "Logs, traces, and metrics", roots: ["logs", "traces", "metrics"], guide: "observability" },
  { id: "analytics", title: "Analytics", roots: ["analytics"], guide: "analytics" },
  { id: "agents", title: "Agents and automation", roots: ["schema", "skill"], guide: "agents" },
];

export const version = schema.version;
const slug = (command: Command) => "commands/" + command.path.replaceAll(" ", "/");

function CommandList({ items }: { items: Command[] }) {
  return <div className="docs-command-list">
    {items.map(item => <Link key={item.path} href={`/docs/${slug(item)}`} prefetch={false}>
      <span><code>marcel {item.path}</code><span>{item.description}</span></span>
      <IconChevronRight size={16} aria-hidden />
    </Link>)}
  </div>;
}

function Flags({ options }: { options: Command["options"] }) {
  return <dl className="docs-options">
    {options.map(option => <div key={option.flags}>
      <dt><code>{option.flags}</code></dt>
      <dd>{option.description}</dd>
    </div>)}
  </dl>;
}

export const reference: Guide = {
  slug: "commands", title: "Command reference", label: "Command reference",
  description: `Browse the commands in Marcel CLI ${version}. Select a command for its syntax and available flags.`,
  sections: groups.map(({ id, title, roots }) => ({
    id, title, body: <CommandList items={schema.commands.filter(command => roots.includes(command.path.split(" ")[0]))} />,
  })),
};

export const commands: Guide[] = schema.commands.map(command => {
  const root = command.path.split(" ")[0];
  const group = groups.find(item => item.roots.includes(root));
  if (!group) throw new Error(`Missing reference group for ${command.path}`);
  const title = "marcel " + command.path;
  const children = schema.commands.filter(c => c.path.startsWith(command.path + " "));
  const related = root === "tokens" || root === "schema" ? "automation" : group.guide;
  const example = examples[command.path];
  const sections: Section[] = [{
    id: "usage", title: "Usage",
    body: <>
      <pre className="docs-usage"><code>{command.usage}{children.length && !example ? " <command>" : ""}{command.options.length ? " [options]" : ""}</code></pre>
      {command.aliases.map(alias => <p key={alias}>Alias <code>marcel {command.path.split(" ").slice(0, -1).concat(alias).join(" ")}</code></p>)}
      <p>Angle brackets mark required values. Square brackets mark optional arguments. Run <code>{title} --help</code> to check your installed version.</p>
      <Link href={`/docs/${related}`}>Read the guide</Link>
    </>,
  }];
  if (example) {
    const note = exampleNote(example);
    sections.push({
      id: "example", title: "Example",
      body: <>
        {note && <p>{note}</p>}
        <Snippet>{example}</Snippet>
      </>,
    });
  }
  if (children.length) sections.push({ id: "commands", title: "Subcommands", body: <CommandList items={children} /> });
  if (command.options.length) sections.push({ id: "options", title: "Options", body: <Flags options={command.options} /> });
  sections.push({ id: "global", title: "Global options", body: <Flags options={schema.globalOptions} /> });
  return { slug: slug(command), title, label: title, description: command.description, sections };
});

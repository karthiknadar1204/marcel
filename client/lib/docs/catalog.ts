import { automation, troubleshooting } from "./automation";
import { gettingStarted } from "./getting-started";
import { operations } from "./operations";
import { commands, reference } from "./reference";
import { releases } from "./releases";

export const groups = [
  { name: "Getting started", guides: gettingStarted },
  { name: "Deploy & manage", guides: [...releases, operations[0]] },
  { name: "Monitor", guides: operations.slice(1) },
  { name: "Reference", guides: [reference, automation, troubleshooting] },
];
export const guides = groups.flatMap(group => group.guides);
export const pages = [...guides, ...commands];

export function docsUrl(slug: string) {
  return slug ? "/docs/" + slug : "/docs";
}

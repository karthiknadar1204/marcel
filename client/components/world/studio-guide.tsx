import { useState } from "react";
import { IconChevronDown } from "@tabler/icons-react";
import { guideAnswers } from "@/lib/world/discovery";
import type { Studio, StudioGuide } from "@/lib/world/types";

const fields = [
  ["maker", "Made by", "Your public name or team", 48],
  ["update", "What’s new", "A recent launch or update", 160],
  ["lookingFor", "Looking for", "Feedback, a designer, early users…", 120],
  ["canHelp", "I can help with", "What you can offer other builders", 120],
] as const;

export function GuideFields({ value, change }: { value: StudioGuide; change: (next: StudioGuide) => void }) {
  return (
    <details className="mw-guide-editor">
      <summary>Builder profile and tags <small>Optional</small></summary>
      <p>Only the fields you fill in will appear on the public project page.</p>
      {fields.map(([key, title, placeholder, limit]) => (
        <label key={key}>{title}
          <input value={value[key] ?? ""} placeholder={placeholder} maxLength={limit}
            onChange={event => change({ ...value, [key]: event.target.value })}/>
        </label>
      ))}
      <label>Tags
        <input placeholder="Design, iOS, productivity" maxLength={124}
          value={value.tags?.join(",") ?? ""}
          onChange={event => change({ ...value, tags: event.target.value.split(",") })} />
        <small>Up to five tags, separated by commas</small>
      </label>
    </details>
  );
}

export function publicGuide(value: StudioGuide) {
  const guide: StudioGuide = {};
  for (const [key] of fields) {
    const text = value[key]?.trim().replace(/\s+/g, " ");
    if (text) guide[key] = text;
  }
  const tags = [...new Set(value.tags?.map(tag => tag.trim()).filter(Boolean))];
  if (tags.length > 5 || tags.some(tag => tag.length > 24)) throw new Error("Use up to five tags of 24 characters each.");
  if (tags.length) guide.tags = tags;
  return Object.keys(guide).length ? guide : null;
}

export function Guide({ value }: { value?: StudioGuide | null }) {
  if (!value) return null;
  return <div className="mw-guide">
    <dl>{fields.map(([key, label]) => value[key] && (
      <div key={key}><dt>{label}</dt><dd>{value[key]}</dd></div>
    ))}</dl>
    {value.tags?.length ? <div className="mw-tags">{value.tags.map(tag => <span key={tag}>{tag}</span>)}</div> : null}
  </div>;
}

export function ProjectGuide({ studio }: { studio: Studio }) {
  const { guide } = studio;
  const [active, setActive] = useState(0);
  const answers = guideAnswers(studio).filter(item => item.answer !== guide?.maker && item.answer !== studio.description);
  const showProfile = guide?.maker || guide?.tags?.length;
  if (!showProfile && !answers.length) return null;

  return <div className="mw-guide mw-project-guide">
    {showProfile && <div className="mw-project-maker">
      {guide?.maker && <><small>Made by</small><strong>{guide.maker}</strong></>}
      {guide?.tags?.length ? <div className="mw-tags">{guide.tags.map(tag => <span key={tag}>{tag}</span>)}</div> : null}
    </div>}
    {!!answers.length && <div className="mw-project-answers">
      {answers.map(({ question, answer }, i) => <div key={question}>
        <button aria-expanded={i === active} onClick={() => setActive(i === active ? -1 : i)}>
          {question} <IconChevronDown size={15}/>
        </button>
        {i === active && <p>{answer}</p>}
      </div>)}
    </div>}
  </div>;
}

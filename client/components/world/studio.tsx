import { PlotPicker } from "./plots";
import { useState } from "react";
import {
  IconArrowUpRight,
  IconBookmark,
  IconBookmarkFilled,
  IconCopy,
  IconFlag,
  IconRosetteDiscountCheckFilled,
} from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import { openSocialAuth } from "@/lib/social-auth";
import { cleanUrl, directory, isPick, isPreview, record, request, updateStudio } from "@/lib/world/directory";
import { localProgress, persist } from "@/lib/world/progress";
import type { Studio } from "@/lib/world/types";

async function prepareBanner(file: File) {
  if (!["image/jpeg", "image/webp", "image/png"].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw new Error("Choose a JPEG, PNG or WebP under 8 MB.");
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 420;
  canvas.height = 230;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not read this image.");
  const ratio = Math.max(420 / image.width, 230 / image.height);
  const w = ratio * image.width,
    h = ratio * image.height;
  ctx.drawImage(image, (420 - w) / 2, (230 - h) / 2, w, h);
  image.close();
  for (const q of [0.82, 0.65, 0.45, 0.27]) {
    const jpeg = canvas.toDataURL("image/jpeg", q);
    if (jpeg.length < 49152) return jpeg;
  }
  throw new Error("Try a simpler image.");
}

function failure(error: unknown) {
  return error instanceof Error ? error.message : "Unable to save. Please try again.";
}

function previewColor(raw: string) {
  let hash = 0;
  for (const c of raw) hash = (hash * 31 + c.charCodeAt(0)) | 0;
  return ["#286abc", "#22776a", "#b55441", "#9652b9", "#32688a", "#dc7c35"][Math.abs(hash) % 6];
}

function forgetGuestDraft() {
  const guest = localProgress("guest");
  if (guest) persist("guest", { ...guest, draft: null });
}

export function StudioForm({ w }: { w: WorldState }) {
  const existing = w.studios.find((s) => s.slug === w.selected && s.mine && !isPreview(s));
  const available =
    w.me?.projects.filter((project) => !w.studios.some((s) => !isPreview(s) && s.projectId === project.id)) ?? [];
  const [projectId, setProjectId] = useState(available.find((p) => "preview:" + p.id === w.selected)?.id ?? "");
  const draft = existing ?? (projectId ? null : w.progress.draft);
  const project = available.find((p) => p.id === projectId);
  const [slot, setSlot] = useState<number | null>(existing?.slot ?? w.plot ?? draft?.slot ?? null);
  const [raw, setRaw] = useState(draft?.url ?? "");
  const [name, setName] = useState(draft?.name ?? "");
  const [category, setCategory] = useState(draft?.category ?? "App");
  const [description, setDescription] = useState(draft?.description ?? "");
  const [accent, setAccent] = useState(draft?.color ?? "");
  const [banner, setBanner] = useState(draft?.banner ?? "");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const url = project?.url ?? raw;
  const color = accent || previewColor(url);
  const title =
    name.trim() ||
    project?.name ||
    url
      .replace(/^https?:\/\/(www\.)?/, "")
      .split(/[/?#]/)[0]
      .slice(0, 60);
  async function upload(file: File) {
    setBusy(true);
    try {
      setBanner(await prepareBanner(file));
      setStatus("");
    } catch (error) {
      setStatus(failure(error));
    } finally {
      setBusy(false);
    }
  }
  async function save(publish: boolean) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    const look = { name: title.trim(), color, category, description: description.trim().replace(/\s+/g, " ") };
    try {
      if (!look.name) throw new Error("Enter a project link or select a project.");
      const address = cleanUrl(url);
      if (!publish) {
        const preview: Studio = {
          ...look,
          url: address,
          slot: slot ?? 0,
          furniture: draft?.furniture,
          slug: "private-draft",
          visits: 0,
          clicks: 0,
          mine: true,
          verified: false,
          hosted: false,
          projectId: null,
          banner,
        };
        const placed = directory(
          w.studios.filter((s) => s.slug !== preview.slug && !isPick(s)),
          preview,
        ).find((s) => s.slug === preview.slug);
        if (placed) w.visit(placed);
        w.patch({ draft: placed ?? preview });
        w.toast("Private preview saved · Walk inside to decorate");
        return;
      }
      const design = {
        ...look,
        ...(slot !== null && slot !== existing?.slot && { slot }),
        ...(!existing && draft?.furniture && { furniture: draft.furniture }),
        ...(banner !== existing?.banner && { banner }),
      };
      const studio = existing
        ? await updateStudio("/" + existing.slug, "PATCH", design)
        : await updateStudio("", "POST", {
            ...design,
            ...(project ? { projectId: project.id } : { url: address }),
          });
      if (!existing && !project) {
        w.patch({ draft: null });
        forgetGuestDraft();
      }
      await w.refresh();
      w.visit(studio);
      w.toast(existing ? "Studio updated" : "Your studio is live");
    } catch (error) {
      await w.refresh();
      setStatus(failure(error));
    } finally {
      setBusy(false);
    }
  }
  function discard() {
    w.patch({ draft: null });
    if (!w.me) forgetGuestDraft();
    w.close();
  }
  return (
    <form
      className="mw-stack mw-studio-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save(!!w.me);
      }}
    >
      {!existing && available.length > 0 && (
        <label>
          Project source
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setName("");
            }}
          >
            <option value="">Website link</option>
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {!project && !existing ? (
        <label>
          Project link
          <input
            placeholder="yourproject.com"
            autoComplete="url"
            inputMode="url"
            value={raw}
            required
            maxLength={1024}
            onChange={(e) => setRaw(e.target.value)}
          />
        </label>
      ) : (
        <p>{url}</p>
      )}
      <div className="mw-sign" style={{ backgroundColor: color }}>
        {banner && <span style={{ backgroundImage: "url(" + JSON.stringify(banner) + ")" }} />}
        <strong>{title || "Your project"}</strong>
      </div>
      <PlotPicker
        studios={w.studios}
        slot={slot}
        select={setSlot}
        original={existing ?? w.studios.find((s) => s.projectId === projectId)}
      />
      <label>
        Studio name
        <input
          value={name}
          placeholder={title || "Use website name"}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Description
        <input
          maxLength={200}
          placeholder="What did you build?"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <div className="mw-line">
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {["App", "Developer tools", "Open source", "Design", "Portfolio", "AI", "Game", "Other"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Sign colour
          <input type="color" value={color} onChange={(e) => setAccent(e.target.value)} />
        </label>
      </div>
      <label className="mw-secondary">
        {banner ? "Change artwork" : "Upload artwork"}
        <input
          type="file"
          className="sr-only"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            if (e.target.files?.[0]) void upload(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </label>
      {banner && (
        <button type="button" onClick={() => setBanner("")}>
          Remove artwork
        </button>
      )}
      {status && <p role="alert">{status}</p>}
      {w.me && !existing && !project && (
        <button type="button" className="mw-secondary" onClick={() => save(false)} disabled={busy}>
          Preview in world
        </button>
      )}
      {w.me ? (
        <p>Visitors can see your project details, artwork and production link.</p>
      ) : (
        <p>Preview privately, then sign in to publish your studio to the city.</p>
      )}
      <button className="mw-primary" disabled={busy}>
        {busy ? "Saving…" : existing ? "Save changes" : w.me ? "Publish studio" : "Preview in world"}
      </button>
      {w.progress.draft && !existing && !project && (
        <button type="button" onClick={discard}>
          Discard draft
        </button>
      )}
    </form>
  );
}

export function SaveProject({ w, studio: s }: { w: WorldState; studio: Studio }) {
  const saved = w.progress.saved.includes(s.slug);
  function save() {
    if (!saved && w.progress.saved.length >= 512) {
      w.toast("Remove a saved project to make room for another.");
      return;
    }
    w.patch({ saved: saved ? w.progress.saved.filter((x) => x !== s.slug) : [...w.progress.saved, s.slug] });
  }
  return (
    <button className="mw-icon" aria-label={saved ? "Unsave project" : "Save project"} onClick={save}>
      {saved ? <IconBookmarkFilled /> : <IconBookmark />}
    </button>
  );
}

export function StudioDetails({ w }: { w: WorldState }) {
  const studio = w.studios.find((s) => s.slug === w.selected);
  const [status, setStatus] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!studio) return <p>This studio is no longer available.</p>;
  const s = studio;
  const draft = isPreview(s);
  const path = "/studios/" + s.slug;
  async function action(task: () => Promise<void>) {
    setBusy(true);
    setStatus("");
    try {
      await task();
    } catch (error) {
      setStatus(failure(error));
    } finally {
      setBusy(false);
    }
  }
  async function signIn() {
    sessionStorage.setItem("marcel:world:publish", "yes");
    await openSocialAuth("google", "/world", "/world");
  }
  async function verify() {
    await updateStudio("/" + s.slug + "/verify", "PUT", {});
    await w.refresh();
    setStatus("Domain verified");
  }
  async function remove() {
    await request(path, "DELETE", {});
    await w.refresh();
    w.patch({ saved: w.progress.saved.filter((x) => x !== s.slug) });
    w.close();
    w.toast("Studio removed");
  }
  return (
    <div className="mw-stack">
      <div className="mw-sign" style={{ backgroundColor: s.color }}>
        {s.banner && <span style={{ backgroundImage: "url(" + JSON.stringify(s.banner) + ")" }} />}
        <strong>{s.name}</strong>
      </div>
      <div className="mw-line">
        {s.verified && <IconRosetteDiscountCheckFilled size={19} color="#087a67" />}
        <b>{s.category}</b> · {new URL(s.url).hostname}
      </div>
      {s.description && <p>{s.description}</p>}
      {!draft && !isPick(s) && (
        <p>
          {s.visits} studio {s.visits === 1 ? "visitor" : "visitors"} · {s.clicks} website{" "}
          {s.clicks === 1 ? "click" : "clicks"} · {s.verified ? "Verified" : "Community link"}
        </p>
      )}
      {!w.failed && (
        <div className="mw-line">
          {w.hud.pose.room !== s.slug && (!draft || !s.hosted) && (
            <button className="mw-primary" onClick={() => w.enter(s)}>
              Enter studio
            </button>
          )}
          <button className="mw-secondary" onClick={() => w.visit(s)}>
            {w.hud.pose.room === s.slug ? "Leave studio" : "Go to studio"}
          </button>
        </div>
      )}
      <div className="mw-line">
        <a
          className="mw-secondary"
          href={s.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void record(s, w.visitor, "click").catch(() => {})}
        >
          Visit website <IconArrowUpRight size={16} />
        </a>
        {!draft && (
          <>
            <SaveProject w={w} studio={s} />
            <button
              className="mw-icon"
              aria-label="Copy studio link"
              onClick={() =>
                action(async () => {
                  await navigator.clipboard.writeText(location.origin + "/world/" + s.slug);
                  setStatus("Link copied");
                })
              }
            >
              <IconCopy />
            </button>
            {!s.mine && !isPick(s) && (
              <button
                className="mw-icon"
                aria-label="Report project"
                onClick={() =>
                  action(async () => {
                    await record(s, w.visitor, "report");
                    setStatus("Project reported");
                  })
                }
              >
                <IconFlag />
              </button>
            )}
          </>
        )}
      </div>
      {draft && s.hosted && (
        <p>Only you can see this production project here. Publish a studio to let others visit.</p>
      )}
      {draft && !w.me && (
        <button className="mw-primary" disabled={busy} onClick={() => action(signIn)}>
          Sign in to publish
        </button>
      )}
      {s.mine && (
        <button className="mw-secondary" onClick={() => w.editStudio(s)}>
          {draft && s.hosted ? "Set up studio" : draft ? "Edit preview" : "Edit studio"}
        </button>
      )}
      {s.mine && s.ownership && (
        <details>
          <summary>Verify your domain</summary>
          <p>Add a TXT record in your domain’s DNS settings.</p>
          <small>Name</small>
          <code>{s.ownership.name}</code>
          <small>Value</small>
          <code>{s.ownership.value}</code>
          <button className="mw-secondary" disabled={busy} onClick={() => action(verify)}>
            Check verification
          </button>
        </details>
      )}
      {s.mine &&
        !draft &&
        (confirm ? (
          <div className="mw-line">
            <button className="mw-secondary" disabled={busy} onClick={() => action(remove)}>
              Confirm removal
            </button>
            <button onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        ) : (
          <button className="mw-danger" onClick={() => setConfirm(true)}>
            Remove studio
          </button>
        ))}
      {status && <p role="status">{status}</p>}
      <button onClick={() => w.setPanel("map")}>Back to map</button>
    </div>
  );
}

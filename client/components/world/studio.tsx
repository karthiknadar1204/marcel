import { Guide, GuideFields, publicGuide } from "./studio-guide";
import { NeighbourhoodPicker } from "./neighbourhood-picker";
import { Upvote } from "./competition";
import {
  areaForSlot,
  capacity,
  categoryName,
  domain,
  freeSlot,
  categories,
  type Category,
} from "@/lib/world/weekly";
import { studioLogo, studioColor, artworkColor, siteArtwork } from "@/lib/world/identity";
import { projectDesign } from "@/lib/world/interior/design";
import { FurnitureNotes } from "./furniture-notes";
import { useState } from "react";
import { IconArrowUpRight, IconBookmark, IconBookmarkFilled, IconCopy, IconFlag } from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";

import {
  cleanUrl,
  directory,
  isPick,
  isPreview,
  isPreviewSlug,
  record,
  request,
  updateStudio,
} from "@/lib/world/directory";
import { localProgress, persist } from "@/lib/world/progress";
import type { Studio, StudioGuide } from "@/lib/world/types";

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
    if (jpeg.length < 49152) return { jpeg, color: artworkColor(ctx.getImageData(0, 0, 420, 230).data) };
  }
  throw new Error("Try a simpler image.");
}

function failure(error: unknown) {
  return error instanceof Error ? error.message : "Unable to save. Please try again.";
}

function forgetGuestDraft() {
  const guest = localProgress("guest");
  if (guest) persist("guest", { ...guest, draft: null });
}

export function StudioForm({ w }: { w: WorldState }) {
  const existing = w.studios.find((s) => s.slug === w.selected && s.mine && !isPreview(s));
  const available =
    w.me?.projects.filter(
      (project) =>
        ![...w.studios, ...(w.inactive ?? [])].some((s) => !isPreview(s) && s.projectId === project.id),
    ) ?? [];
  const [projectId, setProjectId] = useState(
    available.find((p) => "preview:" + p.id === w.selected)?.id ?? "",
  );
  const draft = existing ?? (projectId ? null : w.progress.draft);
  const project = available.find((p) => p.id === projectId);
  const full = w.rankings.length >= capacity;
  const canPublish = !!w.week;
  const initialCategory = w.plot !== null ? areaForSlot(w.plot)?.id : undefined;
  const [raw, setRaw] = useState(draft?.url ?? "");
  const [name, setName] = useState(draft?.name ?? "");
  const [category, setCategory] = useState<Category>(
    initialCategory ?? categories.find((id) => id === draft?.category) ?? "saas",
  );
  const [description, setDescription] = useState(draft?.description ?? "");
  const [guide, setGuide] = useState<StudioGuide>(draft?.guide ?? {});
  const [accent, setAccent] = useState(draft?.color ?? "");
  const [banner, setBanner] = useState(draft?.banner ?? "");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const url = project?.url ?? raw;
  const color = accent || studioColor(url);
  const mark = studioLogo({ url, banner });
  const [useIcon, setUseIcon] = useState(!draft);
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
      const art = await prepareBanner(file);
      setBanner(art.jpeg);
      if (!accent && art.color) setAccent(art.color);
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
    try {
      const look = {
        guide: publicGuide(guide),
        name: title.trim(),
        color,
        category,
        description: description.trim().replace(/\s+/g, " "),
      };
      if (!look.name) throw new Error("Enter a project link or select a project.");
      const address = cleanUrl(url);
      if (!existing && w.rankings.some((s) => domain(s.url) === domain(address)))
        throw new Error("This domain already has a studio this week.");
      const art =
        !existing && !banner && useIcon ? await siteArtwork(address).catch(() => undefined) : undefined;
      if (!accent && art?.color) look.color = art.color;
      const artwork = art?.banner ?? banner;
      const furniture = draft?.furniture ?? projectDesign({ ...look, url: address }).pieces;
      if (!publish) {
        const used = new Set(
          w.studios.filter((s) => !isPick(s) && s.slug !== "private-draft").map((s) => s.slot),
        );
        const slot = freeSlot(
          used,
          category,
          initialCategory === category ? (w.plot ?? undefined) : undefined,
        );
        if (slot === undefined)
          throw new Error("All preview plots are occupied. You can still join the queue.");
        const preview: Studio = {
          ...look,
          url: address,
          slot,
          furniture,
          slug: "private-draft",
          visits: 0,
          clicks: 0,
          mine: true,
          verified: false,
          hosted: false,
          projectId: null,
          banner: artwork,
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
        ...(!existing && { furniture }),
        ...(artwork !== existing?.banner && { banner: artwork }),
      };
      const studio = existing
        ? await updateStudio("/" + existing.slug, "PATCH", {
            name: design.name,
            color: design.color,
            description: design.description,
            guide: design.guide,
            banner: design.banner,
          })
        : await updateStudio("", "POST", {
            ...design,
            ...(project ? { projectId: project.id } : { url: address }),
          });
      if (!existing && !project) {
        w.patch({ draft: null });
        forgetGuestDraft();
      }
      await w.refresh();
      if (studio.status === "queued") {
        w.openStudio(studio);
        w.toast("Added to the weekly queue");
      } else {
        w.visit(studio);
        w.toast(existing ? "Studio updated" : "Live in " + areaForSlot(studio.slot).name);
      }
    } catch (error) {
      await w.refresh();
      setStatus(failure(error));
    } finally {
      setBusy(false);
    }
  }
  if (w.selected && !isPreviewSlug(w.selected) && !existing) {
    return <p>This studio has left the weekly lineup. Check My studios for saved layouts.</p>;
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
        void save(canPublish);
      }}
    >
      {!existing && (
        <div className="mw-form-note">
          <b>
            {w.rankings.length} / {capacity} weekly spots
          </b>
          <progress aria-label="Weekly capacity" max={capacity} value={w.rankings.length} />
        </div>
      )}
      {!existing && full && (
        <div className="mw-queue-note">
          All {capacity} plots are taken. {w.week?.queued ?? 0} waiting. The queue fills vacancies in order.
        </div>
      )}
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
        {mark && (
          <span
            style={{
              backgroundImage: "url(" + JSON.stringify(mark) + ")",
              ...(!banner && { flexBasis: 52, aspectRatio: 1 }),
            }}
          />
        )}
        <strong>{title || "Your project"}</strong>
      </div>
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
      <GuideFields value={guide} change={setGuide} />
      {!existing && <NeighbourhoodPicker studios={w.rankings} category={category} choose={setCategory} />}
      {!existing && !banner && (
        <label className="mw-identity-option">
          <input type="checkbox" checked={useIcon} onChange={(event) => setUseIcon(event.target.checked)} />
          Use the website icon and colours when available
        </label>
      )}
      <div className="mw-line">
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
      {!existing && canPublish && (
        <p>
          {full
            ? "Your studio goes live when a plot opens."
            : "Your studio stays public until Monday at 00:00 UTC."}{" "}
          After the reset, resubmit your layout from My studios.
          {!w.me && " Keep this browser’s cookies to manage your project."}
        </p>
      )}
      {!canPublish && <p>Publishing is offline. Save a private preview and try again later.</p>}
      <button className="mw-primary" disabled={busy || (!canPublish && !!existing)}>
        {busy
          ? "Saving…"
          : existing
            ? "Save changes"
            : !canPublish
              ? "Preview in world"
              : full
                ? "Join queue"
                : "Publish studio"}
      </button>
      {canPublish && !existing && !project && !full && (
        <button type="button" className="mw-secondary" onClick={() => save(false)} disabled={busy}>
          Preview in world
        </button>
      )}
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
  const studio =
    w.studios.find((s) => s.slug === w.selected) ?? w.inactive?.find((s) => s.slug === w.selected);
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
  async function resubmit() {
    const next = await updateStudio("/" + s.slug + "/resubmit", "POST", {});
    await w.refresh();
    if (next.status === "active") w.visit(next);
    else w.openStudio(next);
    w.toast(next.status === "queued" ? "Added to the queue" : "Welcome back to the city");
  }
  const inactive = s.status === "queued" || s.status === "past";
  async function remove() {
    await request(path, "DELETE", {});
    await w.refresh();
    w.patch({ saved: w.progress.saved.filter((x) => x !== s.slug) });
    w.close();
    w.toast("Studio removed");
  }
  const mark = studioLogo(s);
  return (
    <div className="mw-stack">
      <div className="mw-sign" style={{ backgroundColor: s.color }}>
        {mark && (
          <span
            style={{
              backgroundImage: "url(" + JSON.stringify(mark) + ")",
              ...(!s.banner && { flexBasis: 52, aspectRatio: 1 }),
            }}
          />
        )}
        <strong>{s.name}</strong>
      </div>
      <div className="mw-line">
        <b>{categoryName(s.category)}</b> · {new URL(s.url).hostname}
      </div>
      {s.description && <p>{s.description}</p>}
      <Guide value={s.guide} />
      <FurnitureNotes studio={s} focus={w.focusedExhibit} />
      {!draft && !inactive && (
        <a className="mw-discovery-link" href={"/world/discover/" + s.slug} target="_blank" rel="noopener">
          Public project page <IconArrowUpRight size={16}/>
        </a>
      )}
      {s.status === "queued" && (
        <div className="mw-queue-note">
          Queue position {s.queuePosition}. You’ll move in as soon as a plot opens. All {capacity} plots reset
          on Monday at 00:00 UTC.
        </div>
      )}
      {s.status === "past" && (
        <>
          <p>This studio has left the weekly lineup. Submit it again to reuse its design.</p>
          <button className="mw-primary" disabled={busy} onClick={() => action(resubmit)}>
            {w.rankings.length >= capacity ? "Join queue" : "Resubmit studio"}
          </button>
        </>
      )}
      {s.status === "active" && (
        <>
          <div className="mw-rank-line">
            <button onClick={() => w.setPanel("leaderboard")}>
              {s.votes && s.rank ? "#" + s.rank + " · " : ""}
              {areaForSlot(s.slot)?.name}
            </button>
            <Upvote studio={s} w={w} />
          </div>
        </>
      )}
      {s.status === "active" && (
        <p>
          {s.visits} studio {s.visits === 1 ? "visitor" : "visitors"} · {s.clicks} website{" "}
          {s.clicks === 1 ? "click" : "clicks"}
        </p>
      )}
      {!w.failed && !inactive && (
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
        {!draft && !inactive && (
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
      {s.mine && !inactive && (
        <button className="mw-secondary" onClick={() => w.editStudio(s)}>
          {draft && s.hosted ? "Set up studio" : draft ? "Edit preview" : "Edit studio"}
        </button>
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
      <button onClick={() => w.openMap(inactive ? "Mine" : "Projects")}>
        {inactive ? "My studios" : "Back to map"}
      </button>
    </div>
  );
}

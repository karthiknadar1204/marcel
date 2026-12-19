import { useEffect, useRef, useState } from "react";
import { IconColorPicker, IconPhotoPlus, IconRotate, IconRotateClockwise, IconTrash } from "@tabler/icons-react";
import { CylinderGeometry, DirectionalLight, HemisphereLight, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { WorldState } from "@/hooks/use-world";
import { createActor, photoToProfile } from "@/lib/world/actors";
import { spawn } from "@/lib/world/layout";
import { profileSchema, type Profile } from "@/lib/world/types";
import "@/styles/world-avatar.css";

const looks = ["Short", "Curls", "Bob", "Bun", "Cap", "Beanie"];
const palettes = [
  { key: "color", label: "Jacket", colors: ["#ff623c", "#ffc33b", "#14786b", "#368ddd", "#9164c9", "#ed689c", "#253047"] },
  { key: "hair", label: "Hair", colors: ["#201e28", "#36232b", "#8a4d35", "#bf653d", "#fec76d", "#e0d9d5", "#ca659c"] },
  { key: "skin", label: "Skin", colors: ["#ffdcc1", "#f2b98a", "#d9956e", "#bc7651", "#935238", "#693e31", "#45252a"] },
] as const;

function Turntable({ profile }: { profile: Profile }) {
  const mount = useRef<HTMLDivElement>(null);
  const initial = useRef(profile);
  const actor = useRef<ReturnType<typeof createActor> | null>(null);
  const angle = useRef(-0.22);
  const pointer = useRef(0);

  useEffect(() => {
    const container = mount.current;
    if (!container) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      container.textContent = "3D preview unavailable";
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    container.append(renderer.domElement);
    const local = createActor(initial.current);
    actor.current = local;
    const scene = new Scene();
    const camera = new PerspectiveCamera(36, 2, 0.05, 12);
    camera.position.set(0, 1.47, 3.43);
    camera.lookAt(0, 0.92, 0);
    const sun = new DirectionalLight("#ffedd7", 1.93);
    sun.position.set(-2, 4, 3);
    const stand = new Mesh(new CylinderGeometry(0.82, 0.86, 0.14, 36), new MeshLambertMaterial({ color: "#fff8db" }));
    stand.position.y = -0.075;
    scene.add(local.root, stand, sun, new HemisphereLight("#fff9f1", "#ddcdc8", 2.29));
    const resize = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = container;
      if (!clientWidth || !clientHeight) return;
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(clientWidth, clientHeight);
    });
    resize.observe(container);
    const pose = { ...spawn, z: 0, yaw: angle.current };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0, last = 0, time = 0;
    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      if (now - last < 30) return;
      const dt = Math.min(0.08, (now - last) / 1000);
      time += dt;
      last = now;
      pose.yaw += (angle.current - pose.yaw) * (still ? 1 : 1 - Math.exp(-15 * dt));
      pose.emote = !still && time < 1.29 ? "wave" : "";
      local.update(pose, still ? 0 : time, dt);
      renderer.render(scene, camera);
    }
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      local.dispose();
      actor.current = null;
      stand.geometry.dispose();
      stand.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => { actor.current?.setProfile(profile); }, [profile]);

  return <div className="mw-turntable">
    <svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" className="mw-portrait-sea" aria-hidden>
      <circle cx="307" cy="46" r="24" fill="#ffefae"/>
      <path d="M0 105L44 76L59 89L93 73L158 116L228 102L313 84L358 103L400 61V149H0Z" fill="#aed8d2"/>
      <path d="M0 86L21 83L78 110L127 125H0ZM400 105L381 90L311 113L295 119H400Z" fill="#82bbb3"/>
      <path d="M0 117H400V180H0Z" fill="#69bdbd"/>
      <path d="M0 137L66 130L187 144L332 133L400 139V180H0Z" fill="#52b2b0"/>
      <path d="M33 123H84M75 132H118M253 143H311M7 148H50M308 138H356M297 128H315M328 126H349"
        stroke="#d0f5e7" strokeLinecap="round" strokeWidth="2.5"/>
      <path d="M71 55q7-6 13 1q4-8 12-6M99 37q4-3 9 1q4-6 9-3" stroke="#538994" strokeWidth="2" fill="none" strokeLinecap="round"/>
      <path d="M0 160L103 145L184 159L327 151L400 157V180H0Z" fill="#f6deac"/>
      <path d="M0 167L98 153L266 169L400 158V180H0Z" fill="#e9bf8b"/>
    </svg>
    <div ref={mount} className="mw-turntable-view" role="img" aria-label="3D avatar preview. Drag to rotate."
      onPointerDown={e => {
        pointer.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        angle.current += (e.clientX - pointer.current) * 0.022;
        pointer.current = e.clientX;
      }}/>
    <button type="button" aria-label="Rotate avatar left" onClick={() => { angle.current -= Math.PI / 3; }}><IconRotate size={18}/></button>
    <button type="button" aria-label="Rotate avatar right" onClick={() => { angle.current += Math.PI / 3; }}><IconRotateClockwise size={18}/></button>
  </div>;
}

export function AvatarEditor({ w }: { w: WorldState }) {
  const [profile, setProfile] = useState(w.progress.profile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const upload = useRef<HTMLInputElement>(null);

  function change(values: Partial<Profile>) {
    setProfile(previous => ({ ...previous, ...values }));
    setError("");
  }

  async function choose(file: File) {
    setBusy(true);
    try {
      change(await photoToProfile(file));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to read this image.");
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const result = profileSchema.safeParse(profile);
    if (!result.success || /[\p{Cc}\p{Cf}]/u.test(profile.name)) {
      setError("Enter a display name of 1–24 characters without invisible controls.");
      return;
    }
    w.patch({ profile: result.data });
    w.close();
    w.toast("Avatar updated");
  }

  return <form className="mw-avatar" onSubmit={event => { event.preventDefault(); if (!busy) save(); }}>
    <Turntable profile={profile}/>
    <div className="mw-avatar-fields">
      <label htmlFor="mw-name">Display name</label>
      <div className="mw-avatar-data">
        <input id="mw-name" value={profile.name} autoComplete="off" maxLength={24} required placeholder="Explorer"
          onChange={e => change({ name: e.target.value })}/>
        <input type="file" hidden ref={upload} aria-label="Choose a portrait" accept="image/jpeg,image/png,image/webp"
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void choose(file);
          }}/>
        <button className="mw-secondary" type="button" disabled={busy} onClick={() => upload.current?.click()}>
          <IconPhotoPlus size={17}/>{busy ? "Reading…" : profile.photo ? "Replace" : "Use photo"}
        </button>
        {profile.photo && <button className="mw-secondary" aria-label="Remove photo" type="button" disabled={busy}
          onClick={() => change({ photo: "" })}><IconTrash size={17}/></button>}
      </div>
      <p>Your photo is cropped and stylized on this device. Others can see the portrait on your avatar after you save.</p>
    </div>

    <div className="mw-avatar-looks" role="group" aria-label="Hair or hat">
      {looks.map(look => <button key={look} aria-pressed={profile.style === look.toLowerCase()} type="button"
        onClick={() => change({ style: look.toLowerCase() })}>{look}</button>)}
    </div>
    <div className="mw-avatar-palette">
      {palettes.map(({ key, label, colors }) => <div key={key} role="group" aria-label={label}>
        <span>{label}</span>
        {colors.map(color => <button key={color} type="button" aria-label={label + " " + color}
          aria-pressed={color === profile[key]} onClick={() => change({ [key]: color })}>
          <span style={{ backgroundColor: color }}/>
        </button>)}
        <label style={{ borderColor: colors.some(c => c === profile[key]) ? undefined : profile[key] }}>
          <IconColorPicker size={15}/>
          <input type="color" value={profile[key]} aria-label={"Custom " + label.toLowerCase() + " color"}
            onChange={e => change({ [key]: e.target.value })}/>
        </label>
      </div>)}
    </div>
    <div className="mw-avatar-looks" role="group" aria-label="Flying companion">
      {(["none", "sky", "mint", "coral"] as const).map((finish) => (
        <button type="button" key={finish} aria-pressed={(profile.companion ?? "none") === finish}
          onClick={() => change({ companion: finish })}>
          {finish === "none" ? "No drone" : finish[0].toUpperCase() + finish.slice(1)}
        </button>
      ))}
    </div>
    {w.me && <label className="mw-identity-option">
      <input type="checkbox" checked={!!profile.shareRecords} onChange={event => change({ shareRecords: event.target.checked })}/>
      Show my display name and personal bests on the public activity boards
    </label>}
    {error && <p role="alert">{error}</p>}
    <button type="submit" className="mw-primary" disabled={busy}>Save avatar</button>
  </form>;
}

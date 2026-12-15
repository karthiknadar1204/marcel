import { Mesh, MeshBasicMaterial, PlaneGeometry, type Raycaster, type Scene } from "three";
import { Shapes } from "./city/shapes";
import { boardZ, boundaries, hall, hallX, hallZ, podium, scoreboard } from "./honours";
import type { Obstacle, Point, Studio, Winner } from "./types";
import { emblem, graphic, printName, standings } from "./weekly-display";

const gold = "#ffce66";
const paper = "#fff7dc";
const date = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});

export const hallEntrance = { x: hallX, z: hallZ + 8.1, yaw: Math.PI };
export const boardEntrance = { x: 0, z: boardZ + 15.2, yaw: Math.PI };

export function nearAward({ x, z }: Point) {
  if (Math.abs(x - hallX) < 9.94 && z >= hallZ - 4.65 && z < hallZ + 10) return "hall";
  if (Math.abs(x) < 4.59 && z > boardZ - 5 && z < boardZ + 16.8) return "board";
  return null;
}

function screen(width: number, height: number, pixels: number) {
  const film = graphic(pixels, Math.round((pixels * height) / width));
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: film.texture }));
  return {
    mesh,
    paint: film.paint,
    dispose() {
      film.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}

function weekly() {
  const panel = screen(9.4, 4.4, 1504);
  const rear = panel.mesh.clone();
  panel.mesh.position.set(0, 6.23, 0.31);
  rear.position.set(0, 6.23, -0.31);
  rear.rotation.y = Math.PI;
  function paint(studios: Studio[]) {
    const list = standings(studios);
    const key = JSON.stringify(list.map((s) => [s.name, s.color, s.votes, s.banner]));
    panel.paint(key, list, (ctx, images) => {
      const base = ctx.createLinearGradient(0, 0, 1504, 704);
      base.addColorStop(0, "#062b37");
      base.addColorStop(1, "#161c39");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 1504, 704);
      ctx.fillStyle = gold;
      ctx.font = "900 83px Arial,sans-serif";
      ctx.fillText("WEEKLY TOP 10", 48, 85);
      ctx.fillStyle = "#6ff5cf";
      ctx.beginPath();
      ctx.arc(1250, 81, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "800 66px Arial,sans-serif";
      ctx.fillText("LIVE", 1295, 85);
      if (!list.length) {
        ctx.fillStyle = paper;
        ctx.font = "bold 131px Arial,sans-serif";
        ctx.fillText("Voting is open", 43, 355);
        ctx.fillStyle = gold;
        ctx.font = "bold 66px Arial,sans-serif";
        ctx.fillText("Explore studios to pick a favourite", 50, 526);
        return;
      }
      for (let i = 0; i < 10; i++) {
        const x = i < 5 ? 22 : 762;
        const y = 201 + (i % 5) * 106;
        const project = list[i];
        ctx.fillStyle = i === 0 ? "#f8c357" : "#ffffff0f";
        ctx.beginPath();
        ctx.roundRect(x, y - 48, 718, 96, 12);
        ctx.fill();
        const ink = i === 0 ? "#132334" : paper;
        ctx.fillStyle = ink;
        ctx.font = "bold 50px Arial,sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(i + 1), x + 53, y + 3);
        if (!project) {
          ctx.fillStyle = "#6a869a";
          ctx.fillRect(x + 114, y, 48, 5);
          continue;
        }
        emblem(ctx, images, project, x + 95, y - 33, 66);
        ctx.textAlign = "left";
        ctx.font = "bold 55px Arial,sans-serif";
        printName(ctx, project.name, x + 186, y + 4, 378);
        ctx.textAlign = "right";
        ctx.fillStyle = i === 0 ? ink : gold;
        ctx.fillText(String(project.votes), x + 685, y + 3, 104);
      }
    });
  }
  return { ...panel, rear, paint };
}

function archive() {
  const panel = screen(19.22, 4.05, 2048);
  panel.mesh.position.set(0, 2.32, -4.52);
  function paint(winners: Winner[]) {
    const latest = winners
      .slice()
      .sort((a, b) => b.week.localeCompare(a.week))
      .slice(0, 6);
    panel.paint(JSON.stringify(latest), latest, (ctx, images) => {
      ctx.fillStyle = "#112937";
      ctx.fillRect(0, 0, 2048, 432);
      ctx.lineWidth = 3;
      ctx.strokeStyle = gold;
      ctx.strokeRect(6, 6, 2036, 420);
      ctx.textAlign = "center";
      if (!latest.length) {
        ctx.font = "bold 59px Georgia,serif";
        ctx.fillStyle = paper;
        ctx.fillText("Weekly champions", 432, 192);
        ctx.fillText("Your place in history", 1616, 192);
        ctx.fillStyle = gold;
        ctx.font = "bold 32px Arial,sans-serif";
        ctx.fillText("A new winner every Monday", 432, 259);
        ctx.fillText("Earn the most votes in a week", 1616, 259);
        return;
      }
      for (let i = 0; i < 6; i++) {
        const x = 170 + (i % 3) * 279 + (i < 3 ? 0 : 1150);
        const winner = latest[i];
        ctx.strokeStyle = "#ca9d51";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x - 130, 35, 260, 363, 70);
        ctx.stroke();
        if (!winner) {
          ctx.fillStyle = "#ceac6a";
          ctx.font = "bold 68px Arial,sans-serif";
          ctx.fillText("✦", x, 219);
          continue;
        }
        const week = new Date(winner.week);
        emblem(ctx, images, winner, x - 60, 80, 120);
        ctx.fillStyle = paper;
        ctx.font = "bold 32px Arial,sans-serif";
        printName(ctx, winner.name, x, 251, 232);
        ctx.fillStyle = gold;
        ctx.font = "bold 25px Arial,sans-serif";
        ctx.fillText(winner.votes + (winner.votes === 1 ? " vote" : " votes"), x, 299, 222);
        ctx.fillStyle = paper;
        ctx.font = "23px Arial,sans-serif";
        if (Number.isFinite(week.valueOf())) ctx.fillText(date.format(week), x, 349);
      }
    });
  }
  return { ...panel, paint };
}

export function createAwards(scene: Scene, obstacles: Obstacle[]) {
  const shapes = new Shapes();
  const board = scoreboard(shapes);
  const museum = hall(shapes);
  const trophy = podium(shapes);
  const wall = archive();
  const rankings = weekly();
  const title = screen(12, 1.03, 1536);
  title.mesh.position.set(0, 4.71, 5.25);
  title.paint("title", [], (ctx) => {
    ctx.fillStyle = "#13615d";
    ctx.fillRect(0, 0, 1536, 132);
    ctx.fillStyle = paper;
    ctx.font = "bold 103px Georgia,serif";
    ctx.textAlign = "center";
    ctx.fillText("H A L L   O F   F A M E", 768, 74);
    ctx.fillStyle = gold;
    ctx.font = "95px Arial,sans-serif";
    for (const x of [81, 1455]) ctx.fillText("✦", x, 77);
  });
  board.add(rankings.mesh, rankings.rear);
  museum.add(wall.mesh, title.mesh);
  const walls = boundaries();
  obstacles.push(...walls);
  scene.add(board, museum, trophy);

  function refresh(studios: Studio[], winners: Winner[]) {
    rankings.paint(studios);
    wall.paint(winners);
  }
  refresh([], []);
  return {
    refresh,
    update(time: number, _dt: number, p: Point) {
      board.visible = Math.hypot(p.x, p.z - boardZ) < 240;
      museum.visible = trophy.visible = Math.hypot(p.x - hallX, p.z - hallZ) < 240;
      if (!museum.visible) return;
      trophy.rotation.y = time * 0.87;
      trophy.position.y = 1.22 + Math.sin(time * 2.12) * 0.095;
    },
    pick(ray: Raycaster) {
      if (board.visible && ray.intersectObjects([rankings.mesh, rankings.rear], false).length)
        return "board" as const;
      if (museum.visible && ray.intersectObjects([title.mesh, wall.mesh, trophy], true).length)
        return "hall" as const;
      return null;
    },
    dispose() {
      scene.remove(board, museum, trophy);
      for (const box of walls) {
        const i = obstacles.indexOf(box);
        if (i !== -1) obstacles.splice(i, 1);
      }
      title.dispose();
      rankings.dispose();
      wall.dispose();
      shapes.dispose();
    },
  };
}

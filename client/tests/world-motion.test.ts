import assert from "node:assert/strict";
import test from "node:test";
import {arrival, lots, spawn} from "../lib/world/layout";
import { Motion, idle } from "../lib/world/motion";

const walk = { ...idle, forward: 1 };
function move(motion: Motion, input: typeof walk, seconds: number) {
  for (let i=0; i<Math.round(seconds*120); i++) motion.step(input,1/120,false,false);
}

test("walking and strafing follow the camera and slide around obstacles", () => {
  const motion = new Motion(spawn, [{x:0,z:0,w:6,d:6}]);
  move(motion,walk,3);
  assert.ok(motion.pose.z >= 3.34 && motion.pose.z < 3.4);
  move(motion,{...walk,right:1},2);
  assert.ok(motion.pose.x > 4 && motion.pose.z < 2);
});

test("every studio has a reachable entrance in every district", () => {
  for (const district of [0,3,98]) for (const lot of lots) {
    const start = arrival(lot.slot + district * lots.length);
    const motion = new Motion(start,[]);
    assert.deepEqual(motion.pose,start);
    assert.equal(start.district,district);
    move(motion,walk,2);
    const gap = Math.abs(motion.pose.z - lot.z);
    assert.ok(gap > 5.33 && gap < 5.5);
  }
});

test("jump lands, gestures cancel on move and a skate ride accelerates", () => {
  const motion = new Motion(spawn,[]);
  motion.act("wave");
  move(motion,{...walk,jump:true},0.25);
  assert.ok(motion.pose.y > 0.8);
  assert.equal(motion.pose.emote,"");
  move(motion,idle,1);
  assert.equal(motion.pose.y,0);
  motion.change("skate");
  move(motion,{...walk,boost:true},1);
  assert.ok(motion.pose.speed > 12);
});

test("cars stay on land, boats stay at sea, disembarking returns to shore", () => {
  const motion = new Motion({...spawn,x:55},[]);
  motion.change("car");
  move(motion,{...walk,boost:true},5);
  assert.ok(motion.pose.z > -69 && motion.pose.z < -67);
  motion.change("boat");
  move(motion,walk,11);
  assert.ok(motion.pose.x <= 103 && motion.pose.x > 102 && motion.pose.z >= 72);
  motion.change("walk");
  assert.equal(motion.pose.z,65);
  assert.equal(motion.pose.y,0);
});

// Runs every After Effects tool script against the simulated AE in aeMock.ts.
import { beforeEach, describe, expect, it } from "vitest";
import { joinJsx } from "../../../scripts/jsx.mjs";
import { type AVLayer, type CompItem, type Host, Property, TextLayer, loadHost, newComp, solids, tf } from "./aeMock";

const SOURCE = joinJsx();
let host: Host;
let comp: CompItem;

beforeEach(() => {
  host = loadHost(SOURCE);
  comp = newComp();
});

const xy = (p: Property) => {
  const v = p.value as number[];
  return [round(v[0]), round(v[1])];
};
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Visible box of an unparented, unrotated layer in comp space. */
function box(l: AVLayer) {
  const a = tf(l, "ADBE Anchor Point").value as number[];
  const s = tf(l, "ADBE Scale").value as number[];
  const p = tf(l, "ADBE Position").value as number[];
  const r = l.rect;
  return {
    left: round(p[0] + (r.left - a[0]) * (s[0] / 100)),
    top: round(p[1] + (r.top - a[1]) * (s[1] / 100)),
    right: round(p[0] + (r.left + r.width - a[0]) * (s[0] / 100)),
    bottom: round(p[1] + (r.top + r.height - a[1]) * (s[1] / 100)),
  };
}

describe("common behaviour", () => {
  it("reports a clear error with no comp open", () => {
    host.app.project.activeItem = null;
    expect(host.call("kfk_grid", {})).toMatch(/^ERR:Open a composition/);
  });

  it("reports an error with nothing selected and closes the undo group", () => {
    expect(host.call("kfk_animate", { style: "fade" })).toMatch(/^ERR:Select/);
    expect(host.app.undoDepth).toBe(0);
  });

  it("ignores locked layers", () => {
    const [a, b] = solids(comp, 2);
    b.locked = true;
    host.ok("kfk_rename", { base: "Shot", start: 1, pad: 2, order: "top" });
    expect(a.name).toBe("Shot 01");
    expect(b.name).toBe("S1");
  });

  it("each tool is a single undo step", () => {
    solids(comp, 3);
    host.ok("kfk_grid", { anim: "fade" });
    expect(host.app.undoGroups).toEqual(["Keyframe Kit: Grid layout"]);
  });

  it("ping and purge", () => {
    expect(host.ok("kfk_ping")).toMatch(/^AE /);
    host.ok("kfk_purge");
    expect(host.app.purged).toEqual([3]);
  });
});

describe("Grid Layout", () => {
  it("auto-sizes 4 layers to 2 x 2 and fits each cell", () => {
    const ls = solids(comp, 4);
    const msg = host.ok("kfk_grid", { gap: 20, padding: 40, fit: "contain", anim: "none", placement: "top" });
    expect(msg).toBe("Arranged 4 layers in a 2 x 2 grid.");
    const cw = (1920 - 80 - 20) / 2; // 910
    const ch = (1080 - 80 - 20) / 2; // 490
    expect(xy(tf(ls[0], "ADBE Position"))).toEqual([40 + cw / 2, 40 + ch / 2]);
    expect(xy(tf(ls[3], "ADBE Position"))).toEqual([40 + cw + 20 + cw / 2, 40 + ch + 20 + ch / 2]);
    // 16:9 source in a 910x490 cell: height limits, so scale = 490/1080.
    const b = box(ls[1]);
    expect(round(b.bottom - b.top)).toBe(round(ch));
    expect(b.right - b.left).toBeLessThanOrEqual(cw + 1e-6);
  });

  it("respects explicit columns and adds rows as needed", () => {
    solids(comp, 5);
    expect(host.ok("kfk_grid", { cols: 3, anim: "none" })).toContain("3 x 2 grid");
    solids(comp, 7);
    expect(host.ok("kfk_grid", { cols: 2, rows: 2, anim: "none" })).toContain("2 x 4 grid");
  });

  it("puts more rows than columns in a portrait comp", () => {
    comp = newComp(1080, 1920);
    solids(comp, 6, 500, 500);
    expect(host.ok("kfk_grid", { anim: "none" })).toContain("2 x 3 grid");
  });

  it("cover fills the cell and adds a single crop mask, even when run twice", () => {
    const [l] = solids(comp, 2, 1000, 1000);
    host.ok("kfk_grid", { fit: "cover", gap: 0, padding: 0, anim: "none" });
    host.ok("kfk_grid", { fit: "cover", gap: 0, padding: 0, anim: "none" });
    const s = (tf(l, "ADBE Scale").value as number[])[0];
    expect(round(s)).toBe(108); // 960x1080 cell from a 1000x1000 source: max(0.96, 1.08)
    const masks = l.property("ADBE Mask Parade");
    expect(masks.numProperties).toBe(1);
    const verts = masks.property("Grid Crop").property("ADBE Mask Shape").value.vertices;
    expect(round(verts[1][0] - verts[0][0])).toBe(round(960 / 1.08)); // cell width in layer pixels
  });

  it("keeps size with fit none and centers on the cell", () => {
    const [l] = solids(comp, 1, 300, 200);
    host.ok("kfk_grid", { fit: "none", anim: "none", padding: 0 });
    expect(tf(l, "ADBE Scale").value).toEqual([100, 100, 100]);
    expect(xy(tf(l, "ADBE Position"))).toEqual([960, 540]);
  });

  it("re-centres layers whose anchor was off-center and replaces old keyframes", () => {
    const [l] = solids(comp, 1, 400, 400);
    tf(l, "ADBE Anchor Point").setValue([0, 0, 0]);
    tf(l, "ADBE Position").setValueAtTime(0, [0, 0, 0]);
    tf(l, "ADBE Position").setValueAtTime(1, [100, 100, 0]);
    host.ok("kfk_grid", { fit: "none", anim: "none", padding: 0 });
    expect(xy(tf(l, "ADBE Anchor Point"))).toEqual([200, 200]);
    expect(tf(l, "ADBE Position").numKeys).toBe(0);
    expect(box(l)).toEqual({ left: 760, top: 340, right: 1160, bottom: 740 });
  });

  it("unparents layers so positions are in comp space", () => {
    const [a, b] = solids(comp, 2);
    b.parent = a;
    host.ok("kfk_grid", { anim: "none" });
    expect(b.parent).toBeNull();
  });

  it("works with separated position dimensions", () => {
    const [l] = solids(comp, 1, 100, 100);
    tf(l, "ADBE Position").dimensionsSeparated = true;
    host.ok("kfk_grid", { fit: "none", anim: "slide-left", padding: 0, duration: 1 });
    const px = tf(l, "ADBE Position_0");
    expect(px.numKeys).toBe(2);
    expect(px.keyValue(2)).toBe(960);
    expect(px.keyValue(1)).toBe(960 - 1920);
  });

  it("staggers the animation from the playhead", () => {
    comp.time = 2;
    const ls = solids(comp, 3);
    host.ok("kfk_grid", { anim: "fade", duration: 0.5, stagger: 0.25, animOrder: "sequence", ease: 50 });
    ls.forEach((l, i) => {
      const op = tf(l, "ADBE Opacity");
      expect(op.numKeys).toBe(2);
      expect(op.keyTime(1)).toBeCloseTo(2 + i * 0.25);
      expect(op.keyTime(2)).toBeCloseTo(2.5 + i * 0.25);
      expect([op.keyValue(1), op.keyValue(2)]).toEqual([0, 100]);
      expect(op.keys[0].outEase[0].influence).toBe(50);
    });
  });

  it.each([
    ["reverse", [2, 1, 0]],
    ["together", [0, 0, 0]],
  ])("animOrder %s", (animOrder, steps) => {
    const ls = solids(comp, 3);
    host.ok("kfk_grid", { cols: 3, anim: "fade", stagger: 1, animOrder });
    expect(ls.map((l) => tf(l, "ADBE Opacity").keyTime(1))).toEqual(steps);
  });

  it("center-out starts in the middle; diagonal sweeps by row + column", () => {
    let ls = solids(comp, 9);
    host.ok("kfk_grid", { cols: 3, anim: "fade", stagger: 1, animOrder: "center" });
    const t = ls.map((l) => tf(l, "ADBE Opacity").keyTime(1));
    expect(t[4]).toBe(0);
    expect(Math.min(...[t[1], t[3], t[5], t[7]])).toBeGreaterThan(0);
    expect(Math.min(...[t[0], t[2], t[6], t[8]])).toBeGreaterThan(Math.max(t[1], t[3], t[5], t[7]));

    host = loadHost(SOURCE);
    comp = newComp();
    ls = solids(comp, 4);
    host.ok("kfk_grid", { cols: 2, anim: "fade", stagger: 1, animOrder: "diagonal" });
    expect(ls.map((l) => tf(l, "ADBE Opacity").keyTime(1))).toEqual([0, 1, 1, 2]);
  });

  it("random order uses every step once", () => {
    const ls = solids(comp, 6);
    host.ok("kfk_grid", { anim: "fade", stagger: 1, animOrder: "random" });
    expect(ls.map((l) => tf(l, "ADBE Opacity").keyTime(1)).sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it.each(["fade", "pop", "zoom", "rise", "slide-left", "slide-right", "slide-up", "slide-down"])(
    "style %s ends exactly at the grid layout",
    (anim) => {
      const [l] = solids(comp, 2);
      host.ok("kfk_grid", { anim, duration: 1, stagger: 0, fit: "contain" });
      const pos = tf(l, "ADBE Position");
      const sc = tf(l, "ADBE Scale");
      const end = (p: Property) => (p.numKeys ? p.keyValue(p.numKeys) : p.value);
      expect(end(tf(l, "ADBE Opacity"))).toBe(100);
      // Final state equals the no-animation layout.
      const host2 = loadHost(SOURCE);
      const c2 = newComp();
      const [l2] = solids(c2, 2);
      host2.ok("kfk_grid", { anim: "none", fit: "contain" });
      expect(end(pos)).toEqual(tf(l2, "ADBE Position").value);
      expect(end(sc)).toEqual(tf(l2, "ADBE Scale").value);
    },
  );

  it("refuses a gap too large for the cells", () => {
    solids(comp, 4);
    expect(host.call("kfk_grid", { gap: 5000 })).toMatch(/^ERR:Gap and padding/);
    expect(host.app.undoDepth).toBe(0);
  });
});

describe("Animate In / Out", () => {
  it("fades in at each layer's in point with stagger", () => {
    const ls = solids(comp, 3);
    ls[2].startTime = 1;
    host.ok("kfk_animate", { style: "fade", direction: "in", duration: 0.5, stagger: 0.1, order: "top", at: "layer" });
    expect(tf(ls[0], "ADBE Opacity").keyTime(1)).toBeCloseTo(0);
    expect(tf(ls[1], "ADBE Opacity").keyTime(1)).toBeCloseTo(0.1);
    expect(tf(ls[2], "ADBE Opacity").keyTime(1)).toBeCloseTo(1.2);
  });

  it("animates out ending at the out point and back to the original look", () => {
    const [l] = solids(comp, 1);
    tf(l, "ADBE Opacity").setValue(80);
    host.ok("kfk_animate", { style: "zoom", direction: "out", duration: 1 });
    const op = tf(l, "ADBE Opacity");
    expect(op.keyTime(2)).toBeCloseTo(10);
    expect([op.keyValue(1), op.keyValue(2)]).toEqual([80, 0]);
    expect(tf(l, "ADBE Scale").keyValue(2)).toEqual([135, 135, 100]);
  });

  it("both directions on one layer", () => {
    const [l] = solids(comp, 1);
    host.ok("kfk_animate", { style: "slide-up", direction: "both", duration: 1 });
    const pos = tf(l, "ADBE Position");
    expect(pos.numKeys).toBe(4);
    expect(pos.keyValue(1)).toEqual([960, 540 - 1080, 0]);
    expect(pos.keyValue(2)).toEqual([960, 540, 0]);
    expect(pos.keyValue(4)).toEqual([960, 540 - 1080, 0]);
  });

  it("pop overshoots then settles", () => {
    const [l] = solids(comp, 1);
    host.ok("kfk_animate", { style: "pop", direction: "in", duration: 1 });
    const sc = tf(l, "ADBE Scale");
    expect([sc.keyValue(1), sc.keyValue(2), sc.keyValue(3)]).toEqual([
      [0, 0, 100],
      [108, 108, 100],
      [100, 100, 100],
    ]);
  });

  it("blur adds one Gaussian Blur with edge repeat", () => {
    const [l] = solids(comp, 1);
    host.ok("kfk_animate", { style: "blur", direction: "both", duration: 0.5 });
    const fx = l.property("ADBE Effect Parade");
    expect(fx.numProperties).toBe(1);
    const blur = fx.property("KFK Blur");
    expect(blur.property("ADBE Gaussian Blur 2-0003").value).toBe(1);
    const amt = blur.property("ADBE Gaussian Blur 2-0001");
    expect(amt.numKeys).toBe(4);
    expect([amt.keyValue(1), amt.keyValue(2), amt.keyValue(3), amt.keyValue(4)]).toEqual([40, 0, 0, 40]);
  });

  it("type-on adds a text animator and skips non-text layers", () => {
    const t = comp.layers.addText("Hello") as TextLayer;
    const [s] = solids(comp, 1);
    comp.selection = [t, s];
    const msg = host.ok("kfk_animate", { style: "typewriter", direction: "in", duration: 2 });
    expect(msg).toBe("Animated 1 layer. Skipped 1 non-text.");
    const anim = t.property("ADBE Text Properties").property("ADBE Text Animators").property("KFK Type On");
    expect(anim.property("ADBE Text Animator Properties").property("ADBE Text Opacity").value).toBe(0);
    const start = anim.property("ADBE Text Selectors").property(1).property("ADBE Text Percent Start");
    expect([start.keyValue(1), start.keyValue(2)]).toEqual([0, 100]);
    expect(start.keyTime(2)).toBeCloseTo(2);
  });

  it("type-on with only non-text layers is an error", () => {
    solids(comp, 2);
    expect(host.call("kfk_animate", { style: "typewriter" })).toMatch(/^ERR:Type-on needs text/);
  });

  it("at playhead", () => {
    comp.time = 3;
    const [l] = solids(comp, 1);
    host.ok("kfk_animate", { style: "fade", direction: "in", at: "playhead", duration: 1 });
    expect(tf(l, "ADBE Opacity").keyTime(1)).toBe(3);
  });
});

describe("Ease Keyframes", () => {
  function keyed() {
    const [l] = solids(comp, 1);
    const pos = tf(l, "ADBE Position");
    const sc = tf(l, "ADBE Scale");
    for (const [p, a, b] of [
      [pos, [0, 0, 0], [100, 100, 0]],
      [sc, [0, 0, 100], [100, 100, 100]],
    ] as [Property, number[], number[]][]) {
      p.setValueAtTime(0, a);
      p.setValueAtTime(1, b);
      p.isSelected = true;
      p.keys.forEach((k) => (k.selected = true));
    }
    return { pos, sc };
  }

  it("applies custom influence with the right number of dimensions", () => {
    const { pos, sc } = keyed();
    expect(host.ok("kfk_ease", { type: "bezier", easeIn: 80, easeOut: 40 })).toBe("Eased 4 keyframes.");
    expect(pos.keys[0].outEase.map((e) => e.influence)).toEqual([40]);
    expect(sc.keys[1].inEase.map((e) => e.influence)).toEqual([80, 80, 80]);
    expect(sc.keys[1].inType).toBe(6613);
  });

  it("0 influence keeps that side linear", () => {
    const { pos } = keyed();
    host.ok("kfk_ease", { type: "bezier", easeIn: 0, easeOut: 70 });
    expect(pos.keys[0].inType).toBe(6612);
    expect(pos.keys[0].outType).toBe(6613);
    expect(pos.keys[0].outEase[0].influence).toBe(70);
  });

  it("linear and hold", () => {
    const { pos } = keyed();
    host.ok("kfk_ease", { type: "linear" });
    expect([pos.keys[0].inType, pos.keys[0].outType]).toEqual([6612, 6612]);
    host.ok("kfk_ease", { type: "hold" });
    expect(pos.keys[0].outType).toBe(6614);
  });

  it("clamps influence above 100", () => {
    const { pos } = keyed();
    host.ok("kfk_ease", { type: "bezier", easeIn: 150, easeOut: 150 });
    expect(pos.keys[0].outEase[0].influence).toBe(100);
  });

  it("asks for keyframes when none are selected", () => {
    solids(comp, 1);
    expect(host.call("kfk_ease", { type: "bezier" })).toMatch(/^ERR:Select some keyframes/);
  });
});

describe("Anchor Point", () => {
  it.each([
    [0, 0],
    [1, 1],
    [0.5, 0],
    [1, 0.5],
  ])("moves the anchor to (%s, %s) without moving the layer", (x, y) => {
    const [l] = solids(comp, 1, 400, 200);
    tf(l, "ADBE Scale").setValue([150, 50, 100]);
    tf(l, "ADBE Rotate Z").setValue(30);
    const before = worldCorner(l);
    host.ok("kfk_anchor", { x, y });
    expect(xy(tf(l, "ADBE Anchor Point"))).toEqual([400 * x, 200 * y]);
    expect(worldCorner(l).map(round)).toEqual(before.map(round));
  });

  it("shifts position keyframes too", () => {
    const [l] = solids(comp, 1, 100, 100);
    const pos = tf(l, "ADBE Position");
    pos.setValueAtTime(0, [100, 100, 0]);
    pos.setValueAtTime(1, [500, 100, 0]);
    host.ok("kfk_anchor", { x: 0, y: 0 });
    expect(pos.keyValue(1)).toEqual([50, 50, 0]);
    expect(pos.keyValue(2)).toEqual([450, 50, 0]);
  });

  it("skips layers with a keyframed anchor", () => {
    const [a, b] = solids(comp, 2);
    tf(b, "ADBE Anchor Point").setValueAtTime(0, [0, 0, 0]);
    expect(host.ok("kfk_anchor", { x: 0, y: 0 })).toBe("Moved the anchor point of 1 layer. Skipped 1 (camera, light or keyframed anchor).");
    expect(xy(tf(a, "ADBE Anchor Point"))).toEqual([0, 0]);
  });

  /** Where the content's top-left corner lands in the comp. */
  function worldCorner(l: AVLayer) {
    const a = tf(l, "ADBE Anchor Point").value as number[];
    const s = tf(l, "ADBE Scale").value as number[];
    const p = tf(l, "ADBE Position").value as number[];
    const r = ((tf(l, "ADBE Rotate Z").value as number) * Math.PI) / 180;
    const dx = (0 - a[0]) * (s[0] / 100);
    const dy = (0 - a[1]) * (s[1] / 100);
    return [p[0] + dx * Math.cos(r) - dy * Math.sin(r), p[1] + dx * Math.sin(r) + dy * Math.cos(r)];
  }
});

describe("Stagger Layers", () => {
  it("offsets by frames from the earliest layer, keyframes included", () => {
    const ls = solids(comp, 3);
    ls[0].startTime = 2;
    tf(ls[1], "ADBE Opacity").setValueAtTime(1, 50);
    host.ok("kfk_stagger", { mode: "offset", frames: 15, order: "top", from: "first" });
    expect(ls.map((l) => round(l.inPoint))).toEqual([0, 0.5, 1]);
    expect(tf(ls[1], "ADBE Opacity").keyTime(1)).toBeCloseTo(1.5);
  });

  it("sequences end to start with overlap", () => {
    const ls = solids(comp, 3);
    ls.forEach((l) => (l.outPoint = 2));
    host.ok("kfk_stagger", { mode: "sequence", overlap: 15, order: "top" });
    expect(ls.map((l) => round(l.inPoint))).toEqual([0, 1.5, 3]);
    expect(ls.map((l) => round(l.outPoint))).toEqual([2, 3.5, 5]);
  });

  it("bottom-to-top and from the playhead", () => {
    comp.time = 4;
    const ls = solids(comp, 2);
    host.ok("kfk_stagger", { mode: "offset", frames: 30, order: "bottom", from: "playhead" });
    expect(ls.map((l) => l.inPoint)).toEqual([5, 4]);
  });

  it("needs two layers", () => {
    solids(comp, 1);
    expect(host.call("kfk_stagger", {})).toMatch(/^ERR:Select at least 2/);
  });
});

describe("Align & Distribute", () => {
  function three() {
    const ls = solids(comp, 3, 100, 100);
    tf(ls[0], "ADBE Position").setValue([100, 100, 0]);
    tf(ls[1], "ADBE Position").setValue([400, 300, 0]);
    tf(ls[2], "ADBE Position").setValue([1000, 800, 0]);
    return ls;
  }

  it.each([
    ["left", "comp", (b: any) => b.left, 0],
    ["right", "comp", (b: any) => b.right, 1920],
    ["top", "comp", (b: any) => b.top, 0],
    ["bottom", "comp", (b: any) => b.bottom, 1080],
    ["left", "selection", (b: any) => b.left, 50],
    ["bottom", "selection", (b: any) => b.bottom, 850],
  ])("%s to %s", (mode, to, edge, want) => {
    const ls = three();
    host.ok("kfk_align", { mode, to });
    for (const l of ls) expect(edge(box(l))).toBeCloseTo(want as number);
  });

  it("center to comp", () => {
    const ls = three();
    host.ok("kfk_align", { mode: "center", to: "comp" });
    for (const l of ls) expect(xy(tf(l, "ADBE Position"))).toEqual([960, 540]);
  });

  it("distributes evenly inside the comp and between the outer layers", () => {
    let ls = three();
    host.ok("kfk_align", { mode: "distribute-h", to: "comp" });
    expect(ls.map((l) => xy(tf(l, "ADBE Position"))[0])).toEqual([50, 960, 1870]);

    host = loadHost(SOURCE);
    comp = newComp();
    ls = three();
    host.ok("kfk_align", { mode: "distribute-v", to: "selection" });
    expect(ls.map((l) => xy(tf(l, "ADBE Position"))[1])).toEqual([100, 450, 800]);
  });

  it("accounts for rotation", () => {
    const [l] = solids(comp, 1, 200, 100);
    tf(l, "ADBE Rotate Z").setValue(90);
    host.ok("kfk_align", { mode: "left", to: "comp" });
    // Rotated 90°, the 200x100 box is 100 wide, so the center sits 50px from the edge.
    expect(xy(tf(l, "ADBE Position"))[0]).toBeCloseTo(50);
  });

  it("refuses parented layers and distributing fewer than 3", () => {
    const [a, b] = solids(comp, 2);
    expect(host.call("kfk_align", { mode: "distribute-h" })).toMatch(/^ERR:Select at least 3/);
    b.parent = a;
    expect(host.call("kfk_align", { mode: "left" })).toMatch(/is parented/);
  });
});

describe("Expression Presets", () => {
  it("wiggle goes on Position when only layers are selected", () => {
    const [l] = solids(comp, 1);
    expect(host.ok("kfk_expression", { preset: "wiggle", freq: 3, amount: 25 })).toBe("Applied wiggle to 1 property.");
    expect(tf(l, "ADBE Position").expression).toBe("wiggle(3, 25)");
  });

  it("applies to selected properties when there are some", () => {
    const [l] = solids(comp, 1);
    tf(l, "ADBE Scale").isSelected = true;
    tf(l, "ADBE Opacity").isSelected = true;
    expect(host.ok("kfk_expression", { preset: "wiggle", freq: 1, amount: 5 })).toBe("Applied wiggle to 2 properties.");
    expect(tf(l, "ADBE Position").expression).toBe("");
  });

  it("loops only animated properties", () => {
    const [l] = solids(comp, 1);
    tf(l, "ADBE Rotate Z").setValueAtTime(0, 0);
    tf(l, "ADBE Rotate Z").setValueAtTime(1, 90);
    host.ok("kfk_expression", { preset: "loop-pingpong" });
    expect(tf(l, "ADBE Rotate Z").expression).toBe('loopOut("pingpong")');
    expect(tf(l, "ADBE Position").expression).toBe("");
  });

  it("loop with nothing animated explains why", () => {
    solids(comp, 1);
    expect(host.call("kfk_expression", { preset: "loop-cycle" })).toMatch(/2\+ keyframes/);
  });

  it("spin only goes on one-dimensional properties", () => {
    const [l] = solids(comp, 1);
    tf(l, "ADBE Position").isSelected = true;
    tf(l, "ADBE Rotate Z").isSelected = true;
    host.ok("kfk_expression", { preset: "spin", speed: 45 });
    expect(tf(l, "ADBE Rotate Z").expression).toBe("value + time * 45");
    expect(tf(l, "ADBE Position").expression).toBe("");
  });

  it("bounce expression is valid JavaScript with the given numbers", () => {
    const [l] = solids(comp, 1);
    tf(l, "ADBE Scale").setValueAtTime(0, [0, 0, 100]);
    tf(l, "ADBE Scale").setValueAtTime(1, [100, 100, 100]);
    host.ok("kfk_expression", { preset: "bounce", amount: 6, freq: 2.5, decay: 8 });
    const e = tf(l, "ADBE Scale").expression;
    expect(e).toContain("amp = 0.06, freq = 2.5, decay = 8");
    expect(() => new Function("value", "numKeys", "nearestKey", "key", "time", "velocityAtTime", "thisComp", e)).not.toThrow();
  });

  it("remove clears expressions", () => {
    const [l] = solids(comp, 1);
    tf(l, "ADBE Position").expression = "wiggle(1,1)";
    tf(l, "ADBE Position").isSelected = true;
    host.ok("kfk_expression", { preset: "clear" });
    expect(tf(l, "ADBE Position").expression).toBe("");
  });

  it("unknown preset is an error", () => {
    solids(comp, 1);
    expect(host.call("kfk_expression", { preset: "nope" })).toMatch(/^ERR:Unknown preset/);
  });
});

describe("Camera Shake", () => {
  it("whole comp: control null with sliders, top-level layers parented, zoomed", () => {
    const ls = solids(comp, 3);
    ls[2].parent = ls[1];
    ls[0].locked = true;
    const msg = host.ok("kfk_shake", { mode: "comp", amount: 20, speed: 6, rotation: 2, zoom: 110 });
    expect(msg).toContain("Shaking 1 layer");
    const ctrl = comp.layer(1);
    expect(ctrl.name).toBe("Shake Control");
    expect(ls[1].parent).toBe(ctrl);
    expect(ls[2].parent).toBe(ls[1]);
    expect(ls[0].parent).toBeNull();
    const fx = ctrl.property("ADBE Effect Parade");
    expect(fx.property("Shake Amount").property(1).value).toBe(20);
    expect(fx.property("Shake Speed").property(1).value).toBe(6);
    expect(tf(ctrl, "ADBE Position").expression).toContain('effect("Shake Amount")("Slider")');
    expect(tf(ctrl, "ADBE Scale").value).toEqual([110, 110, 100]);
    expect(xy(tf(ctrl, "ADBE Position"))).toEqual([960, 540]);
  });

  it("selected layers mode rigs each layer, and running twice reuses the sliders", () => {
    const ls = solids(comp, 2);
    host.ok("kfk_shake", { mode: "layers" });
    host.ok("kfk_shake", { mode: "layers" });
    for (const l of ls) {
      expect(l.property("ADBE Effect Parade").numProperties).toBe(3);
      expect(tf(l, "ADBE Rotate Z").expression).toContain("Shake Rotation");
    }
  });
});

describe("Number Counter", () => {
  it("creates a text layer, a keyed Progress slider and a counting expression", () => {
    comp.time = 1;
    host.ok("kfk_counter", { from: 0, to: 2500, decimals: 1, prefix: '$"', suffix: "k", commas: true, duration: 2, ease: 60 });
    const l = comp.layer(1) as TextLayer;
    expect(l).toBeInstanceOf(TextLayer);
    const slider = l.property("ADBE Effect Parade").property("Progress").property(1);
    expect([slider.keyTime(1), slider.keyTime(2)]).toEqual([1, 3]);
    const expr: string = l.property("ADBE Text Properties").property("ADBE Text Document").expression;

    // Evaluate it the way AE's JavaScript engine would, at a few progress values.
    const run = (progress: number) => new Function("effect", `return (function(){ ${expr.replace(/;\s*$/, "").replace(/\n(?=[^\n]*$)/, "\nreturn ")} })()`)(() => () => progress);
    expect(run(0)).toBe('$"0.0k');
    expect(run(50)).toBe('$"1,250.0k');
    expect(run(100)).toBe('$"2,500.0k');
  });

  it("counts down and handles negatives", () => {
    host.ok("kfk_counter", { from: 10, to: -1000, decimals: 0, commas: true });
    const expr: string = comp.layer(1).property("ADBE Text Properties").property("ADBE Text Document").expression;
    const run = (p: number) => new Function("effect", `return (function(){ ${expr.replace(/\n(?=[^\n]*$)/, "\nreturn ")} })()`)(() => () => p);
    expect(run(0)).toBe("10");
    expect(run(100)).toBe("-1,000");
  });
});

describe("Layer Utilities", () => {
  it("batch rename with padding and order", () => {
    const ls = solids(comp, 3);
    host.ok("kfk_rename", { base: "Card", start: 9, pad: 3, order: "bottom" });
    expect(ls.map((l) => l.name)).toEqual(["Card 011", "Card 010", "Card 009"]);
  });

  it("null controller sits above the top selected layer, at their center", () => {
    const ls = solids(comp, 3, 100, 100);
    comp.selection = [ls[1], ls[2]];
    tf(ls[1], "ADBE Position").setValue([100, 100, 0]);
    tf(ls[2], "ADBE Position").setValue([300, 500, 0]);
    host.ok("kfk_nullController", { name: "Rig" });
    const n = comp.layer(2);
    expect(n.name).toBe("Rig");
    expect(comp.layer(1)).toBe(ls[0]);
    expect(comp.layer(3)).toBe(ls[1]);
    expect(xy(tf(n, "ADBE Position"))).toEqual([200, 300]);
    expect(ls[1].parent).toBe(n);
    expect(ls[2].parent).toBe(n);
    expect(ls[0].parent).toBeNull();
  });

  it("precompose each keeps positions in the stack", () => {
    const ls = solids(comp, 3);
    comp.selection = [ls[0], ls[2]];
    host.ok("kfk_precomposeEach");
    expect(comp.layerList.map((l) => l.name)).toEqual(["S3 comp", "S2", "S1 comp"]);
  });

  it("reverse order keeps the slots, including gaps", () => {
    const ls = solids(comp, 5); // S5..S1 top to bottom
    comp.selection = [ls[0], ls[2], ls[4]];
    host.ok("kfk_reverseOrder");
    expect(comp.layerList.map((l) => l.name)).toEqual(["S1", "S4", "S3", "S2", "S5"]);
  });

  it("reverse order matches a reference for 200 random selections", () => {
    for (let run = 0; run < 200; run++) {
      host = loadHost(SOURCE);
      comp = newComp();
      const n = 2 + (run % 7);
      const ls = solids(comp, n);
      const picked = ls.filter(() => Math.random() < 0.5);
      if (picked.length < 2) continue;
      comp.selection = picked;
      const before = comp.layerList.slice();
      const reversed = picked.slice().reverse();
      let k = 0;
      const want = before.map((l) => (picked.includes(l as AVLayer) ? reversed[k++] : l)).map((l) => l.name);
      host.ok("kfk_reverseOrder");
      expect(comp.layerList.map((l) => l.name)).toEqual(want);
    }
  });

  it("work area to selection, clamped to the comp", () => {
    const ls = solids(comp, 2);
    ls[0].inPoint = 2;
    ls[0].outPoint = 4;
    ls[1].inPoint = 3;
    ls[1].outPoint = 20;
    host.ok("kfk_workArea");
    expect([comp.workAreaStart, comp.workAreaDuration]).toEqual([2, 8]);
  });

  it("render queue: active comp, project selection, and a missing template", () => {
    host.ok("kfk_renderQueue", { template: "Lossless" });
    expect(host.app.project.renderQueue.queued.map((q) => [q.comp.name, q.template])).toEqual([["Main", "Lossless"]]);
    const other = newComp();
    other.name = "Other";
    host.app.project.selection = [other, comp];
    const msg = host.ok("kfk_renderQueue", { template: "Nope" });
    expect(msg).toContain('Queued 2 comps. Template "Nope" was not found');
  });
});

describe("Quick layers (existing)", () => {
  it("adds, counts and removes adjustment and text layers", () => {
    comp.time = 1;
    host.ok("kfk_addAdjustment", 2);
    host.ok("kfk_addText", "Hi", 0);
    expect(host.ok("kfk_count", "adjustment")).toBe("1");
    expect(host.ok("kfk_count", "text")).toBe("1");
    const adj = comp.layerList.find((l) => l.adjustmentLayer)!;
    expect([adj.inPoint, adj.outPoint]).toEqual([1, 3]);
    expect(host.ok("kfk_remove", "text")).toBe("1,0");
    expect(host.ok("kfk_count", "text")).toBe("0");
  });
});

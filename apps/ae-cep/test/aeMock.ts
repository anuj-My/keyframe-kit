/**
 * A simulated After Effects scripting DOM, just big enough to run jsx/host.jsx in Node.
 *
 * It follows the documented ExtendScript API (CompItem, AVLayer, Property, KeyframeEase…)
 * and is strict where real AE is strict: setValue throws on keyframed properties, ease
 * arrays must match the property's dimensions, influence must be 0.1–100, undo groups must
 * balance, and locked layers refuse changes.
 *
 * It is NOT After Effects. Passing tests mean the scripts' logic is right against the
 * documented API; behaviour inside the real app still needs a manual pass (see README).
 *
 * The scripts run in a separate vm context whose built-ins are cut down to ES3, so code
 * that uses JSON, Array.prototype.indexOf/map/forEach, Object.keys, String.trim etc. fails.
 */
import vm from "node:vm";

type Vec = number[];
type Val = number | Vec | any;

/** Copies values into this realm (sandbox arrays lack map/some/…, which the mock itself uses). */
const clone = (v: Val): Val => (Array.isArray(v) ? Array.from(v) : v && typeof v === "object" && !(v instanceof Shape) ? { ...v } : v);

export class KeyframeEase {
  constructor(
    public speed: number,
    public influence: number,
  ) {}
}

export class Shape {
  vertices: Vec[] = [];
  closed = false;
}

export const PropertyType = { PROPERTY: 6212, INDEXED_GROUP: 6213, NAMED_GROUP: 6214 };
export const PropertyValueType = {
  NO_VALUE: 6412,
  ThreeD_SPATIAL: 6413,
  ThreeD: 6414,
  TwoD_SPATIAL: 6415,
  TwoD: 6416,
  OneD: 6417,
  COLOR: 6418,
  CUSTOM_VALUE: 6419,
  MARKER: 6420,
  LAYER_INDEX: 6421,
  MASK_INDEX: 6422,
  SHAPE: 6423,
  TEXT_DOCUMENT: 6424,
};
export const KeyframeInterpolationType = { LINEAR: 6612, BEZIER: 6613, HOLD: 6614 };

interface Key {
  time: number;
  value: Val;
  inType: number;
  outType: number;
  inEase: KeyframeEase[];
  outEase: KeyframeEase[];
  selected: boolean;
}

function dimsFor(vt: number): number {
  if (vt === PropertyValueType.TwoD) return 2;
  if (vt === PropertyValueType.ThreeD) return 3;
  return 1;
}

abstract class Base {
  parentProperty: Group | null = null;
  enabled = true;
  constructor(
    public matchName: string,
    public name: string,
  ) {}
  get layer(): Layer {
    let p: any = this;
    while (p && !(p instanceof Layer)) p = p.parentProperty;
    return p;
  }
  checkLocked() {
    const l = this.layer;
    if (l && l.locked) throw new Error(`Layer "${l.name}" is locked.`);
  }
  /** Deletes this property or group from its parent (masks, effects). */
  remove() {
    this.checkLocked();
    const p = this.parentProperty!;
    p.children.splice(p.children.indexOf(this as any), 1);
  }
}

export class Property extends Base {
  readonly propertyType = PropertyType.PROPERTY;
  keys: Key[] = [];
  private _value: Val;
  private _expr = "";
  canSetExpression = true;
  dimensionsSeparated = false;
  /** Set by the test to simulate a selection in the timeline. */
  isSelected = false;

  constructor(
    matchName: string,
    name: string,
    value: Val,
    public propertyValueType: number,
  ) {
    super(matchName, name);
    this._value = clone(value);
  }

  get numKeys() {
    return this.keys.length;
  }
  get value(): Val {
    return toSandbox(this.valueAtTime(this.layer?.containingComp.time ?? 0, false));
  }
  get canVaryOverTime() {
    return this.propertyValueType !== PropertyValueType.NO_VALUE;
  }
  get isTimeVarying() {
    return this.keys.length > 0 || this._expr !== "";
  }
  get expression() {
    return this._expr;
  }
  set expression(s: string) {
    if (!this.canSetExpression) throw new Error(`Can't set an expression on ${this.name}.`);
    this.checkLocked();
    if (typeof s !== "string") throw new Error("expression must be a string");
    this._expr = s;
  }
  get expressionEnabled() {
    return this._expr !== "";
  }

  setValue(v: Val) {
    this.checkLocked();
    if (this.keys.length) throw new Error(`Can't use setValue on "${this.name}" because it has keyframes.`);
    this.assertShape(v);
    this._value = clone(v);
  }
  private assertShape(v: Val) {
    const t = this.propertyValueType;
    if (t === PropertyValueType.OneD && typeof v !== "number") throw new Error(`${this.name} needs a number, got ${JSON.stringify(v)}`);
    if ((t === PropertyValueType.TwoD || t === PropertyValueType.TwoD_SPATIAL) && !(isVec(v) && v.length >= 2))
      throw new Error(`${this.name} needs [x, y], got ${JSON.stringify(v)}`);
    if ((t === PropertyValueType.ThreeD || t === PropertyValueType.ThreeD_SPATIAL) && !(isVec(v) && v.length >= 2))
      throw new Error(`${this.name} needs [x, y(, z)], got ${JSON.stringify(v)}`);
    if (t === PropertyValueType.SHAPE && !(v instanceof Shape)) throw new Error(`${this.name} needs a Shape`);
    if (isVec(v) && Array.from(v as Vec).some((x: number) => typeof x !== "number" || !Number.isFinite(x))) throw new Error(`${this.name}: non-finite value ${JSON.stringify(v)}`);
    if (typeof v === "number" && !Number.isFinite(v)) throw new Error(`${this.name}: non-finite value ${v}`);
  }
  private normalize(v: Val): Val {
    // AE pads 2D values given to 3D properties (Scale, Position) with the current z.
    const t = this.propertyValueType;
    if ((t === PropertyValueType.ThreeD || t === PropertyValueType.ThreeD_SPATIAL) && isVec(v) && v.length === 2) {
      const cur = this._value as Vec;
      return [v[0], v[1], cur.length > 2 ? cur[2] : 0];
    }
    return clone(v);
  }
  setValueAtTime(t: number, v: Val) {
    this.checkLocked();
    if (!this.canVaryOverTime) throw new Error(`${this.name} can't be keyframed.`);
    this.assertShape(v);
    const val = this.normalize(v);
    const dims = dimsFor(this.propertyValueType);
    const existing = this.keys.find((k) => Math.abs(k.time - t) < 1e-6);
    if (existing) {
      existing.value = val;
      return;
    }
    this.keys.push({
      time: t,
      value: val,
      inType: KeyframeInterpolationType.LINEAR,
      outType: KeyframeInterpolationType.LINEAR,
      inEase: Array.from({ length: dims }, () => new KeyframeEase(0, 16.666)),
      outEase: Array.from({ length: dims }, () => new KeyframeEase(0, 16.666)),
      selected: false,
    });
    this.keys.sort((a, b) => a.time - b.time);
  }
  private k(i: number): Key {
    if (!Number.isInteger(i) || i < 1 || i > this.keys.length) throw new Error(`Key index ${i} out of range (1..${this.keys.length}) on ${this.name}`);
    return this.keys[i - 1];
  }
  keyTime(i: number) {
    return this.k(i).time;
  }
  keyValue(i: number) {
    return toSandbox(clone(this.k(i).value));
  }
  setValueAtKey(i: number, v: Val) {
    this.checkLocked();
    this.assertShape(v);
    this.k(i).value = this.normalize(v);
  }
  removeKey(i: number) {
    this.checkLocked();
    this.k(i);
    this.keys.splice(i - 1, 1);
  }
  nearestKeyIndex(t: number) {
    if (!this.keys.length) throw new Error("No keys");
    let best = 1;
    this.keys.forEach((k, i) => {
      if (Math.abs(k.time - t) < Math.abs(this.keys[best - 1].time - t)) best = i + 1;
    });
    return best;
  }
  get selectedKeys() {
    const out: number[] = [];
    this.keys.forEach((k, i) => k.selected && out.push(i + 1));
    return toSandbox(out);
  }
  keyInTemporalEase(i: number) {
    return toSandbox(this.k(i).inEase.slice());
  }
  keyOutTemporalEase(i: number) {
    return toSandbox(this.k(i).outEase.slice());
  }
  keyInInterpolationType(i: number) {
    return this.k(i).inType;
  }
  keyOutInterpolationType(i: number) {
    return this.k(i).outType;
  }
  setTemporalEaseAtKey(i: number, inE: KeyframeEase[], outE?: KeyframeEase[]) {
    this.checkLocked();
    const key = this.k(i);
    const dims = dimsFor(this.propertyValueType);
    for (const arr of [inE, outE ?? inE]) {
      if (!arr || arr.length !== dims) throw new Error(`${this.name} needs ${dims} KeyframeEase objects, got ${arr?.length}`);
      for (const e of arr) {
        if (!(e instanceof KeyframeEase)) throw new Error("Not a KeyframeEase");
        if (e.influence < 0.1 || e.influence > 100) throw new Error(`Influence ${e.influence} out of range 0.1..100`);
      }
    }
    key.inEase = Array.from(inE);
    key.outEase = Array.from(outE ?? inE);
  }
  setInterpolationTypeAtKey(i: number, inT: number, outT?: number) {
    this.checkLocked();
    const valid = Object.values(KeyframeInterpolationType);
    if (!valid.includes(inT) || (outT !== undefined && !valid.includes(outT))) throw new Error("Bad interpolation type");
    const key = this.k(i);
    key.inType = inT;
    key.outType = outT ?? inT;
  }

  /** Linear interpolation between keys (enough for checking end states). */
  valueAtTime(t: number, _preExpression: boolean): Val {
    if (!this.keys.length) return toSandbox(clone(this._value));
    const ks = this.keys;
    if (t <= ks[0].time) return toSandbox(clone(ks[0].value));
    if (t >= ks[ks.length - 1].time) return toSandbox(clone(ks[ks.length - 1].value));
    for (let i = 0; i < ks.length - 1; i++) {
      const a = ks[i];
      const b = ks[i + 1];
      if (t >= a.time && t <= b.time) {
        if (a.outType === KeyframeInterpolationType.HOLD) return toSandbox(clone(a.value));
        const f = (t - a.time) / (b.time - a.time);
        if (typeof a.value === "number") return a.value + (b.value - a.value) * f;
        return toSandbox((a.value as Vec).map((x, j) => x + ((b.value as Vec)[j] - x) * f));
      }
    }
    return toSandbox(clone(this._value));
  }
  /** Shifts keys in time (used when a layer's startTime moves). */
  shiftKeys(d: number) {
    for (const k of this.keys) k.time += d;
  }
}

function isVec(v: unknown): v is Vec {
  return Array.isArray(v) || (v != null && typeof v === "object" && typeof (v as any).length === "number" && !(v instanceof Shape));
}

/** Templates addProperty can create, by matchName. */
const FACTORIES: Record<string, () => Base> = {
  "ADBE Slider Control": () => group("ADBE Slider Control", "Slider Control", [prop("ADBE Slider Control-0001", "Slider", 0, PropertyValueType.OneD)]),
  "ADBE Gaussian Blur 2": () =>
    group("ADBE Gaussian Blur 2", "Gaussian Blur", [
      prop("ADBE Gaussian Blur 2-0001", "Blurriness", 0, PropertyValueType.OneD),
      prop("ADBE Gaussian Blur 2-0002", "Blur Dimensions", 1, PropertyValueType.OneD),
      prop("ADBE Gaussian Blur 2-0003", "Repeat Edge Pixels", 0, PropertyValueType.OneD),
    ]),
  "ADBE Mask Atom": () =>
    group("ADBE Mask Atom", "Mask 1", [
      prop("ADBE Mask Shape", "Mask Path", new Shape(), PropertyValueType.SHAPE),
      prop("ADBE Mask Feather", "Mask Feather", [0, 0], PropertyValueType.TwoD),
      prop("ADBE Mask Opacity", "Mask Opacity", 100, PropertyValueType.OneD),
    ]),
  "ADBE Text Animator": () =>
    group("ADBE Text Animator", "Animator 1", [
      group("ADBE Text Selectors", "Range Selectors", [], { "ADBE Text Selector": true }),
      group("ADBE Text Animator Properties", "Properties", [], { "ADBE Text Opacity": true, "ADBE Text Position 3D": true }),
    ]),
  "ADBE Text Selector": () =>
    group("ADBE Text Selector", "Range Selector 1", [
      prop("ADBE Text Percent Start", "Start", 0, PropertyValueType.OneD),
      prop("ADBE Text Percent End", "End", 100, PropertyValueType.OneD),
      prop("ADBE Text Percent Offset", "Offset", 0, PropertyValueType.OneD),
    ]),
  "ADBE Text Opacity": () => prop("ADBE Text Opacity", "Opacity", 100, PropertyValueType.OneD),
  "ADBE Text Position 3D": () => prop("ADBE Text Position 3D", "Position", [0, 0, 0], PropertyValueType.ThreeD_SPATIAL),
};

export class Group extends Base {
  propertyType = PropertyType.NAMED_GROUP;
  children: Base[] = [];
  /** matchNames addProperty accepts; null = none. */
  accepts: Record<string, boolean> | null = null;

  get numProperties() {
    return this.children.length;
  }
  property(key: string | number): any {
    if (typeof key === "number") return this.children[key - 1] ?? null;
    return this.children.find((c) => c.matchName === key || c.name === key) ?? null;
  }
  canAddProperty(m: string) {
    return !!this.accepts?.[m] && !!FACTORIES[m];
  }
  addProperty(m: string) {
    this.checkLocked();
    if (!this.canAddProperty(m)) throw new Error(`Can't add ${m} to ${this.name}`);
    const child = FACTORIES[m]();
    // AE numbers new items: "Mask 1", "Mask 2"…
    const same = this.children.filter((c) => c.matchName === m).length;
    child.name = child.name.replace(/ 1$/, ` ${same + 1}`);
    child.parentProperty = this;
    this.children.push(child);
    return child;
  }
}

function prop(m: string, n: string, v: Val, vt: number) {
  return new Property(m, n, v, vt);
}
function group(m: string, n: string, children: Base[], accepts: Record<string, boolean> | null = null): Group {
  const g = new Group(m, n);
  g.accepts = accepts;
  g.propertyType = accepts && m !== "ADBE Text Animator Properties" ? PropertyType.INDEXED_GROUP : PropertyType.NAMED_GROUP;
  for (const c of children) {
    c.parentProperty = g;
    g.children.push(c);
  }
  return g;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export class Layer extends Group {
  containingComp!: CompItem;
  locked = false;
  label = 0;
  threeDLayer = false;
  adjustmentLayer = false;
  private _parent: Layer | null = null;
  private _start = 0;
  private _in = 0;
  private _out = 10;
  source: { width: number; height: number; name: string } | null = null;

  constructor(name: string) {
    super("ADBE AV Layer", name);
    this.parentProperty = null;
  }
  get index() {
    return this.containingComp.layerList.indexOf(this) + 1;
  }
  get startTime() {
    return this._start;
  }
  set startTime(t: number) {
    this.checkLocked();
    const d = t - this._start;
    this._start = t;
    this._in += d;
    this._out += d;
    for (const p of allProps(this)) p.shiftKeys(d);
  }
  get inPoint() {
    return this._in;
  }
  set inPoint(t: number) {
    this.checkLocked();
    this._in = t;
  }
  get outPoint() {
    return this._out;
  }
  set outPoint(t: number) {
    this.checkLocked();
    this._out = t;
  }
  get parent() {
    return this._parent;
  }
  set parent(p: Layer | null) {
    this.checkLocked();
    if (p === this) throw new Error("A layer can't be its own parent.");
    if (p && p.containingComp !== this.containingComp) throw new Error("Parent must be in the same comp.");
    this._parent = p;
  }
  get selected() {
    return this.containingComp.selection.includes(this);
  }
  remove() {
    this.checkLocked();
    const list = this.containingComp.layerList;
    list.splice(list.indexOf(this), 1);
  }
  moveToBeginning() {
    const list = this.containingComp.layerList;
    list.splice(list.indexOf(this), 1);
    list.unshift(this);
  }
  moveToEnd() {
    const list = this.containingComp.layerList;
    list.splice(list.indexOf(this), 1);
    list.push(this);
  }
  moveBefore(other: Layer) {
    this.move(other, 0);
  }
  moveAfter(other: Layer) {
    this.move(other, 1);
  }
  private move(other: Layer, after: number) {
    if (!(other instanceof Layer)) throw new Error("moveBefore/After needs a layer");
    if (other === this) throw new Error("Can't move a layer relative to itself");
    const list = this.containingComp.layerList;
    list.splice(list.indexOf(this), 1);
    list.splice(list.indexOf(other) + after, 0, this);
  }
}

function allProps(g: Group): Property[] {
  const out: Property[] = [];
  for (const c of g.children) {
    if (c instanceof Property) out.push(c);
    else if (c instanceof Group) out.push(...allProps(c));
  }
  return out;
}

function transformGroup(w: number, h: number, pos: Vec) {
  return group("ADBE Transform Group", "Transform", [
    prop("ADBE Anchor Point", "Anchor Point", [w / 2, h / 2, 0], PropertyValueType.ThreeD_SPATIAL),
    prop("ADBE Position", "Position", [pos[0], pos[1], 0], PropertyValueType.ThreeD_SPATIAL),
    prop("ADBE Position_0", "X Position", pos[0], PropertyValueType.OneD),
    prop("ADBE Position_1", "Y Position", pos[1], PropertyValueType.OneD),
    prop("ADBE Scale", "Scale", [100, 100, 100], PropertyValueType.ThreeD),
    prop("ADBE Rotate Z", "Rotation", 0, PropertyValueType.OneD),
    prop("ADBE Opacity", "Opacity", 100, PropertyValueType.OneD),
  ]);
}

export class AVLayer extends Layer {
  /** Content rect in layer space; tests may override it. */
  rect: Rect;
  constructor(name: string, w: number, h: number, comp: CompItem) {
    super(name);
    this.containingComp = comp;
    this.rect = { left: 0, top: 0, width: w, height: h };
    this.source = { width: w, height: h, name };
    for (const g of [
      transformGroup(w, h, [comp.width / 2, comp.height / 2]),
      group("ADBE Effect Parade", "Effects", [], { "ADBE Slider Control": true, "ADBE Gaussian Blur 2": true }),
      group("ADBE Mask Parade", "Masks", [], { "ADBE Mask Atom": true }),
    ]) {
      g.parentProperty = this;
      this.children.push(g);
    }
    (this as any).propertyType = PropertyType.NAMED_GROUP;
  }
  sourceRectAtTime(_t: number, _extents: boolean) {
    return { ...this.rect };
  }
}

export class TextLayer extends AVLayer {
  constructor(text: string, comp: CompItem) {
    super(text || "Text", 400, 80, comp);
    this.source = null;
    // Text content is centered on the anchor, like AE's point text.
    this.rect = { left: -200, top: -60, width: 400, height: 80 };
    this.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([0, 0, 0]);
    const doc = { text, fontSize: 36, fillColor: [1, 1, 1], justification: 0, font: "Arial" };
    const textGroup = group("ADBE Text Properties", "Text", [
      prop("ADBE Text Document", "Source Text", doc, PropertyValueType.TEXT_DOCUMENT),
      group("ADBE Text Animators", "Animators", [], { "ADBE Text Animator": true }),
    ]);
    textGroup.parentProperty = this;
    this.children.unshift(textGroup);
  }
}

export class ShapeLayer extends AVLayer {}
export class CameraLayer extends Layer {
  constructor(name: string, comp: CompItem) {
    super(name);
    this.containingComp = comp;
    const tg = transformGroup(0, 0, [comp.width / 2, comp.height / 2]);
    tg.parentProperty = this;
    this.children.push(tg);
  }
}
export class LightLayer extends CameraLayer {}

export class LayerCollection {
  constructor(private comp: CompItem) {}
  private add<T extends Layer>(layer: T, duration?: number): T {
    layer.containingComp = this.comp;
    (layer as any)._out = duration ?? this.comp.duration;
    this.comp.layerList.unshift(layer); // new layers go on top
    return layer;
  }
  addSolid(_color: Vec, name: string, w: number, h: number, _par: number, duration?: number) {
    return this.add(new AVLayer(name, w, h, this.comp), duration);
  }
  addNull(duration?: number) {
    const l = new AVLayer("Null 1", 100, 100, this.comp);
    return this.add(l, duration);
  }
  addText(text?: string) {
    return this.add(new TextLayer(text ?? "", this.comp));
  }
  addShape() {
    return this.add(new ShapeLayer("Shape Layer 1", 100, 100, this.comp));
  }
  addCamera(name: string) {
    return this.add(new CameraLayer(name, this.comp));
  }
  precompose(indices: number[], name: string, moveAll: boolean) {
    if (!Array.isArray(indices) && !isVec(indices)) throw new Error("precompose needs an array of indices");
    const list = this.comp.layerList;
    const idx = Array.from(indices as ArrayLike<number>);
    if (idx.length !== 1) throw new Error("mock supports one layer per precompose");
    const old = list[idx[0] - 1];
    if (!old) throw new Error(`No layer ${idx[0]}`);
    const inner = new CompItem(name, this.comp.width, this.comp.height, this.comp.duration);
    inner.layerList.push(old);
    old.containingComp = inner;
    const repl = new AVLayer(name, this.comp.width, this.comp.height, this.comp);
    (repl as any).precomposed = { moveAll, inner };
    list[idx[0] - 1] = repl;
    app.project.items.push(inner);
    return inner;
  }
}

export class CompItem {
  layerList: Layer[] = [];
  layers = new LayerCollection(this);
  time = 0;
  frameDuration = 1 / 30;
  displayStartTime = 0;
  pixelAspect = 1;
  workAreaStart = 0;
  workAreaDuration: number;
  /** Layers in selection order (tests set this). */
  selection: Layer[] = [];
  constructor(
    public name: string,
    public width = 1920,
    public height = 1080,
    public duration = 10,
  ) {
    this.workAreaDuration = duration;
  }
  get numLayers() {
    return this.layerList.length;
  }
  layer(i: number) {
    const l = this.layerList[i - 1];
    if (!l) throw new Error(`No layer at index ${i}`);
    return l;
  }
  get selectedLayers() {
    return toSandbox(this.selection.filter((l) => this.layerList.includes(l)));
  }
  get selectedProperties() {
    const out: Base[] = [];
    for (const l of this.layerList) for (const p of allProps(l)) if (p.isSelected) out.push(p);
    return toSandbox(out);
  }
}

export interface RQItem {
  comp: CompItem;
  template: string | null;
}

class App {
  version = "24.0.0 (mock)";
  undoDepth = 0;
  undoGroups: string[] = [];
  purged: number[] = [];
  templates = ["H.264 - Match Render Settings - 15 Mbps", "Lossless"];
  project = {
    activeItem: null as CompItem | null,
    selection: [] as unknown[],
    items: [] as CompItem[],
    renderQueue: { queued: [] as RQItem[], items: { add: (c: CompItem) => this.queue(c) } },
  };
  private queue(c: CompItem) {
    if (!(c instanceof CompItem)) throw new Error("Render queue needs a comp");
    const entry: RQItem = { comp: c, template: null };
    this.project.renderQueue.queued.push(entry);
    const templates = this.templates;
    return {
      outputModule: (i: number) => ({
        applyTemplate(name: string) {
          if (i !== 1) throw new Error("No output module " + i);
          if (!templates.includes(name)) throw new Error(`No output module template named "${name}"`);
          entry.template = name;
        },
      }),
    };
  }
  beginUndoGroup(name: string) {
    this.undoDepth++;
    this.undoGroups.push(name);
  }
  endUndoGroup() {
    if (this.undoDepth <= 0) throw new Error("endUndoGroup without beginUndoGroup");
    this.undoDepth--;
  }
  purge(target: number) {
    this.purged.push(target);
  }
}

export let app = new App();

let sandbox: vm.Context | null = null;
let SandboxArray: ArrayConstructor = Array;

/** Arrays handed to the scripts are sandbox arrays, so ES5 methods on them are missing too. */
export function toSandbox<T>(v: T): T {
  if (!Array.isArray(v) || !sandbox) return v;
  const a = new SandboxArray();
  for (const x of v) a.push(x);
  return a as unknown as T;
}

/** ES5+ built-ins that ExtendScript doesn't have. */
const ES5_ONLY = `
  delete Array.prototype.indexOf; delete Array.prototype.lastIndexOf; delete Array.prototype.forEach;
  delete Array.prototype.map; delete Array.prototype.filter; delete Array.prototype.reduce;
  delete Array.prototype.reduceRight; delete Array.prototype.some; delete Array.prototype.every;
  delete Array.prototype.find; delete Array.prototype.includes; delete Array.isArray; delete Array.from;
  delete Object.keys; delete Object.create; delete Object.defineProperty; delete Object.assign; delete Object.entries;
  delete String.prototype.trim; delete String.prototype.includes; delete String.prototype.startsWith;
  delete String.prototype.endsWith; delete String.prototype.repeat; delete String.prototype.padStart;
  delete Function.prototype.bind; delete Date.now; delete this.JSON; delete this.Promise; delete this.Map; delete this.Set;
`;

export interface Host {
  app: App;
  /** Calls a host function the way the panel does and returns its string result. */
  call(fn: string, ...args: unknown[]): string;
  /** Like call, but throws on "ERR:" results. */
  ok(fn: string, ...args: unknown[]): string;
  eval(code: string): string;
}

/** Fresh app + a vm context with host.jsx loaded. */
export function loadHost(source: string): Host {
  app = new App();
  sandbox = vm.createContext({});
  vm.runInContext(ES5_ONLY, sandbox);
  SandboxArray = vm.runInContext("Array", sandbox);
  Object.assign(sandbox, {
    app,
    CompItem,
    AVLayer,
    TextLayer,
    ShapeLayer,
    CameraLayer,
    LightLayer,
    KeyframeEase,
    Shape,
    PropertyType,
    PropertyValueType,
    KeyframeInterpolationType,
    PurgeTarget: { ALL_CACHES: 3, UNDO_CACHES: 0, SNAPSHOT_CACHES: 1, IMAGE_CACHES: 2 },
    ParagraphJustification: { LEFT_JUSTIFY: 7413, CENTER_JUSTIFY: 7415, RIGHT_JUSTIFY: 7414 },
  });
  vm.runInContext(source, sandbox, { filename: "host.jsx" });
  const ctx = sandbox;
  const host: Host = {
    app,
    eval: (code) => String(vm.runInContext(code, ctx)),
    call(fn, ...args) {
      // Same as the panel: arguments travel as JSON literals inside the script text.
      return host.eval(`${fn}(${args.map((a) => JSON.stringify(a)).join(", ")})`);
    },
    ok(fn, ...args) {
      const r = host.call(fn, ...args);
      if (r.startsWith("ERR:")) throw new Error(`${fn} failed: ${r}`);
      if (app.undoDepth !== 0) throw new Error(`${fn} left ${app.undoDepth} undo group(s) open`);
      return r;
    },
  };
  return host;
}

// ---------- scene helpers for tests ----------

export function newComp(w = 1920, h = 1080, duration = 10): CompItem {
  const c = new CompItem("Main", w, h, duration);
  app.project.activeItem = c;
  app.project.items.push(c);
  return c;
}

/** Adds n solids (top of the timeline = last added) and selects them top to bottom. */
export function solids(comp: CompItem, n: number, w = 1920, h = 1080): AVLayer[] {
  const out: AVLayer[] = [];
  for (let i = 0; i < n; i++) out.push(comp.layers.addSolid([1, 1, 1], `S${i + 1}`, w, h, 1, comp.duration) as AVLayer);
  out.reverse(); // top first
  comp.selection = out.slice();
  return out;
}

export function tf(layer: Layer, m: string): Property {
  return layer.property("ADBE Transform Group").property(m);
}

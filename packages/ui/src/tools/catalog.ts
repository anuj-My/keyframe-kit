import { cacheTool } from "./cache";
import { layersTool } from "./layers";
import type { FormTool, SelectField, ToolDef } from "./types";

const AE = ["aftereffects"] as const;

const ANIM_STYLES: SelectField["options"] = [
  ["fade", "Fade"],
  ["pop", "Pop (overshoot)"],
  ["zoom", "Zoom"],
  ["rise", "Rise"],
  ["slide-left", "Slide from left"],
  ["slide-right", "Slide from right"],
  ["slide-up", "Slide from top"],
  ["slide-down", "Slide from bottom"],
];

const LAYER_ORDER: SelectField["options"] = [
  ["top", "Top to bottom"],
  ["bottom", "Bottom to top"],
  ["selection", "Selection order"],
  ["random", "Random"],
];

function aeTool(t: Omit<FormTool, "kind" | "hosts" | "needsScripts">): FormTool {
  return { ...t, kind: "form", hosts: [...AE], needsScripts: true };
}

export const gridTool = aeTool({
  id: "grid",
  name: "Grid Layout",
  category: "Layout",
  summary: "Split-screen grids from selected layers, with staggered animations.",
  fields: [
    { type: "number", key: "cols", label: "Columns", default: 0, min: 0, max: 20, unit: "0 = auto" },
    { type: "number", key: "rows", label: "Rows", default: 0, min: 0, max: 20, unit: "0 = auto" },
    { type: "number", key: "gap", label: "Gap", default: 20, min: 0, unit: "px" },
    { type: "number", key: "padding", label: "Padding", default: 40, min: 0, unit: "px" },
    {
      type: "select",
      key: "fit",
      label: "Fit",
      default: "cover",
      options: [
        ["cover", "Fill cell (crop)"],
        ["contain", "Fit inside cell"],
        ["none", "Keep size"],
      ],
    },
    { type: "select", key: "placement", label: "Placement", default: "top", options: LAYER_ORDER.filter(([v]) => v !== "random") },
    { type: "select", key: "anim", label: "Animation", default: "pop", options: [["none", "None"], ...ANIM_STYLES] },
    {
      type: "select",
      key: "animOrder",
      label: "Animate order",
      default: "sequence",
      options: [
        ["sequence", "One by one"],
        ["reverse", "Reverse"],
        ["center", "Center out"],
        ["diagonal", "Diagonal sweep"],
        ["random", "Random"],
        ["together", "All together"],
      ],
    },
    { type: "number", key: "duration", label: "Duration", default: 0.6, min: 0, step: 0.1, unit: "s" },
    { type: "number", key: "stagger", label: "Stagger", default: 0.08, min: 0, step: 0.02, unit: "s" },
    { type: "number", key: "ease", label: "Ease", default: 75, min: 0, max: 100, unit: "%" },
  ],
  actions: [{ label: "Make grid", fn: "kfk_grid", primary: true }],
  help: "Select the layers in the timeline, then click Make grid. Animation starts at the playhead. Ctrl/Cmd+Z undoes it in one step.",
});

export const animateTool = aeTool({
  id: "animate",
  name: "Animate In / Out",
  category: "Animation",
  summary: "Fade, pop, zoom, slide, blur and type-on presets in one click.",
  fields: [
    { type: "select", key: "style", label: "Style", default: "pop", options: [...ANIM_STYLES, ["blur", "Blur"], ["typewriter", "Type on (text)"]] },
    {
      type: "select",
      key: "at",
      label: "Timing",
      default: "layer",
      options: [
        ["layer", "At each layer's in / out point"],
        ["playhead", "At the playhead"],
      ],
    },
    { type: "number", key: "duration", label: "Duration", default: 0.5, min: 0.05, step: 0.1, unit: "s" },
    { type: "number", key: "stagger", label: "Stagger", default: 0, min: 0, step: 0.05, unit: "s" },
    { type: "select", key: "order", label: "Stagger order", default: "top", options: LAYER_ORDER },
    { type: "number", key: "ease", label: "Ease", default: 70, min: 0, max: 100, unit: "%" },
  ],
  actions: [
    { label: "Animate in", fn: "kfk_animate", args: { direction: "in" }, primary: true },
    { label: "Animate out", fn: "kfk_animate", args: { direction: "out" } },
    { label: "In + out", fn: "kfk_animate", args: { direction: "both" } },
  ],
  help: "Keeps each layer's current look as the resting state. Works on any layer; Type on needs text layers.",
});

export const easeTool = aeTool({
  id: "ease",
  name: "Ease Keyframes",
  category: "Keyframes",
  summary: "Ease presets and custom influence for selected keyframes.",
  fields: [
    { type: "number", key: "easeIn", label: "Ease in", default: 60, min: 0, max: 100, unit: "% (0 = linear)" },
    { type: "number", key: "easeOut", label: "Ease out", default: 60, min: 0, max: 100, unit: "% (0 = linear)" },
  ],
  actions: [
    { label: "Apply custom", fn: "kfk_ease", args: { type: "bezier" }, primary: true },
    { label: "Easy ease", fn: "kfk_ease", args: { type: "bezier", easeIn: 33.33, easeOut: 33.33 } },
    { label: "Smooth", fn: "kfk_ease", args: { type: "bezier", easeIn: 60, easeOut: 60 } },
    { label: "Strong", fn: "kfk_ease", args: { type: "bezier", easeIn: 90, easeOut: 90 } },
    { label: "Snap out", fn: "kfk_ease", args: { type: "bezier", easeIn: 90, easeOut: 10 }, title: "Fast start, long settle" },
    { label: "Snap in", fn: "kfk_ease", args: { type: "bezier", easeIn: 10, easeOut: 90 }, title: "Slow start, fast arrival" },
    { label: "Linear", fn: "kfk_ease", args: { type: "linear" } },
    { label: "Hold", fn: "kfk_ease", args: { type: "hold" } },
  ],
  help: "Select keyframes in the timeline first. Influence controls how long the ease lasts; higher is smoother.",
});

const anchorAction = (label: string, x: number, y: number) => ({ label, fn: "kfk_anchor", args: { x, y }, title: "Move anchor point" });
export const anchorTool = aeTool({
  id: "anchor",
  name: "Anchor Point",
  category: "Layout",
  summary: "Move the anchor to any corner, edge or center without moving the layer.",
  fields: [],
  actionLayout: "grid3",
  actions: [
    anchorAction("↖", 0, 0),
    anchorAction("↑", 0.5, 0),
    anchorAction("↗", 1, 0),
    anchorAction("←", 0, 0.5),
    { ...anchorAction("●", 0.5, 0.5), primary: true },
    anchorAction("→", 1, 0.5),
    anchorAction("↙", 0, 1),
    anchorAction("↓", 0.5, 1),
    anchorAction("↘", 1, 1),
  ],
  help: "Uses each layer's visible content box at the playhead. Layers with a keyframed anchor are skipped.",
});

const alignAction = (label: string, mode: string, title: string) => ({ label, fn: "kfk_align", args: { mode }, title });
export const alignTool = aeTool({
  id: "align",
  name: "Align & Distribute",
  category: "Layout",
  summary: "Align layers to the comp or to each other, and space them evenly.",
  fields: [
    {
      type: "select",
      key: "to",
      label: "Align to",
      default: "comp",
      options: [
        ["comp", "Composition"],
        ["selection", "Selection"],
      ],
    },
  ],
  actionLayout: "grid3",
  actions: [
    alignAction("Left", "left", "Align left edges"),
    alignAction("Center H", "hcenter", "Center horizontally"),
    alignAction("Right", "right", "Align right edges"),
    alignAction("Top", "top", "Align top edges"),
    alignAction("Center V", "vcenter", "Center vertically"),
    alignAction("Bottom", "bottom", "Align bottom edges"),
    { ...alignAction("Center", "center", "Center both ways"), primary: true },
    alignAction("Space H", "distribute-h", "Distribute horizontally (3+ layers)"),
    alignAction("Space V", "distribute-v", "Distribute vertically (3+ layers)"),
  ],
  help: "Works on unparented layers using their visible bounds at the playhead. Keyframed positions move as a whole.",
});

export const staggerTool = aeTool({
  id: "stagger",
  name: "Stagger Layers",
  category: "Keyframes",
  summary: "Offset or sequence layers in time, with overlap.",
  fields: [
    {
      type: "select",
      key: "mode",
      label: "Mode",
      default: "offset",
      options: [
        ["offset", "Offset by frames"],
        ["sequence", "Sequence (end to start)"],
      ],
    },
    { type: "number", key: "frames", label: "Offset", default: 3, min: 0, unit: "frames" },
    { type: "number", key: "overlap", label: "Overlap", default: 0, min: 0, unit: "frames (sequence)" },
    { type: "select", key: "order", label: "Order", default: "top", options: LAYER_ORDER },
    {
      type: "select",
      key: "from",
      label: "Start",
      default: "first",
      options: [
        ["first", "At the earliest layer"],
        ["playhead", "At the playhead"],
      ],
    },
  ],
  actions: [{ label: "Stagger", fn: "kfk_stagger", primary: true }],
  help: "Select 2+ layers. Keyframes move with their layers.",
});

export const expressionTool = aeTool({
  id: "expressions",
  name: "Expression Presets",
  category: "Expressions",
  summary: "Wiggle, bounce, loops and spin without typing code.",
  fields: [
    { type: "number", key: "freq", label: "Frequency", default: 2, min: 0, step: 0.5, unit: "per second" },
    { type: "number", key: "amount", label: "Amount", default: 30, min: 0, unit: "px / % / °" },
    { type: "number", key: "decay", label: "Bounce decay", default: 6, min: 0.1, step: 0.5 },
    { type: "number", key: "speed", label: "Spin speed", default: 90, unit: "° per second" },
  ],
  actions: [
    { label: "Wiggle", fn: "kfk_expression", args: { preset: "wiggle" }, primary: true },
    { label: "Bounce", fn: "kfk_expression", args: { preset: "bounce" }, title: "Overshoot after each keyframe. Amount = % of speed." },
    { label: "Loop", fn: "kfk_expression", args: { preset: "loop-cycle" } },
    { label: "Ping-pong", fn: "kfk_expression", args: { preset: "loop-pingpong" } },
    { label: "Continue", fn: "kfk_expression", args: { preset: "loop-continue" } },
    { label: "Spin", fn: "kfk_expression", args: { preset: "spin" } },
    { label: "Remove", fn: "kfk_expression", args: { preset: "clear" }, title: "Remove expressions" },
  ],
  help: "Select properties in the timeline, or just layers: Wiggle goes on Position, Spin on Rotation, and loops/bounce on animated transform properties.",
});

export const shakeTool = aeTool({
  id: "shake",
  name: "Camera Shake",
  category: "Expressions",
  summary: "Handheld or impact shake with sliders you can keyframe.",
  fields: [
    {
      type: "select",
      key: "mode",
      label: "Shake",
      default: "comp",
      options: [
        ["comp", "Whole comp (control null)"],
        ["layers", "Selected layers"],
      ],
    },
    { type: "number", key: "amount", label: "Amount", default: 15, min: 0, unit: "px" },
    { type: "number", key: "speed", label: "Speed", default: 8, min: 0, step: 0.5, unit: "per second" },
    { type: "number", key: "rotation", label: "Rotation", default: 1, min: 0, step: 0.5, unit: "°" },
    { type: "number", key: "zoom", label: "Zoom", default: 105, min: 100, max: 200, unit: "% (hides edges)" },
  ],
  actions: [{ label: "Add shake", fn: "kfk_shake", primary: true }],
  help: 'Whole comp adds a "Shake Control" null and parents the top-level layers to it. Keyframe Shake Amount to 0 to stop the shake.',
});

export const counterTool = aeTool({
  id: "counter",
  name: "Number Counter",
  category: "Text",
  summary: "Animated count-up text with prefix, suffix, decimals and commas.",
  fields: [
    { type: "number", key: "from", label: "From", default: 0 },
    { type: "number", key: "to", label: "To", default: 1000 },
    { type: "number", key: "decimals", label: "Decimals", default: 0, min: 0, max: 6 },
    { type: "text", key: "prefix", label: "Prefix", default: "", placeholder: "$" },
    { type: "text", key: "suffix", label: "Suffix", default: "", placeholder: "%" },
    { type: "checkbox", key: "commas", label: "1,000 separators", default: true },
    { type: "number", key: "duration", label: "Duration", default: 2, min: 0.1, step: 0.5, unit: "s" },
    { type: "number", key: "ease", label: "Ease", default: 60, min: 0, max: 100, unit: "%" },
    { type: "number", key: "fontSize", label: "Font size", default: 0, min: 0, unit: "0 = auto" },
  ],
  actions: [{ label: "Add counter", fn: "kfk_counter", primary: true }],
  help: "Starts at the playhead. Change the font in the Character panel; retime with the Progress slider.",
});

export const renameTool = aeTool({
  id: "rename",
  name: "Batch Rename",
  category: "Utilities",
  summary: "Rename selected layers with numbering.",
  fields: [
    { type: "text", key: "base", label: "Name", default: "Layer" },
    { type: "number", key: "start", label: "Start at", default: 1, min: 0 },
    { type: "number", key: "pad", label: "Digits", default: 2, min: 0, max: 6 },
    { type: "select", key: "order", label: "Order", default: "top", options: LAYER_ORDER },
  ],
  actions: [{ label: "Rename", fn: "kfk_rename", primary: true }],
});

export const utilityTool = aeTool({
  id: "utilities",
  name: "Layer Utilities",
  category: "Utilities",
  summary: "Null controller, precompose each, reverse order, work area, render queue.",
  fields: [
    { type: "text", key: "name", label: "Null name", default: "Controller" },
    { type: "text", key: "template", label: "Output template", default: "", placeholder: "optional, e.g. H.264" },
  ],
  actions: [
    { label: "Null controller", fn: "kfk_nullController", primary: true, title: "Parent selected layers to a new null at their center" },
    { label: "Precompose each", fn: "kfk_precomposeEach", title: "Precompose every selected layer on its own" },
    { label: "Reverse order", fn: "kfk_reverseOrder", title: "Flip the stacking order of selected layers" },
    { label: "Work area to selection", fn: "kfk_workArea" },
    { label: "Add to render queue", fn: "kfk_renderQueue", title: "Comps selected in the Project panel, or the active comp" },
  ],
});

/** Every tool, in library order. */
export const TOOLS: ToolDef[] = [
  gridTool,
  alignTool,
  anchorTool,
  animateTool,
  easeTool,
  staggerTool,
  expressionTool,
  shakeTool,
  counterTool,
  layersTool,
  renameTool,
  utilityTool,
  cacheTool,
];

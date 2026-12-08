import type { HostId, IFileSystem, IHostAdapter, Settings } from "@kfk/core";

export type StatusKind = "info" | "ok" | "error";

/** What a tool's view gets from the panel shell. */
export interface ToolContext {
  adapter: IHostAdapter;
  fs: IFileSystem;
  home: string;
  settings: Settings;
  persist(): void;
  storage?: Storage;
  setStatus(msg: string, kind?: StatusKind): void;
  /** Runs fn and shows any error in the status bar. */
  run(fn: () => Promise<void>): Promise<void>;
}

export type Category = "Layout" | "Animation" | "Keyframes" | "Expressions" | "Text" | "Utilities" | "Cache";

export interface SelectField {
  type: "select";
  key: string;
  label: string;
  options: [value: string, label: string][];
  default: string;
}
export interface NumberField {
  type: "number";
  key: string;
  label: string;
  default: number;
  min?: number;
  max?: number;
  step?: number;
  /** Shown after the input, e.g. "px" or "%". */
  unit?: string;
}
export interface TextField {
  type: "text";
  key: string;
  label: string;
  default: string;
  placeholder?: string;
}
export interface CheckboxField {
  type: "checkbox";
  key: string;
  label: string;
  default: boolean;
}
export type Field = SelectField | NumberField | TextField | CheckboxField;
export type FieldValues = Record<string, string | number | boolean>;

/** A button that runs a host tool script with the form values plus `args`. */
export interface ToolAction {
  label: string;
  /** Host function, e.g. "kfk_grid". */
  fn: string;
  args?: FieldValues;
  primary?: boolean;
  title?: string;
}

interface ToolBase {
  id: string;
  name: string;
  category: Category;
  /** One line for the library card. */
  summary: string;
  /** Hosts the tool works in. */
  hosts: HostId[];
  /** Needs adapter.runTool (After Effects tool scripts). */
  needsScripts?: boolean;
  /** Short how-to shown under the form. */
  help?: string;
}

/** Most tools: a form plus buttons, rendered by form.ts. */
export interface FormTool extends ToolBase {
  kind: "form";
  fields: Field[];
  actions: ToolAction[];
  /** "grid3" lays the buttons out 3 per row (anchor picker, align). */
  actionLayout?: "row" | "grid3";
}

/** Tools with their own UI (cache cleaner, quick layers). */
export interface CustomTool extends ToolBase {
  kind: "custom";
  /** Builds the view once. onShow runs each time the tool is opened. */
  render(ctx: ToolContext): { el: HTMLElement; onShow?: () => void };
}

export type ToolDef = FormTool | CustomTool;

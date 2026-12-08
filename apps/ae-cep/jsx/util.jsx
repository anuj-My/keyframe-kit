/*
 * Keyframe Kit: After Effects host scripts (ExtendScript, ES3).
 *
 * scripts/build.mjs joins util.jsx and then every other file in apps/ae-cep/jsx
 * (alphabetical) into dist/ae-cep/jsx/host.jsx.
 * The panel calls the public kfk_* functions through CSInterface.evalScript. Each one
 * takes a single options object and returns a short message for the status bar, or
 * "ERR:<message>" on failure.
 *
 * ExtendScript is ES3: no let/const, arrow functions, JSON, Array.indexOf/forEach/map,
 * String.trim or Object.keys. test/jsx-es3.test.ts checks this.
 */

function kfk_wrap(fn) {
  try {
    var r = fn();
    return r === undefined ? "ok" : String(r);
  } catch (e) {
    return "ERR:" + (e && e.message ? e.message : String(e));
  }
}

/** Runs fn inside one undo group, so each panel button is one Ctrl+Z. */
function kfk_undo(name, fn) {
  app.beginUndoGroup("Keyframe Kit: " + name);
  try {
    return fn();
  } finally {
    app.endUndoGroup();
  }
}

function kfk_activeComp() {
  var item = app.project ? app.project.activeItem : null;
  if (!item || !(item instanceof CompItem)) {
    throw new Error("Open a composition and click in its timeline first.");
  }
  return item;
}

/** Selected, unlocked layers of the comp, in the order they were selected. */
function kfk_selected(comp, min) {
  var sel = comp.selectedLayers;
  var out = [];
  for (var i = 0; i < sel.length; i++) {
    if (!sel[i].locked) out.push(sel[i]);
  }
  if (out.length < (min || 1)) {
    throw new Error(min > 1 ? "Select at least " + min + " unlocked layers in the timeline." : "Select one or more unlocked layers in the timeline.");
  }
  return out;
}

function kfk_num(v, def) {
  var n = Number(v);
  return isNaN(n) ? def : n;
}

function kfk_clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function kfk_plural(n, word, plural) {
  return n + " " + (n === 1 ? word : plural || word + "s");
}

/** ES3 has no Array.indexOf. */
function kfk_indexOf(arr, x) {
  for (var i = 0; i < arr.length; i++) if (arr[i] === x) return i;
  return -1;
}

function kfk_copy(arr) {
  var out = [];
  for (var i = 0; i < arr.length; i++) out.push(arr[i]);
  return out;
}

/** Stable insertion sort (ExtendScript's sort is not guaranteed stable). */
function kfk_sortBy(arr, keyFn) {
  var out = kfk_copy(arr);
  for (var i = 1; i < out.length; i++) {
    var x = out[i];
    var k = keyFn(x);
    var j = i - 1;
    while (j >= 0 && keyFn(out[j]) > k) {
      out[j + 1] = out[j];
      j--;
    }
    out[j + 1] = x;
  }
  return out;
}

function kfk_shuffle(arr) {
  var out = kfk_copy(arr);
  for (var i = out.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = out[i];
    out[i] = out[j];
    out[j] = t;
  }
  return out;
}

/**
 * Orders layers for timing or placement.
 *   selection: the order you clicked them   top: timeline top to bottom
 *   bottom: bottom to top                    random: shuffled
 */
function kfk_order(layers, order) {
  if (order === "top") return kfk_sortBy(layers, function (l) { return l.index; });
  if (order === "bottom") return kfk_sortBy(layers, function (l) { return -l.index; });
  if (order === "random") return kfk_shuffle(layers);
  return kfk_copy(layers);
}

/** A JavaScript string literal, safe to paste into an expression. */
function kfk_str(s) {
  return '"' + String(s)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n") + '"';
}

/** Number literal for expressions: finite, no exponent surprises. */
function kfk_lit(n) {
  var v = Number(n);
  if (!isFinite(v)) v = 0;
  return String(Math.round(v * 10000) / 10000);
}

// ---------- transform helpers ----------

function kfk_tf(layer) {
  return layer.property("ADBE Transform Group");
}

function kfk_prop(layer, matchName) {
  return kfk_tf(layer).property(matchName);
}

/** Removes every keyframe so setValue works. */
function kfk_clearKeys(prop) {
  for (var k = prop.numKeys; k >= 1; k--) prop.removeKey(k);
}

/** Copy of a 2D/3D value with x, y replaced. */
function kfk_withXY(v, x, y) {
  var out = [x, y];
  if (v.length > 2) out.push(v[2]);
  return out;
}

/** Current [x, y] position, separated dimensions included. */
function kfk_getPos(layer, t) {
  var pos = kfk_prop(layer, "ADBE Position");
  if (pos.dimensionsSeparated) {
    return [kfk_prop(layer, "ADBE Position_0").valueAtTime(t, false), kfk_prop(layer, "ADBE Position_1").valueAtTime(t, false)];
  }
  var v = pos.valueAtTime(t, false);
  return [v[0], v[1]];
}

/** Moves a property by d (number or array), shifting every keyframe if it has any. */
function kfk_shiftProp(prop, d) {
  function add(v) {
    if (typeof v === "number") return v + d;
    var out = [];
    for (var i = 0; i < v.length; i++) out.push(v[i] + (i < d.length ? d[i] : 0));
    return out;
  }
  if (prop.numKeys > 0) {
    for (var k = 1; k <= prop.numKeys; k++) prop.setValueAtKey(k, add(prop.keyValue(k)));
  } else {
    prop.setValue(add(prop.value));
  }
}

/** Moves a layer by (dx, dy) in its parent's space. Keyframes move along. */
function kfk_movePos(layer, dx, dy) {
  var pos = kfk_prop(layer, "ADBE Position");
  if (pos.dimensionsSeparated) {
    kfk_shiftProp(kfk_prop(layer, "ADBE Position_0"), dx);
    kfk_shiftProp(kfk_prop(layer, "ADBE Position_1"), dy);
  } else {
    kfk_shiftProp(pos, [dx, dy]);
  }
}

/** Sets a layer's position to (x, y), replacing any keyframes. */
function kfk_setPos(layer, x, y) {
  var pos = kfk_prop(layer, "ADBE Position");
  if (pos.dimensionsSeparated) {
    var px = kfk_prop(layer, "ADBE Position_0");
    var py = kfk_prop(layer, "ADBE Position_1");
    kfk_clearKeys(px);
    kfk_clearKeys(py);
    px.setValue(x);
    py.setValue(y);
  } else {
    kfk_clearKeys(pos);
    pos.setValue(kfk_withXY(pos.value, x, y));
  }
}

/** True for layers that have pixels and a size (not cameras, lights or nulls' parents). */
function kfk_hasRect(layer) {
  return layer instanceof AVLayer;
}

/** The layer's content rectangle in its own space. */
function kfk_rect(layer, t) {
  if (!kfk_hasRect(layer)) throw new Error('"' + layer.name + '" has no size (camera or light).');
  var r = layer.sourceRectAtTime(t, false);
  if (r.width <= 0 || r.height <= 0) {
    // Empty text or shape layers: fall back to the source size if there is one.
    var w = layer.source ? layer.source.width : 100;
    var h = layer.source ? layer.source.height : 100;
    return { left: 0, top: 0, width: w, height: h };
  }
  return r;
}

/**
 * Axis-aligned bounds of the layer in comp space: content rect, then anchor, scale,
 * Z rotation and position. Parented layers are not supported (their parent moves them).
 */
function kfk_bounds(layer, t) {
  if (layer.parent) throw new Error('"' + layer.name + '" is parented. Unparent it first.');
  var r = kfk_rect(layer, t);
  var a = kfk_prop(layer, "ADBE Anchor Point").valueAtTime(t, false);
  var s = kfk_prop(layer, "ADBE Scale").valueAtTime(t, false);
  var rot = kfk_prop(layer, "ADBE Rotate Z").valueAtTime(t, false) * Math.PI / 180;
  var p = kfk_getPos(layer, t);
  var cs = Math.cos(rot);
  var sn = Math.sin(rot);
  var xs = [r.left, r.left + r.width];
  var ys = [r.top, r.top + r.height];
  var b = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (var i = 0; i < 2; i++) {
    for (var j = 0; j < 2; j++) {
      var dx = (xs[i] - a[0]) * s[0] / 100;
      var dy = (ys[j] - a[1]) * s[1] / 100;
      var x = p[0] + dx * cs - dy * sn;
      var y = p[1] + dx * sn + dy * cs;
      if (x < b.left) b.left = x;
      if (x > b.right) b.right = x;
      if (y < b.top) b.top = y;
      if (y > b.bottom) b.bottom = y;
    }
  }
  return b;
}

// ---------- keyframe helpers ----------

/** Sets the same ease on both sides of every keyframe of prop (influence 0.1-100). */
function kfk_easeKeys(prop, influenceIn, influenceOut) {
  var inf1 = kfk_clamp(kfk_num(influenceIn, 33.33), 0.1, 100);
  var inf2 = kfk_clamp(kfk_num(influenceOut, inf1), 0.1, 100);
  for (var k = 1; k <= prop.numKeys; k++) kfk_easeKey(prop, k, inf1, inf2);
}

function kfk_easeKey(prop, k, infIn, infOut) {
  var dims = prop.keyInTemporalEase(k).length;
  var a = [];
  var b = [];
  for (var d = 0; d < dims; d++) {
    a.push(new KeyframeEase(0, infIn));
    b.push(new KeyframeEase(0, infOut));
  }
  prop.setInterpolationTypeAtKey(k, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
  prop.setTemporalEaseAtKey(k, a, b);
}

/** Adds keyframes [[t, v], ...] and eases them. */
function kfk_keys(prop, pairs, influence) {
  for (var i = 0; i < pairs.length; i++) prop.setValueAtTime(pairs[i][0], pairs[i][1]);
  if (influence > 0) {
    for (var i2 = 0; i2 < pairs.length; i2++) {
      var k = prop.nearestKeyIndex(pairs[i2][0]);
      kfk_easeKey(prop, k, influence, influence);
    }
  }
}

function kfk_scaleBy(v, f) {
  var out = [];
  for (var i = 0; i < v.length; i++) out.push(i < 2 ? v[i] * f : v[i]);
  return out;
}

// ---------- effects ----------

/** Adds an Expression Controls slider named `name` (or reuses one) and returns its Slider property. */
function kfk_slider(layer, name, value) {
  var fx = layer.property("ADBE Effect Parade");
  var effect = fx.property(name);
  if (!effect) {
    effect = fx.addProperty("ADBE Slider Control");
    effect.name = name;
  }
  // References go stale after addProperty, so look the slider up again by name.
  var slider = layer.property("ADBE Effect Parade").property(name).property("ADBE Slider Control-0001");
  if (value !== undefined && slider.numKeys === 0) slider.setValue(value);
  return slider;
}

// ---------- basics ----------

function kfk_ping() {
  return kfk_wrap(function () { return "AE " + app.version; });
}

/** Purges RAM caches (image cache, snapshots, undo). */
function kfk_purge() {
  return kfk_wrap(function () {
    app.purge(PurgeTarget.ALL_CACHES);
    return "ok";
  });
}

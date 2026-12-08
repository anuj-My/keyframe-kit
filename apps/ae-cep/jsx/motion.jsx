/*
 * Keyframe and layout tools: Ease Keyframes, Anchor Point, Stagger Layers, Align & Distribute.
 */

// ---------- Ease Keyframes ----------

/** Every Property (not group) in the comp's selection. */
function kfk_selectedProps(comp) {
  var sel = comp.selectedProperties;
  var out = [];
  for (var i = 0; i < sel.length; i++) {
    if (sel[i].propertyType === PropertyType.PROPERTY) out.push(sel[i]);
  }
  return out;
}

/**
 * Applies an ease to the selected keyframes.
 * opts: type ("bezier" | "linear" | "hold"), easeIn, easeOut (influence %, 0 = linear on that side).
 */
function kfk_ease(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var props = kfk_selectedProps(comp);
    var type = opts.type || "bezier";
    var infIn = kfk_num(opts.easeIn, 33.33);
    var infOut = kfk_num(opts.easeOut, 33.33);
    var total = 0;
    return kfk_undo("Ease keyframes", function () {
      for (var i = 0; i < props.length; i++) {
        var p = props[i];
        var keys = p.selectedKeys;
        for (var j = 0; j < keys.length; j++) {
          var k = keys[j];
          if (type === "linear") {
            p.setInterpolationTypeAtKey(k, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
          } else if (type === "hold") {
            p.setInterpolationTypeAtKey(k, p.keyInInterpolationType(k), KeyframeInterpolationType.HOLD);
          } else {
            kfk_easeSide(p, k, infIn, infOut);
          }
          total++;
        }
      }
      if (!total) throw new Error("Select some keyframes in the timeline first.");
      return "Eased " + kfk_plural(total, "keyframe") + ".";
    });
  });
}

/** Bezier ease with independent sides. An influence of 0 makes that side linear. */
function kfk_easeSide(p, k, infIn, infOut) {
  var dims = p.keyInTemporalEase(k).length;
  var inT = infIn > 0 ? KeyframeInterpolationType.BEZIER : KeyframeInterpolationType.LINEAR;
  var outT = infOut > 0 ? KeyframeInterpolationType.BEZIER : KeyframeInterpolationType.LINEAR;
  p.setInterpolationTypeAtKey(k, inT, outT);
  var a = [];
  var b = [];
  var oldIn = p.keyInTemporalEase(k);
  var oldOut = p.keyOutTemporalEase(k);
  for (var d = 0; d < dims; d++) {
    a.push(infIn > 0 ? new KeyframeEase(0, kfk_clamp(infIn, 0.1, 100)) : oldIn[d]);
    b.push(infOut > 0 ? new KeyframeEase(0, kfk_clamp(infOut, 0.1, 100)) : oldOut[d]);
  }
  p.setTemporalEaseAtKey(k, a, b);
}

// ---------- Anchor Point ----------

/**
 * Moves the anchor point to a spot on the layer's content box without moving the layer.
 * opts: x, y (0 = left/top, 0.5 = center, 1 = right/bottom).
 */
function kfk_anchor(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var layers = kfk_selected(comp, 1);
    var fx = kfk_clamp(kfk_num(opts.x, 0.5), 0, 1);
    var fy = kfk_clamp(kfk_num(opts.y, 0.5), 0, 1);
    var t = comp.time;
    var done = 0;
    var skipped = 0;
    return kfk_undo("Move anchor point", function () {
      for (var i = 0; i < layers.length; i++) {
        var layer = layers[i];
        var ap = kfk_prop(layer, "ADBE Anchor Point");
        if (!kfk_hasRect(layer) || ap.numKeys > 0) {
          skipped++;
          continue;
        }
        var r = kfk_rect(layer, t);
        var oldA = ap.value;
        var nx = r.left + r.width * fx;
        var ny = r.top + r.height * fy;
        var s = kfk_prop(layer, "ADBE Scale").valueAtTime(t, false);
        var rot = kfk_prop(layer, "ADBE Rotate Z").valueAtTime(t, false) * Math.PI / 180;
        var dx = (nx - oldA[0]) * s[0] / 100;
        var dy = (ny - oldA[1]) * s[1] / 100;
        ap.setValue(kfk_withXY(oldA, nx, ny));
        kfk_movePos(layer, dx * Math.cos(rot) - dy * Math.sin(rot), dx * Math.sin(rot) + dy * Math.cos(rot));
        done++;
      }
      return "Moved the anchor point of " + kfk_plural(done, "layer") + "." +
        (skipped ? " Skipped " + skipped + " (camera, light or keyframed anchor)." : "");
    });
  });
}

// ---------- Stagger Layers ----------

/**
 * Offsets selected layers in time.
 * opts: mode ("offset": each starts `frames` after the previous one;
 *             "sequence": each starts when the previous ends, minus `overlap` frames),
 *       frames, overlap, order (see kfk_order), from ("first" = earliest selected layer, "playhead").
 */
function kfk_stagger(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var layers = kfk_order(kfk_selected(comp, 2), opts.order || "top");
    var fd = comp.frameDuration;
    var step = kfk_num(opts.frames, 3) * fd;
    var overlap = kfk_num(opts.overlap, 0) * fd;
    var base;
    if (opts.from === "playhead") {
      base = comp.time;
    } else {
      base = layers[0].inPoint;
      for (var j = 1; j < layers.length; j++) if (layers[j].inPoint < base) base = layers[j].inPoint;
    }
    return kfk_undo("Stagger layers", function () {
      var next = base;
      for (var i = 0; i < layers.length; i++) {
        var layer = layers[i];
        var target = opts.mode === "sequence" ? next : base + i * step;
        layer.startTime += target - layer.inPoint;
        next = layer.outPoint - overlap;
      }
      return "Staggered " + kfk_plural(layers.length, "layer") + ".";
    });
  });
}

// ---------- Align & Distribute ----------

/**
 * opts: mode (left | hcenter | right | top | vcenter | bottom | center | distribute-h | distribute-v),
 *       to ("comp" | "selection").
 */
function kfk_align(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var mode = opts.mode;
    var distribute = mode === "distribute-h" || mode === "distribute-v";
    var layers = kfk_selected(comp, distribute ? 3 : 1);
    var t = comp.time;
    var b = [];
    var i;
    for (i = 0; i < layers.length; i++) b.push(kfk_bounds(layers[i], t));

    var area;
    if (opts.to === "selection" && layers.length > 1) {
      area = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      for (i = 0; i < b.length; i++) {
        area.left = Math.min(area.left, b[i].left);
        area.top = Math.min(area.top, b[i].top);
        area.right = Math.max(area.right, b[i].right);
        area.bottom = Math.max(area.bottom, b[i].bottom);
      }
    } else {
      area = { left: 0, top: 0, right: comp.width, bottom: comp.height };
    }

    return kfk_undo("Align layers", function () {
      if (distribute) {
        kfk_distribute(layers, b, mode === "distribute-h", opts.to === "selection" ? null : area);
        return "Distributed " + kfk_plural(layers.length, "layer") + ".";
      }
      for (var k = 0; k < layers.length; k++) {
        var lb = b[k];
        var dx = 0;
        var dy = 0;
        if (mode === "left") dx = area.left - lb.left;
        if (mode === "right") dx = area.right - lb.right;
        if (mode === "hcenter" || mode === "center") dx = (area.left + area.right) / 2 - (lb.left + lb.right) / 2;
        if (mode === "top") dy = area.top - lb.top;
        if (mode === "bottom") dy = area.bottom - lb.bottom;
        if (mode === "vcenter" || mode === "center") dy = (area.top + area.bottom) / 2 - (lb.top + lb.bottom) / 2;
        if (dx || dy) kfk_movePos(layers[k], dx, dy);
      }
      return "Aligned " + kfk_plural(layers.length, "layer") + ".";
    });
  });
}

/** Spreads layer centers evenly. Within the comp when `area` is given, otherwise between the outer two. */
function kfk_distribute(layers, b, horizontal, area) {
  var items = [];
  for (var i = 0; i < layers.length; i++) {
    var c = horizontal ? (b[i].left + b[i].right) / 2 : (b[i].top + b[i].bottom) / 2;
    var half = horizontal ? (b[i].right - b[i].left) / 2 : (b[i].bottom - b[i].top) / 2;
    items.push({ layer: layers[i], c: c, half: half });
  }
  items = kfk_sortBy(items, function (x) { return x.c; });
  var n = items.length;
  var first = items[0].c;
  var last = items[n - 1].c;
  if (area) {
    first = (horizontal ? area.left : area.top) + items[0].half;
    last = (horizontal ? area.right : area.bottom) - items[n - 1].half;
  }
  for (var k = 0; k < n; k++) {
    var target = first + (last - first) * k / (n - 1);
    var d = target - items[k].c;
    if (d) kfk_movePos(items[k].layer, horizontal ? d : 0, horizontal ? 0 : d);
  }
}

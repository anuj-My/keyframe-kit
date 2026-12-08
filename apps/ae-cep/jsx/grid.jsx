/*
 * Grid Layout tool: arranges the selected layers into a split-screen grid and,
 * optionally, animates them in one after another.
 */

/** Columns and rows for n cells. cols/rows of 0 mean "pick for me". */
function kfk_gridSize(n, cols, rows, compW, compH) {
  cols = Math.floor(kfk_num(cols, 0));
  rows = Math.floor(kfk_num(rows, 0));
  if (cols > 0 && rows > 0) {
    if (cols * rows < n) rows = Math.ceil(n / cols);
  } else if (cols > 0) {
    rows = Math.ceil(n / cols);
  } else if (rows > 0) {
    cols = Math.ceil(n / rows);
  } else {
    // Square-ish, with more columns than rows in a landscape comp.
    cols = Math.ceil(Math.sqrt(n));
    rows = Math.ceil(n / cols);
    if (compH > compW && cols > rows) {
      var t = cols;
      cols = rows;
      rows = t;
    }
  }
  return { cols: Math.max(1, cols), rows: Math.max(1, rows) };
}

/** Cell rectangles (left, top, width, height, center x/y, row, col), row by row. */
function kfk_gridCells(n, size, compW, compH, gap, pad) {
  var cw = (compW - 2 * pad - (size.cols - 1) * gap) / size.cols;
  var ch = (compH - 2 * pad - (size.rows - 1) * gap) / size.rows;
  if (cw <= 1 || ch <= 1) throw new Error("Gap and padding are too large for this many cells.");
  var cells = [];
  for (var i = 0; i < n; i++) {
    var r = Math.floor(i / size.cols);
    var c = i % size.cols;
    var left = pad + c * (cw + gap);
    var top = pad + r * (ch + gap);
    cells.push({ row: r, col: c, left: left, top: top, width: cw, height: ch, cx: left + cw / 2, cy: top + ch / 2 });
  }
  return cells;
}

/**
 * Order (0-based step) in which each cell animates.
 *   sequence: reading order   reverse: last first   center: from the middle out
 *   diagonal: top-left corner sweeping to bottom-right   random: shuffled
 *   together: all at once
 */
function kfk_gridSteps(cells, size, mode) {
  var n = cells.length;
  var steps = [];
  var i;
  if (mode === "together") {
    for (i = 0; i < n; i++) steps.push(0);
    return steps;
  }
  if (mode === "diagonal") {
    for (i = 0; i < n; i++) steps.push(cells[i].row + cells[i].col);
    return steps;
  }
  var idx = [];
  for (i = 0; i < n; i++) idx.push(i);
  if (mode === "reverse") {
    idx = kfk_sortBy(idx, function (k) { return -k; });
  } else if (mode === "center") {
    var mr = (size.rows - 1) / 2;
    var mc = (size.cols - 1) / 2;
    idx = kfk_sortBy(idx, function (k) {
      var dr = cells[k].row - mr;
      var dc = cells[k].col - mc;
      return Math.round((dr * dr + dc * dc) * 1000);
    });
  } else if (mode === "random") {
    idx = kfk_shuffle(idx);
  }
  for (i = 0; i < n; i++) steps[idx[i]] = i;
  return steps;
}

/** Adds a rectangle mask covering a w x h area centered on the layer's anchor point. */
function kfk_cropMask(layer, w, h) {
  var a = kfk_prop(layer, "ADBE Anchor Point").value;
  var shape = new Shape();
  shape.vertices = [
    [a[0] - w / 2, a[1] - h / 2],
    [a[0] + w / 2, a[1] - h / 2],
    [a[0] + w / 2, a[1] + h / 2],
    [a[0] - w / 2, a[1] + h / 2]
  ];
  shape.closed = true;
  var masks = layer.property("ADBE Mask Parade");
  // Running the tool again replaces the crop instead of stacking a second one.
  var old = masks.property("Grid Crop");
  if (old) old.remove();
  var mask = layer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
  mask.name = "Grid Crop";
  layer.property("ADBE Mask Parade").property("Grid Crop").property("ADBE Mask Shape").setValue(shape);
}

/**
 * Animates a layer into place, starting at t0 and lasting dur.
 * style: fade | pop | zoom | rise | slide-left | slide-right | slide-up | slide-down | none
 * dist: how far slides travel (px). Final values are the layer's current ones.
 */
function kfk_animateIn(layer, style, t0, dur, influence, dist) {
  if (style === "none" || !(dur > 0)) return;
  var t1 = t0 + dur;
  var op = kfk_prop(layer, "ADBE Opacity");
  var sc = kfk_prop(layer, "ADBE Scale");
  var opEnd = op.valueAtTime(t1, false);
  var scEnd = sc.valueAtTime(t1, false);

  if (style === "fade") {
    kfk_keys(op, [[t0, 0], [t1, opEnd]], influence);
  } else if (style === "pop") {
    kfk_keys(sc, [[t0, kfk_scaleBy(scEnd, 0)], [t0 + dur * 0.7, kfk_scaleBy(scEnd, 1.08)], [t1, scEnd]], influence);
    kfk_keys(op, [[t0, 0], [t0 + dur * 0.3, opEnd]], influence);
  } else if (style === "zoom") {
    kfk_keys(sc, [[t0, kfk_scaleBy(scEnd, 1.35)], [t1, scEnd]], influence);
    kfk_keys(op, [[t0, 0], [t1, opEnd]], influence);
  } else if (style === "rise" || style.substr(0, 6) === "slide-") {
    var dx = 0;
    var dy = 0;
    if (style === "rise") dy = dist * 0.25;
    else if (style === "slide-left") dx = -dist;
    else if (style === "slide-right") dx = dist;
    else if (style === "slide-up") dy = -dist;
    else if (style === "slide-down") dy = dist;
    kfk_slidePos(layer, t0, t1, dx, dy, influence);
    kfk_keys(op, [[t0, 0], [t0 + dur * (style === "rise" ? 1 : 0.4), opEnd]], influence);
  } else {
    throw new Error("Unknown animation style: " + style);
  }
}

/** Keyframes position from (end + offset) at t0 to end at t1. */
function kfk_slidePos(layer, t0, t1, dx, dy, influence) {
  var pos = kfk_prop(layer, "ADBE Position");
  if (pos.dimensionsSeparated) {
    var px = kfk_prop(layer, "ADBE Position_0");
    var py = kfk_prop(layer, "ADBE Position_1");
    var ex = px.valueAtTime(t1, false);
    var ey = py.valueAtTime(t1, false);
    if (dx) kfk_keys(px, [[t0, ex + dx], [t1, ex]], influence);
    if (dy) kfk_keys(py, [[t0, ey + dy], [t1, ey]], influence);
  } else {
    var e = pos.valueAtTime(t1, false);
    kfk_keys(pos, [[t0, kfk_withXY(e, e[0] + dx, e[1] + dy)], [t1, e]], influence);
  }
}

/**
 * opts: cols, rows (0 = auto), gap, padding (px), fit ("contain" | "cover" | "none"),
 * placement ("selection" | "top" | "bottom"), anim (see kfk_animateIn),
 * animOrder (see kfk_gridSteps), duration, stagger (s), ease (influence %).
 */
function kfk_grid(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var layers = kfk_order(kfk_selected(comp, 1), opts.placement || "selection");
    var n = layers.length;
    var gap = Math.max(0, kfk_num(opts.gap, 20));
    var pad = Math.max(0, kfk_num(opts.padding, 40));
    var size = kfk_gridSize(n, opts.cols, opts.rows, comp.width, comp.height);
    var cells = kfk_gridCells(n, size, comp.width, comp.height, gap, pad);
    var steps = kfk_gridSteps(cells, size, opts.animOrder || "sequence");
    var fit = opts.fit || "contain";
    var anim = opts.anim || "none";
    var dur = Math.max(0, kfk_num(opts.duration, 0.6));
    var stagger = Math.max(0, kfk_num(opts.stagger, 0.08));
    var ease = kfk_num(opts.ease, 70);
    var t = comp.time;

    return kfk_undo("Grid layout", function () {
      for (var i = 0; i < n; i++) {
        var layer = layers[i];
        var cell = cells[i];
        if (layer.parent) layer.parent = null;
        var r = kfk_rect(layer, t);

        var anchor = kfk_prop(layer, "ADBE Anchor Point");
        kfk_clearKeys(anchor);
        anchor.setValue(kfk_withXY(anchor.value, r.left + r.width / 2, r.top + r.height / 2));

        var sc = kfk_prop(layer, "ADBE Scale");
        if (fit !== "none") {
          var fx = cell.width / r.width;
          var fy = cell.height / r.height;
          var f = (fit === "cover" ? Math.max(fx, fy) : Math.min(fx, fy)) * 100;
          kfk_clearKeys(sc);
          sc.setValue(kfk_withXY(sc.value, f, f));
          if (fit === "cover") kfk_cropMask(layer, cell.width * 100 / f, cell.height * 100 / f);
        }
        kfk_setPos(layer, cell.cx, cell.cy);

        var dist = anim === "slide-left" || anim === "slide-right" ? comp.width : comp.height;
        if (anim === "rise") dist = cell.height;
        kfk_animateIn(layer, anim, t + steps[i] * stagger, dur, ease, dist);
      }
      return "Arranged " + kfk_plural(n, "layer") + " in a " + size.cols + " x " + size.rows + " grid.";
    });
  });
}

/*
 * Utility tools: Batch Rename, Null Controller, Precompose Each, Reverse Layer Order,
 * Work Area to Selection, Add to Render Queue.
 */

function kfk_pad(n, width) {
  var s = String(n);
  while (s.length < width) s = "0" + s;
  return s;
}

/** opts: base, start, pad (digits), order (see kfk_order). Names become "base 01", "base 02"... */
function kfk_rename(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var layers = kfk_order(kfk_selected(comp, 1), opts.order || "top");
    var base = String(opts.base || "Layer");
    var start = Math.floor(kfk_num(opts.start, 1));
    var pad = kfk_clamp(Math.floor(kfk_num(opts.pad, 2)), 0, 6);
    return kfk_undo("Rename layers", function () {
      for (var i = 0; i < layers.length; i++) {
        layers[i].name = base + " " + kfk_pad(start + i, pad);
      }
      return "Renamed " + kfk_plural(layers.length, "layer") + ".";
    });
  });
}

/** Adds a null at the center of the selected layers and parents them to it. opts: name. */
function kfk_nullController(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var layers = kfk_selected(comp, 1);
    var t = comp.time;
    var cx = 0;
    var cy = 0;
    var counted = 0;
    var topIndex = layers[0].index;
    for (var i = 0; i < layers.length; i++) {
      if (layers[i].index < topIndex) topIndex = layers[i].index;
      if (layers[i].parent || !kfk_hasRect(layers[i])) continue;
      var b = kfk_bounds(layers[i], t);
      cx += (b.left + b.right) / 2;
      cy += (b.top + b.bottom) / 2;
      counted++;
    }
    if (counted) {
      cx /= counted;
      cy /= counted;
    } else {
      cx = comp.width / 2;
      cy = comp.height / 2;
    }
    return kfk_undo("Null controller", function () {
      var ctrl = comp.layers.addNull(comp.duration);
      ctrl.name = String(opts.name || "Controller");
      ctrl.startTime = 0;
      ctrl.inPoint = 0;
      kfk_prop(ctrl, "ADBE Position").setValue([cx, cy]);
      // addNull puts the null on top; move it just above the highest selected layer.
      ctrl.moveBefore(comp.layer(topIndex + 1));
      for (var k = 0; k < layers.length; k++) {
        if (!layers[k].parent) layers[k].parent = ctrl;
      }
      return 'Parented ' + kfk_plural(layers.length, "layer") + ' to "' + ctrl.name + '".';
    });
  });
}

/** Precomposes each selected layer on its own, keeping its attributes and timing. */
function kfk_precomposeEach() {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var layers = kfk_selected(comp, 1);
    var jobs = [];
    for (var i = 0; i < layers.length; i++) jobs.push({ index: layers[i].index, name: layers[i].name });
    return kfk_undo("Precompose each", function () {
      // Precompose replaces the layer at the same index, so other indices stay valid.
      for (var k = 0; k < jobs.length; k++) {
        comp.layers.precompose([jobs[k].index], jobs[k].name + " comp", true);
      }
      return "Precomposed " + kfk_plural(jobs.length, "layer") + " individually.";
    });
  });
}

/** Reverses the stacking order of the selected layers, keeping the slots they occupy. */
function kfk_reverseOrder() {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var layers = kfk_selected(comp, 2);
    var bottomFirst = kfk_sortBy(layers, function (l) { return -l.index; });

    // The final stack: unselected layers stay put, selected slots are filled bottom-first.
    var target = [];
    var next = 0;
    for (var i = 1; i <= comp.numLayers; i++) {
      var l = comp.layer(i);
      target.push(kfk_indexOf(layers, l) >= 0 ? bottomFirst[next++] : l);
    }

    return kfk_undo("Reverse layer order", function () {
      // Only selected layers move: each goes directly after its final predecessor.
      // Unselected layers keep their relative order, so the result equals `target`.
      for (var k = 0; k < target.length; k++) {
        if (kfk_indexOf(layers, target[k]) < 0) continue;
        if (k === 0) target[k].moveToBeginning();
        else target[k].moveAfter(target[k - 1]);
      }
      return "Reversed " + kfk_plural(layers.length, "layer") + ".";
    });
  });
}

/** Sets the work area to span the selected layers. */
function kfk_workArea() {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var layers = kfk_selected(comp, 1);
    var a = Infinity;
    var b = -Infinity;
    for (var i = 0; i < layers.length; i++) {
      a = Math.min(a, layers[i].inPoint);
      b = Math.max(b, layers[i].outPoint);
    }
    a = Math.max(a, 0);
    b = Math.min(b, comp.duration);
    if (b - a < comp.frameDuration) throw new Error("The selected layers are outside the comp.");
    return kfk_undo("Work area to selection", function () {
      comp.workAreaStart = a;
      comp.workAreaDuration = b - a;
      return "Work area set to " + (Math.round(a * 100) / 100) + "s - " + (Math.round(b * 100) / 100) + "s.";
    });
  });
}

/**
 * Adds the comps selected in the Project panel (or the active comp) to the render queue.
 * opts: template (output module template name, optional).
 */
function kfk_renderQueue(opts) {
  return kfk_wrap(function () {
    var comps = [];
    var sel = app.project.selection;
    for (var i = 0; i < sel.length; i++) if (sel[i] instanceof CompItem) comps.push(sel[i]);
    if (!comps.length) comps.push(kfk_activeComp());
    var template = opts && opts.template ? String(opts.template) : "";
    var failed = 0;
    for (var k = 0; k < comps.length; k++) {
      var item = app.project.renderQueue.items.add(comps[k]);
      if (template) {
        try {
          item.outputModule(1).applyTemplate(template);
        } catch (e) {
          failed++;
        }
      }
    }
    return "Queued " + kfk_plural(comps.length, "comp") + "." +
      (failed ? ' Template "' + template + '" was not found, so the default output was kept.' : "");
  });
}

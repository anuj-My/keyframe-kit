/*
 * Layers tool: one-click adjustment and text layers, count and remove them.
 * These keep positional arguments; the adapter in src/aeAdapter.ts calls them directly.
 */

/** Places a new layer at the playhead for `dur` seconds (0 = whole comp). */
function kfk_timeLayer(comp, layer, dur) {
  var compEnd = comp.displayStartTime + comp.duration;
  if (dur > 0 && comp.time < compEnd - comp.frameDuration) {
    var start = comp.time;
    layer.startTime = start;
    layer.inPoint = start;
    layer.outPoint = Math.min(start + dur, compEnd);
  }
}

function kfk_addAdjustment(dur) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    app.beginUndoGroup("Keyframe Kit: Add adjustment layer");
    try {
      var layer = comp.layers.addSolid([1, 1, 1], "Adjustment Layer", comp.width, comp.height, comp.pixelAspect, comp.duration);
      layer.adjustmentLayer = true;
      layer.label = 5; // lavender, like AE's built-in adjustment layers
      kfk_timeLayer(comp, layer, dur);
    } finally {
      app.endUndoGroup();
    }
    return "ok";
  });
}

function kfk_addText(text, dur) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    app.beginUndoGroup("Keyframe Kit: Add text layer");
    try {
      var layer = comp.layers.addText(text || "Your text");
      var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
      var doc = prop.value;
      doc.fontSize = Math.round(comp.height / 12);
      doc.fillColor = [1, 1, 1];
      doc.justification = ParagraphJustification.CENTER_JUSTIFY;
      prop.setValue(doc);
      kfk_prop(layer, "ADBE Position").setValue([comp.width / 2, comp.height / 2]);
      kfk_timeLayer(comp, layer, dur);
    } finally {
      app.endUndoGroup();
    }
    return "ok";
  });
}

function kfk_matches(layer, kind) {
  if (kind === "text") return layer instanceof TextLayer;
  if (kind === "adjustment") return layer.adjustmentLayer === true;
  return false;
}

function kfk_count(kind) {
  return kfk_wrap(function () {
    var item = app.project ? app.project.activeItem : null;
    if (!item || !(item instanceof CompItem)) return "0";
    var n = 0;
    for (var i = 1; i <= item.numLayers; i++) {
      if (kfk_matches(item.layer(i), kind)) n++;
    }
    return String(n);
  });
}

/** Removes matching layers from the active comp. Returns "removed,skipped". */
function kfk_remove(kind) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var removed = 0;
    var skipped = 0;
    app.beginUndoGroup("Keyframe Kit: Remove " + kind + " layers");
    try {
      for (var i = comp.numLayers; i >= 1; i--) {
        var layer = comp.layer(i);
        if (!kfk_matches(layer, kind)) continue;
        if (layer.locked) { skipped++; continue; }
        layer.remove();
        removed++;
      }
    } finally {
      app.endUndoGroup();
    }
    return removed + "," + skipped;
  });
}

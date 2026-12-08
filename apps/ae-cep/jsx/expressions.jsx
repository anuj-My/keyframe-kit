/*
 * Expression tools: Expression Presets, Camera Shake, Number Counter.
 */

/** Expression source for a preset. Exported for tests. */
function kfk_exprFor(preset, o) {
  if (preset === "wiggle") return "wiggle(" + kfk_lit(o.freq) + ", " + kfk_lit(o.amount) + ")";
  if (preset === "loop-cycle") return 'loopOut("cycle")';
  if (preset === "loop-pingpong") return 'loopOut("pingpong")';
  if (preset === "loop-continue") return 'loopOut("continue")';
  if (preset === "spin") return "value + time * " + kfk_lit(o.speed);
  if (preset === "bounce") {
    // Overshoot after each keyframe: a decaying sine wave driven by the incoming velocity.
    return [
      "var amp = " + kfk_lit(o.amount / 100) + ", freq = " + kfk_lit(o.freq) + ", decay = " + kfk_lit(o.decay) + ";",
      "var n = 0;",
      "if (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; }",
      "var t = n > 0 ? time - key(n).time : 0;",
      "if (n > 0 && t < 3) {",
      "  var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);",
      "  value + v * amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t);",
      "} else { value; }"
    ].join("\n");
  }
  if (preset === "clear") return "";
  throw new Error("Unknown preset: " + preset);
}

/** Default target when no properties are selected: matchNames on the transform group. */
function kfk_exprDefaults(preset) {
  if (preset === "wiggle") return ["ADBE Position"];
  if (preset === "spin") return ["ADBE Rotate Z"];
  return ["ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Rotate Z", "ADBE Opacity"];
}

/**
 * Applies an expression preset to the selected properties, or to sensible defaults on the
 * selected layers when no property is selected.
 * opts: preset (wiggle | bounce | loop-cycle | loop-pingpong | loop-continue | spin | clear),
 *       freq, amount, decay, speed.
 */
function kfk_expression(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var preset = opts.preset;
    var expr = kfk_exprFor(preset, {
      freq: kfk_num(opts.freq, 2),
      amount: kfk_num(opts.amount, 30),
      decay: kfk_num(opts.decay, 6),
      speed: kfk_num(opts.speed, 90)
    });
    var needsKeys = preset === "bounce" || preset.substr(0, 4) === "loop";
    var targets = kfk_selectedProps(comp);
    var fromSelection = targets.length > 0;
    if (!fromSelection) {
      var layers = kfk_selected(comp, 1);
      var names = kfk_exprDefaults(preset);
      for (var i = 0; i < layers.length; i++) {
        for (var j = 0; j < names.length; j++) {
          var p = kfk_prop(layers[i], names[j]);
          if (!p) continue;
          // Loops and bounce only make sense on animated properties.
          if (needsKeys && p.numKeys < 2 && preset !== "clear") continue;
          targets.push(p);
        }
      }
    }
    return kfk_undo("Expression: " + preset, function () {
      var n = 0;
      for (var k = 0; k < targets.length; k++) {
        var prop = targets[k];
        if (!prop.canSetExpression) continue;
        if (preset === "spin" && prop.propertyValueType !== PropertyValueType.OneD) continue;
        prop.expression = expr;
        n++;
      }
      if (!n) {
        throw new Error(needsKeys
          ? "Nothing to apply to. Loops and bounce need a property with 2+ keyframes (or select the property)."
          : "Nothing to apply to. Select layers or properties.");
      }
      return (preset === "clear" ? "Removed expressions from " : "Applied " + preset + " to ") + kfk_plural(n, "property", "properties") + ".";
    });
  });
}

/**
 * Camera Shake. Adds sliders you can keyframe later (Shake Amount / Speed / Rotation).
 * opts: mode ("comp" = a "Shake Control" null that every top-level layer is parented to,
 *             "layers" = sliders + expressions on each selected layer),
 *       amount (px), speed (wiggles per second), rotation (deg), zoom (%, comp mode only).
 */
function kfk_shake(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var amount = kfk_num(opts.amount, 15);
    var speed = kfk_num(opts.speed, 8);
    var rotation = kfk_num(opts.rotation, 1);
    var zoom = kfk_num(opts.zoom, 105);
    var posExpr = 'wiggle(effect("Shake Speed")("Slider"), effect("Shake Amount")("Slider"))';
    var rotExpr = 'wiggle(effect("Shake Speed")("Slider"), effect("Shake Rotation")("Slider"))';

    function rig(layer) {
      kfk_slider(layer, "Shake Amount", amount);
      kfk_slider(layer, "Shake Speed", speed);
      kfk_slider(layer, "Shake Rotation", rotation);
      kfk_prop(layer, "ADBE Position").expression = posExpr;
      kfk_prop(layer, "ADBE Rotate Z").expression = rotExpr;
    }

    if (opts.mode === "layers") {
      var layers = kfk_selected(comp, 1);
      return kfk_undo("Shake layers", function () {
        for (var i = 0; i < layers.length; i++) rig(layers[i]);
        return "Added shake to " + kfk_plural(layers.length, "layer") + ".";
      });
    }

    return kfk_undo("Camera shake", function () {
      var top = [];
      for (var j = 1; j <= comp.numLayers; j++) {
        var l = comp.layer(j);
        if (l.parent || l.locked || l instanceof CameraLayer || l instanceof LightLayer) continue;
        top.push(l);
      }
      if (!top.length) throw new Error("The comp has no unlocked, unparented layers to shake.");
      var ctrl = comp.layers.addNull(comp.duration);
      ctrl.name = "Shake Control";
      ctrl.startTime = 0;
      ctrl.inPoint = 0;
      kfk_prop(ctrl, "ADBE Position").setValue([comp.width / 2, comp.height / 2]);
      kfk_prop(ctrl, "ADBE Anchor Point").setValue([50, 50]);
      kfk_prop(ctrl, "ADBE Scale").setValue([zoom, zoom, 100]);
      rig(ctrl);
      for (var k = 0; k < top.length; k++) top[k].parent = ctrl;
      return "Shaking " + kfk_plural(top.length, "layer") + ' through "Shake Control". Keyframe its sliders to vary it.';
    });
  });
}

/**
 * Number Counter: a text layer that counts from `from` to `to`, driven by a Progress slider.
 * opts: from, to, decimals, prefix, suffix, commas (bool), duration (s), ease (influence %), fontSize.
 */
function kfk_counter(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var from = kfk_num(opts.from, 0);
    var to = kfk_num(opts.to, 100);
    var dec = kfk_clamp(Math.floor(kfk_num(opts.decimals, 0)), 0, 6);
    var dur = Math.max(comp.frameDuration, kfk_num(opts.duration, 2));
    var t0 = comp.time;
    return kfk_undo("Number counter", function () {
      var layer = comp.layers.addText(String(from));
      layer.name = "Counter " + from + "-" + to;
      var src = layer.property("ADBE Text Properties").property("ADBE Text Document");
      var doc = src.value;
      doc.fontSize = kfk_num(opts.fontSize, 0) > 0 ? kfk_num(opts.fontSize, 0) : Math.round(comp.height / 8);
      doc.fillColor = [1, 1, 1];
      doc.justification = ParagraphJustification.CENTER_JUSTIFY;
      src.setValue(doc);
      kfk_prop(layer, "ADBE Position").setValue([comp.width / 2, comp.height / 2]);

      var progress = kfk_slider(layer, "Progress", 0);
      kfk_keys(progress, [[t0, 0], [t0 + dur, 100]], kfk_num(opts.ease, 60));
      src = layer.property("ADBE Text Properties").property("ADBE Text Document");
      src.expression = kfk_counterExpr(from, to, dec, opts.prefix || "", opts.suffix || "", !!opts.commas);
      return "Added a counter from " + from + " to " + to + ". Keyframe its Progress slider to retime it.";
    });
  });
}

function kfk_counterExpr(from, to, dec, prefix, suffix, commas) {
  var lines = [
    'var p = effect("Progress")("Slider") / 100;',
    "var v = " + kfk_lit(from) + " + (" + kfk_lit(to) + " - " + kfk_lit(from) + ") * p;",
    "var s = Math.abs(v).toFixed(" + dec + ");"
  ];
  if (commas) {
    lines.push('var parts = s.split("."); parts[0] = parts[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","); s = parts.join(".");');
  }
  lines.push('(v < 0 ? "-" : "") + ' + kfk_str(prefix) + " + s + " + kfk_str(suffix) + ";");
  return lines.join("\n");
}

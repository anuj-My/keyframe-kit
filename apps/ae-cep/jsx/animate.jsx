/*
 * Animate In/Out tool: one-click entrance and exit animations, plus a text type-on.
 */

/**
 * Animates a layer out, ending at t1. Mirrors kfk_animateIn.
 * style: fade | pop | zoom | rise | slide-left | slide-right | slide-up | slide-down
 */
function kfk_animateOut(layer, style, t1, dur, influence, dist) {
  if (style === "none" || !(dur > 0)) return;
  var t0 = t1 - dur;
  var op = kfk_prop(layer, "ADBE Opacity");
  var sc = kfk_prop(layer, "ADBE Scale");
  var opStart = op.valueAtTime(t0, false);
  var scStart = sc.valueAtTime(t0, false);

  if (style === "fade") {
    kfk_keys(op, [[t0, opStart], [t1, 0]], influence);
  } else if (style === "pop") {
    kfk_keys(sc, [[t0, scStart], [t0 + dur * 0.3, kfk_scaleBy(scStart, 1.08)], [t1, kfk_scaleBy(scStart, 0)]], influence);
    kfk_keys(op, [[t0 + dur * 0.7, opStart], [t1, 0]], influence);
  } else if (style === "zoom") {
    kfk_keys(sc, [[t0, scStart], [t1, kfk_scaleBy(scStart, 1.35)]], influence);
    kfk_keys(op, [[t0, opStart], [t1, 0]], influence);
  } else if (style === "rise" || style.substr(0, 6) === "slide-") {
    var dx = 0;
    var dy = 0;
    if (style === "rise") dy = -dist * 0.25;
    else if (style === "slide-left") dx = -dist;
    else if (style === "slide-right") dx = dist;
    else if (style === "slide-up") dy = -dist;
    else if (style === "slide-down") dy = dist;
    kfk_slideOut(layer, t0, t1, dx, dy, influence);
    kfk_keys(op, [[t1 - dur * (style === "rise" ? 1 : 0.4), opStart], [t1, 0]], influence);
  } else {
    throw new Error("Unknown animation style: " + style);
  }
}

function kfk_slideOut(layer, t0, t1, dx, dy, influence) {
  var pos = kfk_prop(layer, "ADBE Position");
  if (pos.dimensionsSeparated) {
    var px = kfk_prop(layer, "ADBE Position_0");
    var py = kfk_prop(layer, "ADBE Position_1");
    var sx = px.valueAtTime(t0, false);
    var sy = py.valueAtTime(t0, false);
    if (dx) kfk_keys(px, [[t0, sx], [t1, sx + dx]], influence);
    if (dy) kfk_keys(py, [[t0, sy], [t1, sy + dy]], influence);
  } else {
    var s = pos.valueAtTime(t0, false);
    kfk_keys(pos, [[t0, s], [t1, kfk_withXY(s, s[0] + dx, s[1] + dy)]], influence);
  }
}

/** Blur in/out: a Gaussian Blur named "KFK Blur" animated between 0 and `amount`. */
function kfk_blurAnim(layer, t0, t1, amount, inward, influence) {
  var fx = layer.property("ADBE Effect Parade");
  if (!fx.property("KFK Blur")) {
    var blur = fx.addProperty("ADBE Gaussian Blur 2");
    blur.name = "KFK Blur";
    layer.property("ADBE Effect Parade").property("KFK Blur").property("ADBE Gaussian Blur 2-0003").setValue(1); // repeat edge pixels
  }
  var b = layer.property("ADBE Effect Parade").property("KFK Blur").property("ADBE Gaussian Blur 2-0001");
  kfk_keys(b, inward ? [[t0, amount], [t1, 0]] : [[t0, 0], [t1, amount]], influence);
  var op = kfk_prop(layer, "ADBE Opacity");
  var o = op.valueAtTime(inward ? t1 : t0, false);
  kfk_keys(op, inward ? [[t0, 0], [t1, o]] : [[t0, o], [t1, 0]], influence);
}

/** Type-on / type-off for text layers with a Text Animator (characters reveal left to right). */
function kfk_typeOn(layer, t0, t1, inward) {
  var animators = layer.property("ADBE Text Properties").property("ADBE Text Animators");
  var anim = animators.addProperty("ADBE Text Animator");
  anim.name = inward ? "KFK Type On" : "KFK Type Off";
  var a = layer.property("ADBE Text Properties").property("ADBE Text Animators").property(anim.name);
  a.property("ADBE Text Animator Properties").addProperty("ADBE Text Opacity");
  a = layer.property("ADBE Text Properties").property("ADBE Text Animators").property(anim.name);
  a.property("ADBE Text Animator Properties").property("ADBE Text Opacity").setValue(0);
  a.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
  a = layer.property("ADBE Text Properties").property("ADBE Text Animators").property(anim.name);
  var start = a.property("ADBE Text Selectors").property(1).property("ADBE Text Percent Start");
  // In: the hidden range shrinks from the left (0 -> 100). Out: it grows back (100 -> 0).
  kfk_keys(start, inward ? [[t0, 0], [t1, 100]] : [[t0, 100], [t1, 0]], 0);
}

/**
 * opts: style (fade | pop | zoom | rise | slide-* | blur | typewriter), direction ("in" | "out" | "both"),
 *       duration, stagger (s between layers), order (see kfk_order),
 *       at ("layer" = each layer's in/out point, "playhead"), ease (influence %).
 */
function kfk_animate(opts) {
  return kfk_wrap(function () {
    var comp = kfk_activeComp();
    var layers = kfk_order(kfk_selected(comp, 1), opts.order || "top");
    var style = opts.style || "fade";
    var dir = opts.direction || "in";
    var dur = Math.max(comp.frameDuration, kfk_num(opts.duration, 0.5));
    var stagger = Math.max(0, kfk_num(opts.stagger, 0));
    var ease = kfk_num(opts.ease, 70);
    var skipped = 0;

    return kfk_undo("Animate " + dir, function () {
      for (var i = 0; i < layers.length; i++) {
        var layer = layers[i];
        if (style === "typewriter" && !(layer instanceof TextLayer)) {
          skipped++;
          continue;
        }
        var off = i * stagger;
        var inStart = opts.at === "playhead" ? comp.time + off : layer.inPoint + off;
        var outEnd = opts.at === "playhead" ? comp.time + off : layer.outPoint - off;
        var dist = style === "slide-left" || style === "slide-right" ? comp.width : comp.height;
        if (style === "rise") dist = comp.height * 0.4;
        if (dir === "in" || dir === "both") kfk_applyStyle(layer, style, inStart, dur, ease, dist, true);
        if (dir === "out" || dir === "both") kfk_applyStyle(layer, style, outEnd, dur, ease, dist, false);
      }
      var n = layers.length - skipped;
      if (!n) throw new Error("Type-on needs text layers. Select one or more text layers.");
      return "Animated " + kfk_plural(n, "layer") + "." + (skipped ? " Skipped " + skipped + " non-text." : "");
    });
  });
}

function kfk_applyStyle(layer, style, t, dur, ease, dist, inward) {
  if (style === "typewriter") {
    if (inward) kfk_typeOn(layer, t, t + dur, true);
    else kfk_typeOn(layer, t - dur, t, false);
  } else if (style === "blur") {
    if (inward) kfk_blurAnim(layer, t, t + dur, 40, true, ease);
    else kfk_blurAnim(layer, t - dur, t, 40, false, ease);
  } else if (inward) {
    kfk_animateIn(layer, style, t, dur, ease, dist);
  } else {
    kfk_animateOut(layer, style, t, dur, ease, dist);
  }
}

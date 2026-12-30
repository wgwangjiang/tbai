/* TbAi 0.4.0. Executes inside the pane closure, where root is the shadow root.
 * BETA1045+ native references (character offsets in installed BETA1045 ide/main.js):
 * addControl 388353; toolbox add/geometry/image/undo 372412-375200;
 * syncDesignerControlToProperties 375708; undoPoint 423945; serializeForm 344570.
 * This bridge NEVER saves, compiles, runs, evaluates model text, or changes IDE options.
 * Uses native full-form batch paste; real IDE validation belongs to the parent.
 */
(function formBridge() {
  'use strict';
  if (typeof root.__tbaiFormDispose === 'function') root.__tbaiFormDispose();
  var epoch = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  var dead = false, timer = 0, active = null, grant = null, sequence = 0;
  var processed = new Map(), MAX_IDS = 2048, DEADLINE = 30000;
  var MAX_SOURCE = 128 * 1024, MAX_FORM = 1024 * 1024, MAX_CACHE_CHARS = 4 * 1024 * 1024, cacheChars = 0;
  var GUID = /^\{[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\}$/i;
  var FORM_CLSID = '{33AD4F38-6699-11CF-B70C-00AA0060D393}';
  /* Values verified from installed VB package sources, not runtime ProgIDs or the
   * obsolete feasibility note (its TextBox/ListBox values were incorrect). */
  var TYPES = Object.freeze({
    CommandButton: '{33AD4EF0-6699-11CF-B70C-00AA0060D393}',
    TextBox: '{33AD4EE0-6699-11CF-B70C-00AA0060D393}',
    ListBox: '{33AD4F10-6699-11CF-B70C-00AA0060D393}',
    Label: '{33AD4ED8-6699-11CF-B70C-00AA0060D393}',
    CheckBox: '{33AD4EF8-6699-11CF-B70C-00AA0060D393}',
    ComboBox: '{33AD4F08-6699-11CF-B70C-00AA0060D393}',
    OptionButton: '{33AD4F00-6699-11CF-B70C-00AA0060D393}',
    Frame: '{33AD4EE8-6699-11CF-B70C-00AA0060D393}',
    PictureBox: '{33AD4ED0-6699-11CF-B70C-00AA0060D393}',
    Image: '{33AD4F90-6699-11CF-B70C-00AA0060D393}',
    Shape: '{33AD4F80-6699-11CF-B70C-00AA0060D393}',
    Line: '{33AD4F88-6699-11CF-B70C-00AA0060D393}',
    HScrollBar: '{33AD4F18-6699-11CF-B70C-00AA0060D393}',
    VScrollBar: '{33AD4F20-6699-11CF-B70C-00AA0060D393}',
    Timer: '{33AD4F28-6699-11CF-B70C-00AA0060D393}',
    FileListBox: '{33AD4F60-6699-11CF-B70C-00AA0060D393}',
    DirListBox: '{33AD4F58-6699-11CF-B70C-00AA0060D393}',
    DriveListBox: '{33AD4F50-6699-11CF-B70C-00AA0060D393}',
    Data: '{33AD4FF8-6699-11CF-B70C-00AA0060D393}',
    OLE: '{33AD5000-6699-11CF-B70C-00AA0060D393}',
    ProgressBar: '{60728020-5535-491E-BEDE-449A3CDE96EA}',
    Slider: '{FE755F8E-4EF9-42A4-A88B-B876EF5B4450}',
    DTPicker: '{02E8FCDC-84BC-4E60-996F-D99678A14604}',
    ImageList: '{2F75D39C-A8E3-4D5E-844A-252BED31075B}',
    ListView: '{ED6464B0-4324-4E2E-8A17-83A81F9D48DD}',
    MonthView: '{1AC604F6-CF3D-4661-BFE3-858DE6449E8C}',
    TreeView: '{606188C0-9C81-493B-8BDE-02BD49B918C5}',
    UpDown: '{98E78A9F-2720-4A7F-A320-905436924746}',
    CheckMark: '{F697BF0A-793B-4BA0-8340-1C3B9E1F4ECB}',
    QRCode: '{49496C81-371F-4754-B8C0-E0FBF5F42321}',
    WebView2: '{93B7E07E-6C7F-4758-8E51-4B1B17EC0A62}'
  });
  var OPTIONAL_PKG_TYPES = Object.freeze({
    ProgressBar: 1, Slider: 1, DTPicker: 1, ImageList: 1, ListView: 1,
    MonthView: 1, TreeView: 1, UpDown: 1, WebView2: 1
  });
  var EXCLUDED_TYPES = Object.freeze({
    Form: 1, MDIForm: 1, Report: 1, UserControl: 1, PropertyPage: 1, Menu: 1, MultiFrame: 1
  });
  var EXCLUDED_CLSIDS = Object.freeze({
    '{33AD4F38-6699-11CF-B70C-00AA0060D393}': 1,
    '{33AD4F70-6699-11CF-B70C-00AA0060D393}': 1,
    '{09040293-ECF8-4DEB-B7DE-DB264DC6ABF5}': 1,
    '{33AD5010-6699-11CF-B70C-00AA0060D393}': 1,
    '{33AD5018-6699-11CF-B70C-00AA0060D393}': 1,
    '{33AD4F68-6699-11CF-B70C-00AA0060D393}': 1,
    '{5724D906-E1EE-455E-9FE3-BB322399766F}': 1
  });
  /* Native type-specific properties, verified from the installed VB package's
   * serialized .tbform samples and class source. text: 'caption'|'text'|'none'.
   * geom: 'rect' (Left/Top/Width/Height) or 'line' (X1/Y1/X2/Y2). */
  var TYPE_META = Object.freeze({
    CommandButton: { text: 'caption' }, TextBox: { text: 'text' }, ListBox: { text: 'none' },
    Label: { text: 'caption' }, CheckBox: { text: 'caption' }, ComboBox: { text: 'text' },
    OptionButton: { text: 'caption' }, Frame: { text: 'caption' },
    PictureBox: { text: 'none' }, Image: { text: 'none' }, Shape: { text: 'none' }, Line: { text: 'none', geom: 'line' },
    /* The native designer forces system dimensions on some controls regardless
     * of requested values: invisible controls (Timer, ImageList) to 27x27, scrollbars
     * and common controls with native edge/step snaps. For these, verify identity +
     * left/top exactly and require positive native width/height (same as ComboBox). */
    HScrollBar: { text: 'none', nativeSize: true }, VScrollBar: { text: 'none', nativeSize: true },
    Timer: { text: 'none', nativeSize: true },
    /* The three file/dir/drive list boxes snap Height to whole item rows
     * (IntegralHeight), so requested Height is not honored verbatim. */
    FileListBox: { text: 'none', nativeSize: true }, DirListBox: { text: 'none', nativeSize: true }, DriveListBox: { text: 'none', nativeSize: true },
    Data: { text: 'none' }, OLE: { text: 'none' },
    ProgressBar: { text: 'none', nativeSize: true }, Slider: { text: 'none', nativeSize: true },
    DTPicker: { text: 'none', nativeSize: true }, ImageList: { text: 'none', nativeSize: true },
    MonthView: { text: 'none', nativeSize: true }, UpDown: { text: 'none', nativeSize: true },
    ListView: { text: 'none' }, TreeView: { text: 'none' },
    CheckMark: { text: 'none' }, QRCode: { text: 'none' }, WebView2: { text: 'none' }
  });
  var CAPTION_TYPES = Object.freeze(['CommandButton','Label','CheckBox','OptionButton','Frame']);
  var TEXT_TYPES = Object.freeze(['TextBox','ComboBox']);
  /* Task B: strictly bounded scalar property whitelist for editing an EXISTING
   * control. Identity fields, arrays, media, fonts and geometry scaling are NOT
   * editable -- they either need .twin source sync or native re-initialization. */
  var EDIT_PROPS = Object.freeze({
    Caption: 'string', Text: 'string', Visible: 'boolean', Enabled: 'boolean',
    BackColor: 'olecolor', ForeColor: 'olecolor',
    /* Font: the host stores these as plain control properties (measured on
     * the real IDE), so no source synchronisation is involved. */
    FontName: 'fontname', FontSize: 'fontsize', FontBold: 'boolean',
    FontItalic: 'boolean', FontUnderline: 'boolean',
    /* Alignment: the host's own buttons write 0 (left), 1 (right),
     * 2 (centre). BorderStyle is the border enum of the VB package. */
    Alignment: 'alignment', BorderStyle: 'borderstyle'
  });
  /* Alignment and BorderStyle are enum NAMES in twinBASIC (measured from
   * the real forms in the IDE's VB package: "vbLeftJustify", "vbCenter",
   * "vbNoBorder", "vbFixedSingleBorder"), not numbers. */
  var ALIGNMENT_VALUES = Object.freeze(['vbLeftJustify', 'vbRightJustify', 'vbCenter', 'tbLeftJustify', 'tbRightJustify', 'tbCenter']);
  var BORDER_STYLE_VALUES = Object.freeze(['vbNoBorder', 'vbFixedSingleBorder', 'vbFixed3DBorder', 'vbFixed3D']);
  /* The properties a control must actually DECLARE for the edit to be
   * allowed. The host silently ignores a property the control does not
   * have, so a global whitelist would make the model believe a change
   * happened that did not. */
  var CONTROL_DECLARES = Object.freeze({
    FontName: 1, FontSize: 1, FontBold: 1, FontItalic: 1, FontUnderline: 1,
    Alignment: 1, BorderStyle: 1
  });
  var MAX_PROP_CHARS = 2048;
  /* Native changeProperty() writes `_propertyChanged_<name>` marker keys onto
   * control properties; they are internal and must not count as user edits. */
  function normalizedEdit(value, property) {
    if (typeof property === 'string' && /^_propertyChanged(WasIPPB)?_/.test(property)) return undefined;
    if (Array.isArray(value)) return value.map(function (item) { return normalizedEdit(item); }).filter(function (v) { return v !== undefined; });
    if (object(value)) {
      var out = Object.create(null);
      Object.keys(value).sort().forEach(function (key) {
        if (key === '__lastUpdateMarker' || /^_propertyChanged(WasIPPB)?_/.test(key)) return;
        out[key] = normalizedEdit(value[key], key);
      });
      return out;
    }
    return value;
  }
  function editSignature(value) { return JSON.stringify(normalizedEdit(value)); }
  function findControlRows(form, name) {
    return rows(form).filter(function (r) { return r.control.Name.toLowerCase() === name.toLowerCase(); });
  }
  /* The live designer table can hold more than one node for a name: the host
   * allows a duplicated name (its getControlByName returns the first
   * registered node) and its by-name index can keep a stale entry after a
   * removal. The captured STATE tree says which control the model means, so
   * match the live candidates against it: class+geometry first, then class,
   * then name alone (the host's own rule). Returns the picked node plus a
   * note for the model when the designer really holds several candidates. */
  function liveControlMatches(stateControl, liveControl) {
    if (!object(stateControl) || !object(liveControl)) return false;
    if (String(liveControl._className || '') !== String(stateControl._className || '')) return false;
    /* A Line has no box: it carries X1/Y1/X2/Y2. Comparing the box would
     * compare undefined with undefined and call two different lines equal. */
    if (String(liveControl._className || '') === 'Line') {
      return liveControl.X1 === stateControl.X1 && liveControl.Y1 === stateControl.Y1 &&
        liveControl.X2 === stateControl.X2 && liveControl.Y2 === stateControl.Y2;
    }
    return liveControl.Left === stateControl.Left && liveControl.Top === stateControl.Top &&
      liveControl.Width === stateControl.Width && liveControl.Height === stateControl.Height;
  }
  function resolveLiveNode(designer, name, stateControl) {
    var allControls = designer.allControls || [];
    var candidates = allControls.filter(function (c) { return c.properties && c.properties.Name.toLowerCase() === name.toLowerCase(); });
    if (candidates.length === 0) return { node: null, note: 'no live node named ' + name };
    /* The host keeps its own by-name index and acts on its first entry. Pick
     * the same node so the add-in and the host cannot disagree about which
     * control was changed. */
    var indexed = designer.allControlsByLowercaseName && designer.allControlsByLowercaseName[name.toLowerCase()];
    var hostFirst = Array.isArray(indexed) && indexed.length ? indexed[0] : null;
    if (candidates.length === 1) {
      if (hostFirst && candidates.indexOf(hostFirst) < 0) {
        return { node: candidates[0], note: 'the designer index and its control table disagree about ' + name };
      }
      return { node: candidates[0], note: '' };
    }
    var exact = candidates.filter(function (c) { return liveControlMatches(stateControl, c.properties); });
    var pool = exact.length ? exact : candidates.filter(function (c) { return c.properties._className === stateControl._className; });
    if (!pool.length) pool = candidates;
    var picked = pool[0];
    if (hostFirst && pool.indexOf(hostFirst) >= 0) picked = hostFirst;
    var note = '';
    if (exact.length > 1) {
      note = 'the designer lists ' + exact.length + ' registrations of ' + name + '; the one the designer itself uses was changed';
    } else if (!exact.length && pool.length > 1) {
      note = 'several controls share the name ' + name + '; the one the designer itself uses was changed';
    }
    return { node: picked, note: note };
  }
  /* The control a removal targets: it must exist exactly once in the
   * captured form, and it must not be the form itself. */
  function checkRemoveTarget(args, saved) {
    keys(args, ['name'], []);
    need(typeof args.name === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(args.name), 'invalid control name');
    var found = findControlRows(saved.designer.state.item.form, args.name);
    need(found.length === 1, 'target control must exist exactly once (found ' + found.length + ')');
    need(String(found[0].control._className || '') !== 'Form', 'the form itself cannot be removed');
    return found[0].control;
  }

  /* The live designer node for a control name (the real control, with the
   * host's defaults), or null when it cannot be found. */
  function liveNodeOf(saved, name) {
    try {
      var designer = saved && saved.designer;
      var all = designer && designer.allControls;
      if (!Array.isArray(all)) return null;
      var lower = String(name).toLowerCase();
      for (var i = 0; i < all.length; i++) {
        var c = all[i];
        if (c && c.properties && String(c.properties.Name || '').toLowerCase() === lower) return c;
      }
      return null;
    } catch (error) { return null; }
  }
  function checkEditProp(args, saved) {
    keys(args, ['name', 'property', 'value'], ['name', 'property', 'value']);
    need(typeof args.name === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(args.name), 'invalid control name');
    need(typeof args.property === 'string' && own(EDIT_PROPS, args.property), 'unsupported or read-only property');
    var kind = EDIT_PROPS[args.property], v = args.value;
    if (kind === 'string') need(typeof v === 'string' && v.length <= MAX_PROP_CHARS, 'value must be a string of at most ' + MAX_PROP_CHARS + ' characters');
    else if (kind === 'boolean') need(typeof v === 'boolean', 'value must be a boolean');
    else if (kind === 'olecolor') need(Number.isInteger(v) && v >= -2147483648 && v <= 2147483647, 'value must be a signed 32-bit OLE color');
    else if (kind === 'fontname') need(typeof v === 'string' && v.length > 0 && v.length <= MAX_PROP_CHARS, 'value must be a font name of at most ' + MAX_PROP_CHARS + ' characters');
    else if (kind === 'fontsize') need(typeof v === 'number' && isFinite(v) && v > 0 && v <= 400, 'value must be a font size in points (0 < size <= 400)');
    else if (kind === 'alignment') need(typeof v === 'string' && ALIGNMENT_VALUES.indexOf(v) >= 0, 'value must be one of: ' + ALIGNMENT_VALUES.join(', '));
    else if (kind === 'borderstyle') need(typeof v === 'string' && BORDER_STYLE_VALUES.indexOf(v) >= 0, 'value must be one of: ' + BORDER_STYLE_VALUES.join(', '));
    var found = findControlRows(saved.designer.state.item.form, args.name);
    need(found.length === 1, 'target control must exist exactly once (found ' + found.length + ')');
    /* Whether the control HAS the property is asked of the LIVE node: the
     * state tree only carries the values that were written, so a control
     * whose font was never touched has no FontName key there. The live node
     * holds the host's defaults and is what changeProperty consumes. */
    var liveNode = liveNodeOf(saved, args.name);
    var declared = own(found[0].control, args.property);
    if (!declared && liveNode && liveNode.properties) {
      declared = own(liveNode.properties, args.property) || own(liveNode.properties, '__editor_' + args.property);
    }
    need(declared, 'property does not exist on the target control');
    return found[0].control;
  }
  function editValueEquals(ctl, property, value) { return ctl[property] === value; }
  /* Children are a depth-1, bounded, structured whitelist -- never arbitrary
   * designer JSON. A child may not itself be a container or carry children. */
  var CHILD_TYPES = Object.freeze(['CommandButton', 'TextBox', 'ListBox', 'Label', 'CheckBox', 'ComboBox', 'OptionButton',
    'PictureBox', 'Image', 'Shape', 'Line', 'HScrollBar', 'VScrollBar', 'Timer', 'FileListBox', 'DirListBox', 'DriveListBox', 'Data', 'OLE']);
  var MAX_CHILDREN = 8;
  /* Top-level batch: add_form_control may create several ROOT controls in one
   * call via the "controls" array, instead of one call per control. */
  var MAX_BATCH = 8;
  function need(ok, message) { if (!ok) { var error = new Error(message); error.tbaiValidation = true; throw error; } }
  function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
  function own(value, key) { return Object.prototype.hasOwnProperty.call(value, key); }
  function diskKey(value) { return String(value).replace(/\\/g, '/').toLowerCase(); }
  function pathKey(value) { return String(value).replace(/^twinbasic:/i, '').toLowerCase(); }
  function uint(value) { return Number.isSafeInteger(value) && value >= 0; }
  function keys(value, allowed, required) {
    need(object(value), 'expected a JSON object');
    Object.keys(value).forEach(function (key) { need(allowed.indexOf(key) >= 0, 'unknown field: ' + key); });
    required.forEach(function (key) { need(own(value, key), 'missing field: ' + key); });
  }
  /* JSON.parse alone silently accepts duplicate names, including escaped aliases.
   * This bounded JSON-only reader rejects them; no eval/Function/property dispatch. */
  function strictJSON(text, limit) {
    need(typeof text === 'string' && text.length > 0 && text.length <= limit, 'invalid JSON length');
    var pos = 0;
    function ws() { while (/[\t\n\r ]/.test(text.charAt(pos)) && pos < text.length) pos++; }
    function string() {
      var start = pos++;
      while (pos < text.length) {
        var ch = text.charAt(pos++);
        if (ch === '"') return JSON.parse(text.slice(start, pos));
        if (ch === '\\') pos++;
      }
      throw new Error('unterminated JSON string');
    }
    function value(depth) {
      need(depth <= 12, 'JSON nesting limit'); ws();
      var ch = text.charAt(pos), out, key, match;
      if (ch === '"') return string();
      if (ch === '{') {
        pos++; out = Object.create(null); ws();
        if (text.charAt(pos) === '}') { pos++; return out; }
        while (true) {
          ws(); need(text.charAt(pos) === '"', 'expected JSON field'); key = string();
          need(!own(out, key), 'duplicate JSON field: ' + key); ws();
          need(text.charAt(pos++) === ':', 'expected JSON colon'); out[key] = value(depth + 1); ws();
          ch = text.charAt(pos++); if (ch === '}') return out; need(ch === ',', 'expected JSON comma');
        }
      }
      if (ch === '[') {
        pos++; out = []; ws(); if (text.charAt(pos) === ']') { pos++; return out; }
        while (true) { out.push(value(depth + 1)); ws(); ch = text.charAt(pos++); if (ch === ']') return out; need(ch === ',', 'expected JSON comma'); }
      }
      match = /^(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/.exec(text.slice(pos));
      need(match, 'invalid JSON value'); pos += match[0].length; return JSON.parse(match[0]);
    }
    var result = value(0); ws(); need(pos === text.length, 'trailing JSON content'); return result;
  }
  /* Only __lastUpdateMarker is ignored. IDE options, geometry, ordering and every
   * other persisted property are compared, without mutating the original object. */
  function normalized(value, property) {
    if (/^(?:Picture|DisabledPicture|DownPicture|MouseIcon|DragIcon|Icon|Palette)$/.test(property || '') && (value === '' || (Array.isArray(value) && value.length === 0))) return ''; 
    if (Array.isArray(value)) return value.map(function (item) { return normalized(item); });
    if (object(value)) {
      var out = Object.create(null);
      Object.keys(value).sort().forEach(function (key) { if (key !== '__lastUpdateMarker') out[key] = normalized(value[key], key); });
      return out;
    }
    return value;
  }
  function signature(value) { return JSON.stringify(normalized(value)); }
  /* The IDE materializes omitted native defaults in its live model. They are
   * captured separately, not erased or treated as an edit. Every explicit
   * persisted field must still match; both independent snapshots are rechecked
   * immediately before mutation. The commit may persist those observed defaults. */
  function invisibleControlNames(designer) {
    var names = Object.create(null);
    var all = designer && Array.isArray(designer.allControls) ? designer.allControls : [];
    for (var i = 0; i < all.length; i++) {
      var ctl = all[i];
      if (ctl && ctl._isInvisible && ctl.properties && typeof ctl.properties.Name === 'string') {
        names[ctl.properties.Name.toLowerCase()] = true;
      }
    }
    return names;
  }
  function isNativeSizedControl(control, invisibleNames) {
    if (!object(control) || typeof control._className !== 'string' || control._className === 'Form') return false;
    var cls = control._className;
    if (cls === 'ComboBox') return true;
    if (own(TYPE_META, cls) && TYPE_META[cls] && TYPE_META[cls].nativeSize === true) return true;
    if (invisibleNames && typeof control.Name === 'string' && own(invisibleNames, control.Name.toLowerCase())) return true;
    return false;
  }
  function shortVal(value) {
    if (value === undefined) return 'undefined';
    var s;
    try { s = JSON.stringify(value); } catch (e) { s = String(value); }
    if (typeof s !== 'string') s = String(s);
    return s.length > 48 ? s.slice(0, 45) + '...' : s;
  }
  function retainsExplicit(stored, live, invisibleNames) {
    if (Array.isArray(stored)) return Array.isArray(live) && stored.length === live.length && stored.every(function (value, i) { return retainsExplicit(value, live[i], invisibleNames); });
    if (object(stored)) {
      if (!object(live)) return false;
      var nativeSized = isNativeSizedControl(stored, invisibleNames);
      return Object.keys(stored).every(function (key) {
        if (key === '__lastUpdateMarker') return true;
        if (!own(live, key)) return false;
        if (nativeSized && (key === 'Width' || key === 'Height') && typeof stored[key] === 'number' && typeof live[key] === 'number' && isFinite(live[key]) && live[key] > 0) return true;
        return retainsExplicit(stored[key], live[key], invisibleNames);
      });
    }
    return stored === live;
  }
  function firstRetainsDiff(stored, live, invisibleNames, path) {
    var cur = path || 'form';
    if (Array.isArray(stored)) {
      if (!Array.isArray(live)) return cur + ': stored=array live=' + shortVal(live);
      if (stored.length !== live.length) return cur + '.length: stored=' + stored.length + ' live=' + live.length;
      for (var i = 0; i < stored.length; i++) {
        var label = stored[i] && object(stored[i]) && typeof stored[i].Name === 'string' ? '[' + i + ':' + stored[i].Name + ']' : '[' + i + ']';
        var itemDiff = firstRetainsDiff(stored[i], live[i], invisibleNames, cur + label);
        if (itemDiff) return itemDiff;
      }
      return '';
    }
    if (object(stored)) {
      if (!object(live)) return cur + ': stored=object live=' + shortVal(live);
      var nativeSized = isNativeSizedControl(stored, invisibleNames);
      var keysList = Object.keys(stored);
      for (var k = 0; k < keysList.length; k++) {
        var key = keysList[k];
        if (key === '__lastUpdateMarker') continue;
        if (!own(live, key)) return cur + '.' + key + ': missing in live';
        if (nativeSized && (key === 'Width' || key === 'Height') && typeof stored[key] === 'number' && typeof live[key] === 'number' && isFinite(live[key]) && live[key] > 0) continue;
        var childDiff = firstRetainsDiff(stored[key], live[key], invisibleNames, cur + '.' + key);
        if (childDiff) return childDiff;
      }
      return '';
    }
    if (stored !== live) return cur + ': stored=' + shortVal(stored) + ' live=' + shortVal(live);
    return '';
  }
  /* The .twin sources of every form designer that is currently OPEN.
     * Measured need: host.ActiveEditors does not expose the designer's Path in
     * BETA1045, so the native editor list cannot be searched for it. The
     * project tree can: a .tbform node with a live designer
     * (openEditorNode.domContainer.globalVars) IS an open designer. */
  function openDesignerSources() {
    var out = [];
    try {
      if (typeof fs === 'undefined' || !fs.tree || !fs.tree.rootFolder) return out;
      var seen = new Set();
      function walk(node, depth) {
        if (!node || depth > 64 || seen.has(node)) return;
        seen.add(node);
        var full = String(node.getFullPath ? node.getFullPath() : '');
        if (full && /\.tbform$/i.test(full) && node.openEditorNode) {
          var editor = node.openEditorNode;
          if (editor && editor.domContainer && editor.domContainer.globalVars) {
            var twin = full.replace(/\.tbform$/i, '.twin');
            var twinNode = fs.tree.resolvePath('twinbasic:' + twin);
            if (twinNode && !twinNode.isFolder) out.push(twin);
          }
        }
        if (node.entries) Object.values(node.entries).forEach(function (child) { walk(child, depth + 1); });
      }
      walk(fs.tree.rootFolder, 0);
    } catch (error) { return out; }
    return out;
  }
  /* The controls THIS IDE offers, read from the running designer. The IDE
   * pushes this list (formDesigner_updateControlsList) whenever the packages
   * change, so it follows the user's installation. Only the names and the
   * owning package are kept: the add-in needs them to tell the model what
   * exists, not to create anything. */
  var bestToolbox = [];
  function liveToolbox() {
    var out = [];
    try {
      var node = fs.tree.resolvePath('twinbasic:/' + g_CurrentProjectName + '/Sources');
      if (!node) return out;
      /* The toolbox lives on the designer; find it through the open form
       * editor when there is one, otherwise fall back to the designer's own
       * default. */
      var designer = null;
      try {
        var entries = fs.tree.rootFolder && fs.tree.rootFolder.entries;
        var found = null;
        (function walk(n, d) {
          if (!n || d > 8 || found) return;
          var p = String(n.getFullPath ? n.getFullPath() : '');
          if (/\.tbform$/i.test(p) && n.openEditorNode && n.openEditorNode.domContainer) {
            found = n.openEditorNode.domContainer.globalVars;
            return;
          }
          if (n.entries) Object.values(n.entries).forEach(function (c) { walk(c, d + 1); });
        })(fs.tree.rootFolder, 0);
        designer = found;
      } catch (error) { designer = null; }
      if (!designer || !Array.isArray(designer.customControlsArray)) return bestToolbox.length ? bestToolbox : out;
      designer.customControlsArray.forEach(function (item) {
        if (!item || typeof item.name !== 'string' || !item.name) return;
        out.push({ name: item.name, package: String(item.package || ''), windows: !!item.isWindowsControl });
      });
    } catch (error) { return bestToolbox.length ? bestToolbox : out; }
    /* The list grows as the IDE pushes the packages it has (a designer that
     * just opened holds only the VB package). Keep the longest one seen: it is
     * the most complete. */
    if (out.length > bestToolbox.length) bestToolbox = out;
    return bestToolbox;
  }

  function readiness() {
    var ready = { schema: 1, epoch: epoch, project: '', error: '', safe: false, crash: 0, openDesigners: [] };
    try {
      need(typeof projectFilePath === 'string' && /^(?:[A-Za-z]:[\\/]|\\\\).+\.twinproj$/i.test(projectFilePath), 'save the project as a disk .twinproj first');
      ready.project = projectFilePath;
      var betaMatch = typeof tbVersionInfo === 'string' &&
        (/\bBETA\s*(\d+)\b/i.exec(tbVersionInfo) || /(?:^|[^0-9])(\d{4,})(?:[^0-9]|$)/.exec(tbVersionInfo));
      need(betaMatch && Number(betaMatch[1]) >= 1045,
        'form bridge requires twinBASIC BETA 1045 or newer (got: ' + (tbVersionInfo || 'unknown') + ')');
      need(typeof buildConfigSelector !== 'undefined' && typeof buildConfigSelector.value === 'string', 'missing Safe Mode state');
      ready.safe = buildConfigSelector.value === 'nocompile'; need(!ready.safe, 'compiler is in Safe Mode');
      need(typeof debugConsoleContent !== 'undefined' && Array.isArray(debugConsoleContent.dataNodes), 'missing compiler crash history');
      ready.crash = debugConsoleContent.dataNodes.filter(function (line) { return String(line).indexOf('NATIVE EXCEPTION') >= 0; }).length;
      need(typeof fs !== 'undefined' && fs.tree && fs.tree.rootFolder && typeof fs.tree.resolvePath === 'function', 'missing project filesystem');
      need(typeof JSONstringifyOrdered === 'function' && typeof serializeForm === 'function', 'missing native form serialization');
      ready.openDesigners = openDesignerSources();
      ready.toolbox = liveToolbox();
    } catch (error) { ready.error = String(error.message || error); }
    return ready;
  }
  function terminal(job, error, more) {
    var q = job ? job.q : {};
    var out = { schema: 1, id: typeof q.id === 'string' ? q.id : '', epoch: epoch,
      project: job ? job.project : '', done: true, error: error || '', text: error ? 'error: ' + error : '',
      readOk: false, wrote: !!(job && job.applied), recoverable: false, needsRead: !!error, snapshot: '',
      sourcePath: job && job.sourcePath || '', sourceText: '', formPath: job && job.formPath || '', formText: '' };
    if (job && job.capture) { out.sourceText = job.capture.sourceText; }
    if (more) Object.assign(out, more);
    if (error && out.wrote) { out.error += '; possible partial change: applied but not verified; no automatic undo'; out.text = 'error: ' + out.error; }
    if (job && job.q && job.q.id && processed.has(job.q.id)) {
      var entry = processed.get(job.q.id), serialized = JSON.stringify(out);
      if (cacheChars + serialized.length > MAX_CACHE_CHARS) {
        entry.result = Object.assign({}, out, { error: 'cached result payload limit reached; read_form again', text: 'error: cached result payload limit reached; read_form again', sourceText: '', formText: '', snapshot: '', readOk: false, needsRead: true });
        cacheChars = MAX_CACHE_CHARS; grant = null;
      } else { entry.result = out; cacheChars += serialized.length; }
    }
    if (active === job) active = null;
    return out;
  }
  function current(job) {
    need(!dead, 'form bridge disposed');
    var request = root.querySelector('#tbaiFormRequest');
    need(request && request.value === job.raw, 'request cancelled or superseded');
    var action = root.querySelector('#tbaiAction');
    need(action && typeof job.q.actionBaseline === 'string' && action.value === job.q.actionBaseline, 'queued user action cancelled this form operation');
    var ready = readiness(); need(!ready.error, ready.error);
    need(diskKey(ready.project) === diskKey(job.project), 'current project changed');
    need(fs.tree.rootFolder === job.root, 'project root identity changed');
    need(ready.crash === job.crash, 'compiler crash history changed');
  }
  function checkedPath(value) {
    need(typeof value === 'string' && value.length > 0 && value.length <= 2048, 'invalid source path');
    need(!/[\\:%?#\x00-\x1f]/.test(value), 'source path must be an unescaped virtual path');
    need(value.split('/').every(function (part) { return part !== '.' && part !== '..'; }), 'source path traversal rejected');
    return value;
  }
  function resolve(job) {
    var requested = job.args.path;
    var rootPath = typeof job.root.getFullPath === 'function' ? String(job.root.getFullPath()).replace(/^twinbasic:/i, '').replace(/\/$/, '') : '';
    if (!/^\/[^/]+$/.test(rootPath) && typeof g_CurrentProjectName === 'string' && /^[^/\\:]+$/.test(g_CurrentProjectName)) rootPath = '/' + g_CurrentProjectName;
    need(/^\/[^/]+$/.test(rootPath), 'missing current project virtual root');
    var prefix = rootPath + '/Sources/';
    var sourcePath = job.q.sourcePath;
    if (requested === undefined) sourcePath = checkedPath(sourcePath);
    if (requested !== undefined) {
      requested = checkedPath(requested);
      if (/^Sources\//i.test(requested)) requested = prefix + requested.slice(8);
      sourcePath = requested;
    }
    need(sourcePath.toLowerCase().startsWith(prefix.toLowerCase()), 'source is outside current project Sources');
    need(/^\/[^/]+\/Sources\/(?:[^/]+\/)*[^/]+\.twin$/i.test(sourcePath), 'read_form requires a .twin source');
    var source = fs.tree.resolvePath('twinbasic:' + sourcePath);
    var formPath = sourcePath.replace(/\.twin$/i, '.tbform');
    var form = fs.tree.resolvePath('twinbasic:' + formPath);
    need(source && !source.isFolder && pathKey(source.getFullPath()) === pathKey(sourcePath), 'source node not found');
    need(form && !form.isFolder && pathKey(form.getFullPath()) === pathKey(formPath), 'same-name .tbform not found');
    /* The resolved default is supplied by mContext.ProjectSourcePath, but both
     * targets must also be members of the captured tree, not a forged resolver. */
    var foundSource = false, foundForm = false, seen = new Set();
    function walk(node, depth) {
      need(depth <= 64 && !seen.has(node), 'invalid project tree'); seen.add(node);
      if (node === source) foundSource = true; if (node === form) foundForm = true;
      if (node.entries) Object.values(node.entries).forEach(function (child) { walk(child, depth + 1); });
    }
    walk(job.root, 0); need(foundSource && foundForm, 'target nodes are outside the captured project tree');
    job.sourcePath = sourcePath; job.formPath = formPath; job.source = source; job.form = form;
  }
  function openNative(node) {
    if (typeof openEditors !== 'undefined' && typeof openEditors.openFile === 'function') openEditors.openFile(node, false);
    else { need(typeof node.onDblClick === 'function', 'missing native file opener'); node.onDblClick(); }
  }
  function available(job) {
    need(fs.tree.resolvePath('twinbasic:' + job.sourcePath) === job.source && fs.tree.resolvePath('twinbasic:' + job.formPath) === job.form, 'target node rebuilt; read_form again');
    var sourceEditor = job.source.openEditorNode, formEditor = job.form.openEditorNode;
    if (!sourceEditor || !formEditor || !sourceEditor.monacoModelInstance || !formEditor.domContainer || !formEditor.domContainer.globalVars) return null;
    var model = sourceEditor.monacoModelInstance, designer = formEditor.domContainer.globalVars;
    if (!designer.state || !designer.state.item || !designer.state.item.form || !designer.designer || !designer.designer.properties) return null;
    need(typeof model.getValue === 'function' && typeof model.getVersionId === 'function', 'missing Monaco buffer/version');
    need(typeof openEditors !== 'undefined' && typeof openEditors.isReadOnlyEditor === 'function', 'missing native read-only guard');
    need(!openEditors.isReadOnlyEditor(sourceEditor) && !openEditors.isReadOnlyEditor(formEditor), 'source or designer is read-only');
    need(!job.source.readOnly && !job.form.readOnly && !job.source.isReadOnly && !job.form.isReadOnly && !designer.isReadOnly, 'target is read-only');
    need(uint(job.source.ideVersionId) && uint(job.form.ideVersionId), 'missing document version');
    need(Array.isArray(designer.allControls), 'missing live control table');
    return { sourceEditor: sourceEditor, formEditor: formEditor, model: model, designer: designer };
  }
  function rows(form) {
    need(Array.isArray(form) && form.length === 1 && object(form[0]), 'invalid form root');
    var out = [];
    function visit(control, parent, depth) {
      need(object(control) && depth <= 64, 'invalid form control');
      need(typeof control.Name === 'string' && typeof control._className === 'string', 'missing form/control identity');
      out.push({ control: control, parent: parent }); need(out.length <= 513, 'form exceeds 512 controls');
      if (own(control, '_children')) { need(Array.isArray(control._children), 'invalid control children'); control._children.forEach(function (child) { visit(child, control, depth + 1); }); }
    }
    visit(form[0], null, 0); return out;
  }
  function checkForm(sourceText, stateForm, liveForm, invisibleNames) {
    var stateRows = rows(stateForm); rows(liveForm);
    var form = stateForm[0], attributes = sourceText.match(/\[\s*FormDesignerId\s*\(\s*"([^"]+)"\s*\)\s*\]/ig);
    need(attributes && attributes.length === 1, 'source must contain exactly one GUID FormDesignerId attribute');
    function guid(value) {
      if (typeof value !== 'string') return '';
      var bare = value.replace(/^\{([0-9a-f-]+)\}$/i, '$1');
      return GUID.test('{' + bare + '}') ? bare.toLowerCase() : '';
    }
    var sourceId = guid(/"([^"]+)"/.exec(attributes[0])[1]), formId = guid(form.FormDesignerId);
    need(sourceId && formId && sourceId === formId, 'FormDesignerId mismatch or invalid GUID');
    need(String(form._clsid).toUpperCase() === FORM_CLSID && form._className === 'Form', 'only native Windows Form is supported');
    need(retainsExplicit(normalized(stateForm), normalized(liveForm), invisibleNames), 'explicit persisted form properties differ from the live designer; read_form again');
    return stateRows;
  }
  function capture(job, editors) {
    var e = editors.designer, sourceText = editors.model.getValue();
    need(typeof sourceText === 'string' && sourceText.length > 0, 'source buffer is empty or unavailable');
    need(sourceText.length <= MAX_SOURCE, 'source exceeds 128K characters');
    var stateForm = e.state.item.form, liveForm = serializeForm(e);
    need(JSON.stringify(stateForm).length <= MAX_FORM && JSON.stringify(liveForm).length <= MAX_FORM, 'form exceeds 1MB character limit');
    var invNames = invisibleControlNames(e);
    checkForm(sourceText, stateForm, liveForm, invNames);
    return { root: job.root, source: job.source, form: job.form, sourceEditor: editors.sourceEditor, formEditor: editors.formEditor, model: editors.model,
      designer: e, designerRoot: e.designer, sourceVersion: job.source.ideVersionId, formVersion: job.form.ideVersionId,
      modelVersion: editors.model.getVersionId(), sourceText: sourceText, stateSignature: signature(stateForm), liveSignature: signature(liveForm),
      formText: JSONstringifyOrdered(stateForm, '\t'), liveFormText: JSONstringifyOrdered(liveForm, '\t') };
  }
  function checkCapture(job, saved) {
    need(saved.root === fs.tree.rootFolder && job.root === saved.root, 'project root identity changed; read_form again');
    var editors = available(job); need(editors, 'editor closed or reloading; read_form again');
    need(editors.sourceEditor === saved.sourceEditor && editors.formEditor === saved.formEditor && editors.model === saved.model && editors.designer === saved.designer && editors.designer.designer === saved.designerRoot, 'editor/designer identity changed; read_form again');
    need(job.source.ideVersionId === saved.sourceVersion && job.form.ideVersionId === saved.formVersion && editors.model.getVersionId() === saved.modelVersion, 'document version changed; read_form again');
    need(editors.model.getValue() === saved.sourceText, 'source buffer changed; read_form again');
    need(signature(editors.designer.state.item.form) === saved.stateSignature && signature(serializeForm(editors.designer)) === saved.liveSignature, 'form changed; read_form again');
    return editors;
  }
  var RESERVED_NAMES = /^(?:form|me|mybase|new|end|sub|function|property|dim|public|private|friend|event|class|module|option|as|if|then|else|for|next|while|wend|select|case|do|loop|true|false|nothing|name|text|left|top|width|height)$/i;
  /* This is a declaration scanner, NOT a twinBASIC parser. Mask BASIC
   * comments/strings before splitting statements; references are not members.
   * Unsupported declaration forms fail closed for names in that declaration
   * only, never for arbitrary reference tokens elsewhere in the source. */
  function sourceDeclarationCollision(source, wanted) {
    var clean = '', quoted = false, comment = false;
    source = String(source).replace(/\r\n?/g, '\n');
    for (var at = 0; at < source.length; at++) {
      var ch = source[at];
      if (ch === '\n') { clean += '\n'; comment = false; continue; }
      if (comment) { clean += ' '; continue; }
      if (ch === '"') {
        if (quoted && source[at + 1] === '"') { clean += '  '; at++; continue; }
        quoted = !quoted; clean += ' '; continue;
      }
      if (quoted) { clean += ' '; continue; }
      if (ch === "'") { comment = true; clean += ' '; continue; }
      /* REM is a comment only at a statement boundary, not in obj.Rem. */
      if ((at === 0 || /[\n:]/.test(source[at - 1]) || /[ \t]/.test(ch)) &&
          /^(?:[ \t]*)rem(?:[ \t]|$)/i.test(source.slice(at))) {
        var prefix = clean.slice(Math.max(clean.lastIndexOf('\n'), clean.lastIndexOf(':')) + 1);
        if (!prefix.trim()) { comment = true; clean += ' '; continue; }
      }
      clean += ch;
    }
    if (quoted) return 'source declaration scan is uncertain (unterminated string)';
    clean = clean.replace(/[ \t]+_[ \t]*\n/g, ' ');
    var statements = clean.split(/[\n:]/), target = wanted.toLowerCase();
    var identifier = '(?:\\[([A-Za-z_][A-Za-z0-9_]*)\\]|([A-Za-z_][A-Za-z0-9_]*))';
    function same(name) { return String(name || '').toLowerCase() === target; }
    function named(text) { var m = new RegExp('^\\s*' + identifier).exec(text); return m && (m[1] || m[2]); }
    for (var i = 0; i < statements.length; i++) {
      var statement = statements[i].trim();
      /* Attribute lines contain metadata, not declarations. */
      statement = statement.replace(/^(?:\[[A-Za-z_][A-Za-z0-9_]*\s*\([^\]]*\)\]\s*)+/, '');
      if (!statement || /^(?:End|Exit)\b/i.test(statement)) continue;
      var hadModifier = /^(?:Public|Private|Friend|Protected|Global|Dim|Static|Const|Shared|ReadOnly|WriteOnly|WithEvents)\b/i.test(statement);
      var declaration = statement.replace(/^(?:(?:Public|Private|Friend|Protected|Global|Shared|Static|Default|ReadOnly|WriteOnly|Overloads|Overrides|Overridable|MustOverride|NotOverridable|Partial|Async|Iterator|WithEvents)\s+)+/i, '');
      var member = /^(?:(?:Declare\s+)?(?:PtrSafe\s+)?)(Sub|Function|Property|Event|Class|Module|Interface|Enum|Type|Delegate)\b\s*(.*)$/i.exec(declaration);
      if (member) {
        var tail = member[2];
        if (/^Property$/i.test(member[1])) tail = tail.replace(/^(?:Get|Let|Set)\s+/i, '');
        if (/^Delegate$/i.test(member[1])) tail = tail.replace(/^(?:Sub|Function)\s+/i, '');
        if (same(named(tail))) return 'name collides with source identifier/member declaration';
        continue;
      }
      var field = /^(?:Dim|Const)\b\s*(.*)$/i.exec(declaration);
      var bareField = new RegExp('^' + identifier + '\\s*(?:\\([^)]*\\))?\\s+As\\b', 'i').test(declaration);
      if (field || hadModifier || bareField) {
        var fields = field ? field[1] : declaration;
        /* Split top-level declarators, not array bounds or initializer calls. */
        var depth = 0, start = 0, parts = [];
        for (var p = 0; p <= fields.length; p++) {
          var c = fields[p];
          if (c === '(' || c === '[') depth++;
          if (c === ')' || c === ']') depth--;
          if (p === fields.length || (c === ',' && depth === 0)) { parts.push(fields.slice(start, p)); start = p + 1; }
        }
        for (var n = 0; n < parts.length; n++) {
          if (same(named(parts[n]))) return 'name collides with source identifier/member declaration';
        }
        /* We cannot safely interpret uncommon declaration syntax. Reject a
         * matching token inside that declaration as an explicit fallback. */
        if (depth !== 0 || parts.some(function (part) { return !named(part); })) {
          var tokens = fields.match(/[A-Za-z_][A-Za-z0-9_]*/g) || [];
          if (tokens.some(same)) return 'source declaration scan is uncertain for this name';
        }
      }
    }
    return '';
  }
  function resolveControlType(type, designer, isChild) {
    need(typeof type === 'string' && type.length > 0 && type.length <= 64, 'unsupported control type');
    need(!own(EXCLUDED_TYPES, type), 'unsupported control type');
    if (isChild) need(type !== 'Frame', 'unsupported control type');
    var toolbox = designer && Array.isArray(designer.customControlsArray) ? designer.customControlsArray : null;
    if (toolbox && toolbox.length > 0) {
      for (var i = 0; i < toolbox.length; i++) {
        var item = toolbox[i];
        if (!item || item.name !== type || item.isWindowsControl === false) continue;
        if (typeof item.clsid !== 'string' || !GUID.test(item.clsid)) continue;
        var uc = item.clsid.toUpperCase();
        if (own(EXCLUDED_CLSIDS, uc)) continue;
        return { type: item.name, clsid: uc, meta: TYPE_META[item.name] || { text: 'none', nativeSize: true } };
      }
      if (own(OPTIONAL_PKG_TYPES, type)) {
        need(false, 'control type ' + type + ' is not enabled in this project toolbox; enable its compiler package in Project Settings -> References (e.g. twinBASIC - Common Controls Compatibility Package) first');
      }
    }
    need(own(TYPES, type), 'unsupported control type');
    return { type: type, clsid: TYPES[type], meta: TYPE_META[type] || { text: 'none' } };
  }
  function checkScalarControl(args, saved, isChild, seenNames, allowChildren) {
    keys(args, ['type', 'name', 'text', 'left', 'top', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'align', 'margin', 'row', 'rows'].concat(allowChildren ? ['children'] : []), ['type', 'name']);
    var resolved = resolveControlType(args.type, saved && saved.designer, isChild);
    need(typeof args.name === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(args.name), 'invalid control name');
    /* Layout by meaning: align / row are checked here, and they make the
     * pixel position optional (the add-in computes it). */
    var usesMeaning = own(args, 'align') || own(args, 'row');
    if (own(args, 'align')) {
      need(LAYOUT_ALIGN.indexOf(String(args.align).trim().toLowerCase()) >= 0, 'align must be left, center or right');
    }
    if (own(args, 'margin')) {
      need(Number.isInteger(args.margin) && args.margin >= 0 && args.margin <= 8192, 'margin must be integer px in 0..8192');
    }
    if (own(args, 'row')) {
      need(Number.isInteger(args.row) && args.row >= 0 && args.row <= 64, 'row must be an integer in 0..64');
    }
    if (own(args, 'rows')) {
      need(Number.isInteger(args.rows) && args.rows >= 1 && args.rows <= 64, 'rows must be an integer in 1..64');
    }
    var meta = resolved.meta;
    if (own(args, 'text')) {
      need(meta.text !== 'none', 'text is not supported on ' + args.type + '; omit it');
      need(typeof args.text === 'string' && args.text.length <= 2048, 'text must be a string of at most 2048 characters');
    }
    /* Rect controls use Left/Top/Width/Height; Line uses X1/Y1/X2/Y2. Both are
     * bounded integer px; negative coords are rejected to keep the model simple.
     * Left and Top may be left out when the model used align / row: the
     * add-in computes the position from the meaning and the real form size. */
    var geomKeys = meta.geom === 'line' ? ['x1', 'y1', 'x2', 'y2'] : ['left', 'top', 'width', 'height'];
    geomKeys.forEach(function (key) {
      var optional = usesMeaning && (key === 'left' || key === 'top');
      if (optional) { need(!own(args, key) || (Number.isInteger(args[key]) && args[key] >= 0 && args[key] <= 8192), key + ' must be integer px in 0..8192'); return; }
      need(own(args, key), 'missing field: ' + key);
      var min = key === 'left' || key === 'top' || key === 'x1' || key === 'y1' || key === 'x2' || key === 'y2' ? 0 : 1;
      var max = key === 'width' || key === 'height' ? 4096 : 8192;
      need(Number.isInteger(args[key]) && args[key] >= min && args[key] <= max, key + ' must be integer px in ' + min + '..' + max);
    });
    var declarationCollision = sourceDeclarationCollision(saved.sourceText, args.name);
    need(!declarationCollision, declarationCollision);
    need(!RESERVED_NAMES.test(args.name), 'reserved control name');
    var lower = args.name.toLowerCase();
    need(!seenNames[lower], 'duplicate control name in tree');
    seenNames[lower] = true;
  }
  function validateControl(args, saved) {
    var controls = rows(saved.designer.state.item.form);
    var seen = Object.create(null);
    controls.forEach(function (row) { seen[row.control.Name.toLowerCase()] = true; });
    /* Batch mode: {"controls": [spec, ...]} replaces the single top-level
     * spec entirely -- never both at once, so a model cannot half-fill one
     * shape and half the other. Each item has the exact same shape as one
     * standalone call (and may itself be a Frame with its own children). */
    var specs;
    if (own(args, 'controls')) {
      keys(args, ['controls'], ['controls']);
      need(Array.isArray(args.controls) && args.controls.length > 0 && args.controls.length <= MAX_BATCH,
        'controls must be an array of 1 to ' + MAX_BATCH);
      specs = args.controls;
    } else {
      specs = [args];
    }
    need(controls.length - 1 + specs.length <= 512, 'form control limit of 512 reached');
    specs.forEach(function (spec) {
      /* Allow the children key through the scalar check for every type so the
       * dedicated Frame-only assertion below gives the precise error. */
      checkScalarControl(spec, saved, false, seen, true);
      var specMeta = resolveControlType(spec.type, saved && saved.designer, false).meta;
      if (specMeta && specMeta.geom === 'line') {
        need(spec.x1 < spec.x2 && spec.y1 <= spec.y2, 'Line requires x1 < x2 and y1 <= y2');
      }
      if (own(spec, 'children')) {
        need(spec.type === 'Frame', 'children are only supported on Frame');
        need(Array.isArray(spec.children) && spec.children.length <= MAX_CHILDREN, 'children must be an array of at most ' + MAX_CHILDREN);
        need(spec.children.length > 0, 'children must not be empty when present');
        spec.children.forEach(function (child) {
          /* Depth-1 only: child cannot carry children (keys() rejects the field). */
          checkScalarControl(child, saved, true, seen);
        });
      }
    });
    return specs;
  }
  /* Layout by MEANING: the model says where a control belongs and the
   * add-in computes the pixels, against the real form size.
   *
   * Measured on the real IDE (BETA1045): the host DERIVES the anchors from
   * the control's position (a control in the top-left corner comes out with
   * Anchors.Left/Top true), so writing the anchors object is overwritten;
   * and Dock cannot be set through changeProperty at all. The position is
   * therefore the only thing that really decides the layout, and it is the
   * thing a model is worst at.
   *
   *   align:  left | center | right   (relative to the form width)
   *   margin: pixels from that edge (default 8)
   *   row:    a row band inside the form; the control is centred in it
   *   rows:   how many bands the form is divided into (default 8)
   */
  var LAYOUT_ALIGN = Object.freeze(['left', 'center', 'right']);
  function layoutPosition(args, formRoot, controlWidth, controlHeight) {
    var formWidth = Number(formRoot && formRoot.Width) || 0;
    var formHeight = Number(formRoot && formRoot.Height) || 0;
    var left = null, top = null;
    if (own(args, 'align')) {
      var align = String(args.align).trim().toLowerCase();
      need(LAYOUT_ALIGN.indexOf(align) >= 0, 'align must be left, center or right');
      var margin = own(args, 'margin') ? args.margin : 8;
      need(Number.isInteger(margin) && margin >= 0 && margin <= 8192, 'margin must be integer px in 0..8192');
      if (align === 'left') left = margin;
      else if (align === 'right') left = Math.max(0, formWidth - controlWidth - margin);
      else left = Math.max(0, Math.round((formWidth - controlWidth) / 2));
    }
    if (own(args, 'row')) {
      need(Number.isInteger(args.row) && args.row >= 0 && args.row <= 64, 'row must be an integer in 0..64');
      var bands = own(args, 'rows') ? args.rows : 8;
      need(Number.isInteger(bands) && bands >= 1 && bands <= 64, 'rows must be an integer in 1..64');
      var bandHeight = formHeight > 0 ? Math.max(24, Math.floor(formHeight / bands)) : 24;
      top = args.row * bandHeight + Math.max(0, Math.floor((bandHeight - controlHeight) / 2));
    }
    return { left: left, top: top };
  }
  function makeProps(args, designer, designerProperties, tabIndex, formRoot, isChild) {
    var resolved = resolveControlType(args.type, designer, isChild);
    var meta = resolved.meta;
    var props = { Name: args.name, Index: -1, _className: resolved.type, _clsid: resolved.clsid,
      Visible: true, Enabled: true, TabStop: true, TabIndex: tabIndex };
    if (meta.geom === 'line') { props.X1 = args.x1; props.Y1 = args.y1; props.X2 = args.x2; props.Y2 = args.y2; }
    else {
      /* The pixel members win. Without them the position comes from the
       * MEANING (align / row), which the add-in computes against the real
       * form size -- the model is bad at pixels, the add-in is not.
       * The computed position is written back into the arguments, so the
       * verification compares against the same numbers that were applied. */
      var wanted = layoutPosition(args, formRoot, args.width, args.height);
      var finalLeft = own(args, 'left') ? args.left : (wanted.left === null ? 0 : wanted.left);
      var finalTop = own(args, 'top') ? args.top : (wanted.top === null ? 0 : wanted.top);
      args.left = finalLeft; args.top = finalTop;
      props.Left = finalLeft; props.Top = finalTop;
      props.Width = args.width; props.Height = args.height;
    }
    if (meta.text === 'caption') props.Caption = own(args, 'text') ? args.text : args.name;
    else if (meta.text === 'text') props.Text = own(args, 'text') ? args.text : '';
    if (args.type === 'ListBox' || args.type === 'ComboBox') props.IntegralHeight = false;
    ['FontName', 'FontSize', 'FontBold', 'FontUnderline', 'FontItalic', 'FontStrikethru'].forEach(function (key) { if (own(designerProperties, key)) props[key] = designerProperties[key]; });
    return props;
  }
  function summarize(job, saved) {
    var list = rows(saved.designer.state.item.form).map(function (row, index) {
      var c = row.control, geom = (TYPE_META[c._className] && TYPE_META[c._className].geom === 'line')
        ? ' x1=' + c.X1 + ' y1=' + c.Y1 + ' x2=' + c.X2 + ' y2=' + c.Y2
        : ' left=' + c.Left + ' top=' + c.Top + ' width=' + c.Width + ' height=' + c.Height;
      return (index === 0 ? 'Form' : 'Control') + ': ' + c.Name + ' [' + c._className + ']' + geom + ' px' +
        (own(c, 'Caption') ? ' caption=' + JSON.stringify(c.Caption) : own(c, 'Text') ? ' text=' + JSON.stringify(c.Text) : '');
    });
    var available = [];
    if (saved.designer && Array.isArray(saved.designer.customControlsArray)) {
      saved.designer.customControlsArray.forEach(function (item) {
        if (!item || typeof item.name !== 'string' || !item.name) return;
        if (item.isWindowsControl === false) return;
        if (own(EXCLUDED_TYPES, item.name)) return;
        var uc = typeof item.clsid === 'string' ? item.clsid.toUpperCase() : '';
        if (uc && own(EXCLUDED_CLSIDS, uc)) return;
        if (available.indexOf(item.name) < 0) available.push(item.name);
      });
    }
    return 'Source: ' + job.sourcePath + '\n' + saved.sourceText + '\n\nControls (geometry is px; runtime conversion to twips is native):\n' + list.join('\n') +
      (available.length ? '\n\nAvailable toolbox controls in this project:\n' + available.join(', ') : '');
  }
  function idle(e) {
    return e.isInFullFormMode === true && !e.pendingChangesCount && !e.pendingUndoPoint &&
      !e.outstandingSerializationRequests && !e.isSyncingToLiveForm && !e.isInitialSync &&
      !e.multiChangeNestCount && !e.multiAdditions && !e.multiChangesByControlID;
  }
  function availabilityReason(job) {
    var sourceEditor = job.source && job.source.openEditorNode;
    if (!sourceEditor) return 'waiting for source editor';
    if (!sourceEditor.monacoModelInstance) return 'waiting for source Monaco model';
    if (job.phase === 'open' && job.formOpened === false) return 'waiting to open form designer';
    var formEditor = job.form && job.form.openEditorNode;
    if (!formEditor) return 'waiting for form editor';
    if (!formEditor.domContainer || !formEditor.domContainer.globalVars) return 'waiting for form designer DOM';
    var designer = formEditor.domContainer.globalVars;
    if (!designer.state || !designer.state.item || !designer.state.item.form) return 'waiting for form state';
    if (!designer.designer || !designer.designer.properties) return 'waiting for designer root properties';
    return 'waiting for editors';
  }
  function idleReason(e) {
    if (!e) return 'missing designer';
    var parts = [];
    if (e.isInFullFormMode !== true) parts.push('isInFullFormMode=' + String(e.isInFullFormMode));
    if (e.pendingChangesCount) parts.push('pendingChanges=' + e.pendingChangesCount);
    if (e.pendingUndoPoint) parts.push('pendingUndoPoint');
    if (e.outstandingSerializationRequests) parts.push('outstandingSerialization=' + e.outstandingSerializationRequests);
    if (e.isSyncingToLiveForm) parts.push('isSyncingToLiveForm');
    if (e.isInitialSync) parts.push('isInitialSync');
    if (e.multiChangeNestCount) parts.push('multiChangeNest=' + e.multiChangeNestCount);
    if (e.multiAdditions) parts.push('multiAdditions');
    if (e.multiChangesByControlID) parts.push('multiChangesByControlID');
    if (e.exampleSocket && e.exampleSocket.readyState !== undefined && e.exampleSocket.readyState !== 1) {
      parts.push('wsReadyState=' + e.exampleSocket.readyState);
    }
    if (e.resyncOverlay && e.resyncOverlay.style && e.resyncOverlay.style.visibility === 'visible') {
      parts.push('resyncOverlay=visible');
    }
    if (e.progressBarInnerText && /error/i.test(String(e.progressBarInnerText.innerText || ''))) {
      parts.push('load=' + String(e.progressBarInnerText.innerText).slice(0, 64));
    }
    return parts.length ? parts.join(', ') : 'busy';
  }
  function apply(job, editors) {
    var saved = job.capture, e = editors.designer, args = job.args;
    var specs = validateControl(args, saved);
    need(idle(e), 'fullForm designer has pending initialization/changes; read_form again');
    need(typeof deserializeControls === 'function' && typeof undoPoint === 'function', 'missing native batch paste/undo helpers');
    /* Native paste calls addControl internally. Its temporary clsid argument is
     * t.clsid (undefined for native clipboard JSON); the same native function
     * subsequently copies the verified _clsid and queues that complete JSON in
     * multiAdditions. Never add a persistent, invented clsid alias to work around it. */
    need(e.selectedTool && e.selectedTool.clsid !== '{5724D906-E1EE-455E-9FE3-BB322399766F}', 'select the pointer tool before adding controls');
    need(e.exampleSocket && typeof e.exampleSocket.send === 'function' && (e.exampleSocket.readyState === undefined || e.exampleSocket.readyState === 1), 'designer image server is not connected');
    var maximum = -1;
    rows(e.state.item.form).forEach(function (row) { if (uint(row.control.TabIndex)) maximum = Math.max(maximum, row.control.TabIndex); });
    need(maximum < 2147483647, 'TabIndex limit reached');
    /* One running TabIndex counter spans the WHOLE batch, in request order:
     * each root control first, then (when it is a Frame) its own children
     * right after it -- the same numbering a single call already used for a
     * Frame plus its children, just repeated per batch item. */
    var tabCounter = maximum + 1;
    var propsList = specs.map(function (spec) {
      var one = makeProps(spec, e, e.designer.properties, tabCounter++, saved.designer.state.item.form[0], false);
      /* Child bounds are relative to the Frame (native getControlFromProperties
       * passes the Frame as container). */
      if (own(spec, 'children')) {
        one._children = spec.children.map(function (child) { return makeProps(child, e, e.designer.properties, tabCounter++, one, true); });
      }
      return one;
    });
    need(tabCounter - 1 <= 2147483647, 'TabIndex limit reached');
    current(job); checkCapture(job, saved);
    grant = null; /* consume authorization before the native mutating entry point */
    job.mutationStarted = true;
    var controls, originalError, beforeControls = e.allControls.slice(), beforeChildren = Array.from(e.designer.children || []);
    try { controls = deserializeControls(e, JSON.stringify(propsList), e.designer, true, false, false); }
    catch (error) { originalError = error; }
    job.applied = e.allControls.length !== beforeControls.length || e.allControls.some(function (ctl, index) { return ctl !== beforeControls[index]; }) ||
      Array.from(e.designer.children || []).some(function (ctl, index) { return ctl !== beforeChildren[index]; });
    try { job.applied = job.applied || signature(serializeForm(e)) !== saved.liveSignature || signature(e.state.item.form) !== saved.stateSignature; }
    catch (inspectionError) { if (!originalError) originalError = inspectionError; }
    if (originalError) throw originalError;
    need(Array.isArray(controls) && controls.length === specs.length &&
      controls.every(function (ctl) { return ctl && ctl.properties && e.allControls.indexOf(ctl) >= 0; }),
      'native batch paste did not return exactly ' + specs.length + ' registered control(s)');
    job.applied = true; job.specs = specs; job.control = controls[0];
    current(job); undoPoint(e); /* native pendingUndoPoint waits for -5 response */
    job.phase = 'verify';
  }
  function verify(job) {
    var saved = job.capture, ed = available(job); need(ed, 'editor disappeared after mutation');
    need(ed.designer === saved.designer && ed.designer.designer === saved.designerRoot && ed.model === saved.model && ed.sourceEditor === saved.sourceEditor && ed.formEditor === saved.formEditor, 'editor identity changed after mutation');
    need(job.source.ideVersionId === saved.sourceVersion && ed.model.getVersionId() === saved.modelVersion && ed.model.getValue() === saved.sourceText, 'source changed after designer mutation');
    var e = ed.designer, specs = job.specs;
    if (e.pendingChangesCount || e.pendingUndoPoint || e.outstandingSerializationRequests) {
      job.waitReason = 'verify: ' + idleReason(e);
      return null;
    }
    var live = serializeForm(e), state = e.state.item.form;
    var stateRows = rows(state), liveRows = rows(live);
    function checkOne(ctl, spec, label, isChild) {
      var resolved = resolveControlType(spec.type, e, isChild);
      var meta = resolved.meta;
      var geometryOk = ctl.Name === spec.name && ctl._className === resolved.type && String(ctl._clsid || '').toUpperCase() === resolved.clsid.toUpperCase();
      if (meta.geom === 'line') {
        geometryOk = geometryOk && ctl.X1 === spec.x1 && ctl.Y1 === spec.y1 && ctl.X2 === spec.x2 && ctl.Y2 === spec.y2;
      } else {
        /* A closed ComboBox is always one dropdown row tall; the native designer
         * clamps Height to that row size from FontSize/style, irrespective of the
         * requested value and of IntegralHeight. Verify x/y/width exactly and only
         * require a positive native Height for ComboBox. */
        var nativeSize = spec.type === 'ComboBox' || (meta && meta.nativeSize === true);
        geometryOk = geometryOk && ctl.Left === spec.left && ctl.Top === spec.top &&
          (nativeSize ? uint(ctl.Width) && ctl.Width > 0 : ctl.Width === spec.width) &&
          (nativeSize ? uint(ctl.Height) && ctl.Height > 0 : ctl.Height === spec.height);
      }
      need(geometryOk, label + ' properties did not verify');
      if (own(spec, 'text')) {
        var prop = CAPTION_TYPES.indexOf(spec.type) >= 0 ? 'Caption' : TEXT_TYPES.indexOf(spec.type) >= 0 ? 'Text' : null;
        need(prop && ctl[prop] === spec.text, label + ' text did not verify');
      }
    }
    function checkTree(ctl, spec, label) {
      checkOne(ctl, spec, label, false);
      if (own(spec, 'children')) {
        need(ctl._className === 'Frame' && Array.isArray(ctl._children), label + ' is not a native container');
        need(ctl._children.length === spec.children.length, label + ' child count did not verify');
        spec.children.forEach(function (childSpec, i) { checkOne(ctl._children[i], childSpec, label + '.' + childSpec.name, true); });
      }
    }
    /* Every control in the batch must resolve uniquely before ANY of them is
     * checked in detail: a half-verified batch is not a safe partial result,
     * since the host has no per-item rollback -- only the whole native paste
     * is undoable as one unit. */
    for (var i = 0; i < specs.length; i++) {
      var lower = specs[i].name.toLowerCase();
      var stateMatches = stateRows.filter(function (r) { return r.control.Name.toLowerCase() === lower; });
      var liveMatches = liveRows.filter(function (r) { return r.control.Name.toLowerCase() === lower; });
      if (stateMatches.length === 0 || liveMatches.length === 0) {
        job.waitReason = 'verify: new control not yet in state/live';
        return null;
      }
      need(stateMatches.length === 1 && liveMatches.length === 1 &&
        e.allControls.filter(function (ctl) { return ctl.properties && ctl.properties.Name.toLowerCase() === lower; }).length === 1,
        'new control identity is not unique');
    }
    specs.forEach(function (spec) {
      var lower = spec.name.toLowerCase();
      var stateCtl = stateRows.filter(function (r) { return r.control.Name.toLowerCase() === lower; })[0].control;
      var liveCtl = liveRows.filter(function (r) { return r.control.Name.toLowerCase() === lower; })[0].control;
      checkTree(stateCtl, spec, 'new control ' + spec.name);
      checkTree(liveCtl, spec, 'new control ' + spec.name);
    });
    need(signature(state) === signature(live), 'committed form and live form do not match');
    var before = JSON.parse(saved.liveFormText), after = JSON.parse(JSON.stringify(state));
    need(Array.isArray(after[0]._children), 'new control is not a root form child');
    var addedNames = specs.map(function (spec) { return spec.name; });
    after[0]._children = after[0]._children.filter(function (ctl) { return addedNames.indexOf(ctl.Name) < 0; });
    if (!own(before[0], '_children') && after[0]._children.length === 0) delete after[0]._children;
    need(signature(before) === signature(after), 'unrelated form properties changed during mutation');
    var summary = specs.map(function (spec) { return spec.type + ' ' + spec.name; }).join(', ');
    return terminal(job, '', { wrote: true, needsRead: true, sourceText: saved.sourceText, formText: JSONstringifyOrdered(state, '\t'),
      text: 'ok: added ' + summary + ' in designer (px); not saved or compiled' });
  }
  /* ---- Task B: edit one scalar property of one existing control ---- */
  function applyEdit(job, editors) {
    var saved = job.capture, e = editors.designer, args = job.args;
    need(idle(e), 'fullForm designer has pending initialization/changes; read_form again');
    need(typeof changeProperty === 'function' && typeof prepareForMultipleChangeProperties === 'function' && typeof handleMultipleChangeProperties === 'function' && typeof undoPoint === 'function', 'missing native property/undo helpers');
    var target = checkEditProp(args, saved);
    var ctl = findControlRows(e.state.item.form, args.name);
    need(ctl.length === 1 && ctl[0].control === target, 'target control identity changed after read_form');
    /* Native changeProperty() needs the real control node (with .properties),
     * not the serialized plain object. Match by name in the live control table. */
    var resolved = resolveLiveNode(e, args.name, target);
    need(resolved.node, 'target control node is not present in the designer; read_form again');
    var liveNode = resolved.node;
    if (resolved.note) job.note = resolved.note;
    need(liveNode.properties[args.property] === target[args.property], 'live control property differs from captured state; read_form again');
    current(job); checkCapture(job, saved);
    grant = null;
    job.mutationStarted = true;
    var originalError;
    try {
      prepareForMultipleChangeProperties(e);
      changeProperty(e, liveNode, args.property, args.value);
      handleMultipleChangeProperties(e);
    } catch (error) { originalError = error; }
    /* Use editSignature (not signature) for the applied check: native
     * changeProperty writes _propertyChanged_* marker keys, and a no-op edit
     * must not be reported as a real write just because a marker appeared. */
    try { job.applied = editSignature(serializeForm(e)) !== editSignature(JSON.parse(saved.liveFormText)) || editSignature(e.state.item.form) !== editSignature(JSON.parse(saved.formText)); }
    catch (inspectionError) { if (!originalError) originalError = inspectionError; }
    if (originalError) throw originalError;
    current(job); undoPoint(e);
    job.phase = 'verify-edit';
  }
  /* Remove one control through the host's own deletion path. The host's
   * deleteControl marks the node for the compiler, so the .tbform and the
   * source member are updated by the same round trip a manual delete uses. */
  function applyRemove(job, editors) {
    var saved = job.capture, e = editors.designer, args = job.args;
    need(idle(e), 'fullForm designer has pending initialization/changes; read_form again');
    need(typeof deleteControl === 'function' && typeof prepareForMultipleChangeProperties === 'function' && typeof handleMultipleChangeProperties === 'function' && typeof undoPoint === 'function', 'missing native delete/undo helpers');
    var liveNode = liveNodeOf(saved, args.name);
    need(liveNode, 'the control is not in the designer; read_form again');
    current(job); checkCapture(job, saved);
    grant = null;
    job.mutationStarted = true;
    var beforeControls = e.allControls.slice();
    var originalError;
    try {
      if (typeof doLayoutChanges === 'function') {
        doLayoutChanges(function () {
          prepareForMultipleChangeProperties(e);
          deleteControl(e, liveNode);
          handleMultipleChangeProperties(e);
        });
      } else {
        prepareForMultipleChangeProperties(e);
        deleteControl(e, liveNode);
        handleMultipleChangeProperties(e);
      }
      if (typeof refreshPendingControls === 'function') refreshPendingControls(e);
    } catch (error) { originalError = error; }
    job.applied = e.allControls.length !== beforeControls.length ||
      e.allControls.some(function (ctl, index) { return ctl !== beforeControls[index]; });
    try { job.applied = job.applied || signature(serializeForm(e)) !== saved.liveSignature; }
    catch (inspectionError) { if (!originalError) originalError = inspectionError; }
    if (originalError) throw originalError;
    need(job.applied, 'the designer did not change');
    current(job); undoPoint(e);
    job.phase = 'verify-remove';
  }

  /* The removal is verified against BOTH the live form and the committed
   * state: the control must be gone from the designer and from the form the
   * compiler has accepted. */
  function verifyRemove(job) {
    var saved = job.capture, ed = available(job);
    need(ed, 'editor disappeared after mutation');
    need(ed.designer === saved.designer && ed.model === saved.model && ed.sourceEditor === saved.sourceEditor && ed.formEditor === saved.formEditor, 'editor identity changed after mutation');
    need(job.source.ideVersionId === saved.sourceVersion && ed.model.getVersionId() === saved.modelVersion, 'source changed after designer mutation');
    var e = ed.designer, args = job.args;
    if (e.pendingChangesCount || e.pendingUndoPoint || e.outstandingSerializationRequests) {
      job.waitReason = 'verify: ' + idleReason(e);
      return null;
    }
    var live = serializeForm(e), state = e.state.item.form;
    need(findControlRows(live, args.name).length === 0, 'the control is still in the designer');
    need(findControlRows(state, args.name).length === 0, 'the control is still in the committed form');
    /* The source member is NOT removed here. Say so, and say what is left, so
     * the model can clean the source with the code tools. */
    var leftovers = sourceMentionsOf(saved.sourceText, args.name);
    var note = 'ok: removed ' + args.name + ' from the designer; not saved or compiled';
    if (leftovers.length) {
      note = note + '. The source still mentions ' + args.name + ': ' + leftovers.join('; ') +
        '. Remove those with the code tools (replace_text) if the control should be gone for good.';
    }
    return terminal(job, '', { wrote: true, needsRead: true, sourceText: saved.sourceText, formText: JSONstringifyOrdered(state, '\t'), text: note });
  }

  /* The lines of the .twin source that still mention a control name: its
   * member declaration and its event handlers. */
  function sourceMentionsOf(sourceText, name) {
    var out = [];
    if (typeof sourceText !== 'string') return out;
    var lines = sourceText.split('\n');
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (line.indexOf(name) < 0) continue;
      var trimmed = line.trim();
      if (/^(Public |Private |Friend |Protected )?(WithEvents )?[A-Za-z_][A-Za-z0-9_]*\s+As\s+/i.test(trimmed)) {
        out.push('member declaration: ' + trimmed);
      } else if (/^(Public |Private |Friend |Protected )?Sub\s+/i.test(trimmed) && trimmed.indexOf(name) >= 0) {
        out.push('event handler: ' + trimmed);
      } else if (new RegExp('\\b' + name + '\\b').test(trimmed)) {
        out.push('reference: ' + trimmed);
      }
    }
    return out.slice(0, 8);
  }

  function verifyEdit(job) {
    var saved = job.capture, ed = available(job); need(ed, 'editor disappeared after mutation');
    need(ed.designer === saved.designer && ed.designer.designer === saved.designerRoot && ed.model === saved.model && ed.sourceEditor === saved.sourceEditor && ed.formEditor === saved.formEditor, 'editor identity changed after mutation');
    need(job.source.ideVersionId === saved.sourceVersion && ed.model.getVersionId() === saved.modelVersion && ed.model.getValue() === saved.sourceText, 'source changed after designer mutation');
    var e = ed.designer, args = job.args;
    if (e.pendingChangesCount || e.pendingUndoPoint || e.outstandingSerializationRequests) {
      job.waitReason = 'verify: ' + idleReason(e);
      return null;
    }
    var live = serializeForm(e), state = e.state.item.form;
    need(editSignature(state) === editSignature(live), 'committed form and live form do not match after property edit');
    var stateRows = findControlRows(state, args.name), liveRows = findControlRows(live, args.name);
    need(stateRows.length === 1 && liveRows.length === 1, 'target control identity is not unique after edit');
    need(editValueEquals(stateRows[0].control, args.property, args.value) && editValueEquals(liveRows[0].control, args.property, args.value), 'property value did not verify');
    /* Everything else must be byte-for-byte unchanged: apply the same scalar
     * edit to the saved live baseline and compare full normalized signatures. */
    var before = JSON.parse(saved.liveFormText), after = JSON.parse(JSON.stringify(state));
    var beforeRows = findControlRows(before, args.name);
    need(beforeRows.length === 1, 'baseline target control not unique');
    beforeRows[0].control[args.property] = args.value;
    need(editSignature(before) === editSignature(after), 'unrelated form properties changed during property edit');
    var okText = 'ok: set ' + args.name + '.' + args.property + ' in designer; not saved or compiled';
    if (job.note) okText = okText + ' (' + job.note + ')';
    return terminal(job, '', { wrote: true, needsRead: true, sourceText: saved.sourceText, formText: JSONstringifyOrdered(state, '\t'),
      text: okText });
  }
  function start(raw, ready) {
    var q = strictJSON(raw, 100000);
    keys(q, ['schema', 'id', 'epoch', 'project', 'op', 'sourcePath', 'snapshot', 'actionBaseline', 'arguments'], ['schema', 'id', 'epoch', 'project', 'op', 'sourcePath', 'snapshot', 'actionBaseline', 'arguments']);
    need(q.schema === 1 && typeof q.id === 'string' && q.id.length > 0 && q.id.length <= 256, 'invalid request identity');
    if (processed.has(q.id)) {
      var cached = processed.get(q.id); need(cached.raw === raw, 'request id reused with different content'); return { cached: cached.result, pending: !cached.result };
    }
    need(processed.size < MAX_IDS, 'request cache exhausted; reopen the pane');
    var job = { q: q, raw: raw, project: ready.project, root: fs.tree.rootFolder, crash: ready.crash, started: Date.now(), phase: 'open', applied: false };
    processed.set(q.id, { raw: raw, result: null });
    try {
      need(!ready.error, ready.error); need(q.epoch === epoch && typeof q.project === 'string' && diskKey(q.project) === diskKey(ready.project), 'stale project or bridge epoch');
      need(q.op === 'read_form' || q.op === 'add_form_control' || q.op === 'set_form_property' || q.op === 'remove_form_control', 'unsupported form operation');
      need(typeof q.snapshot === 'string', 'invalid snapshot token');
      job.args = strictJSON(q.arguments, 20000);
      if (q.op === 'read_form') {
        grant = null; keys(job.args, ['path'], []); need(q.snapshot === '', 'read_form does not accept a snapshot token');
        resolve(job); current(job); openNative(job.source);
        if (job.source.openEditorNode && job.source.openEditorNode.monacoModelInstance) {
          current(job); openNative(job.form); job.formOpened = true;
        } else {
          job.formOpened = false;
        }
      } else {
        need(grant && grant.token === q.snapshot && grant.epoch === epoch && diskKey(grant.project) === diskKey(ready.project), 'snapshot missing, consumed or stale; read_form first');
        need(ready.crash === grant.crash, 'compiler crash history changed since read_form');
        job.sourcePath = grant.sourcePath; job.formPath = grant.formPath; job.source = grant.saved.source; job.form = grant.saved.form; job.capture = grant.saved;
        need(pathKey(q.sourcePath) === pathKey(job.sourcePath), 'source target changed; read_form again');
        current(job); checkCapture(job, job.capture);
        /* Only these synchronous, side-effect-free argument validators can
         * yield a recoverable failure. Snapshot/lifecycle/JSON/native errors
         * remain terminal even if no write has been observed. */
        try {
          if (q.op === 'set_form_property') checkEditProp(job.args, job.capture);
          else if (q.op === 'remove_form_control') checkRemoveTarget(job.args, job.capture);
          else validateControl(job.args, job.capture);
        } catch (validationError) {
          if (!validationError.tbaiValidation) throw validationError;
          grant = null;
          return { cached: terminal(job, String(validationError.message || validationError), { recoverable: true }) };
        }
        job.phase = q.op === 'set_form_property' ? 'apply-edit' : q.op === 'remove_form_control' ? 'apply-remove' : 'apply';
      }
      return { job: job };
    } catch (error) { grant = null; return { cached: terminal(job, String(error.message || error)) }; }
  }
  function dispose() {
    if (dead) return;
    if (active) {
      var target = root.querySelector('#tbaiFormState');
      var result = terminal(active, 'form bridge disposed; request cancelled');
      if (target) target.value = JSON.stringify(result);
    }
    dead = true; grant = null; if (timer) clearInterval(timer); timer = 0;
    if (root.__tbaiFormDispose === dispose) delete root.__tbaiFormDispose;
  }
  root.__tbaiFormDispose = dispose;
  function tick() {
    if (dead) return;
    var owner = root.host || root; if (owner.isConnected === false) { dispose(); return; }
    var request = root.querySelector('#tbaiFormRequest'), target = root.querySelector('#tbaiFormState');
    if (!request || !target) { dispose(); return; }
    var ready = readiness(); request.title = JSON.stringify(ready);
    if (active && request.value !== active.raw) {
      var cancelled = terminal(active, 'request cancelled or superseded'); grant = null;
      if (!request.value) { target.value = JSON.stringify(cancelled); return; }
    }
    if (!request.value) return;
    if (!active) {
      try {
        var next = start(request.value, ready);
        if (next.cached) { target.value = JSON.stringify(next.cached); return; }
        if (next.pending) return;
        active = next.job;
      } catch (error) { grant = null; target.value = JSON.stringify(terminal({ q: {}, project: ready.project }, String(error.message || error))); return; }
    }
    var job = active;
    try {
      current(job);
      var timeoutDetail = job.waitReason ? ' (' + job.waitReason + ')' : '';
      need(Date.now() - job.started < DEADLINE, 'timeout: form operation was not verified within 30 seconds' + timeoutDetail);
      if (job.phase === 'verify' || job.phase === 'verify-edit' || job.phase === 'verify-remove') {
        var verified = job.phase === 'verify-edit' ? verifyEdit(job) : job.phase === 'verify-remove' ? verifyRemove(job) : verify(job);
        if (verified) target.value = JSON.stringify(verified); return;
      }
      if (job.phase === 'open' && !job.formOpened && job.source.openEditorNode && job.source.openEditorNode.monacoModelInstance) {
        current(job); openNative(job.form); job.formOpened = true;
      }
      var ed = available(job);
      if (!ed) { job.waitReason = availabilityReason(job); job.stable = null; return; }
      if (job.phase === 'open') {
        if (ed.designer.progressBarInnerText && /^error\s+804\b/i.test(String(ed.designer.progressBarInnerText.innerText || ''))) {
          need(false, 'form designer failed to connect to compiler image server (' + String(ed.designer.progressBarInnerText.innerText).slice(0, 64) + ')');
        }
        if (ed.designer.resyncOverlay && ed.designer.resyncOverlay.style && ed.designer.resyncOverlay.style.visibility === 'visible') {
          if (!job.resyncAttempted && ed.designer.resyncButton && typeof ed.designer.resyncButton.onclick === 'function') {
            job.resyncAttempted = true;
            job.waitReason = 'resyncOverlay auto-resync triggered';
            job.stable = null;
            ed.designer.resyncButton.onclick();
            return;
          }
          job.waitReason = 'resyncOverlay visible: ' + idleReason(ed.designer);
          job.stable = null;
          return;
        }
      }
      if (!idle(ed.designer)) { job.waitReason = 'designer not idle: ' + idleReason(ed.designer); job.stable = null; return; }
      if (job.phase === 'apply' || job.phase === 'apply-edit' || job.phase === 'apply-remove') {
        checkCapture(job, job.capture);
        var pendingKey = job.capture.stateSignature + '|' + job.capture.liveSignature;
        if (!job.stable || job.stable.key !== pendingKey) { job.waitReason = 'waiting for 750ms stable snapshot'; job.stable = { key: pendingKey, since: Date.now() }; return; }
        if (Date.now() - job.stable.since < 750) { job.waitReason = 'waiting for 750ms stable snapshot'; return; }
        if (job.phase === 'apply-edit') applyEdit(job, ed);
        else if (job.phase === 'apply-remove') applyRemove(job, ed);
        else apply(job, ed); return;
      }
      var invNames = invisibleControlNames(ed.designer);
      var normState = normalized(ed.designer.state.item.form), normLive = normalized(serializeForm(ed.designer));
      if (!retainsExplicit(normState, normLive, invNames)) {
        job.waitReason = 'state/live mismatch: ' + firstRetainsDiff(normState, normLive, invNames);
        job.stable = null;
        return;
      }
      var candidate = capture(job, ed);
      var stableKey = candidate.stateSignature + '|' + candidate.liveSignature + '|' + candidate.sourceText + '|' + candidate.sourceVersion + '|' + candidate.formVersion + '|' + candidate.modelVersion;
      if (!job.stable || job.stable.key !== stableKey || job.stable.model !== ed.model || job.stable.designer !== ed.designer || job.stable.sourceEditor !== ed.sourceEditor || job.stable.formEditor !== ed.formEditor) {
        job.waitReason = 'waiting for 750ms stable snapshot';
        job.stable = { key: stableKey, since: Date.now(), model: ed.model, designer: ed.designer, sourceEditor: ed.sourceEditor, formEditor: ed.formEditor }; return;
      }
      if (Date.now() - job.stable.since < 750) { job.waitReason = 'waiting for 750ms stable snapshot'; return; }
      job.capture = candidate;
      var token = epoch + '-snapshot-' + (++sequence);
      grant = { token: token, epoch: epoch, project: job.project, crash: job.crash, sourcePath: job.sourcePath, formPath: job.formPath, saved: job.capture };
      target.value = JSON.stringify(terminal(job, '', { readOk: true, snapshot: token, sourceText: job.capture.sourceText, formText: job.capture.formText, text: summarize(job, job.capture) }));
    } catch (error) { grant = null; target.value = JSON.stringify(terminal(job, String(error.message || error))); }
  }
  timer = setInterval(tick, 100); tick();
})();

'use strict';
// Merges the kit's hooks into a settings.json and takes them out again. Everything else is kept.

const KIT_SCRIPTS = ['protect-secrets.js', 'block-dangerous-commands.js'];

function isKitCommand(hook) {
  return !!hook && typeof hook.command === 'string' && KIT_SCRIPTS.some((s) => hook.command.includes(`/hooks/${s}`));
}

function parseSettings(text, file) {
  if (text === null || text.trim() === '') return {};
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error(`${file} is not valid JSON (${e.message}). Fix it, then run the installer again. Nothing was changed.`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${file} must hold a JSON object. Nothing was changed.`);
  }
  return parsed;
}

// Removes kit hook commands from every event. Drops groups and events left empty.
function stripKitHooks(settings) {
  const out = JSON.parse(JSON.stringify(settings));
  if (!out.hooks || typeof out.hooks !== 'object' || Array.isArray(out.hooks)) return out;
  for (const event of Object.keys(out.hooks)) {
    if (!Array.isArray(out.hooks[event])) continue; // not ours to touch
    const groups = out.hooks[event];
    const kept = [];
    for (const group of groups) {
      if (!group || !Array.isArray(group.hooks)) { kept.push(group); continue; }
      const hooks = group.hooks.filter((h) => !isKitCommand(h));
      if (hooks.length > 0) kept.push({ ...group, hooks });
    }
    if (kept.length > 0) out.hooks[event] = kept;
    else delete out.hooks[event];
  }
  if (Object.keys(out.hooks).length === 0) delete out.hooks;
  return out;
}

function mergeKitHooks(settings, kitSettings) {
  const out = stripKitHooks(settings);
  const kitHooks = (kitSettings && kitSettings.hooks) || {};
  if (Object.keys(kitHooks).length === 0) return out;
  if (out.hooks !== undefined && (typeof out.hooks !== 'object' || out.hooks === null || Array.isArray(out.hooks))) {
    throw new Error('settings.json: "hooks" must be an object. Fix it, then run the installer again. Nothing was changed.');
  }
  out.hooks = out.hooks || {};
  for (const [event, groups] of Object.entries(kitHooks)) {
    if (out.hooks[event] !== undefined && !Array.isArray(out.hooks[event])) {
      throw new Error(`settings.json: "hooks.${event}" must be a list. Fix it, then run the installer again. Nothing was changed.`);
    }
    out.hooks[event] = (out.hooks[event] || []).concat(JSON.parse(JSON.stringify(groups)));
  }
  return out;
}

function stringify(settings) {
  return JSON.stringify(settings, null, 2) + '\n';
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

module.exports = { parseSettings, mergeKitHooks, stripKitHooks, stringify, sameJson, isKitCommand, KIT_SCRIPTS };

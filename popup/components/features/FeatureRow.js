import { h } from "../dom.js";
import { Toggle } from "../ui/Toggle.js";
import { Button } from "../ui/Button.js";
import { StatChip } from "../ui/StatChip.js";
import { animateButton } from "../../scripts/common.js";

export function FeatureRow({ feature, enabled, subopts = [], onToggle, onClear, onOpen, open = false }) {
  const { Icon } = feature;

  const bodyId = `feature-body-${feature.id}`;
  const expandBtn = h(
    "button",
    { type: "button", class: "feature-expand", "aria-expanded": String(open), "aria-controls": bodyId },
    h("span", { class: "feature-icon" }, Icon({ size: 20 })),
    h(
      "span",
      { class: "feature-text" },
      h("span", { class: "feature-name" }, feature.name),
      h("span", { class: "feature-desc" }, feature.desc),
    ),
  );

  const toggle = Toggle({
    label: `Toggle ${feature.name}`,
    checked: enabled,
    onChange: (v) => {
      el.classList.toggle("is-on", v);
      onToggle(v);
    },
  });

  const chip = StatChip("");
  const clearBtn = onClear
    ? Button({
        label: feature.clearLabel,
        onClick: () => animateButton(clearBtn, onClear),
      })
    : null;
  const statRow = onClear ? h("div", { class: "feature-stat" }, chip, clearBtn) : null;

  const subToggles = new Map();
  const subRowEls = new Map();
  const subRows = subopts.map((opt) => {
    const subToggle = Toggle({
      label: opt.label,
      checked: opt.checked,
      small: true,
      onChange: opt.onChange,
    });
    // A compact row is a single line (the popup has no room to scroll); its
    // note moves into a tooltip.
    const row = h(
      "div",
      {
        class: `subopt${opt.child ? " is-child" : ""}${opt.compact ? " is-compact" : ""}`,
        title: opt.compact ? opt.note : undefined,
      },
      h(
        "div",
        { class: "subopt-text" },
        h("span", { class: "subopt-label" }, opt.label),
        opt.compact ? null : h("span", { class: "subopt-note" }, opt.note),
      ),
      subToggle,
    );
    subToggles.set(opt.key, subToggle);
    subRowEls.set(opt.key, row);
    return row;
  });
  const note = feature.note ? h("p", { class: "feature-note" }, feature.note) : null;

  const body = h("div", { class: "feature-body", id: bodyId, hidden: !open }, statRow, subRows, note);

  const el = h(
    "div",
    { class: `feature${enabled ? " is-on" : ""}${open ? " is-open" : ""}` },
    h("div", { class: "feature-head" }, expandBtn, toggle),
    body,
  );

  function setOpen(next) {
    body.hidden = !next;
    el.classList.toggle("is-open", next);
    expandBtn.setAttribute("aria-expanded", String(next));
  }
  expandBtn.addEventListener("click", () => {
    const next = body.hidden;
    setOpen(next);
    if (next) onOpen?.();
  });

  return {
    el,
    setOpen,
    setEnabled(v) {
      toggle.setChecked(v);
      el.classList.toggle("is-on", v);
    },
    /** Dims a sub-option whose prerequisites are off, and makes it inert. */
    setSubDisabled(key, disabled) {
      subToggles.get(key)?.setDisabled(disabled);
      subRowEls.get(key)?.classList.toggle("is-disabled", disabled);
    },
    /** Shows a sub-option as on or off without touching its stored value. */
    setSubChecked(key, checked) {
      subToggles.get(key)?.setChecked(checked);
    },
    setStat(text, canClear) {
      chip.textContent = text;
      if (clearBtn) clearBtn.hidden = !canClear;
    },
  };
}

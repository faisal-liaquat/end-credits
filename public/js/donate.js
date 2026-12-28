/*
 * The donation button next to the share card. It opens the Ko-fi page in a new
 * tab. Leave the link empty to hide the button.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});
  const { h } = EC;

  const DONATE_LINK = "https://ko-fi.com/spatulabling";

  function donateRow() {
    if (!DONATE_LINK) return null;
    return h(
      "div",
      { class: "donate-row" },
      h("p", null, "You can donate if you want to"),
      h("a", { class: "button button-line", href: DONATE_LINK, target: "_blank", rel: "noopener noreferrer" }, EC.icon("coffee"), "Buy me a coffee")
    );
  }

  EC.donateRow = donateRow;
})(globalThis);

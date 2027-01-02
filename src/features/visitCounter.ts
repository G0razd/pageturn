const VISIT_COUNTER_SCRIPT = "/_vercel/insights/script.js";

const BEFORE_SEND = `function (event) {
  var address = new URL(event.url);
  var launch = address.hash.startsWith("#/open?") ? address.hash.slice("#/open?".length) : address.search;
  var params = new URLSearchParams(launch);
  var readsFromLibrary = address.hash.startsWith("#/read/");
  if (!readsFromLibrary && params.has("url") && params.get("embed") === "1") return null;
  return Object.assign({}, event, { url: event.url.split(/[?#]/)[0] });
}`;

const VISIT_COUNTER_TAGS =
  "<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };" +
  `window.va("beforeSend", ${BEFORE_SEND});</script>` +
  `<script defer src="${VISIT_COUNTER_SCRIPT}"></script>`;

export function withVisitCounter(html: string, enabled: boolean): string {
  if (!enabled || html.includes(VISIT_COUNTER_SCRIPT)) return html;
  return html.replace("</head>", `${VISIT_COUNTER_TAGS}</head>`);
}

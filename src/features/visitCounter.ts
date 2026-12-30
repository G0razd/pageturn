const VISIT_COUNTER_SCRIPT = "/_vercel/insights/script.js";

const VISIT_COUNTER_TAGS =
  "<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };" +
  'window.va("beforeSend", function (event) { return Object.assign({}, event, { url: event.url.split(/[?#]/)[0] }); });</script>' +
  `<script defer src="${VISIT_COUNTER_SCRIPT}"></script>`;

export function withVisitCounter(html: string, enabled: boolean): string {
  if (!enabled || html.includes(VISIT_COUNTER_SCRIPT)) return html;
  return html.replace("</head>", `${VISIT_COUNTER_TAGS}</head>`);
}

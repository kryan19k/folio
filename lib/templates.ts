import type { JSONContent } from "@tiptap/core";

// Also imported by scripts/seed-demo.mjs, so keep this file free of runtime imports.
type Inline = string | JSONContent;
const inline = (parts: Inline[]): JSONContent[] => parts.map((p) => typeof p === "string" ? { type: "text", text: p } : p);
const mark = (type: string) => (text: string): JSONContent => ({ type: "text", text, marks: [{ type }] });
const b = mark("bold");
const p = (...parts: Inline[]): JSONContent => parts.length ? { type: "paragraph", content: inline(parts) } : { type: "paragraph" };
const h = (level: number, text: string): JSONContent => ({ type: "heading", attrs: { level }, content: inline([text]) });
const ul = (...items: Inline[][]): JSONContent => ({ type: "bulletList", content: items.map((i) => ({ type: "listItem", content: [p(...i)] })) });
const tasks = (...items: [string, boolean?][]): JSONContent => ({ type: "taskList", content: items.map(([t, checked = false]) => ({ type: "taskItem", attrs: { checked }, content: [p(t)] })) });
const quote = (text: string): JSONContent => ({ type: "blockquote", content: [p(text)] });
const hr: JSONContent = { type: "horizontalRule" };
const table = (head: string[], ...rows: string[][]): JSONContent => ({ type: "table", content: [
  { type: "tableRow", content: head.map((t) => ({ type: "tableHeader", content: [p(t)] })) },
  ...rows.map((r) => ({ type: "tableRow", content: r.map((t) => ({ type: "tableCell", content: [t ? p(t) : p()] })) })),
] });
const doc = (...content: JSONContent[]): JSONContent => ({ type: "doc", content });

export const strategy = doc(
  h(1, "Q1 Product Strategy"),
  p("A focused plan to drive product growth, improve user experience, and build toward our long-term vision."),
  hr,
  h(2, "Overview"),
  p("This document outlines our product strategy for Q1, including key goals, initiatives, and success metrics. Our focus is on delivering a more cohesive and collaborative experience, while setting the foundation for scalable growth."),
  h(2, "🎯 Goals for Q1"),
  ul([b("Improve collaboration: "), "Make shared editing faster, smoother, and more reliable."], [b("Drive adoption: "), "Grow weekly active users by 20% through key product improvements."], [b("Lay the foundation for Q2: "), "Ship core platform upgrades and reduce technical debt."]),
  quote("Great products don’t just solve problems. They bring people together to do their best work."),
  h(2, "🗂️ Key Initiatives"),
  ul([b("Collaboration v2: "), "Lower latency, richer presence, and better conflict handling."], [b("Document organization: "), "Collections, better search, and smart suggestions."], [b("Integrations: "), "Launch initial integrations to fit into existing workflows."]),
  h(2, "✅ Q1 Checklist"),
  tasks(["Finalize scope and requirements", true], ["Ship collaboration v2 (beta)"], ["Release improved document organization"], ["Run a closed beta with key customers"], ["Review results and plan for Q2"]),
);
export const roadmap = doc(
  h(1, "Product Roadmap"), p("What we are building, in order. Dates are targets."),
  table(["Quarter", "Theme", "Outcome"], ["Q1", "Collaboration", "Teams edit together without conflicts"], ["Q2", "Organization", "Anyone can find a document in seconds"], ["Q3", "Integrations", "Folio fits into existing workflows"]),
);
export const designSystem = doc(
  h(1, "Design System Update"), p("Summary of the changes landing this sprint."),
  h(2, "What changed"), ul(["Light and dark themes share one set of colour tokens."], ["Buttons, menus and dialogs use the same spacing."]),
  h(2, "Still open"), tasks(["Audit icon labels"], ["Document table styles"]),
);

export const templates: { name: string; description: string; title?: string; content?: JSONContent }[] = [
  { name: "Blank", description: "Start from nothing" },
  { name: "Meeting notes", description: "Agenda, notes, actions", title: "Meeting notes", content: doc(
    h(1, "Meeting notes"), p(b("Date: ")), p(b("Attendees: ")), h(2, "Agenda"), ul(["Topic one"], ["Topic two"]), h(2, "Notes"), p(), h(2, "Action items"), tasks(["Owner: next step"], ["Owner: next step"])) },
  { name: "Project plan", description: "Goals, timeline, risks", title: "Project plan", content: doc(
    h(1, "Project plan"), p("One sentence on what this project delivers and for whom."), h(2, "Goals"), ul(["Goal and how you will measure it"]), h(2, "Timeline"),
    table(["Milestone", "Owner", "Due"], ["", "", ""], ["", "", ""]), h(2, "Risks"), ul(["Risk and what you will do about it"]), h(2, "Checklist"), tasks(["Agree scope"], ["Kick off"])) },
  { name: "Weekly report", description: "Progress and blockers", title: "Weekly report", content: doc(
    h(1, "Weekly report"), h(2, "Highlights"), ul(["What went well"]), h(2, "Blockers"), ul(["What is in the way, and who can help"]), h(2, "Next week"), tasks(["Priority one"], ["Priority two"])) },
  { name: "Letter", description: "Simple formal letter", title: "Letter", content: doc(
    p("Your name"), p("Your address"), p(), p("Date"), p(), p("Dear recipient,"), p("Say why you are writing in the first sentence."), p("Add the details that support it."), p("Kind regards,"), p("Your name")) },
];

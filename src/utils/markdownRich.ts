/**
 * Safely populates a contentEditable element from Markdown without ever assigning raw HTML strings
 * or triggering HTML parsing (prevents XSS).
 */
export function renderMarkdownIntoEditor(container: HTMLElement, markdown: string): void {
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let currentUl: HTMLUListElement | null = null;

  const appendInlineFormatted = (parent: HTMLElement, text: string) => {
    // Parse **bold** and *italic* safely via text nodes
    const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = tokenRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith("**") && token.endsWith("**")) {
        const strong = document.createElement("strong");
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith("*") && token.endsWith("*")) {
        const em = document.createElement("em");
        em.textContent = token.slice(1, -1);
        parent.appendChild(em);
      }
      lastIndex = match.index + token.length;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      currentUl = null;
      continue;
    }

    if (trimmed.startsWith("### ")) {
      currentUl = null;
      const h3 = document.createElement("h3");
      appendInlineFormatted(h3, trimmed.slice(4));
      container.appendChild(h3);
      continue;
    }

    if (trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
      currentUl = null;
      const h2 = document.createElement("h2");
      const content = trimmed.startsWith("## ") ? trimmed.slice(3) : trimmed.slice(2);
      appendInlineFormatted(h2, content);
      container.appendChild(h2);
      continue;
    }

    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      if (!currentUl) {
        currentUl = document.createElement("ul");
        container.appendChild(currentUl);
      }
      const li = document.createElement("li");
      appendInlineFormatted(li, trimmed.slice(2));
      currentUl.appendChild(li);
      continue;
    }

    currentUl = null;
    const p = document.createElement("p");
    appendInlineFormatted(p, trimmed);
    container.appendChild(p);
  }

  if (!container.firstChild) {
    const p = document.createElement("p");
    container.appendChild(p);
  }
}

function serializeInlineNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return "";
  }
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const inner = Array.from(el.childNodes).map(serializeInlineNode).join("");

  if (tag === "strong" || tag === "b") {
    return inner.trim() ? `**${inner}**` : "";
  }
  if (tag === "em" || tag === "i") {
    return inner.trim() ? `*${inner}*` : "";
  }
  if (tag === "br") {
    return "\n";
  }
  return inner;
}

/**
 * Extracts clean Markdown from the contentEditable DOM tree.
 */
export function serializeEditorToMarkdown(container: HTMLElement): string {
  const blocks: string[] = [];

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const txt = (child.textContent || "").trim();
      if (txt) blocks.push(txt);
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;

    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === "h1" || tag === "h2") {
      const text = serializeInlineNode(el).trim();
      if (text) blocks.push(`## ${text}`);
    } else if (tag === "h3") {
      const text = serializeInlineNode(el).trim();
      if (text) blocks.push(`### ${text}`);
    } else if (tag === "ul" || tag === "ol") {
      const items = Array.from(el.querySelectorAll("li"))
        .map((li) => `- ${serializeInlineNode(li).trim()}`)
        .filter((line) => line.length > 2);
      if (items.length > 0) blocks.push(items.join("\n"));
    } else {
      const text = serializeInlineNode(el).trim();
      if (text) blocks.push(text);
    }
  }

  return blocks.join("\n\n");
}

/**
 * Converts appraisal report Markdown to clean, form-software-ready Plain Text
 * (for TOTAL, ACI, ClickFORMS addendum paste).
 */
export function markdownToFormPlainText(markdown: string): string {
  return markdown
    .replace(/\r\n/g, "\n")
    .replace(/^##\s+(.+)$/gm, (_m, heading: string) => `${heading.toUpperCase()}\n${"-".repeat(Math.min(heading.length, 60))}`)
    .replace(/^###\s+(.+)$/gm, (_m, sub: string) => `${sub}:`)
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

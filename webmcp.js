// WebMCP: tools that let an AI agent in the browser read the site and turn
// the garden. Browsers without WebMCP skip all of this.
// https://github.com/webmachinelearning/webmcp

const TAU = Math.PI * 2;

function clean(text) {
  return text.replace(/\s+/g, ' ').trim();
}

// An element's text, with links written as Markdown.
function inline(node) {
  let out = '';
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) out += child.textContent;
    else if (child.nodeName === 'A') {
      out += `[${clean(child.textContent)}](${child.href})`;
    } else if (child.nodeType === Node.ELEMENT_NODE) out += inline(child);
  }
  return clean(out);
}

// A section of index.html as Markdown.
function pageText(section) {
  const blocks = [];
  for (const el of section.children) {
    if (/^H[1-6]$/.test(el.tagName)) {
      blocks.push(`${'#'.repeat(Number(el.tagName[1]))} ${inline(el)}`);
    } else if (el.tagName === 'UL' || el.tagName === 'OL') {
      const items = [...el.children].map(inline).filter(Boolean);
      blocks.push(items.map((item) => `- ${item}`).join('\n'));
    } else {
      blocks.push(inline(el));
    }
  }
  return blocks.filter(Boolean).join('\n\n');
}

// Degrees in (-180, 180].
function degrees(radians) {
  const d = (((radians * 180) / Math.PI) % 360) + 360;
  const wrapped = d % 360;
  return Math.round((wrapped > 180 ? wrapped - 360 : wrapped) * 10) / 10;
}

function readTools(pages, header) {
  const url = (slug) => new URL(`#${slug}`, location.href).href;
  return [
    {
      name: 'list_pages',
      description:
        "List the pages of this personal site: the owner's name and " +
        'tagline, and the slug of each page. Pass a slug to read_page.',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true },
      execute: async () => ({
        name: header.name,
        tagline: header.tagline,
        pages: pages.map((page) => ({
          slug: page.slug,
          title: page.label,
          url: url(page.slug),
        })),
      }),
    },
    {
      name: 'read_page',
      description:
        'Read one page of this personal site as Markdown, links included.',
      inputSchema: {
        type: 'object',
        properties: {
          slug: {
            type: 'string',
            enum: pages.map((page) => page.slug),
            description: 'The page to read, as list_pages gives it.',
          },
        },
        required: ['slug'],
      },
      annotations: { readOnlyHint: true },
      execute: async ({ slug }) => {
        const page = pages.find((p) => p.slug === slug);
        if (!page) throw new Error(`No page with the slug "${slug}".`);
        return pageText(page.section);
      },
    },
  ];
}

function turnTool(garden) {
  return {
    name: 'rotate_garden',
    description:
      'Turn the 3D voxel garden on the page around its vertical axis. ' +
      'Positive degrees turn it clockwise, seen from above. Returns the ' +
      'new angle, where 0 is the view the page opens with.',
    inputSchema: {
      type: 'object',
      properties: {
        degrees: {
          type: 'number',
          description: 'How far to turn, or the angle to turn to.',
        },
        absolute: {
          type: 'boolean',
          description:
            'If true, turn to this angle instead of by it. Default false.',
        },
      },
      required: ['degrees'],
    },
    execute: async ({ degrees: amount, absolute = false }) => {
      if (!Number.isFinite(amount)) throw new Error('degrees must be a number');
      const radians = (amount * Math.PI) / 180;
      let goal;
      if (absolute) {
        // Take the short way round to the angle.
        const now = garden.angle();
        goal = radians + Math.round((now - radians) / TAU) * TAU;
      } else {
        goal = garden.angle() + radians;
      }
      garden.turnTo(goal);
      return { degrees: degrees(goal) };
    },
  };
}

// Registers the tools. Without a garden (no WebGL), only the read tools.
export function registerTools(pages, header, garden) {
  const context = document.modelContext || navigator.modelContext;
  if (!context || !context.registerTool) return;
  const tools = readTools(pages, header);
  if (garden) tools.push(turnTool(garden));
  for (const tool of tools) {
    Promise.resolve()
      .then(() => context.registerTool(tool))
      .catch((error) => {
        console.warn(`WebMCP: could not register ${tool.name}`, error);
      });
  }
}

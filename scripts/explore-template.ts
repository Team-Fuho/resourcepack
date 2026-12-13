export type ExplorerEntry = {
  category: number;
  id: number;
  name: string;
  mode: string;
  texPath: string;
  x: number;
  y: number;
  s: number;
};

export function buildExplorerHtml(
  entries: ExplorerEntry[],
  categories: string[],
): string {
  // Keep registry text inside the inline script even if it contains markup.
  const data = JSON.stringify({ entries, categories }).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Team Fuho Decal Explorer</title>
<link rel="stylesheet" href="explore.css">
</head>
<body>
<header class="page-header">
  <h1>Team Fuho Decal Explorer</h1>
  <details class="frame-commands">
    <summary>Invisible item frame commands</summary>
    <code class="command">minecraft:give @p item_frame{EntityTag:{Invisible:1}}</code>
    <code class="command">minecraft:give @p item_frame[entity_data={id:"minecraft:item_frame",Invisible:true}] 1</code>
  </details>
</header>
<div class="explorer">
  <aside class="sidebar">
    <nav aria-labelledby="index-title">
      <h2 id="index-title">Index</h2>
      <ul id="category-index"></ul>
    </nav>
    <div class="explorer-controls">
      <label class="sort-control" for="sort-order">Sort by
        <select id="sort-order">
          <option value="section">Section</option>
          <option value="id">ID</option>
        </select>
      </label>
    </div>
  </aside>
  <main id="catalog" aria-label="Decals"></main>
</div>
<template id="decal-card">
  <article class="decal" tabindex="-1">
    <div class="decal-preview"><img alt="" loading="lazy" decoding="async"></div>
    <div class="decal-info">
      <div class="decal-meta"><strong class="decal-id"></strong><span class="decal-mode"></span></div>
      <h3 class="decal-name"></h3>
      <details>
        <summary>Give commands</summary>
        <code class="command"></code>
        <code class="command float-command"></code>
      </details>
    </div>
  </article>
</template>
<script>
const { entries, categories } = ${data};
const catalog = document.querySelector('#catalog');
const index = document.querySelector('#category-index');
const sortOrder = document.querySelector('#sort-order');
const template = document.querySelector('#decal-card');

function makeCard(decal) {
  const card = template.content.firstElementChild.cloneNode(true);
  const preview = card.querySelector('.decal-preview');
  const image = preview.querySelector('img');
  const name = card.querySelector('.decal-name');
  const command = card.querySelector('.command');
  const floatCommand = card.querySelector('.float-command');

  card.id = 'decal-' + decal.id;
  card.querySelector('.decal-id').textContent = decal.id;
  card.querySelector('.decal-mode').textContent = decal.mode;
  const nameStart = decal.name.lastIndexOf('/') + 1;
  name.textContent = decal.name.slice(nameStart);
  name.title = decal.name;
  image.src = decal.texPath;
  // The preview spans three blocks at any card width.
  image.style.width = image.style.height = decal.s / 3 * 100 + '%';
  image.style.left = (0.5 - (decal.x + decal.s / 2) / 3) * 100 + '%';
  image.style.top = (0.5 - (decal.y + decal.s / 2) / 3) * 100 + '%';
  command.textContent = 'minecraft:give @p paper[custom_model_data=' + decal.id + ']';
  floatCommand.textContent = 'minecraft:give @p paper[custom_model_data={floats:[' + decal.id + ']}]';

  preview.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const bounds = preview.getBoundingClientRect();
    const offset = (event.clientX - bounds.left) / bounds.width - 0.5;
    preview.style.setProperty('--tilt', offset * 20 + 'deg');
  });
  preview.addEventListener('pointerleave', () => preview.style.removeProperty('--tilt'));

  return card;
}

const groups = categories.map(() => []);
const cards = entries.map((decal) => {
  const card = makeCard(decal);
  groups[decal.category].push(card);
  return { id: decal.id, category: decal.category, card };
});
const byId = [...cards].sort((a, b) => a.id - b.id);
const idGrid = document.createElement('div');
idGrid.className = 'decal-grid';

const sections = groups.flatMap((cards, category) => {
  if (!cards.length) return [];

  const section = document.createElement('section');
  const heading = document.createElement('h2');
  heading.id = 'section-' + category;
  heading.tabIndex = -1;
  heading.textContent = categories[category];
  section.setAttribute('aria-labelledby', heading.id);
  const grid = document.createElement('div');
  grid.className = 'decal-grid';
  section.append(heading, grid);

  const item = document.createElement('li');
  const link = document.createElement('a');
  const label = document.createElement('span');
  const count = document.createElement('span');
  label.textContent = categories[category];
  count.className = 'category-count';
  count.textContent = cards.length;
  link.append(label, count);
  item.append(link);
  index.append(item);

  const firstById = byId.find((entry) => entry.category === category);
  return [{ section, heading, grid, cards, link, firstById: firstById.card }];
});

function renderCatalog() {
  if (sortOrder.value === 'id') {
    idGrid.replaceChildren(...byId.map((entry) => entry.card));
    catalog.replaceChildren(idGrid);
    for (const group of sections) group.link.href = '#' + group.firstById.id;
  } else {
    for (const group of sections) {
      group.grid.replaceChildren(...group.cards);
      group.link.href = '#' + group.heading.id;
    }
    catalog.replaceChildren(...sections.map((group) => group.section));
  }
}

sortOrder.addEventListener('change', () => {
  renderCatalog();
  window.scrollTo(0, 0);
});
renderCatalog();
</script>
</body>
</html>`;
}

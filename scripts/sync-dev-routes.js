const fs = require('fs');
const path = require('path');

const rootDir = process.cwd();
const marker = 'GENERATED DEV-ONLY ROUTE';
const routes = [
  {
    filePath: path.join(rootDir, 'src', 'app', 'dev', 'level-editor', 'page.tsx'),
    content: `// ${marker}: created by scripts/sync-dev-routes.js.
// Production verification commands remove this file before type-check/build.
export { default } from '@/dev/level-editor/LevelEditor';
`,
  },
  {
    filePath: path.join(rootDir, 'src', 'app', 'dev', 'dungeon-crawl', 'page.tsx'),
    content: `// ${marker}: created by scripts/sync-dev-routes.js.
// Production verification commands remove this file before type-check/build.
export { default } from '@/dev/dungeon-capture/DungeonCapture';
`,
  },
  {
    filePath: path.join(rootDir, 'src', 'app', 'dev', 'runner', 'page.tsx'),
    content: `// ${marker}: created by scripts/sync-dev-routes.js.
// Production verification commands remove this file before type-check/build.
export { default } from '@/dev/runner-capture/RunnerCapture';
`,
  },
  {
    filePath: path.join(rootDir, 'src', 'app', 'dev', 'game', 'page.tsx'),
    content: `// ${marker}: created by scripts/sync-dev-routes.js.
// Production verification commands remove this file before type-check/build.
export { default } from '@/dev/game-capture/GameCapture';
`,
  },
  {
    filePath: path.join(rootDir, 'src', 'app', 'dev', 'play', 'page.tsx'),
    content: `// ${marker}: created by scripts/sync-dev-routes.js.
// Production verification commands remove this file before type-check/build.
export { default } from '@/dev/play/DevPlay';
`,
  },
  {
    filePath: path.join(rootDir, 'src', 'app', 'dev', 'hub-preview', 'page.tsx'),
    content: `// ${marker}: created by scripts/sync-dev-routes.js.
// Production verification commands remove this file before type-check/build.
export { default } from '@/dev/hub-preview/HubPreview';
`,
  },
];

const removeEmptyParents = (startDir, stopDir) => {
  let current = startDir;
  while (current.startsWith(stopDir) && current !== stopDir) {
    if (!fs.existsSync(current) || fs.readdirSync(current).length > 0) {
      return;
    }
    fs.rmdirSync(current);
    current = path.dirname(current);
  }
};

const generate = () => {
  for (const route of routes) {
    fs.mkdirSync(path.dirname(route.filePath), { recursive: true });
    fs.writeFileSync(route.filePath, route.content, 'utf8');
  }
};

const clean = () => {
  const appDevDir = path.join(rootDir, 'src', 'app', 'dev');
  for (const route of routes) {
    if (!fs.existsSync(route.filePath)) {
      continue;
    }

    const existing = fs.readFileSync(route.filePath, 'utf8');
    if (!existing.includes(marker)) {
      throw new Error(`Refusing to remove non-generated dev route: ${route.filePath}`);
    }

    fs.unlinkSync(route.filePath);
    removeEmptyParents(path.dirname(route.filePath), appDevDir);
  }

  fs.rmSync(path.join(rootDir, '.next', 'types', 'app', 'dev'), {
    force: true,
    recursive: true,
  });

  // A previous `npm run dev` leaves a generated route validator that still
  // imports the dev pages. Once they are removed it fails type-check with
  // "Cannot find module ../../src/app/dev/...", which looks like a real error
  // but is only a stale artifact. Next regenerates it on the next dev/build.
  fs.rmSync(path.join(rootDir, '.next', 'types', 'validator.ts'), { force: true });
};

const command = process.argv[2];

if (command === 'generate') {
  generate();
} else if (command === 'clean') {
  clean();
} else {
  throw new Error('Usage: node scripts/sync-dev-routes.js <generate|clean>');
}

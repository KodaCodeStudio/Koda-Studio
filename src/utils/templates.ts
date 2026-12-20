import type { ProjectData, ProjectFile } from '../types/ide';
import { detectLanguageFromPath } from './languages';

function makeFile(path: string, content: string): ProjectFile {
  return {
    id: `f-${path.replace(/[^a-z0-9]/gi, '_')}`,
    path,
    content,
    language: detectLanguageFromPath(path),
    updatedAt: Date.now(),
  };
}

export function createStarterProject(): ProjectData {
  return {
    id: `proj-${Date.now()}`,
    name: 'Workspace',
    updatedAt: Date.now(),
    files: [
      makeFile(
        'index.html',
        `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>App</title>\n  <link rel="stylesheet" href="styles.css" />\n</head>\n<body>\n  <main class="box">\n    <h1>Hello</h1>\n    <button id="btn" type="button">Count: 0</button>\n  </main>\n  <script src="app.js" defer></script>\n</body>\n</html>\n`
      ),
      makeFile(
        'styles.css',
        `body {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  font-family: system-ui, sans-serif;\n  background: #f4f5f7;\n  color: #141820;\n}\n\n.box {\n  padding: 32px 40px;\n  background: #fff;\n  border: 1px solid #e2e5eb;\n  border-radius: 10px;\n  text-align: center;\n}\n\nbutton {\n  margin-top: 12px;\n  padding: 10px 18px;\n  border: 0;\n  border-radius: 8px;\n  background: #2563eb;\n  color: #fff;\n  font-weight: 600;\n  cursor: pointer;\n}\n`
      ),
      makeFile(
        'app.js',
        `let n = 0;\nconst btn = document.getElementById('btn');\nif (btn) {\n  btn.addEventListener('click', () => {\n    n += 1;\n    btn.textContent = \`Count: \${n}\`;\n    console.log('count:', n);\n  });\n}\n`
      ),
    ],
  };
}

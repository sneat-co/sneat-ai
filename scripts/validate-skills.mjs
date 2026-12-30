import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';

function validName(name) {
  return typeof name === 'string' && name.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name);
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function inside(directory, path) {
  const rel = relative(directory, path);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`);
}

function resolveLocal(root, directory, target) {
  check(typeof target === 'string' && target.length > 0 && !isAbsolute(target) && !target.includes('\\'),
    `Invalid local path ${JSON.stringify(target)}`);
  const path = resolve(directory, target);
  check(inside(root, path), `Local path escapes the repository: ${target}`);
  const real = realpathSync(path);
  check(inside(root, real), `Local path follows a symlink outside the repository: ${target}`);
  return real;
}

function validateSkill(path, name, markdown) {
  const frontmatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]+)/);
  check(frontmatter?.[2].trim(), `${path} needs frontmatter and a non-empty body`);
  const fields = frontmatter[1];
  // The skill's required fields use top-level plain, quoted or block scalars.
  const names = [...fields.matchAll(/^name:[ \t]*(.*)$/gm)];
  const descriptions = [...fields.matchAll(/^description:[ \t]*(.*)((?:\r?\n[ \t]+[^\r\n]*)*)/gm)];
  check(names.length === 1 && names[0][1].trim().replace(/^(['"])(.*)\1$/, '$2') === name,
    `${path} needs one name matching the skill directory (${name})`);
  check(descriptions.length === 1, `${path} needs one description`);
  const [, value, continuation] = descriptions[0];
  const scalar = value.trim();
  const block = /^[|>][+-]?$/.test(scalar);
  const quoted = scalar.match(/^(['"])(.*)\1$/);
  const description = block ? continuation : quoted?.[2] ?? scalar;
  const plain = !/^[#\[{'"&*!|>]/.test(scalar);
  check(description.trim() && (block || quoted || plain), `${path} needs a non-empty description scalar`);
}

function validateLinks(root, file, markdown) {
  let fence;
  for (const [index, line] of markdown.split(/\r?\n/).entries()) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length &&
        !line.slice(marker[0].length).trim()) fence = undefined;
      continue;
    }
    if (fence) continue;
    const prose = line.replace(/(`+).*?\1/g, '');
    const links = prose.matchAll(/(?:\]\(\s*|^ {0,3}\[[^\]]+\]:\s*)(?:<([^>]+)>|([^\s)]+))/g);
    for (const [, angled, bare] of links) {
      const target = angled ?? bare;
      if (/^(?:https?:|mailto:|#)/i.test(target)) continue;
      try {
        resolveLocal(root, dirname(file), decodeURIComponent(target.split(/[?#]/, 1)[0]));
      } catch (error) {
        throw new Error(`${relative(root, file)}:${index + 1} has an invalid link to ${target} (${error.message})`);
      }
    }
  }
}

function readJson(root, file) {
  const path = resolveLocal(root, root, file);
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`${file}: ${error.message}`);
  }
}

function validateSkillLinks(root, directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = resolveLocal(root, directory, entry.name);
    if (entry.isDirectory()) validateSkillLinks(root, path);
    else if (entry.name.endsWith('.md')) validateLinks(root, path, readFileSync(path, 'utf8'));
  }
}

function run() {
  const root = realpathSync(process.argv[2] ?? '.');
  const skills = resolveLocal(root, root, 'skills');
  const skillDirs = readdirSync(skills, { withFileTypes: true }).filter(entry => !entry.name.startsWith('.'));
  check(skillDirs.length, 'No skills found');
  const expectedPaths = new Set();
  for (const entry of skillDirs) {
    const name = entry.name;
    check(entry.isDirectory() && validName(name), `Invalid skill directory ${name}`);
    const skill = resolveLocal(root, skills, name);
    const entrypoint = resolveLocal(root, skill, 'SKILL.md');
    validateSkill(relative(root, entrypoint), name, readFileSync(entrypoint, 'utf8'));
    expectedPaths.add(skill);
    validateSkillLinks(root, skill);
  }

  const plugin = readJson(root, '.claude-plugin/plugin.json');
  check(validName(plugin?.name) && typeof plugin.description === 'string' && plugin.description.trim(),
    'The local plugin needs a name and description');
  check(Array.isArray(plugin.skills), 'The local plugin needs a skills array');
  for (const path of plugin.skills) {
    const skill = resolveLocal(root, root, path);
    check(expectedPaths.delete(skill), `Unknown or duplicate plugin skill ${path}`);
  }
  check(expectedPaths.size === 0, `Skills missing from the local plugin: ${[...expectedPaths].map(path => basename(path)).join(', ')}`);

  const marketplace = readJson(root, '.claude-plugin/marketplace.json');
  check(validName(marketplace?.name) && typeof marketplace.owner?.name === 'string' && marketplace.owner.name.trim(),
    'The marketplace needs a name and owner');
  check(Array.isArray(marketplace.plugins), 'The marketplace needs a plugins array');
  const names = new Set();
  for (const entry of marketplace.plugins) {
    check(validName(entry?.name) && !names.has(entry.name) && typeof entry.description === 'string' &&
      entry.description.trim(), 'Marketplace entries need unique plugin names and descriptions');
    names.add(entry.name);
    if (entry.name === plugin.name) {
      check(resolveLocal(root, root, entry.source) === root && entry.description === plugin.description,
        `Marketplace entry ${entry.name} must match the local plugin`);
    } else {
      check(entry.source?.source === 'github' && typeof entry.source.repo === 'string' &&
        /^[\w.-]+\/[\w.-]+$/.test(entry.source.repo),
        `Invalid GitHub source for marketplace plugin ${entry.name}`);
    }
  }
  check(names.has(plugin.name), `The marketplace needs a local entry for ${plugin.name}`);

  const readme = resolveLocal(root, root, 'README.md');
  validateLinks(root, readme, readFileSync(readme, 'utf8'));
  console.log(`Validated ${skillDirs.length} skill folder(s), Markdown links and plugin metadata.`);
}

try {
  run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

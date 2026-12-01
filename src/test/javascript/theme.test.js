const fs = require('fs');
const path = require('path');
const { loadApp, APP_PATH } = require('./setup/loadApp');

const CSS_PATH = path.join(path.dirname(APP_PATH), 'style.css');
const STORAGE_KEY = 'ops-dashboard-theme';

function theme(document) {
  return document.documentElement.getAttribute('data-theme');
}

function toggle(document) {
  return document.getElementById('theme-toggle');
}

function click(document) {
  toggle(document).dispatchEvent(new window.Event('click', { bubbles: true }));
}

/** Split a stylesheet into { selector, body } rules (flat CSS only, comments stripped). */
function cssRules(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('}')
    .map((chunk) => chunk.split('{'))
    .filter((parts) => parts.length === 2)
    .map(([selector, body]) => ({ selector: selector.trim(), body }));
}

function isThemeBlock(selector) {
  return /:root|\[data-theme=/.test(selector);
}

function variableNames(body) {
  return (body.match(/--[\w-]+(?=\s*:)/g) || []).sort();
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('AC-1: toggle button in the header', () => {
  test('#theme-toggle is a button inside the header', async () => {
    const { document } = await loadApp();
    const button = toggle(document);
    expect(button).not.toBeNull();
    expect(button.tagName).toBe('BUTTON');
    expect(document.getElementById('app-header').contains(button)).toBe(true);
  });

  test('clicking switches between dark and light and back', async () => {
    const { document } = await loadApp();
    expect(theme(document)).toBe('dark');
    click(document);
    expect(theme(document)).toBe('light');
    click(document);
    expect(theme(document)).toBe('dark');
  });

  test('the label names the theme you get when you click', async () => {
    const { document } = await loadApp();
    expect(toggle(document).textContent).toBe('Light theme');
    click(document);
    expect(toggle(document).textContent).toBe('Dark theme');
  });
});

describe('AC-2: data-theme attribute and CSS variables', () => {
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const rules = cssRules(css);

  test('the theme lives on the <html> element', async () => {
    const { document } = await loadApp();
    expect(['light', 'dark']).toContain(document.documentElement.getAttribute('data-theme'));
  });

  test('app.js contains no colour values', () => {
    const js = fs.readFileSync(APP_PATH, 'utf8');
    expect(js).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(js).not.toMatch(/\brgba?\(|\bhsla?\(/);
  });

  test('every colour in style.css is defined in a theme block', () => {
    const offenders = rules
      .filter((r) => !isThemeBlock(r.selector))
      .filter((r) => /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(r.body))
      .map((r) => r.selector);
    expect(offenders).toEqual([]);
  });

  test('light and dark blocks define the same variables', () => {
    const dark = rules.find((r) => r.selector.includes('[data-theme="dark"]'));
    const light = rules.find((r) => r.selector.includes('[data-theme="light"]'));
    expect(dark).toBeDefined();
    expect(light).toBeDefined();
    expect(variableNames(dark.body).length).toBeGreaterThan(0);
    expect(variableNames(dark.body)).toEqual(variableNames(light.body));
  });

  test.each(['.chart-svg .bar', '.chart-svg .bar.warn', '.chart-svg .bar-label', '.chart-svg .bar-value'])(
    'chart rule %s takes its fill from a variable',
    (selector) => {
      const rule = rules.find((r) => r.selector === selector);
      expect(rule).toBeDefined();
      expect(rule.body).toMatch(/fill:\s*var\(--[\w-]+\)/);
    }
  );
});

describe('AC-3: the choice is persisted', () => {
  test('clicking stores the new theme in localStorage', async () => {
    const { document } = await loadApp();
    click(document);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('light');
    click(document);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('dark');
  });

  test('a stored light theme is restored on load', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'light');
    const { document } = await loadApp();
    expect(theme(document)).toBe('light');
    expect(toggle(document).textContent).toBe('Dark theme');
  });

  test('a refresh keeps the theme the user picked', async () => {
    const first = await loadApp();
    click(first.document);
    const second = await loadApp();
    expect(theme(second.document)).toBe('light');
  });
});

describe('AC-4: dark by default, OS setting ignored', () => {
  afterEach(() => {
    delete window.matchMedia;
  });

  test('with nothing stored the dashboard opens dark', async () => {
    const { document } = await loadApp();
    expect(theme(document)).toBe('dark');
  });

  test('an OS preference for light is ignored', async () => {
    window.matchMedia = jest.fn((query) => ({
      matches: query.includes('light'),
      media: query,
      addEventListener() {},
      removeEventListener() {}
    }));
    const { document } = await loadApp();
    expect(theme(document)).toBe('dark');
    expect(window.matchMedia).not.toHaveBeenCalled();
  });

  test('an unrecognised stored value falls back to dark', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'sepia');
    const { document } = await loadApp();
    expect(theme(document)).toBe('dark');
  });
});

describe('no flash of the wrong theme on load', () => {
  const html = fs.readFileSync(path.join(path.dirname(APP_PATH), 'index.html'), 'utf8');

  test('app.js loads in <head> as a blocking script, before the body is painted', () => {
    const head = html.match(/<head>([\s\S]*)<\/head>/)[1];
    const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
    expect(head).toMatch(/<script src="app\.js"><\/script>/);
    expect(head).not.toMatch(/<script[^>]*\b(defer|async)\b/);
    expect(body).not.toMatch(/<script/);
  });

  test('applyStoredTheme sets the stored theme on <html> without the rest of the page', () => {
    const { applyStoredTheme } = require(APP_PATH);
    document.documentElement.removeAttribute('data-theme');
    window.localStorage.setItem(STORAGE_KEY, 'light');
    expect(applyStoredTheme(document)).toBe('light');
    expect(theme(document)).toBe('light');
  });

  test('applyStoredTheme falls back to dark when storage throws', () => {
    const { applyStoredTheme } = require(APP_PATH);
    const broken = { getItem() { throw new Error('blocked'); } };
    expect(applyStoredTheme(document, broken)).toBe('dark');
    expect(theme(document)).toBe('dark');
  });
});

describe('robustness', () => {
  test('the toggle still works when storage throws', async () => {
    const broken = {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); }
    };
    const { document } = await loadApp({ storage: broken });
    expect(theme(document)).toBe('dark');
    click(document);
    expect(theme(document)).toBe('light');
  });

  test('the toggle works even when the API is unreachable', async () => {
    const { document } = await loadApp({ failing: ['/api/health'] });
    expect(theme(document)).toBe('dark');
    click(document);
    expect(theme(document)).toBe('light');
  });
});

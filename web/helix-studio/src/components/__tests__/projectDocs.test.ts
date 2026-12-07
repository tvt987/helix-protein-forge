import { describe, expect, it } from 'vitest';
import webDoc01 from '../../../docs/01-project-overview.md?raw';
import webDoc02 from '../../../docs/02-user-guide.md?raw';
import webDoc03 from '../../../docs/03-tech-architecture.md?raw';
import webDoc04 from '../../../docs/04-engineering-skills.md?raw';
import rootDoc01 from '../../../../../docs/01-project-overview.md?raw';
import rootDoc02 from '../../../../../docs/02-user-guide.md?raw';
import rootDoc03 from '../../../../../docs/03-tech-architecture.md?raw';
import rootDoc04 from '../../../../../docs/04-engineering-skills.md?raw';
import drawerRaw from '../ProjectDocsDrawer.tsx?raw';
import { PROJECT_DOC_ENTRIES } from '../ProjectDocsDrawer';

const ALL_WEB_DOCS: ReadonlyArray<{ readonly name: string; readonly content: string }> = [
  { name: '01-project-overview.md', content: webDoc01 },
  { name: '02-user-guide.md', content: webDoc02 },
  { name: '03-tech-architecture.md', content: webDoc03 },
  { name: '04-engineering-skills.md', content: webDoc04 },
];

describe('Helix Protein Forge Wave 18 Documentation Dossier', () => {
  it('loads all 4 standalone markdown docs non-empty with structured headings and tables', () => {
    expect(PROJECT_DOC_ENTRIES).toHaveLength(4);
    expect(PROJECT_DOC_ENTRIES.map((d) => d.code)).toEqual(['01', '02', '03', '04']);

    for (const doc of ALL_WEB_DOCS) {
      expect(doc.content.trim().length, `${doc.name} must be rich and non-empty`).toBeGreaterThan(
        3000,
      );
      expect(doc.content, `${doc.name} missing H1 title`).toMatch(/^#\s+/m);
      const h2Count = (doc.content.match(/^##\s+/gm) ?? []).length;
      expect(h2Count, `${doc.name} should have >= 4 H2 sections`).toBeGreaterThanOrEqual(4);
    }
  });

  it('maintains byte-exact parity between web/helix-studio/docs and repo-root docs', () => {
    expect(webDoc01).toBe(rootDoc01);
    expect(webDoc02).toBe(rootDoc02);
    expect(webDoc03).toBe(rootDoc03);
    expect(webDoc04).toBe(rootDoc04);
  });

  it('grounds documentation in factual Helix Protein Forge domain entities and architecture', () => {
    expect(webDoc01).toContain('EGFR Kinase Domain');
    expect(webDoc01).toContain('4ZAU');
    expect(webDoc01).toContain('Osimertinib');
    expect(webDoc01).toContain('Atomic-Force Scanning Probe');
    expect(webDoc01).toContain('Molecular Chaperone Nanocarrier');
    expect(webDoc01).not.toContain('Lead Structural Biologist');

    expect(webDoc02).toContain('Cryo-EM AFM Scanning Probe');
    expect(webDoc02).toContain('Molecular Chaperone Nanocarrier');
    expect(webDoc02).toContain('Cryo-EM Probe');
    expect(webDoc02).toContain('Tweezers Dock');
    expect(webDoc02).toContain('H-Bond Bridges');
    expect(webDoc02).toContain('EGFR Pocket');
    expect(webDoc02).toContain('EGFR Kinase');
    expect(webDoc02).toContain('4ZAU');
    expect(webDoc02).toContain('Osimertinib');
    expect(webDoc02).not.toContain('Lead Structural Biologist');

    expect(webDoc03).toContain('FastAPI');
    expect(webDoc03).toContain('Three.js');
    expect(webDoc03).toContain('SwiftShader');
    expect(webDoc03).toContain('0 PointLights');
    expect(webDoc03).toContain('Content-Security-Policy');
    expect(webDoc03).toContain('tvt:pause-bg-webgl');

    expect(webDoc04).toContain('proteinEngine.ts');
    expect(webDoc04).toContain('biolabActivityDirector.ts');
    expect(webDoc04).toContain('StudioStageRuntime');
  });

  it('enforces zero UI emojis, zero dingbats, and zero raw HTML injection tags across all docs and drawer', () => {
    const emojiOrDingbatRe = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
    const rawHtmlInjectionRe = /<\s*(script|iframe|object|embed)\b|javascript:|on(error|load)\s*=/i;

    for (const doc of ALL_WEB_DOCS) {
      expect(emojiOrDingbatRe.test(doc.content), `${doc.name} contains disallowed emoji/dingbat`).toBe(
        false,
      );
      expect(
        rawHtmlInjectionRe.test(doc.content),
        `${doc.name} contains raw HTML injection pattern`,
      ).toBe(false);
    }

    expect(emojiOrDingbatRe.test(drawerRaw), 'ProjectDocsDrawer.tsx contains emoji/dingbat').toBe(
      false,
    );
    expect(drawerRaw).toContain('data-testid="project-docs-launcher"');
    expect(drawerRaw).toContain('data-testid="project-docs-drawer"');
    expect(drawerRaw).toContain('project-docs-tab-');
    expect(drawerRaw).toContain('tvt:pause-bg-webgl');
  });
});

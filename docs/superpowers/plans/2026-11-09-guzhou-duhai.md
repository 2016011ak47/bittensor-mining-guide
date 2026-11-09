# 古舟渡海 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an offline single-file Three.js classroom game about Meizhou Gu surname migration to Malaysia and Australia.

**Architecture:** Pure TypeScript state reducer drives a DOM interface and a procedural Three.js world. Content, evidence, audio, and rendering live in separate modules so the historical data can be checked without reading 3D code.

**Tech Stack:** Vite, TypeScript, Three.js, Lucide, Vitest, vite-plugin-singlefile.

---

### Task 1: Scaffold and state tests

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `src/game/state.test.ts`

- [ ] **Step 1: Create the Vite/TypeScript package manifest and configuration**

```json
{
  "name": "guzhou-duhai",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "test": "vitest run",
    "build": "tsc --noEmit && vite build && node scripts/copy-singlefile.mjs"
  },
  "dependencies": {
    "lucide": "^0.468.0",
    "three": "^0.170.0"
  },
  "devDependencies": {
    "@types/three": "^0.170.0",
    "typescript": "^5.7.0",
    "vite": "^6.0.0",
    "vite-plugin-singlefile": "^2.0.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Write failing state tests**

Test initial scene, hotspot collection, route selection, evidence classification, and reset.

```ts
import { describe, expect, it } from 'vitest';
import { categorizeEvidence, createGameState, inspect, selectRoute, startGame } from './state';

describe('game state', () => {
  it('starts at intro and enters the ancestral hall', () => {
    expect(createGameState().scene).toBe('intro');
    expect(startGame(createGameState()).scene).toBe('ancestral');
  });

  it('does not collect the same hotspot twice', () => {
    const state = inspect(startGame(createGameState()), 'meizhou-gazetteer');
    expect(inspect(state, 'meizhou-gazetteer').evidence).toHaveLength(1);
  });

  it('routes to Malaysia or Australia', () => {
    expect(selectRoute(createGameState(), 'malaysia').scene).toBe('malaysia');
    expect(selectRoute(createGameState(), 'australia').scene).toBe('australia');
  });

  it('stores evidence categories', () => {
    const state = categorizeEvidence(createGameState(), 'source-s1', 'context');
    expect(state.categories['source-s1']).toBe('context');
  });
});
```

- [ ] **Step 3: Run tests and confirm they fail because state is missing**

Run: `npm test`
Expected: module import failure for `src/game/state.ts`.

### Task 2: Historical content and pure state

**Files:**
- Create: `src/game/content.ts`
- Create: `src/game/state.ts`

- [ ] **Step 1: Define scene, route, hotspot, source, and evidence types**
- [ ] **Step 2: Add sourced content for ancestral hall, Songkou, Malaysia, Australia, archive, and finale**
- [ ] **Step 3: Implement immutable state transitions**
- [ ] **Step 4: Run `npm test` and confirm all state tests pass**

### Task 3: Procedural Three.js world

**Files:**
- Create: `src/three/World.ts`

- [ ] **Step 1: Build renderer, camera, lights, OrbitControls, raycasting and resize handling**
- [ ] **Step 2: Build five procedural scenes with distinctly colored terrain and architecture**
- [ ] **Step 3: Attach interactive sigils to scene hotspots**
- [ ] **Step 4: Add scene transitions and reduced-motion behavior**

### Task 4: Generated music and narration

**Files:**
- Create: `src/audio/AudioDirector.ts`

- [ ] **Step 1: Implement user-gesture audio unlock**
- [ ] **Step 2: Generate pentatonic plucks, drone, water noise, wind and tin-like percussion**
- [ ] **Step 3: Change musical mode per scene**
- [ ] **Step 4: Add volume, music mute, narration mute and narration ducking**

### Task 5: Interface and complete game flow

**Files:**
- Create: `index.html`
- Create: `src/main.ts`
- Create: `src/styles.css`

- [ ] **Step 1: Build title screen, stage header, evidence panel, choice panel and source drawer**
- [ ] **Step 2: Wire hotspot collection, sequence puzzle, route choice, occupation choice and evidence sorting**
- [ ] **Step 3: Add keyboard, touch, captions and reduced-motion support**
- [ ] **Step 4: Add finale timeline with both routes replayable**

### Task 6: Single-file build and verification

**Files:**
- Create: `scripts/copy-singlefile.mjs`
- Create: `README.md`

- [ ] **Step 1: Add Vite single-file output and copy to `古舟渡海_交互课件.html`**
- [ ] **Step 2: Run `npm test`**
- [ ] **Step 3: Run `npm run build`**
- [ ] **Step 4: Serve build and take desktop/mobile screenshots with headless Chrome**
- [ ] **Step 5: Verify no emoji icons, no network requests, and all five scenes are reachable**


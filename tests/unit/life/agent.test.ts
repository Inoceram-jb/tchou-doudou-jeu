import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { Agent, type AgentPose } from '../../../src/life/Agent';
import { AGENT_KINDS, AGENT_INFO, type AgentKind } from '../../../src/life/agentKinds';
import { WHISTLE_REACH } from '../../../src/life/WhistleReactions';
import { BIOMES } from '../../../src/world/biomeIds';
import { BIOME_DEFS } from '../../../src/world/biomes';

const STEP = 1 / 30;

function make(kind: AgentKind, seed = 1): Agent {
  return new Agent(kind, 100, 50, createRng(seed));
}

/** Avance l'agent de `seconds` et renvoie les poses successives. */
function run(agent: Agent, seconds: number): AgentPose[] {
  const poses: AgentPose[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    agent.update(STEP);
    poses.push({ ...agent.pose });
  }
  return poses;
}

describe('Espèces d’agents (GDD §6.1, §6.2)', () => {
  it('chaque espèce a sa réaction au sifflet, distincte du tableau du GDD', () => {
    const expected: Partial<Record<AgentKind, string>> = {
      cow: 'lookUp',
      sheep: 'hop',
      chicken: 'scatter',
      bird: 'flyAway',
      pedestrian: 'wave',
      child: 'jump',
      dog: 'runAlong',
      deer: 'bound',
      rabbit: 'bound',
      marmot: 'whistleBack',
      goat: 'bleat',
      farmer: 'hatTip',
    };
    for (const [kind, reaction] of Object.entries(expected)) {
      expect(AGENT_INFO[kind as AgentKind].reaction, kind).toBe(reaction);
    }
  });

  it('chaque biome a au moins 3 espèces de jour, et le hibou ne sort que la nuit', () => {
    for (const biome of BIOMES) {
      const day = AGENT_KINDS.filter(
        (k) => (BIOME_DEFS[biome].agents[k] ?? 0) > 0 && !AGENT_INFO[k].nocturnal,
      );
      expect(day.length, biome).toBeGreaterThanOrEqual(3);
    }
    expect(AGENT_INFO.owl.nocturnal).toBe(true);
  });
});

describe('Agent — machine à états idle / wander / react / return / sleep', () => {
  it('flâne autour de chez lui sans s’éloigner', () => {
    const cow = make('cow');
    const poses = run(cow, 60);
    const far = Math.max(...poses.map((p) => Math.hypot(p.x - 100, p.z - 50)));
    expect(far).toBeLessThanOrEqual(AGENT_INFO.cow.roam + 0.01);
    expect(far).toBeGreaterThan(0.5);
  });

  it('réagit à un coup de sifflet proche, puis revient flâner', () => {
    const sheep = make('sheep');
    run(sheep, 2);
    expect(sheep.whistle(110, 50, 0)).toBe(true);
    expect(sheep.state).toBe('react');
    const poses = run(sheep, 1);
    // Mouton : il sautille (le corps quitte le sol).
    expect(Math.max(...poses.map((p) => p.lift))).toBeGreaterThan(0.2);
    run(sheep, 8);
    expect(['idle', 'wander', 'return']).toContain(sheep.state);
  });

  it('salue le wagon bétail : se tourne vers lui et lève la tête, quelle que soit l’espèce', () => {
    for (const kind of ['cow', 'sheep', 'goat'] as const) {
      const beast = make(kind);
      run(beast, 2);
      // Le wagon passe au nord (−z) : la bête regarde vers lui.
      expect(beast.greet(beast.pose.x, beast.pose.z - 15), kind).toBe(true);
      expect(beast.state).toBe('react');
      expect(Math.abs(beast.pose.heading - Math.PI / 2), kind).toBeLessThan(1e-6);
      const poses = run(beast, 1);
      expect(Math.max(...poses.map((p) => p.pitch)), kind).toBeGreaterThan(0.2);
      expect(Math.max(...poses.map((p) => p.lift)), kind).toBeLessThan(0.1);
      // Puis son geste du sifflet revient : le mouton sautille de nouveau.
      run(beast, 8);
      expect(['idle', 'wander', 'return']).toContain(beast.state);
    }
    const sheep = make('sheep');
    sheep.greet(100, 30);
    run(sheep, 8);
    sheep.whistle(110, 50, 0);
    expect(Math.max(...run(sheep, 1).map((p) => p.lift))).toBeGreaterThan(0.2);
  });

  it('ne salue pas en dormant, ni déjà en réaction', () => {
    const cow = make('cow');
    cow.whistle(110, 50, 0);
    expect(cow.greet(100, 40)).toBe(false);
    const night = make('sheep');
    night.setNight(true);
    run(night, 2);
    expect(night.greet(100, 40)).toBe(false);
  });

  it('ne réagit pas au-delà de 40 m', () => {
    const cow = make('cow');
    expect(cow.whistle(100 + WHISTLE_REACH + 1, 50, 0)).toBe(false);
    expect(cow.state).not.toBe('react');
  });

  it('les poules s’éparpillent loin du sifflet, le chien court le long de la voie', () => {
    const hen = make('chicken');
    hen.whistle(95, 50, 0);
    const after = run(hen, 1).at(-1)!;
    expect(after.x).toBeGreaterThan(100.5);

    const dog = make('dog');
    dog.whistle(100, 40, 0); // voie vers +x
    const end = run(dog, 1.5).at(-1)!;
    expect(end.x - 100).toBeGreaterThan(3);
  });

  it('les oiseaux s’envolent, disparaissent, puis reviennent', () => {
    const bird = make('bird');
    bird.whistle(100, 45, 0);
    const poses = run(bird, 3);
    expect(Math.max(...poses.map((p) => p.lift))).toBeGreaterThan(5);
    expect(poses.some((p) => !p.visible)).toBe(true);
    run(bird, 20);
    expect(bird.pose.visible).toBe(true);
  });

  it('la nuit, ils dorment (couchés ou rentrés) et ne réagissent plus', () => {
    const cow = make('cow');
    cow.setNight(true);
    run(cow, 3);
    expect(cow.state).toBe('sleep');
    expect(cow.pose.visible).toBe(true);
    expect(Math.abs(cow.pose.roll)).toBeGreaterThan(1.4); // couchée sur le flanc (0.7 D7)
    expect(cow.whistle(100, 50, 0)).toBe(false);

    const kid = make('child');
    kid.setNight(true);
    run(kid, 3);
    expect(kid.pose.visible).toBe(false); // rentré à la maison

    cow.setNight(false);
    run(cow, 3);
    expect(cow.state).not.toBe('sleep');
  });

  it('le hibou n’apparaît que la nuit, et c’est lui qui réagit la nuit', () => {
    const owl = make('owl');
    run(owl, 1);
    expect(owl.pose.visible).toBe(false);
    owl.setNight(true);
    run(owl, 2);
    expect(owl.pose.visible).toBe(true);
    expect(owl.whistle(100, 50, 0)).toBe(true);
  });

  it('le hibou perché regarde vers la voie et tourne la tête sans jamais lui tourner le dos', () => {
    const facing = 2;
    const owl = new Agent('owl', 100, 50, createRng(3), facing);
    owl.setNight(true);
    for (const p of run(owl, 300)) {
      const d = Math.atan2(Math.sin(p.heading - facing), Math.cos(p.heading - facing));
      expect(Math.abs(d)).toBeLessThanOrEqual(0.9);
    }
  });

  it('déterministe : même graine, même trajet', () => {
    const a = run(make('goat', 7), 20).map((p) => `${p.x.toFixed(4)},${p.z.toFixed(4)}`);
    const b = run(make('goat', 7), 20).map((p) => `${p.x.toFixed(4)},${p.z.toFixed(4)}`);
    expect(a).toEqual(b);
  });
});

describe('Agent — déplacement scripté (troupeau qui traverse un pré)', () => {
  it('marche jusqu’au point demandé puis flâne là-bas', () => {
    const cow = make('cow');
    cow.travel(130, 50);
    run(cow, 40);
    expect(Math.hypot(cow.pose.x - 130, cow.pose.z - 50)).toBeLessThan(AGENT_INFO.cow.roam + 0.5);
  });

  it('à l’allure demandée : chiens et cerfs gardent le pas des vaches (0.4.1 B4)', () => {
    const pace = 0.9;
    for (const kind of ['dog', 'deer', 'cow'] as const) {
      const a = make(kind);
      a.travel(130, 50, pace);
      run(a, 10);
      expect(a.pose.x - 100, kind).toBeCloseTo(pace * 10, 0);
    }
  });
});

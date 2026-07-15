/**
 * LinkManager — renders every link as a curve between its two nodes:
 *   - line colored by relation type; solid / dashed / dotted honored
 *   - directed links get an arrowhead cone at the target end
 *   - multiple links per pair fan out as deterministically offset arcs
 *     (sorted by link id, symmetric around the straight line, camera-independent)
 *   - an invisible tube along each curve is the generous raycast target; when
 *     the link is hovered/selected the same tube renders as a soft glow.
 *
 * Links are grouped per unordered character pair; any change to a link
 * rebuilds its whole pair so the fan-out stays consistent.
 */

import * as THREE from 'three';
import type { CharacterId, CharacterMapModel, Link, LinkId, RelationType, RelationTypeId } from '../model';
import {
  ARC_SPACING,
  ARROW_LENGTH,
  ARROW_RADIUS,
  CURVE_SEGMENTS,
  LINK_END_GAP,
  LINK_TUBE_RADIUS,
} from './constants';
import { arcOffsets, linkCurve, pairKey, segmentPerpendicular, splitPairKey } from './math';
import type { NodeManager } from './nodes';

interface LinkView {
  root: THREE.Group;
  line: THREE.Line;
  tube: THREE.Mesh;
  arrow: THREE.Mesh | null;
  typeId: RelationTypeId;
  pair: string;
}

const FALLBACK_TYPE: Pick<RelationType, 'color' | 'lineStyle'> = { color: '#9aa0a6', lineStyle: 'solid' };

function lineMaterial(type: Pick<RelationType, 'color' | 'lineStyle'>): THREE.LineBasicMaterial {
  const color = new THREE.Color(type.color);
  switch (type.lineStyle) {
    case 'dashed':
      return new THREE.LineDashedMaterial({ color, dashSize: 0.28, gapSize: 0.16 });
    case 'dotted':
      return new THREE.LineDashedMaterial({ color, dashSize: 0.05, gapSize: 0.14 });
    case 'solid':
      return new THREE.LineBasicMaterial({ color });
  }
}

export class LinkManager {
  private readonly views = new Map<LinkId, LinkView>();
  /** pair key → link ids currently rendered for that pair. */
  private readonly pairs = new Map<string, Set<LinkId>>();
  private hoveredId: LinkId | null = null;
  private selectedId: LinkId | null = null;

  constructor(
    private readonly parent: THREE.Object3D,
    private readonly model: CharacterMapModel,
    private readonly nodes: NodeManager,
  ) {}

  syncAll(): void {
    this.clear();
    const keys = new Set<string>();
    for (const link of this.model.links) keys.add(pairKey(link.sourceId, link.targetId));
    for (const key of keys) this.rebuildPair(key);
  }

  /** link-added / link-updated. Rebuilds the old pair too if endpoints moved. */
  onLinkChanged(id: LinkId): void {
    const link = this.model.getLink(id);
    if (!link) return;
    const newPair = pairKey(link.sourceId, link.targetId);
    const oldPair = this.views.get(id)?.pair;
    if (oldPair && oldPair !== newPair) this.rebuildPair(oldPair);
    this.rebuildPair(newPair);
  }

  onLinkRemoved(id: LinkId): void {
    const view = this.views.get(id);
    if (!view) return;
    this.rebuildPair(view.pair);
  }

  /** Character position changed (model event or live drag): re-route its links. */
  onCharacterMoved(id: CharacterId): void {
    for (const key of this.pairsInvolving(id)) this.rebuildPair(key);
  }

  /**
   * Character removed. The model has already dropped its links; rebuilding the
   * involved pairs clears them regardless of whether granular link-removed
   * events also arrive.
   */
  onCharacterRemoved(id: CharacterId): void {
    for (const key of this.pairsInvolving(id)) this.rebuildPair(key);
  }

  /** Relation type color/style edited: restyle all its links immediately. */
  onTypeUpdated(typeId: RelationTypeId): void {
    const keys = new Set<string>();
    for (const view of this.views.values()) {
      if (view.typeId === typeId) keys.add(view.pair);
    }
    for (const key of keys) this.rebuildPair(key);
  }

  setHovered(id: LinkId | null): void {
    if (this.hoveredId === id) return;
    const prev = this.hoveredId;
    this.hoveredId = id;
    this.refreshHighlight(prev);
    this.refreshHighlight(id);
  }

  setSelected(id: LinkId | null): void {
    if (this.selectedId === id) return;
    const prev = this.selectedId;
    this.selectedId = id;
    this.refreshHighlight(prev);
    this.refreshHighlight(id);
  }

  has(id: LinkId): boolean {
    return this.views.has(id);
  }

  /** Generous raycast targets, one per link. */
  tubeMeshes(): THREE.Mesh[] {
    return [...this.views.values()].map((v) => v.tube);
  }

  clear(): void {
    for (const id of [...this.views.keys()]) this.removeView(id);
    this.pairs.clear();
  }

  dispose(): void {
    this.clear();
  }

  // ---- internals ------------------------------------------------------------

  private pairsInvolving(id: CharacterId): string[] {
    const out: string[] = [];
    for (const key of this.pairs.keys()) {
      const [a, b] = splitPairKey(key);
      if (a === id || b === id) out.push(key);
    }
    return out;
  }

  private rebuildPair(key: string): void {
    // Drop existing views of this pair.
    const existing = this.pairs.get(key);
    if (existing) {
      for (const id of [...existing]) this.removeView(id);
    }
    this.pairs.delete(key);

    const [a, b] = splitPairKey(key);
    const posA = this.nodes.positionOf(a);
    const posB = this.nodes.positionOf(b);
    if (!posA || !posB) return;

    const links = this.model.links
      .filter((l) => pairKey(l.sourceId, l.targetId) === key)
      .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
    if (links.length === 0) return;

    // Canonical perpendicular (from min-id node toward max-id node) so every
    // link of the pair offsets consistently no matter its own direction.
    const canonicalDir = posB.clone().sub(posA);
    const length = canonicalDir.length();
    if (length < 1e-4) return;
    canonicalDir.divideScalar(length);
    const perp = segmentPerpendicular(canonicalDir);
    const offsets = arcOffsets(links.length, ARC_SPACING);

    const ids = new Set<LinkId>();
    links.forEach((link, i) => {
      const view = this.buildView(link, posA, posB, perp, offsets[i] ?? 0);
      if (view) {
        this.views.set(link.id, view);
        ids.add(link.id);
        this.refreshHighlight(link.id);
      }
    });
    if (ids.size > 0) this.pairs.set(key, ids);
  }

  private buildView(
    link: Link,
    posA: THREE.Vector3,
    posB: THREE.Vector3,
    perp: THREE.Vector3,
    offset: number,
  ): LinkView | null {
    // Orient endpoints to the link's own source → target.
    const canonicalSourceIsA = link.sourceId < link.targetId;
    const from = (canonicalSourceIsA ? posA : posB).clone();
    const to = (canonicalSourceIsA ? posB : posA).clone();
    const dir = to.clone().sub(from);
    const dist = dir.length();
    if (dist < 1e-4) return null;
    dir.divideScalar(dist);

    // Pull the ends back from the node centers so lines attach at the card
    // edge — scaled per endpoint by starSize (spec 002) — but keep a visible
    // stub for very close nodes.
    const gapSource = Math.min(
      LINK_END_GAP * (this.model.getCharacter(link.sourceId)?.starSize ?? 1),
      dist * 0.35,
    );
    const gapTarget = Math.min(
      LINK_END_GAP * (this.model.getCharacter(link.targetId)?.starSize ?? 1),
      dist * 0.35,
    );
    const start = from.clone().add(dir.clone().multiplyScalar(gapSource));
    const end = to.clone().sub(dir.clone().multiplyScalar(gapTarget));

    const type = this.model.getRelationType(link.typeId) ?? FALLBACK_TYPE;
    const curve = linkCurve(start, end, perp, offset);
    const points = curve.getPoints(CURVE_SEGMENTS);

    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMaterial(type));
    if (type.lineStyle !== 'solid') line.computeLineDistances();

    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.max(8, CURVE_SEGMENTS / 2), LINK_TUBE_RADIUS, 6, false),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(type.color),
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      }),
    );
    tube.visible = false; // shown only as hover/selection glow; always raycastable
    tube.userData = { kind: 'link', linkId: link.id };

    let arrow: THREE.Mesh | null = null;
    if (link.directed) {
      const tangent = curve.getTangent(1).normalize();
      arrow = new THREE.Mesh(
        new THREE.ConeGeometry(ARROW_RADIUS, ARROW_LENGTH, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(type.color) }),
      );
      // Cone points +Y by default; align with the curve's end tangent, tip at the end point.
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
      arrow.position.copy(end).sub(tangent.clone().multiplyScalar(ARROW_LENGTH / 2));
    }

    const root = new THREE.Group();
    root.add(line, tube);
    if (arrow) root.add(arrow);
    this.parent.add(root);

    return { root, line, tube, arrow, typeId: link.typeId, pair: pairKey(link.sourceId, link.targetId) };
  }

  private removeView(id: LinkId): void {
    const view = this.views.get(id);
    if (!view) return;
    this.parent.remove(view.root);
    view.line.geometry.dispose();
    (view.line.material as THREE.Material).dispose();
    view.tube.geometry.dispose();
    (view.tube.material as THREE.Material).dispose();
    if (view.arrow) {
      view.arrow.geometry.dispose();
      (view.arrow.material as THREE.Material).dispose();
    }
    this.views.delete(id);
    this.pairs.get(view.pair)?.delete(id);
  }

  private refreshHighlight(id: LinkId | null): void {
    if (!id) return;
    const view = this.views.get(id);
    if (!view) return;
    const hovered = this.hoveredId === id;
    const selected = this.selectedId === id;
    const material = view.tube.material as THREE.MeshBasicMaterial;
    view.tube.visible = hovered || selected;
    material.opacity = selected ? (hovered ? 0.45 : 0.38) : 0.22;
  }
}

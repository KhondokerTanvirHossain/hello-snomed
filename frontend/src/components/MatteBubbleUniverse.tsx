"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { UiContext } from "../types/search";

export type UniverseDomain =
  | "finding"
  | "disorder"
  | "procedure"
  | "body_structure"
  | "attribute"
  | "qualifier"
  | "situation"
  | "observable"
  | "product"
  | "substance"
  | "organism"
  | "specimen"
  | "physical_object"
  | "event";

export interface UniverseNode {
  id: string;
  label: string;
  fsn: string;
  domain: UniverseDomain;
  section: UiContext;
  neighbors: string[];
  x: number;
  y: number;
  z: number;
}

export const ALL_UNIVERSE_DOMAINS: UniverseDomain[] = [
  "finding",
  "disorder",
  "procedure",
  "body_structure",
  "attribute",
  "qualifier",
  "situation",
  "observable",
  "product",
  "substance",
  "organism",
  "specimen",
  "physical_object",
  "event",
];

// 14 SNOMED CT Root Concept Types — refined matte jewel palette (NO glow, NO neon)
export const DOMAIN_MATTE_COLORS: Record<UniverseDomain, string> = {
  finding: "#22C55E", // Botanical emerald
  disorder: "#E5A048", // Warm amber ochre
  procedure: "#60A5FA", // Clinical sky-cobalt
  body_structure: "#F472B6", // Soft rose
  attribute: "#A78BFA", // Muted lavender
  qualifier: "#C084FC", // Soft violet
  situation: "#2DD4BF", // Calm spruce
  observable: "#38BDF8", // Ice cerulean
  product: "#FB7185", // Coral berry
  substance: "#FBBF24", // Warm gold
  organism: "#A3E635", // Lime moss
  specimen: "#F97316", // Burnt tangerine
  physical_object: "#94A3B8", // Cool slate
  event: "#EF4444", // Muted crimson
};

export const DOMAIN_LABELS: Record<UniverseDomain, string> = {
  finding: "Finding",
  disorder: "Disorder",
  procedure: "Procedure",
  body_structure: "Body Structure",
  attribute: "Attribute",
  qualifier: "Qualifier Value",
  situation: "Situation",
  observable: "Observable",
  product: "Medicinal Product",
  substance: "Substance",
  organism: "Organism",
  specimen: "Specimen",
  physical_object: "Physical Object",
  event: "Event",
};

// All SCTIDs below are verified active=1 in seed/snomed_gps_baseline.tsv
export const SNOMED_UNIVERSE_NODES: UniverseNode[] = [
  // Finding
  {
    id: "279039007",
    label: "Low back pain",
    fsn: "Low back pain (finding)",
    domain: "finding",
    section: "CHIEF_COMPLAINT",
    neighbors: ["279040009", "2415007", "241648005", "363698007", "2748008", "1912002"],
    x: -2.2,
    y: 0.85,
    z: 0.5,
  },
  {
    id: "279040009",
    label: "Mechanical low back pain",
    fsn: "Mechanical low back pain (finding)",
    domain: "finding",
    section: "CHIEF_COMPLAINT",
    neighbors: ["279039007", "241648005", "24484000"],
    x: -3.7,
    y: 1.85,
    z: -0.5,
  },
  {
    id: "25064002",
    label: "Headache",
    fsn: "Headache (finding)",
    domain: "finding",
    section: "CHIEF_COMPLAINT",
    neighbors: ["37796009", "816077007", "275526006", "7947003"],
    x: 1.65,
    y: 1.1,
    z: 0.6,
  },
  {
    id: "232209000",
    label: "Nasal obstruction",
    fsn: "Nasal obstruction (finding)",
    domain: "finding",
    section: "CHIEF_COMPLAINT",
    neighbors: ["74699008", "272741003"],
    x: -0.65,
    y: -0.15,
    z: 1.85,
  },
  {
    id: "29857009",
    label: "Chest pain",
    fsn: "Chest pain (finding)",
    domain: "finding",
    section: "CHIEF_COMPLAINT",
    neighbors: ["38341003", "398979000", "7947003"],
    x: -0.4,
    y: -2.05,
    z: -1.85,
  },
  {
    id: "398979000",
    label: "Pallor",
    fsn: "Pale complexion (finding)",
    domain: "finding",
    section: "ON_EXAMINATION",
    neighbors: ["29857009", "267038008", "119297000"],
    x: -2.75,
    y: -0.5,
    z: -1.75,
  },
  {
    id: "267038008",
    label: "Pedal edema",
    fsn: "Edema of lower extremity (finding)",
    domain: "finding",
    section: "ON_EXAMINATION",
    neighbors: ["398979000", "272741003"],
    x: -3.9,
    y: 0.15,
    z: -1.0,
  },
  {
    id: "62315008",
    label: "Diarrhea",
    fsn: "Diarrhea (finding)",
    domain: "finding",
    section: "CHIEF_COMPLAINT",
    neighbors: ["363698007", "3092008", "39972003"],
    x: 1.15,
    y: -0.5,
    z: -2.1,
  },
  // Disorder
  {
    id: "2415007",
    label: "Lumbosacral radiculopathy",
    fsn: "Lumbosacral radiculopathy (disorder)",
    domain: "disorder",
    section: "DIAGNOSIS",
    neighbors: ["279039007", "241648005", "3169005"],
    x: -3.1,
    y: -1.15,
    z: 1.0,
  },
  {
    id: "37796009",
    label: "Migraine",
    fsn: "Migraine (disorder)",
    domain: "disorder",
    section: "DIAGNOSIS",
    neighbors: ["25064002", "816077007", "24484000"],
    x: 3.55,
    y: 1.75,
    z: -0.25,
  },
  {
    id: "38341003",
    label: "Hypertension",
    fsn: "Hypertensive disorder, systemic arterial (disorder)",
    domain: "disorder",
    section: "MEDICAL_HISTORY",
    neighbors: ["73211009", "275526006", "29857009", "75367002", "39972003"],
    x: 0.25,
    y: -1.65,
    z: -0.6,
  },
  {
    id: "73211009",
    label: "Diabetes mellitus",
    fsn: "Diabetes mellitus (disorder)",
    domain: "disorder",
    section: "MEDICAL_HISTORY",
    neighbors: ["38341003", "275526006", "119297000"],
    x: 1.9,
    y: -2.25,
    z: -1.0,
  },
  {
    id: "74699008",
    label: "Foreign body in nose",
    fsn: "Foreign body in nose (disorder)",
    domain: "disorder",
    section: "CHIEF_COMPLAINT",
    neighbors: ["232209000", "272741003", "10244001"],
    x: -1.75,
    y: -1.85,
    z: 1.75,
  },
  // Procedure
  {
    id: "241648005",
    label: "MRI of lumbar spine",
    fsn: "Magnetic resonance imaging of lumbar spine (procedure)",
    domain: "procedure",
    section: "INVESTIGATION",
    neighbors: ["279039007", "279040009", "2415007", "2748008"],
    x: -0.75,
    y: 2.1,
    z: -0.9,
  },
  {
    id: "816077007",
    label: "MRI of brain",
    fsn: "Magnetic resonance imaging of brain (procedure)",
    domain: "procedure",
    section: "INVESTIGATION",
    neighbors: ["25064002", "37796009", "275526006"],
    x: 2.95,
    y: -0.35,
    z: 1.15,
  },
  // Body Structure
  {
    id: "2748008",
    label: "Spinal cord structure",
    fsn: "Spinal cord structure (body structure)",
    domain: "body_structure",
    section: "CHIEF_COMPLAINT",
    neighbors: ["279039007", "241648005", "3169005"],
    x: -2.0,
    y: 2.35,
    z: 0.7,
  },
  {
    id: "3169005",
    label: "Spinal nerve structure",
    fsn: "Spinal nerve structure (body structure)",
    domain: "body_structure",
    section: "DIAGNOSIS",
    neighbors: ["2415007", "2748008"],
    x: -4.1,
    y: -0.8,
    z: 1.9,
  },
  // Attribute
  {
    id: "272741003",
    label: "Laterality",
    fsn: "Laterality (attribute)",
    domain: "attribute",
    section: "ON_EXAMINATION",
    neighbors: ["232209000", "74699008", "267038008", "7771000"],
    x: -2.1,
    y: 0.65,
    z: 2.2,
  },
  {
    id: "363698007",
    label: "Finding site",
    fsn: "Finding site (attribute)",
    domain: "attribute",
    section: "CHIEF_COMPLAINT",
    neighbors: ["279039007", "25064002", "62315008"],
    x: 0.15,
    y: 1.65,
    z: 1.1,
  },
  // Qualifier Value
  {
    id: "7771000",
    label: "Left",
    fsn: "Left (qualifier value)",
    domain: "qualifier",
    section: "ON_EXAMINATION",
    neighbors: ["272741003"],
    x: -3.2,
    y: 1.35,
    z: 2.5,
  },
  {
    id: "24484000",
    label: "Severe",
    fsn: "Severe (severity modifier) (qualifier value)",
    domain: "qualifier",
    section: "CHIEF_COMPLAINT",
    neighbors: ["279040009", "37796009"],
    x: 0.4,
    y: 2.55,
    z: -0.1,
  },
  // Situation
  {
    id: "275526006",
    label: "History of stroke",
    fsn: "History of cerebrovascular accident (situation)",
    domain: "situation",
    section: "MEDICAL_HISTORY",
    neighbors: ["38341003", "73211009", "816077007", "7947003"],
    x: 3.65,
    y: -1.85,
    z: 0.35,
  },
  // Observable Entity
  {
    id: "75367002",
    label: "Blood pressure",
    fsn: "Blood pressure (observable entity)",
    domain: "observable",
    section: "ON_EXAMINATION",
    neighbors: ["38341003"],
    x: 0.4,
    y: -2.65,
    z: 0.7,
  },
  // Medicinal Product
  {
    id: "7947003",
    label: "Aspirin product",
    fsn: "Product containing aspirin (medicinal product)",
    domain: "product",
    section: "DIAGNOSIS",
    neighbors: ["25064002", "29857009", "275526006"],
    x: 2.45,
    y: 0.3,
    z: -1.4,
  },
  // Substance
  {
    id: "39972003",
    label: "Sodium",
    fsn: "Sodium (substance)",
    domain: "substance",
    section: "INVESTIGATION",
    neighbors: ["38341003", "62315008"],
    x: 1.65,
    y: -1.45,
    z: -2.4,
  },
  // Organism
  {
    id: "3092008",
    label: "Staphylococcus aureus",
    fsn: "Staphylococcus aureus (organism)",
    domain: "organism",
    section: "INVESTIGATION",
    neighbors: ["62315008", "119297000"],
    x: 2.85,
    y: 0.9,
    z: -2.3,
  },
  // Specimen
  {
    id: "119297000",
    label: "Blood specimen",
    fsn: "Blood specimen (specimen)",
    domain: "specimen",
    section: "INVESTIGATION",
    neighbors: ["398979000", "73211009", "3092008"],
    x: -1.2,
    y: -1.35,
    z: -2.5,
  },
  // Physical Object
  {
    id: "10244001",
    label: "Needle guide",
    fsn: "Needle guide, device (physical object)",
    domain: "physical_object",
    section: "INVESTIGATION",
    neighbors: ["74699008"],
    x: -2.6,
    y: -2.5,
    z: 1.4,
  },
  // Event
  {
    id: "1912002",
    label: "Fall",
    fsn: "Fall (event)",
    domain: "event",
    section: "MEDICAL_HISTORY",
    neighbors: ["279039007"],
    x: -3.5,
    y: 2.55,
    z: 1.0,
  },
];

interface MatteBubbleUniverseProps {
  selectedId?: string | null;
  selectedIds?: string[];
  highlightedIds?: string[];
  visibleDomains?: Set<UniverseDomain>;
  showFilterDock?: boolean;
  viewMode?: "2d" | "3d";
  onSelectNode: (node: UniverseNode, modifiers?: { altKey: boolean }) => void;
  heightClass?: string;
  theme: "light" | "dark";
}

export function MatteBubbleUniverse({
  selectedId = null,
  selectedIds,
  highlightedIds = [],
  visibleDomains: controlledDomains,
  showFilterDock = true,
  viewMode = "3d",
  onSelectNode,
  heightClass = "h-[460px]",
  theme,
}: MatteBubbleUniverseProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onSelectRef = useRef(onSelectNode);
  const labelHoverRef = useRef(false);
  const controlsRef = useRef<{
    zoomIn: () => void;
    zoomOut: () => void;
    resetView: () => void;
  } | null>(null);

  const [webglFailed, setWebglFailed] = useState(false);
  const [zoomPct, setZoomPct] = useState(100);
  // 2D interactive pan/zoom camera state (screen pixels)
  const [cam2d, setCam2d] = useState({ x: 0, y: 0, zoom: 1 });
  const pan2dRef = useRef<{ dragging: boolean; moved: boolean; lx: number; ly: number }>({
    dragging: false,
    moved: false,
    lx: 0,
    ly: 0,
  });
  const svg2dRef = useRef<SVGSVGElement | null>(null);
  const is2D = viewMode === "2d" || webglFailed;
  const [internalDomains, setInternalDomains] = useState<Set<UniverseDomain>>(
    () => new Set(ALL_UNIVERSE_DOMAINS)
  );
  const visibleDomains = controlledDomains ?? internalDomains;

  useEffect(() => {
    onSelectRef.current = onSelectNode;
  }, [onSelectNode]);

  const toggleDomain = (domain: UniverseDomain) => {
    setInternalDomains((prev) => {
      const next = new Set(prev);
      if (next.has(domain)) next.delete(domain);
      else next.add(domain);
      return next;
    });
  };

  // Support both additive multi-select (`selectedIds`) and single-select (`selectedId`)
  const activeSelectedSet = useMemo(() => {
    const s = new Set<string>();
    if (selectedIds) {
      selectedIds.forEach((id) => s.add(id));
    } else if (selectedId) {
      s.add(selectedId);
    }
    return s;
  }, [selectedId, selectedIds]);

  // Union of all selected nodes + each selected node's Level-1 connected neighbors + search highlights
  const highlightSet = useMemo(() => {
    const s = new Set<string>(highlightedIds);
    activeSelectedSet.forEach((id) => {
      s.add(id);
      const node = SNOMED_UNIVERSE_NODES.find((n) => n.id === id);
      node?.neighbors.forEach((nb) => s.add(nb));
    });
    return s;
  }, [activeSelectedSet, highlightedIds]);

  const hasFocus = highlightSet.size > 0;

  // Live scene updater ref so clicking nodes or toggling domains NEVER resets camera
  const sceneUpdaterRef = useRef<
    | ((opts: {
        selectedSet: Set<string>;
        focusSet: Set<string>;
        hasFocus: boolean;
        theme: "light" | "dark";
        visibleDomains: Set<UniverseDomain>;
      }) => void)
    | null
  >(null);

  useEffect(() => {
    sceneUpdaterRef.current?.({
      selectedSet: activeSelectedSet,
      focusSet: highlightSet,
      hasFocus,
      theme,
      visibleDomains,
    });
  }, [activeSelectedSet, highlightSet, hasFocus, theme, visibleDomains]);

  // Mount Three.js scene when in 3D mode (tears down cleanly when switched to 2D)
  useEffect(() => {
    if (is2D) return;
    let disposed = false;
    let rafId = 0;
    let cleanupFn: (() => void) | null = null;

    async function initThree() {
      const el = containerRef.current;
      if (!el) return;

      try {
        const THREE = await import("three");
        if (disposed || !containerRef.current) return;

        const width = el.clientWidth || 640;
        const height = el.clientHeight || 420;

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        el.innerHTML = "";
        el.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
        const DEFAULT_Z = 11.4;
        const MIN_Z = 3.2;
        const MAX_Z = 18.0;
        let targetZ = DEFAULT_Z;
        let targetCamX = 0;
        let targetCamY = 0.15;
        camera.position.set(targetCamX, targetCamY, targetZ);

        const updateZoomReadout = () => {
          setZoomPct(Math.round((DEFAULT_Z / targetZ) * 100));
        };
        updateZoomReadout();

        const ambient = new THREE.AmbientLight(0xffffff, 0.82);
        scene.add(ambient);
        const keyLight = new THREE.DirectionalLight(0xffffff, 0.62);
        keyLight.position.set(5, 8, 7);
        scene.add(keyLight);
        const fillLight = new THREE.DirectionalLight(0xd1fae5, 0.25);
        fillLight.position.set(-6, -4, 4);
        scene.add(fillLight);

        const group = new THREE.Group();
        scene.add(group);

        const sphereGeo = new THREE.SphereGeometry(0.15, 28, 28);
        const meshes: {
          mesh: InstanceType<typeof THREE.Mesh>;
          mat: InstanceType<typeof THREE.MeshStandardMaterial>;
          node: UniverseNode;
          isFocused: boolean;
          isSelected: boolean;
          isVisible: boolean;
          targetScale: number;
          targetPos: InstanceType<typeof THREE.Vector3>;
        }[] = [];

        for (const node of SNOMED_UNIVERSE_NODES) {
          const mat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(DOMAIN_MATTE_COLORS[node.domain]),
            roughness: 0.86,
            metalness: 0.04,
            transparent: true,
            opacity: 1,
          });

          const mesh = new THREE.Mesh(sphereGeo, mat);
          mesh.position.set(node.x, node.y, node.z);
          mesh.userData = { node };
          group.add(mesh);
          meshes.push({
            mesh,
            mat,
            node,
            isFocused: true,
            isSelected: false,
            isVisible: true,
            targetScale: 1,
            targetPos: new THREE.Vector3(node.x, node.y, node.z),
          });
        }

        const meshById = new Map(meshes.map((m) => [m.node.id, m]));
        const edgeEntries: {
          aId: string;
          bId: string;
          line: InstanceType<typeof THREE.Line>;
          mat: InstanceType<typeof THREE.LineBasicMaterial>;
          geo: InstanceType<typeof THREE.BufferGeometry>;
        }[] = [];

        const drawn = new Set<string>();
        for (const node of SNOMED_UNIVERSE_NODES) {
          const mA = meshById.get(node.id);
          if (!mA) continue;
          for (const nb of node.neighbors) {
            const key = [node.id, nb].sort().join(":");
            if (drawn.has(key)) continue;
            drawn.add(key);
            const mB = meshById.get(nb);
            if (!mB) continue;

            const geo = new THREE.BufferGeometry().setFromPoints([
              mA.mesh.position,
              mB.mesh.position,
            ]);
            const mat = new THREE.LineBasicMaterial({
              color: 0x4ade80,
              transparent: true,
              opacity: 0.35,
            });
            const line = new THREE.Line(geo, mat);
            group.add(line);
            edgeEntries.push({ aId: node.id, bId: nb, line, mat, geo });
          }
        }

        const applyVisualState = (opts: {
          selectedSet: Set<string>;
          focusSet: Set<string>;
          hasFocus: boolean;
          theme: "light" | "dark";
          visibleDomains: Set<UniverseDomain>;
        }) => {
          const dimmedHex = opts.theme === "dark" ? 0x3b4540 : 0xcbd5e1;
          ambient.intensity = opts.theme === "dark" ? 0.78 : 0.88;

          for (const item of meshes) {
            const vis = opts.visibleDomains.has(item.node.domain);
            item.isVisible = vis;
            item.mesh.visible = vis;

            const isSelected = opts.selectedSet.has(item.node.id);
            const isFocused = !opts.hasFocus || opts.focusSet.has(item.node.id);
            item.isSelected = isSelected;
            item.isFocused = isFocused;

            item.mat.color.set(
              isFocused ? DOMAIN_MATTE_COLORS[item.node.domain] : dimmedHex
            );
            item.mat.opacity = isFocused ? 1 : 0.32;
            item.targetScale = isSelected ? 1.45 : isFocused ? 1.06 : 0.76;

            const spread = isSelected
              ? 1.0
              : opts.hasFocus && isFocused
              ? 1.08
              : 1.0;
            const zBoost = isSelected
              ? 0.55
              : opts.hasFocus && isFocused
              ? 0.25
              : -0.3;
            item.targetPos.set(
              item.node.x * spread,
              item.node.y * spread,
              item.node.z + (opts.hasFocus ? zBoost : 0)
            );
          }

          for (const edge of edgeEntries) {
            const mA = meshById.get(edge.aId);
            const mB = meshById.get(edge.bId);
            const bothVisible = Boolean(mA?.isVisible && mB?.isVisible);
            edge.line.visible = bothVisible;
            if (!bothVisible) continue;

            const connectsSelected =
              opts.selectedSet.has(edge.aId) || opts.selectedSet.has(edge.bId);
            const activeEdge =
              !opts.hasFocus ||
              (opts.focusSet.has(edge.aId) &&
                opts.focusSet.has(edge.bId) &&
                (opts.selectedSet.size === 0 || connectsSelected));

            edge.mat.color.setHex(
              activeEdge
                ? opts.theme === "dark"
                  ? 0x4ade80
                  : 0x007038
                : opts.theme === "dark"
                ? 0x26312d
                : 0xd1d5db
            );
            edge.mat.opacity = activeEdge ? 0.62 : 0.16;
          }
        };

        sceneUpdaterRef.current = applyVisualState;
        applyVisualState({
          selectedSet: activeSelectedSet,
          focusSet: highlightSet,
          hasFocus,
          theme,
          visibleDomains,
        });

        let isDragging = false;
        let moved = false;
        let prevX = 0;
        let prevY = 0;
        let rotY = 0.2;
        let rotX = 0.06;
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        const worldPos = new THREE.Vector3();

        const getHit = (clientX: number, clientY: number): UniverseNode | null => {
          const rect = renderer.domElement.getBoundingClientRect();
          pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointer, camera);
          const visibleMeshes = meshes
            .filter((m) => m.isVisible)
            .map((m) => m.mesh);
          const hits = raycaster.intersectObjects(visibleMeshes);
          if (hits.length > 0) {
            return (hits[0].object.userData as { node: UniverseNode }).node;
          }
          return null;
        };

        const onPointerDown = (e: PointerEvent) => {
          isDragging = true;
          moved = false;
          prevX = e.clientX;
          prevY = e.clientY;
        };

        const onPointerMove = (e: PointerEvent) => {
          if (isDragging) {
            const dx = e.clientX - prevX;
            const dy = e.clientY - prevY;
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
            rotY += dx * 0.006;
            rotX = Math.max(-0.8, Math.min(0.8, rotX + dy * 0.006));
            prevX = e.clientX;
            prevY = e.clientY;
          } else {
            const hit = getHit(e.clientX, e.clientY);
            renderer.domElement.style.cursor = hit ? "pointer" : "grab";
          }
        };

        const onPointerUp = (e: PointerEvent) => {
          if (isDragging && !moved) {
            const hit = getHit(e.clientX, e.clientY);
            if (hit) onSelectRef.current(hit, { altKey: e.altKey });
          }
          isDragging = false;
        };

        const onWheel = (e: WheelEvent) => {
          e.preventDefault();
          const rect = renderer.domElement.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;

          const prevZ = targetZ;
          const factor = e.deltaY < 0 ? 0.88 : 1.14;
          const nextZ = Math.max(MIN_Z, Math.min(MAX_Z, prevZ * factor));
          const dz = prevZ - nextZ;

          if (Math.abs(dz) > 0.0001) {
            const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
            const aspect = rect.width / Math.max(rect.height, 1);
            targetCamX += nx * aspect * halfTan * dz;
            targetCamY += ny * halfTan * dz;
            targetCamX = Math.max(-6.0, Math.min(6.0, targetCamX));
            targetCamY = Math.max(-4.5, Math.min(4.5, targetCamY));
            targetZ = nextZ;
            updateZoomReadout();
          }
        };

        controlsRef.current = {
          zoomIn: () => {
            targetZ = Math.max(MIN_Z, targetZ * 0.82);
            updateZoomReadout();
          },
          zoomOut: () => {
            targetZ = Math.min(MAX_Z, targetZ * 1.22);
            if (targetZ >= DEFAULT_Z) {
              targetCamX *= 0.7;
              targetCamY = 0.15 + (targetCamY - 0.15) * 0.7;
            }
            updateZoomReadout();
          },
          resetView: () => {
            targetZ = DEFAULT_Z;
            targetCamX = 0;
            targetCamY = 0.15;
            rotY = 0.2;
            rotX = 0.06;
            updateZoomReadout();
          },
        };

        const wheelTarget: HTMLElement = wrapperRef.current || renderer.domElement;
        renderer.domElement.addEventListener("pointerdown", onPointerDown);
        wheelTarget.addEventListener("wheel", onWheel, { passive: false });
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);

        const onResize = () => {
          if (!containerRef.current) return;
          const w = containerRef.current.clientWidth || 640;
          const h = containerRef.current.clientHeight || 420;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        };
        window.addEventListener("resize", onResize);
        const ro =
          typeof ResizeObserver !== "undefined"
            ? new ResizeObserver(onResize)
            : null;
        if (ro && containerRef.current) ro.observe(containerRef.current);

        const prefersReduced =
          typeof window !== "undefined" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        const animate = () => {
          if (disposed) return;
          if (!isDragging && !labelHoverRef.current && !prefersReduced) {
            rotY += 0.0009;
          }
          group.rotation.y += (rotY - group.rotation.y) * 0.08;
          group.rotation.x += (rotX - group.rotation.x) * 0.08;
          camera.position.x += (targetCamX - camera.position.x) * 0.12;
          camera.position.y += (targetCamY - camera.position.y) * 0.12;
          camera.position.z += (targetZ - camera.position.z) * 0.12;

          for (const item of meshes) {
            item.mesh.position.lerp(item.targetPos, 0.12);
            const curS = item.mesh.scale.x;
            item.mesh.scale.setScalar(curS + (item.targetScale - curS) * 0.12);
          }
          for (const edge of edgeEntries) {
            if (!edge.line.visible) continue;
            const mA = meshById.get(edge.aId);
            const mB = meshById.get(edge.bId);
            if (!mA || !mB) continue;
            const posAttr = edge.geo.getAttribute(
              "position"
            ) as InstanceType<typeof THREE.BufferAttribute>;
            posAttr.setXYZ(0, mA.mesh.position.x, mA.mesh.position.y, mA.mesh.position.z);
            posAttr.setXYZ(1, mB.mesh.position.x, mB.mesh.position.y, mB.mesh.position.z);
            posAttr.needsUpdate = true;
          }

          group.updateMatrixWorld(true);
          renderer.render(scene, camera);

          const w = el.clientWidth || 640;
          const h = el.clientHeight || 420;
          for (const item of meshes) {
            const labelEl = labelRefs.current[item.node.id];
            if (!labelEl) continue;
            if (!item.isVisible) {
              labelEl.style.display = "none";
              continue;
            }
            labelEl.style.display = "flex";
            item.mesh.getWorldPosition(worldPos);
            worldPos.project(camera);

            const sx = (worldPos.x * 0.5 + 0.5) * w;
            const sy = (-worldPos.y * 0.5 + 0.5) * h;
            const inFront = worldPos.z < 1;

            const depthNorm = Math.max(0, Math.min(1, (1 - worldPos.z) * 2.2));
            const baseOpacity = item.isSelected
              ? 1
              : item.isFocused
              ? 0.72 + depthNorm * 0.28
              : 0.24;

            labelEl.style.transform = `translate3d(${sx + 13}px, ${sy - 12}px, 0)`;
            labelEl.style.opacity = inFront ? baseOpacity.toFixed(2) : "0";
            labelEl.style.zIndex = item.isSelected
              ? "18"
              : String(Math.round(depthNorm * 12) + 2);
          }

          rafId = requestAnimationFrame(animate);
        };
        animate();

        cleanupFn = () => {
          cancelAnimationFrame(rafId);
          renderer.domElement.removeEventListener("pointerdown", onPointerDown);
          wheelTarget.removeEventListener("wheel", onWheel);
          window.removeEventListener("pointermove", onPointerMove);
          window.removeEventListener("pointerup", onPointerUp);
          window.removeEventListener("resize", onResize);
          ro?.disconnect();
          controlsRef.current = null;
          sceneUpdaterRef.current = null;
          sphereGeo.dispose();
          edgeEntries.forEach((e) => {
            e.geo.dispose();
            e.mat.dispose();
          });
          renderer.dispose();
        };
      } catch {
        if (!disposed) setWebglFailed(true);
      }
    }

    initThree();
    return () => {
      disposed = true;
      cleanupFn?.();
    };
    // Remount Three.js only when toggling between 2D and 3D; state updates flow via sceneUpdaterRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [is2D]);

  // 2D cursor-anchored wheel zoom & pan handlers
  const handle2DWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = e.clientX - rect.left - rect.width / 2;
    const cy = e.clientY - rect.top - rect.height / 2;
    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    setCam2d((prev) => {
      const nextZoom = Math.max(0.45, Math.min(3.5, prev.zoom * factor));
      const ratio = nextZoom / prev.zoom;
      const nx = cx - (cx - prev.x) * ratio;
      const ny = cy - (cy - prev.y) * ratio;
      return { x: nx, y: ny, zoom: nextZoom };
    });
  };

  const handle2DPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest("[data-node-2d='true']")) return;
    pan2dRef.current = { dragging: true, moved: false, lx: e.clientX, ly: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handle2DPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pan2dRef.current.dragging) return;
    const dx = e.clientX - pan2dRef.current.lx;
    const dy = e.clientY - pan2dRef.current.ly;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) pan2dRef.current.moved = true;
    pan2dRef.current.lx = e.clientX;
    pan2dRef.current.ly = e.clientY;
    setCam2d((prev) => ({ ...prev, x: prev.x + dx, y: prev.y + dy }));
  };

  const handle2DPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pan2dRef.current.dragging) {
      pan2dRef.current.dragging = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  if (is2D) {
    const scalePx = 118;
    return (
      <div
        onWheel={handle2DWheel}
        className={`relative w-full overflow-hidden rounded-[12px] border select-none ${heightClass}`}
        style={{
          background: "var(--bg-subtle)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <svg
          ref={svg2dRef}
          onPointerDown={handle2DPointerDown}
          onPointerMove={handle2DPointerMove}
          onPointerUp={handle2DPointerUp}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          viewBox="-640 -380 1280 760"
        >
          <g transform={`translate(${cam2d.x}, ${cam2d.y}) scale(${cam2d.zoom})`}>
            {/* Edges */}
            {SNOMED_UNIVERSE_NODES.map((node) => {
              if (!visibleDomains.has(node.domain)) return null;
              return node.neighbors.map((nbId) => {
                const nb = SNOMED_UNIVERSE_NODES.find((n) => n.id === nbId);
                if (!nb || !visibleDomains.has(nb.domain) || node.id > nb.id) {
                  return null;
                }
                const connectsSelected =
                  activeSelectedSet.has(node.id) || activeSelectedSet.has(nb.id);
                const active =
                  !hasFocus ||
                  (highlightSet.has(node.id) &&
                    highlightSet.has(nb.id) &&
                    (activeSelectedSet.size === 0 || connectsSelected));
                return (
                  <line
                    key={`${node.id}-${nb.id}`}
                    x1={node.x * scalePx}
                    y1={-node.y * scalePx}
                    x2={nb.x * scalePx}
                    y2={-nb.y * scalePx}
                    stroke={active ? "var(--accent-primary)" : "var(--border-strong)"}
                    strokeOpacity={active ? 0.62 : 0.16}
                    strokeWidth={active ? 1.6 / Math.sqrt(cam2d.zoom) : 1 / Math.sqrt(cam2d.zoom)}
                  />
                );
              });
            })}

            {/* Matte Nodes + Crisp Data-Point Labels (Name + Type + SCTID) */}
            {SNOMED_UNIVERSE_NODES.map((node) => {
              if (!visibleDomains.has(node.domain)) return null;
              const isFocused = !hasFocus || highlightSet.has(node.id);
              const isSel = activeSelectedSet.has(node.id);
              const nx = node.x * scalePx;
              const ny = -node.y * scalePx;
              const r = isSel ? 13 : isFocused ? 10 : 7.5;
              const color = isFocused
                ? DOMAIN_MATTE_COLORS[node.domain]
                : theme === "dark"
                ? "#3B4540"
                : "#CBD5E1";

              return (
                <g
                  key={node.id}
                  data-node-2d="true"
                  transform={`translate(${nx}, ${ny})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectNode(node, { altKey: e.altKey });
                  }}
                  style={{ cursor: "pointer" }}
                >
                  {isSel && (
                    <circle
                      r={r + 4.5}
                      fill="none"
                      stroke={DOMAIN_MATTE_COLORS[node.domain]}
                      strokeWidth={1.6}
                      strokeOpacity={0.7}
                    />
                  )}
                  <circle
                    r={r}
                    fill={color}
                    fillOpacity={isFocused ? 0.96 : 0.36}
                  />
                  {/* Label Card */}
                  <g
                    transform={`translate(${r + 8}, -14)`}
                    opacity={isSel ? 1 : isFocused ? 0.95 : 0.28}
                  >
                    <rect
                      x={0}
                      y={0}
                      rx={6}
                      width={Math.max(node.label.length * 6.8 + 18, 128)}
                      height={30}
                      fill={
                        theme === "dark"
                          ? "rgba(11, 15, 20, 0.84)"
                          : "rgba(255, 255, 255, 0.92)"
                      }
                      stroke={
                        isSel
                          ? DOMAIN_MATTE_COLORS[node.domain]
                          : isFocused
                          ? "var(--border-subtle)"
                          : "transparent"
                      }
                      strokeWidth={isSel ? 1.4 : 1}
                    />
                    <text
                      x={8}
                      y={12.5}
                      fontSize={11}
                      fontWeight={600}
                      fill="var(--text-primary)"
                    >
                      {node.label}
                    </text>
                    <circle
                      cx={11}
                      cy={22.5}
                      r={2.8}
                      fill={DOMAIN_MATTE_COLORS[node.domain]}
                    />
                    <text
                      x={18}
                      y={25.5}
                      fontSize={9.5}
                      fontFamily="ui-monospace, monospace"
                      fill="var(--text-tertiary)"
                    >
                      {DOMAIN_LABELS[node.domain]} · {node.id}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Floating Zoom In / Zoom Out / Reset Controls for 2D Mode */}
        <div
          className="clinioo-glass absolute right-3 bottom-3 z-20 inline-flex items-center gap-1 rounded-[10px] border p-1"
          style={{ boxShadow: "var(--shadow-popover)" }}
          role="group"
          aria-label="Graph zoom controls"
        >
          <button
            type="button"
            onClick={() =>
              setCam2d((p) => ({ ...p, zoom: Math.max(0.45, p.zoom * 0.82) }))
            }
            aria-label="Zoom out"
            title="Zoom out"
            className="clinioo-pressable clinioo-focus flex h-7 w-7 items-center justify-center rounded-[7px] text-sm font-semibold"
            style={{
              background: "var(--bg-surface)",
              color: "var(--text-primary)",
            }}
          >
            −
          </button>
          <button
            type="button"
            onClick={() => setCam2d({ x: 0, y: 0, zoom: 1 })}
            title="Reset zoom and center view"
            className="clinioo-pressable clinioo-focus min-w-[46px] rounded-[7px] px-1.5 py-1 text-center font-mono text-[11px] font-medium tabular-nums"
            style={{ color: "var(--text-secondary)" }}
          >
            {Math.round(cam2d.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() =>
              setCam2d((p) => ({ ...p, zoom: Math.min(3.5, p.zoom * 1.22) }))
            }
            aria-label="Zoom in"
            title="Zoom in"
            className="clinioo-pressable clinioo-focus flex h-7 w-7 items-center justify-center rounded-[7px] text-sm font-semibold"
            style={{
              background: "var(--bg-surface)",
              color: "var(--text-primary)",
            }}
          >
            +
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full overflow-hidden rounded-[12px] border ${heightClass}`}
      style={{
        background: "var(--bg-subtle)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* 3D WebGL Matte Bubble Canvas */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Projected Per-Node Data-Point Labels (Concept Name + Type + SCTID Code) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {SNOMED_UNIVERSE_NODES.map((node) => {
          const isSelected = activeSelectedSet.has(node.id);
          const isFocused = !hasFocus || highlightSet.has(node.id);
          return (
            <button
              key={node.id}
              ref={(el) => {
                labelRefs.current[node.id] = el;
              }}
              type="button"
              onMouseEnter={() => {
                labelHoverRef.current = true;
              }}
              onMouseLeave={() => {
                labelHoverRef.current = false;
              }}
              onClick={(e) => onSelectNode(node, { altKey: e.altKey })}
              title={
                isSelected
                  ? "Selected · Alt+Click to deselect"
                  : "Click to select & open Level-1 connections"
              }
              className="pointer-events-auto absolute top-0 left-0 flex flex-col items-start rounded-[7px] border px-2 py-1 text-left transition-colors"
              style={{
                background: isSelected
                  ? "var(--glass-bg)"
                  : theme === "dark"
                  ? "rgba(11, 15, 20, 0.72)"
                  : "rgba(255, 255, 255, 0.82)",
                borderColor: isSelected
                  ? DOMAIN_MATTE_COLORS[node.domain]
                  : isFocused
                  ? "var(--border-subtle)"
                  : "transparent",
                boxShadow: isSelected
                  ? `0 0 0 1px ${DOMAIN_MATTE_COLORS[node.domain]}`
                  : "none",
                backdropFilter: "blur(8px)",
                WebkitBackdropFilter: "blur(8px)",
                willChange: "transform, opacity",
              }}
            >
              <span
                className="whitespace-nowrap text-[11px] font-semibold leading-tight"
                style={{ color: "var(--text-primary)" }}
              >
                {node.label}
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap font-mono text-[10px] leading-tight tabular-nums">
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: DOMAIN_MATTE_COLORS[node.domain] }}
                />
                <span style={{ color: "var(--text-secondary)" }}>
                  {DOMAIN_LABELS[node.domain]}
                </span>
                <span style={{ color: "var(--text-tertiary)" }}>·</span>
                <span style={{ color: "var(--text-tertiary)" }}>{node.id}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Optional internal 14-type filter dock (disabled in GraphExplorerWorld where it is docked as a collapsible lower panel) */}
      {showFilterDock && (
        <div
          className="clinioo-glass absolute right-36 bottom-3 left-3 z-20 flex flex-wrap items-center gap-1 rounded-[12px] border px-2.5 py-2 text-[11px]"
          style={{ boxShadow: "var(--shadow-popover)" }}
          role="group"
          aria-label="Filter 14 SNOMED CT root concept types"
        >
          <button
            type="button"
            onClick={() =>
              setInternalDomains(
                visibleDomains.size === ALL_UNIVERSE_DOMAINS.length
                  ? new Set()
                  : new Set(ALL_UNIVERSE_DOMAINS)
              )
            }
            className="clinioo-pressable mr-1 rounded-[6px] border px-2 py-0.5 text-[10px] font-semibold"
            style={{
              background: "var(--bg-surface)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
            }}
          >
            {visibleDomains.size === ALL_UNIVERSE_DOMAINS.length
              ? "Hide all"
              : "Show all (14)"}
          </button>

          {ALL_UNIVERSE_DOMAINS.map((d) => {
            const active = visibleDomains.has(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => toggleDomain(d)}
                aria-pressed={active}
                title={
                  active
                    ? `Hide ${DOMAIN_LABELS[d]} nodes`
                    : `Show ${DOMAIN_LABELS[d]} nodes`
                }
                className="clinioo-pressable inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-opacity"
                style={{
                  background: active ? "var(--bg-surface)" : "transparent",
                  borderColor: active
                    ? DOMAIN_MATTE_COLORS[d]
                    : "var(--border-subtle)",
                  color: active ? "var(--text-primary)" : "var(--text-tertiary)",
                  opacity: active ? 1 : 0.45,
                  textDecoration: active ? "none" : "line-through",
                }}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: active
                      ? DOMAIN_MATTE_COLORS[d]
                      : "var(--text-tertiary)",
                  }}
                />
                {DOMAIN_LABELS[d]}
              </button>
            );
          })}
        </div>
      )}

      {/* Floating Zoom In / Zoom Out / Reset Controls */}
      <div
        className="clinioo-glass absolute right-3 bottom-3 z-20 inline-flex items-center gap-1 rounded-[10px] border p-1"
        style={{ boxShadow: "var(--shadow-popover)" }}
        role="group"
        aria-label="Graph zoom controls"
      >
        <button
          type="button"
          onClick={() => controlsRef.current?.zoomOut()}
          aria-label="Zoom out"
          title="Zoom out"
          className="clinioo-pressable clinioo-focus flex h-7 w-7 items-center justify-center rounded-[7px] text-sm font-semibold"
          style={{
            background: "var(--bg-surface)",
            color: "var(--text-primary)",
          }}
        >
          −
        </button>
        <button
          type="button"
          onClick={() => controlsRef.current?.resetView()}
          title="Reset zoom and center view"
          className="clinioo-pressable clinioo-focus min-w-[46px] rounded-[7px] px-1.5 py-1 text-center font-mono text-[11px] font-medium tabular-nums"
          style={{ color: "var(--text-secondary)" }}
        >
          {zoomPct}%
        </button>
        <button
          type="button"
          onClick={() => controlsRef.current?.zoomIn()}
          aria-label="Zoom in"
          title="Zoom in"
          className="clinioo-pressable clinioo-focus flex h-7 w-7 items-center justify-center rounded-[7px] text-sm font-semibold"
          style={{
            background: "var(--bg-surface)",
            color: "var(--text-primary)",
          }}
        >
          +
        </button>
      </div>
    </div>
  );
}

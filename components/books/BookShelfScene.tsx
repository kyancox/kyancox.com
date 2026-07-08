"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { ReadingStatus, ResolvedBook } from "@/lib/books/types";

type BookShelfSceneProps = {
  books: ResolvedBook[];
  activeBookIsbn: string | null;
  flyingBookIsbn: string | null;
  onBookClick: (book: ResolvedBook) => void;
  onHoverBookChange: (book: ResolvedBook | null) => void;
  onAnimationComplete: () => void;
  onCloseAnimationComplete: () => void;
};

const STATUS_COLORS: Record<ReadingStatus, string> = {
  "want-to-read": "#63B3ED",
  reading: "#4299E1",
  finished: "#2B6CB0",
};

function getBookHeight(isbn13: string): number {
  const seed = Number.parseInt(isbn13.slice(-2), 10) || 0;
  return 1.85 + (seed % 6) * 0.15;
}

function getBookDepth(isbn13: string): number {
  const seed = Number.parseInt(isbn13.slice(-3), 10) || 0;
  return 0.34 + (seed % 3) * 0.04;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/* ─── Book Spine ─── */

type BookSpineProps = {
  book: ResolvedBook;
  index: number;
  total: number;
  isFading: boolean;
  onSpineClick: (book: ResolvedBook, worldPos: THREE.Vector3) => void;
  onHoverChange: (book: ResolvedBook | null) => void;
};

function BookSpine({
  book,
  index,
  total,
  isFading,
  onSpineClick,
  onHoverChange,
}: BookSpineProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const textRef = useRef<any>(null);
  const [hovered, setHovered] = useState(false);

  const spacing = 1.04;
  const x = -(total - 1) * (spacing / 2) + index * spacing;
  const height = useMemo(() => getBookHeight(book.isbn13), [book.isbn13]);
  const depth = useMemo(() => getBookDepth(book.isbn13), [book.isbn13]);
  const color = STATUS_COLORS[book.status] ?? "#4299E1";
  const y = -0.78 + 0.04 + height / 2;

  const title = book.title ?? "";
  // maxWidth = height * 0.85, fontSize = 0.13, avg char width ratio ≈ 0.55
  // chars/line ≈ (height * 0.85) / (0.13 * 0.55) * 0.9 safety margin → ~height * 10.6
  const maxChars = Math.floor(height * 10.6) * 2;
  const truncatedTitle = title.length > maxChars ? title.slice(0, maxChars).trimEnd() + "…" : title;
  const authorLine = book.authors[0] ? `By: ${book.authors[0]}` : "";
  const spineText = authorLine ? `${truncatedTitle}\n${authorLine}` : truncatedTitle;

  useEffect(() => {
    document.body.style.cursor = hovered && !isFading ? "pointer" : "default";
    return () => {
      document.body.style.cursor = "default";
    };
  }, [hovered, isFading]);

  const defaultRaycastRef = useRef<THREE.Mesh["raycast"] | null>(null);

  useEffect(() => {
    if (meshRef.current && !defaultRaycastRef.current) {
      defaultRaycastRef.current = meshRef.current.raycast.bind(meshRef.current);
    }
  }, []);

  useEffect(() => {
    if (!meshRef.current || !defaultRaycastRef.current) return;
    if (isFading) {
      meshRef.current.raycast = () => {};
    } else {
      meshRef.current.raycast = defaultRaycastRef.current;
    }
  }, [isFading]);

  useFrame((_state, dt) => {
    if (!meshRef.current || !matRef.current) return;
    const speed = 8 * dt;

    const targetZ = hovered && !isFading ? 0.15 : 0;
    meshRef.current.position.z += (targetZ - meshRef.current.position.z) * speed;

    const targetRotY = hovered && !isFading ? -0.06 : 0;
    meshRef.current.rotation.y +=
      (targetRotY - meshRef.current.rotation.y) * speed;

    const targetOpacity = isFading ? 0 : 1;
    matRef.current.opacity +=
      (targetOpacity - matRef.current.opacity) * speed;
    if (textRef.current) textRef.current.fillOpacity = matRef.current.opacity;
  });

  const handleClick = () => {
    if (isFading) return;
    if (!meshRef.current) return;
    const wp = new THREE.Vector3();
    meshRef.current.getWorldPosition(wp);
    onSpineClick(book, wp);
  };

  return (
    <mesh
      ref={meshRef}
      position={[x, y, 0]}
      onPointerOver={() => {
        if (!isFading) {
          setHovered(true);
          onHoverChange(book);
        }
      }}
      onPointerOut={() => {
        setHovered(false);
        onHoverChange(null);
      }}
      onClick={handleClick}
    >
      <boxGeometry args={[0.82, height, depth]} />
      <meshStandardMaterial
        ref={matRef}
        color={color}
        roughness={0.35}
        metalness={0.1}
        transparent
      />
      <Text
        ref={textRef}
        position={[0, 0, depth / 2 + 0.005]}
        rotation={[0, 0, Math.PI / 2]}
        fontSize={0.13}
        maxWidth={height * 0.85}
        color="white"
        anchorX="center"
        anchorY="bottom"
        lineHeight={1.2}
        fillOpacity={1}
      >
        {truncatedTitle}
      </Text>
      {authorLine && (
        <Text
          ref={textRef}
          position={[0, 0, depth / 2 + 0.005]}
          rotation={[0, 0, Math.PI / 2]}
          fontSize={0.11}
          maxWidth={height * 0.85}
          color="white"
          anchorX="center"
          anchorY="top"
          lineHeight={1.2}
          fillOpacity={1}
        >
          {authorLine}
        </Text>
      )}
    </mesh>
  );
}

/* ─── Flying Book ─── */

type FlyingBookPhase = "fly" | "open" | "flutter" | "idle" | "closing" | "done";

type FlyingBookProps = {
  isbn: string;
  status: ReadingStatus;
  startPosition: THREE.Vector3;
  isClosing: boolean;
  onOpenComplete: () => void;
  onCloseComplete: () => void;
};

function FlyingBook({
  isbn,
  status,
  startPosition,
  isClosing,
  onOpenComplete,
  onCloseComplete,
}: FlyingBookProps) {
  const groupRef = useRef<THREE.Group>(null);
  const frontPivotRef = useRef<THREE.Group>(null);
  const backPivotRef = useRef<THREE.Group>(null);
  const frontCoverMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const backCoverMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const pageBlockMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const spineStripMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const spineCapMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const pageGroupRefs = useRef<(THREE.Group | null)[]>([]);

  const phaseRef = useRef<FlyingBookPhase>("fly");
  const progressRef = useRef(0);
  const completedOpenRef = useRef(false);
  const completedCloseRef = useRef(false);

  const height = useMemo(() => getBookHeight(isbn), [isbn]);
  const color = STATUS_COLORS[status] ?? "#4299E1";

  const targetPosition = useMemo(() => new THREE.Vector3(0, 0.7, 4.6), []);
  const bookWidth = 0.9;
  const bookThick = 0.4;
  const coverThick = 0.03;
  const displayHeight = height;
  const maxOpenAngle = (75 * Math.PI) / 180; // 75° per side = 150° total spread
  const pageCount = 8;
  const finalScale = 1.8;

  const frontCoverZ = bookThick / 2 - coverThick / 2;
  const backCoverZ = -(bookThick / 2 - coverThick / 2);

  // Fly: PI/2 → -PI/2 (180° rotation)
  // At PI/2: camera sees spine side (-X edge, solid color via spine strip)
  // At 0: camera sees front cover face
  // At -PI/2: camera sees page-edge side (+X edge, cream pages visible)
  // Open phase does NOT rotate the group — covers spread L/R symmetrically at -PI/2
  // so both covers remain at equal depth from the camera and are both visible.
  const openRestAngle = -Math.PI / 2;

  useEffect(() => {
    if (
      isClosing &&
      phaseRef.current !== "closing" &&
      phaseRef.current !== "done"
    ) {
      phaseRef.current = "closing";
      progressRef.current = 0;
      completedCloseRef.current = false;
    }
  }, [isClosing]);

  const setCovers = (t: number) => {
    // Pivot groups are at the spine edge — only rotate, no translation needed.
    // Negative Y rotation swings the free edge toward +Z (visually LEFT at -PI/2).
    // Positive Y rotation swings the free edge toward -Z (visually RIGHT at -PI/2).
    if (frontPivotRef.current) {
      frontPivotRef.current.rotation.y = -maxOpenAngle * t;
    }
    if (backPivotRef.current) {
      backPivotRef.current.rotation.y = maxOpenAngle * t;
    }
  };

  const setPages = (t: number, clock?: THREE.Clock, flutter = 0) => {
    pageGroupRefs.current.forEach((group, i) => {
      if (!group) return;
      const mesh = group.children[0] as THREE.Mesh | undefined;
      if (mesh) mesh.visible = t > 0.05;
      const norm = (i / (pageCount - 1)) * 2 - 1;
      const baseAngle = norm * maxOpenAngle * 0.7 * t;
      const wave = clock
        ? Math.sin(clock.elapsedTime * 5 + i * 1.0) * flutter
        : 0;
      group.rotation.y = baseAngle + wave;
    });
  };

  useFrame((state, dt) => {
    if (!groupRef.current) return;
    const phase = phaseRef.current;

    if (phase === "fly") {
      // Keep spine cap hidden during fly — it only fills the seam when the book is open
      if (spineCapMatRef.current) spineCapMatRef.current.opacity = 0;

      // 1.0s total: 0-80% movement + rotation, 80-100% pause at page-edge view
      progressRef.current = Math.min(1, progressRef.current + dt / 1.0);

      if (progressRef.current <= 0.8) {
        // Movement + 180° rotation phase
        const moveT = progressRef.current / 0.8; // 0→1 over first 80%
        const easedMove = easeOutCubic(moveT);

        groupRef.current.position.lerpVectors(
          startPosition,
          targetPosition,
          easedMove,
        );
        groupRef.current.scale.setScalar(1.0 + (finalScale - 1.0) * easedMove);
        // Rotate from PI/2 (spine facing camera) to -PI/2 (pages facing camera)
        groupRef.current.rotation.y = THREE.MathUtils.lerp(
          Math.PI / 2,
          -Math.PI / 2,
          easedMove,
        );
      }
      // else: 80-100% is a pause — position/rotation stay at their final values

      if (progressRef.current >= 1) {
        phaseRef.current = "open";
        progressRef.current = 0;
      }
    } else if (phase === "open") {
      // 0.7s: rotate -PI/2 → 0 while covers spread apart
      progressRef.current = Math.min(1, progressRef.current + dt / 0.7);
      const t = easeInOutCubic(progressRef.current);

      // Rotate group from page-edge view to angled view (both covers visible)
      groupRef.current.rotation.y = THREE.MathUtils.lerp(-Math.PI / 2, openRestAngle, t);

      setCovers(t);
      setPages(t);

      // Fade out page block and spine strip; fade in spine cap
      if (pageBlockMatRef.current) pageBlockMatRef.current.opacity = 1 - t;
      if (spineStripMatRef.current) spineStripMatRef.current.opacity = 1 - t;
      if (spineCapMatRef.current) spineCapMatRef.current.opacity = t;

      if (progressRef.current >= 1) {
        phaseRef.current = "flutter";
        progressRef.current = 0;
      }
    } else if (phase === "flutter") {
      progressRef.current = Math.min(1, progressRef.current + dt / 0.45);

      setCovers(1);
      setPages(1, state.clock, 0.1 * progressRef.current);
      if (pageBlockMatRef.current) pageBlockMatRef.current.opacity = 0;
      if (spineStripMatRef.current) spineStripMatRef.current.opacity = 0;
      if (spineCapMatRef.current) spineCapMatRef.current.opacity = 1;

      if (progressRef.current >= 1 && !completedOpenRef.current) {
        completedOpenRef.current = true;
        phaseRef.current = "idle";
        onOpenComplete();
      }
    } else if (phase === "idle") {
      setCovers(1);
      setPages(1, state.clock, 0.04);
    } else if (phase === "closing") {
      // Reverse: close covers, rotate openRestAngle → PI/2, fly back
      progressRef.current = Math.min(1, progressRef.current + dt / 0.6);
      const t = easeInOutCubic(progressRef.current);

      groupRef.current.position.lerpVectors(targetPosition, startPosition, t);
      groupRef.current.scale.setScalar(
        finalScale - (finalScale - 1.0) * t,
      );
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        openRestAngle,
        Math.PI / 2,
        t,
      );

      setCovers(1 - t);
      setPages(1 - t);

      // Last 20%: fade everything out so the book dissolves before the spine re-appears
      const fadeOut = Math.max(0, (progressRef.current - 0.8) / 0.2);
      const alpha = 1 - easeOutCubic(fadeOut);

      if (pageBlockMatRef.current) pageBlockMatRef.current.opacity = t * alpha;
      if (spineStripMatRef.current) spineStripMatRef.current.opacity = t * alpha;
      if (frontCoverMatRef.current) frontCoverMatRef.current.opacity = alpha;
      if (backCoverMatRef.current) backCoverMatRef.current.opacity = alpha;
      if (spineCapMatRef.current) spineCapMatRef.current.opacity = 0;
      pageGroupRefs.current.forEach((group) => {
        if (!group) return;
        const mesh = group.children[0] as THREE.Mesh | undefined;
        if (mesh?.material) {
          (mesh.material as THREE.MeshStandardMaterial).opacity = alpha;
        }
      });

      if (progressRef.current >= 1 && !completedCloseRef.current) {
        completedCloseRef.current = true;
        phaseRef.current = "done";
        onCloseComplete();
      }
    }
  });

  return (
    <group
      ref={groupRef}
      position={startPosition.toArray()}
      rotation={[0, Math.PI / 2, 0]}
    >
      {/* Front cover (RED debug) — pivot at spine axis, mesh at outer face (+Z) */}
      <group ref={frontPivotRef} position={[-bookWidth / 2, 0, 0]}>
        <mesh position={[bookWidth / 2, 0, frontCoverZ]}>
          <boxGeometry args={[bookWidth, displayHeight, coverThick]} />
          <meshStandardMaterial
            ref={frontCoverMatRef}
            color="#e53e3e"
            roughness={0.4}
            metalness={0.12}
            transparent
          />
        </mesh>
      </group>

      {/* Back cover (GREEN debug) — pivot at spine axis, mesh at outer face (-Z) */}
      <group ref={backPivotRef} position={[-bookWidth / 2, 0, 0]}>
        <mesh position={[bookWidth / 2, 0, backCoverZ]}>
          <boxGeometry args={[bookWidth, displayHeight, coverThick]} />
          <meshStandardMaterial
            ref={backCoverMatRef}
            color="#38a169"
            roughness={0.35}
            metalness={0.1}
            transparent
          />
        </mesh>
      </group>

      {/* Spine strip (YELLOW debug) — covers -X edge */}
      <mesh position={[-bookWidth / 2, 0, 0]}>
        <boxGeometry
          args={[coverThick, displayHeight, bookThick]}
        />
        <meshStandardMaterial
          ref={spineStripMatRef}
          color="#ecc94b"
          roughness={0.4}
          metalness={0.12}
          transparent
        />
      </mesh>

      {/* Page block (visible when closed, fades as book opens) */}
      <mesh>
        <boxGeometry
          args={[
            bookWidth - 0.02,
            displayHeight - 0.02,
            bookThick - coverThick * 2 - 0.01,
          ]}
        />
        <meshStandardMaterial
          ref={pageBlockMatRef}
          color="#f5f0e8"
          transparent
        />
      </mesh>

      {/* Spine seam cap — cream strip at spine hinge, bypasses depth buffer to fill center seam */}
      <mesh position={[-bookWidth / 2, 0, 0]} renderOrder={10}>
        <boxGeometry args={[0.01, displayHeight, 0.015]} />
        <meshStandardMaterial
          ref={spineCapMatRef}
          color="#f5f0e8"
          transparent
          depthTest={false}
          opacity={0}
        />
      </mesh>

      {/* Individual pages — pivot at spine edge, fan out when open */}
      {Array.from({ length: pageCount }).map((_, i) => (
        <group
          key={i}
          ref={(el) => {
            pageGroupRefs.current[i] = el;
          }}
          position={[-bookWidth / 2, 0, 0]}
        >
          <mesh position={[bookWidth * 0.425, 0, 0]} visible={false}>
            <planeGeometry args={[bookWidth * 0.85, displayHeight]} />
            <meshStandardMaterial color="#f5f0e8" side={THREE.DoubleSide} transparent />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ─── Scene Content ─── */

function ShelfSceneContent({
  books,
  activeBookIsbn,
  flyingBookIsbn,
  onBookClick,
  onHoverBookChange,
  onAnimationComplete,
  onCloseAnimationComplete,
}: BookShelfSceneProps) {
  const shelfWidth = Math.max(books.length * 1.1 + 2, 8.5);
  const spineWorldPosRef = useRef<THREE.Vector3>(new THREE.Vector3());

  const isClosing = flyingBookIsbn !== null && activeBookIsbn === null;
  const flyingBook = books.find((b) => b.isbn13 === flyingBookIsbn);

  const handleSpineClick = useCallback(
    (book: ResolvedBook, worldPos: THREE.Vector3) => {
      spineWorldPosRef.current.copy(worldPos);
      onBookClick(book);
    },
    [onBookClick],
  );

  const [capturedStartPos, setCapturedStartPos] = useState<THREE.Vector3 | null>(null);

  useEffect(() => {
    if (flyingBookIsbn) {
      setCapturedStartPos(spineWorldPosRef.current.clone());
    } else {
      setCapturedStartPos(null);
    }
  }, [flyingBookIsbn]);

  return (
    <>
      <ambientLight intensity={0.9} />
      <directionalLight position={[5, 8, 6]} intensity={1.0} />

      {/* Shelf plank */}
      <mesh position={[0, -0.78, 0]}>
        <boxGeometry args={[shelfWidth, 0.08, 1.0]} />
        <meshStandardMaterial
          color="#253550"
          roughness={0.7}
          metalness={0.05}
        />
      </mesh>

      {/* Book spines */}
      {books.map((book, i) => (
        <BookSpine
          key={book.isbn13}
          book={book}
          index={i}
          total={books.length}
          isFading={flyingBookIsbn === book.isbn13}
          onSpineClick={handleSpineClick}
          onHoverChange={onHoverBookChange}
        />
      ))}

      {/* Flying book animation */}
      {flyingBook && capturedStartPos && (
        <FlyingBook
          isbn={flyingBook.isbn13}
          status={flyingBook.status}
          startPosition={capturedStartPos}
          isClosing={isClosing}
          onOpenComplete={onAnimationComplete}
          onCloseComplete={onCloseAnimationComplete}
        />
      )}
    </>
  );
}

/* ─── Canvas Wrapper ─── */

export default function BookShelfScene(props: BookShelfSceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 1.2, 7.4], fov: 47 }}
      dpr={[1, 1.7]}
      gl={{ antialias: true, alpha: true }}
      className="h-full w-full"
    >
      <ShelfSceneContent {...props} />
    </Canvas>
  );
}

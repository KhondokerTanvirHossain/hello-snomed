"use client";

import React, { useEffect, useRef } from "react";

interface GpuFiberCanvasProps {
  theme: "light" | "dark";
}

/**
 * Exact Decision 2 implementation from docs/design/clinioo-prototype.html:
 * 300-strand x 88-segment THREE.LineSegments GPU GLSL optical-fiber choreography
 * (Act 1 Fan -> Act 2 Fluted Prism -> Act 3 Diagonal Beam -> Act 4 Finale Twist)
 * with pointer parallax and left fluted glass curtain.
 */
export function GpuFiberCanvas({ theme }: GpuFiberCanvasProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const curtainRef = useRef<HTMLDivElement | null>(null);
  const matRef = useRef<{
    uniforms: Record<string, { value: unknown }>;
    blending: number;
    needsUpdate: boolean;
  } | null>(null);
  const threeRef = useRef<{ AdditiveBlending: number; NormalBlending: number } | null>(null);

  // Live theme switch without rebuilding WebGL context
  useEffect(() => {
    if (matRef.current && threeRef.current) {
      matRef.current.uniforms.uDark.value = theme === "dark" ? 1.0 : 0.0;
      matRef.current.blending =
        theme === "dark"
          ? threeRef.current.AdditiveBlending
          : threeRef.current.NormalBlending;
      matRef.current.needsUpdate = true;
    }
  }, [theme]);

  useEffect(() => {
    let disposed = false;
    let rafId = 0;
    let cleanup: (() => void) | null = null;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) return;

    async function boot() {
      const container = stageRef.current;
      if (!container) return;

      try {
        const THREE = await import("three");
        if (disposed || !stageRef.current) return;

        threeRef.current = {
          AdditiveBlending: THREE.AdditiveBlending,
          NormalBlending: THREE.NormalBlending,
        };

        const gpuScene = new THREE.Scene();
        const gpuCam = new THREE.PerspectiveCamera(
          45,
          window.innerWidth / window.innerHeight,
          0.1,
          100
        );
        gpuCam.position.set(0, 0, 11.5);

        const gpuRenderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        });
        gpuRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        gpuRenderer.setSize(window.innerWidth, window.innerHeight);
        container.innerHTML = "";
        container.appendChild(gpuRenderer.domElement);

        const STRANDS = 300;
        const SEGS = 88;
        const totalV = STRANDS * SEGS * 2;
        const posArr = new Float32Array(totalV * 3);
        const tArr = new Float32Array(totalV);
        const uArr = new Float32Array(totalV);
        const seedArr = new Float32Array(totalV * 3);

        let gs = 1337;
        const grnd = () => {
          gs = (gs * 1664525 + 1013904223) % 4294967296;
          return gs / 4294967296;
        };

        let vi = 0;
        for (let i = 0; i < STRANDS; i++) {
          const u = (i / (STRANDS - 1)) * 2 - 1;
          const curl = (grnd() - 0.5) * 2;
          const ph = grnd() * Math.PI * 2;
          const spd = 0.35 + grnd() * 0.7;
          for (let j = 0; j < SEGS; j++) {
            for (let k = 0; k < 2; k++) {
              tArr[vi] = (j + k) / SEGS;
              uArr[vi] = u;
              seedArr[vi * 3] = curl;
              seedArr[vi * 3 + 1] = ph;
              seedArr[vi * 3 + 2] = spd;
              vi++;
            }
          }
        }

        const gpuGeo = new THREE.BufferGeometry();
        gpuGeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
        gpuGeo.setAttribute("aT", new THREE.BufferAttribute(tArr, 1));
        gpuGeo.setAttribute("aU", new THREE.BufferAttribute(uArr, 1));
        gpuGeo.setAttribute("aSeed", new THREE.BufferAttribute(seedArr, 3));

        const initialDark =
          document.documentElement.getAttribute("data-theme") !== "light";

        const gpuUniforms = {
          uTime: { value: 0 },
          uScroll: { value: 0 },
          uAspect: { value: window.innerWidth / window.innerHeight },
          uDark: { value: initialDark ? 1.0 : 0.0 },
        };

        const gpuMat = new THREE.ShaderMaterial({
          uniforms: gpuUniforms,
          transparent: true,
          depthWrite: false,
          blending: initialDark
            ? THREE.AdditiveBlending
            : THREE.NormalBlending,
          vertexShader: `
            attribute float aT; attribute float aU; attribute vec3 aSeed;
            uniform float uTime; uniform float uScroll; uniform float uAspect;
            varying float vT; varying float vU; varying float vSpeed; varying float vPhase;
            vec3 bez(vec3 p0, vec3 p1, vec3 p2, vec3 p3, float t){
              float mt=1.0-t;
              return mt*mt*mt*p0+3.0*mt*mt*t*p1+3.0*mt*t*t*p2+t*t*t*p3;
            }
            void main(){
              float t=aT, u=aU, sp=sign(u)*pow(abs(u),0.76), curl=aSeed.x, ph=aSeed.y, spd=aSeed.z;
              float hW=5.4*uAspect, hH=5.2;
              float w1=sin(uTime*spd*0.9+ph+t*3.8)*0.32, w2=cos(uTime*spd*0.7+ph*1.3+t*2.6)*0.26;
              vec3 p0=bez(vec3(-hW*1.05,u*0.08,u*0.15), vec3(-hW*0.45+curl*0.4,sp*1.1+w1*0.5,curl*1.2), vec3(hW*0.02+curl*0.8,sp*hH*1.15+w2,sin(u*3.14+uTime*0.4)*1.8), vec3(hW*(0.28+abs(curl)*0.35),sp*hH*1.55+w1,curl*2.4), t);
              vec3 p1=bez(vec3(-hW*1.08,sp*hH*0.85,curl*1.4), vec3(-hW*0.52,sp*hH*0.52+w1*0.6,curl*0.9), vec3(-hW*0.08,sp*hH*0.68-w2*0.5,u*0.8), vec3(0.02+u*0.14,sp*hH*1.25,u*0.4), t);
              vec3 p2=bez(vec3(-hW*1.12,-hH*0.42+u*0.05,u*0.05), vec3(-hW*0.35,-hH*0.12+u*0.06,u*0.08), vec3(hW*0.35,hH*0.18+u*0.06,u*0.08), vec3(hW*1.12,hH*0.46+u*0.05,u*0.05), t);
              float ang=u*1.65+uTime*0.28;
              vec3 p3=bez(vec3(-hW*1.08,u*hH*0.88,sin(ang)*2.2), vec3(-hW*0.38,u*hH*0.22+w1*0.25,cos(ang)*1.6), vec3(hW*0.38,-u*hH*0.22-w1*0.25,-cos(ang)*1.6), vec3(hW*1.08,-u*hH*0.88,-sin(ang)*2.2), t);
              float sf=uScroll*3.0;
              vec3 fp = sf<1.0 ? mix(p0,p1,smoothstep(0.0,1.0,sf)) : (sf<2.0 ? mix(p1,p2,smoothstep(0.0,1.0,sf-1.0)) : mix(p2,p3,smoothstep(0.0,1.0,sf-2.0)));
              vT=t; vU=u; vSpeed=spd; vPhase=ph;
              gl_Position=projectionMatrix*modelViewMatrix*vec4(fp,1.0);
            }`,
          fragmentShader: `
            uniform float uTime; uniform float uDark;
            varying float vT; varying float vU; varying float vSpeed; varying float vPhase;
            void main(){
              float pulsePos=fract(uTime*vSpeed*0.32+vPhase*0.15915);
              float d=abs(vT-pulsePos), pulse=exp(-d*d*240.0);
              float fade=smoothstep(0.0,0.06,vT)*(1.0-smoothstep(0.72,1.0,vT)*0.85)*(1.0-abs(vU)*0.45);
              vec3 col=mix(vec3(0.95,1.0,0.97), vec3(0.16,0.85,0.44), smoothstep(0.0,0.42,vT));
              col=mix(col, vec3(0.74,0.95,0.39), smoothstep(0.55,1.0,vT));
              col=mix(col, vec3(1.0), pulse*0.85);
              float alpha=(0.11+pulse*0.42)*fade;
              if(uDark<0.5){ col=mix(vec3(0.0,0.44,0.22), vec3(0.10,0.64,0.30), vT); alpha*=1.35; }
              gl_FragColor=vec4(col, alpha);
            }`,
        });

        matRef.current = gpuMat;
        gpuScene.add(new THREE.LineSegments(gpuGeo, gpuMat));
        const clock = new THREE.Clock();

        let ovScroll = 0;
        let ovSmooth = 0;
        let ptrX = 0;
        let ptrY = 0;

        const onScroll = () => {
          const maxS = Math.max(
            1,
            document.documentElement.scrollHeight - window.innerHeight
          );
          ovScroll = Math.min(1, Math.max(0, window.scrollY / maxS));
          if (curtainRef.current) {
            curtainRef.current.style.opacity = (
              Math.max(0, 1 - Math.abs(ovScroll - 0.33) * 4.2) * 0.9
            ).toFixed(2);
          }
        };

        const onPointerMove = (e: PointerEvent) => {
          ptrX = (e.clientX / window.innerWidth - 0.5) * 1.1;
          ptrY = (e.clientY / window.innerHeight - 0.5) * 0.7;
        };

        const onResize = () => {
          gpuCam.aspect = window.innerWidth / window.innerHeight;
          gpuCam.updateProjectionMatrix();
          gpuRenderer.setSize(window.innerWidth, window.innerHeight);
          gpuUniforms.uAspect.value = window.innerWidth / window.innerHeight;
        };

        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("resize", onResize);

        const tick = () => {
          if (disposed) return;
          ovSmooth += (ovScroll - ovSmooth) * 0.075;
          gpuUniforms.uTime.value = clock.getElapsedTime();
          gpuUniforms.uScroll.value = ovSmooth;
          gpuCam.position.x += (ptrX - gpuCam.position.x) * 0.05;
          gpuCam.position.y += (-ptrY - gpuCam.position.y) * 0.05;
          gpuCam.lookAt(0, 0, 0);
          gpuRenderer.render(gpuScene, gpuCam);
          rafId = requestAnimationFrame(tick);
        };
        tick();

        cleanup = () => {
          cancelAnimationFrame(rafId);
          window.removeEventListener("scroll", onScroll);
          window.removeEventListener("pointermove", onPointerMove);
          window.removeEventListener("resize", onResize);
          gpuGeo.dispose();
          gpuMat.dispose();
          gpuRenderer.dispose();
          matRef.current = null;
        };
      } catch {
        // Resilient fallback if WebGL is unavailable
      }
    }

    boot();
    return () => {
      disposed = true;
      cleanup?.();
    };
  }, []);

  return (
    <>
      <div ref={stageRef} className="ov-gpu-stage" aria-hidden="true" />
      <div ref={curtainRef} className="ov-fluted-curtain" aria-hidden="true" />
    </>
  );
}
